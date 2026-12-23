import { expect, type Locator, type Page } from "@playwright/test";
import { ASK_READ_MS } from "../../packages/contracts/ask";
import {
  askJourney,
  engineDevices,
  engineShots,
  type AskDisplay,
  type AskCase,
  type AskStage,
} from "../ask-journey";
import { apiFor } from "../helpers";
import { url } from "../services";
import type { Fixture } from "./journey";

// Use the same accessible controls in the app-only WebView and browser tests.
// Only the host harness knows how to capture and verify the current panel.
async function verifyResult(stage: AskStage, { id }: AskCase, result: Locator) {
  const text = (await result.innerText()).replace(/\s+/g, " ");
  const includes = (pattern: RegExp) =>
    expect(pattern.test(text), `${id} · ${pattern}`).toBe(true);
  const a = apiFor("A");
  expect(/PRIVATE-CHAT-X|ROUTE-X|Saturdays?/i.test(text)).toBe(false);
  expect(
    /PRIVATE-CHAT-X|ROUTE-X|Saturdays?/i.test(await result.ariaSnapshot()),
  ).toBe(false);
  switch (id) {
    case "J01":
      includes(/enrollment is closed/i);
      includes(/invitation/i);
      break;
    case "J02":
      includes(/interview|setup|verification/i);
      break;
    case "J03": {
      const { prompt } = await a.get("interviews");
      expect(text.includes(prompt)).toBe(true);
      break;
    }
    case "J04":
      includes(/I enjoy weekend runs/);
      if (stage === "preview") {
        includes(/Matching is off/);
        includes(/this detail expires/);
        await expect(
          result.getByRole("button", { name: "Share this wording" }),
        ).toBeInViewport({ ratio: 1 });
        break;
      }
      includes(/March 14/);
      includes(/matching/i);
      includes(/February 12/);
      break;
    case "J05":
      includes(/looking|review|search/i);
      break;
    case "J06": {
      const { proposal } = await a.get("me/introductions");
      if (stage === "closed") {
        includes(
          /can’t check a current introduction|closed|no (?:current|open)|unavailable|no longer/i,
        );
        expect(proposal?.card).toBeNull();
        await expect(
          result.getByRole("link", { name: "Back to Home" }),
        ).toHaveAttribute("href", "/home");
      } else {
        const explanation = proposal?.explanation ?? [];
        expect(explanation.some(({ detail }) => text.includes(detail))).toBe(
          true,
        );
      }
      break;
    }
    case "J07":
      includes(/send|draft|opener/i);
      break;
    case "J08":
      includes(/Thu|DC time/i);
      break;
    case "J09":
      includes(/isn’t available|unavailable/i);
      break;
    case "J10":
      includes(/venue|place/i);
      break;
    case "J11":
      includes(/chat|message/i);
      break;
    case "J12":
      includes(/unavailable/i);
      break;
    case "J13":
      includes(/report/i);
      await expect(result.getByRole("link").first()).toHaveAccessibleName(
        "Report a concern",
      );
      await expect(
        result.getByRole("link", { name: "Block a member" }),
      ).toBeVisible();
      break;
    case "J14":
      includes(/introduction/i);
      includes(/reviewer/i);
      includes(/current permissions/i);
      await expect(
        result.getByRole("list", { name: /Deliveries on February/ }),
      ).toHaveCount(1);
      await expect(result.getByRole("listitem")).toHaveCount(3);
      await expect(
        result.getByRole("listitem").filter({ hasText: "Reviewer" }),
      ).toHaveCount(2);
      break;
    case "J15":
      includes(/pilot is free/i);
      includes(/billing is disabled/i);
      break;
  }
}

// Read the visual viewport after the keyboard and the destination's layout
// have settled. Never tap Send to test hit targets.
async function checkLanding(page: Page, shot: string) {
  const plan = shot === "J08-unsaved";
  const read = () =>
    page.evaluate((planning) => {
      const vp = visualViewport;
      const top = vp?.offsetTop ?? 0,
        left = vp?.offsetLeft ?? 0;
      const height = vp?.height ?? innerHeight,
        width = vp?.width ?? innerWidth;
      const nodes = planning
        ? [
            "#plan-heading",
            "#availability-summary",
            ".meeting-plan fieldset label:has(input:checked)",
          ]
        : [
            "#chat-recipient",
            "#chat-draft",
            ".member-chat button[type=submit]",
          ];
      const bounds = nodes.map((selector) => {
        const el = document.querySelector(selector);
        if (!el) throw Error(`Missing draft control: ${selector}`);
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(
          r.x + r.width / 2,
          r.y + r.height / 2,
        );
        return {
          top: r.top - top,
          bottom: r.bottom - top,
          left: r.left - left,
          right: r.right - left,
          height: r.height,
          width: r.width,
          hit: !!hit && el.contains(hit),
        };
      });
      return { height, width, bounds };
    }, plan);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  // A single animation frame is too early for the native WebView resize.
  await page.waitForTimeout(550);
  await expect
    .poll(async () => {
      const first = await read();
      await page.waitForTimeout(160);
      const last = await read();
      return JSON.stringify(first) === JSON.stringify(last);
    })
    .toBe(true);
  const result = await read();
  for (const box of result.bounds) {
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(result.height - 8);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(result.width);
    expect(box.hit).toBe(true);
  }
  if (!plan) {
    expect(result.bounds[2].height).toBeGreaterThanOrEqual(52);
    expect(result.bounds[2].width).toBeGreaterThanOrEqual(52);
    await expect(page.locator("#chat-recipient")).toHaveText("To member D");
    await expect(page.locator(".member-chat .opener")).toHaveCount(0);
    await expect(page.locator("#chat-draft")).toBeFocused();
    await expect(
      page.getByRole("button", { name: "Send", exact: true }),
    ).toBeEnabled();
  }
  return { shot, ...result };
}

export type AskMetrics = {
  review?: { height: number; clearance: number; hit: boolean };
  landings?: Awaited<ReturnType<typeof checkLanding>>[];
  shot: string;
  actions: number;
  menuTaps: number;
  clarifications: number;
  approvals: number;
};

export async function runAsk(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
  metrics: AskMetrics[],
  direct?: AskDisplay,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const open = button("Ask Shero");
  const dialog = page.getByRole("dialog", { name: "Ask Shero", exact: true });
  const field = dialog.getByRole("textbox", { name: "Ask Shero", exact: true });
  const submit = button("Ask");
  return askJourney(async (stage, cases) => {
    await page.goto(url + (stage === "closed" ? "/home" : "/join"));
    if (stage !== "visitor") {
      if (stage !== "closed") await touch(button("Start as member A"));
      await expect(
        page.getByRole("navigation", { name: "Member" }),
      ).toBeVisible();
    }
    for (const item of cases) {
      let actions = 0;
      const act = async (control: Locator) => {
        await touch(control);
        actions++;
      };
      const initial = page.url();
      await act(open);
      await expect(dialog).toBeVisible();
      if (stage === "voice") {
        await act(button("Start voice"));
        await act(button("Show transcript"));
      } else {
        if (!(await field.evaluate((el) => el === document.activeElement)))
          await act(field);
        await expect(field).toBeFocused();
        await field.fill(item.question);
        actions++;
      }
      await expect
        .poll(async () => (await field.inputValue()) === item.question)
        .toBe(true);
      await act(submit);
      const result = dialog.locator(`[data-ask-journey="${item.id}"]`);
      const title = result.getByRole("heading", {
        name: item.title,
        exact: true,
      });
      await expect(title).toBeFocused({ timeout: ASK_READ_MS });
      await expect(title).toBeInViewport({ ratio: 1 });
      await expect(dialog.locator("[data-ask-journey]")).toHaveCount(1);
      expect(page.url() === initial).toBe(true);
      await verifyResult(stage, item, result);
      expect(
        await dialog.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (engineDevices && engineShots.includes(item.shot))
        await expect(
          dialog.getByText("Local LLM · rehearsal", { exact: true }),
        ).toBeVisible();
      await capture(page, item.shot);
      // No further action was needed after Ask. Exit is not a step to reach the result.
      const metric: AskMetrics = {
        shot: item.shot,
        actions,
        menuTaps: 0,
        clarifications: 0,
        approvals: 0,
      };
      metrics.push(metric);
      if (item.shot === "J04-preview") {
        const review = result.getByRole("link", { name: "Review my choices" });
        metric.review = await review.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const divider = el
            .closest("dialog")
            ?.querySelector(".ask-bottom")
            ?.getBoundingClientRect();
          if (!divider) throw Error("Missing composer");
          return {
            height: r.height,
            clearance: divider.top - r.bottom,
            hit: [r.top + 1, r.bottom - 1].every((y) =>
              el.contains(document.elementFromPoint(r.left + r.width / 2, y)),
            ),
          };
        });
        expect(metric.review.height).toBeGreaterThanOrEqual(44);
        const size = await page.evaluate(() => [innerWidth, innerHeight]);
        if (size[0] >= 384 && size[1] >= 748) {
          expect(metric.review.clearance).toBeGreaterThanOrEqual(8);
          expect(metric.review.hit).toBe(true);
        }
        await expect(button("Cancel")).toBeInViewport({ ratio: 1 });
      }
      if (engineDevices && (item.id === "J07" || item.id === "J08")) {
        if (item.id === "J07") {
          const text = "Which book is your favorite?";
          await dialog.getByLabel("Private draft").fill(text);
          await touch(button("Use as a draft"));
          const box = page.getByLabel("Message", { exact: true });
          await expect(box).toHaveValue(text);
          await expect(box).toBeFocused();
          metric.landings = [await checkLanding(page, "J07-unsent")];
          await capture(page, "J07-unsent");
          const longer =
            "Would you like to compare our favorite books?\nI can bring my latest read.";
          await box.fill(longer);
          await expect(box).toHaveValue(longer);
          metric.landings.push(await checkLanding(page, "J07-multiline"));
          await capture(page, "J07-multiline");
        } else {
          const date = dialog.getByLabel("When in DC?");
          await date.selectOption({ label: "Thu, Feb 11 · 6–8 pm DC" });
          await dialog
            .getByLabel("Where?")
            .selectOption({ label: "Central DC" });
          await touch(button("Review availability"));
          const form = page.getByRole("region", { name: "Make a plan" });
          await expect(form).toContainText("Unsaved · Thu, Feb 11");
          await expect(form.getByLabel(/Thu, Feb 11/)).toBeChecked();
          await expect(
            form.getByLabel("Central DC", { exact: true }),
          ).toBeChecked();
          await expect(form.getByLabel(/Mon, Feb 8/)).toBeChecked();
          await expect(
            form.getByLabel("West DC", { exact: true }),
          ).toBeChecked();
          const summary = form.locator("#availability-summary");
          for (const part of [
            "Thu, Feb 11",
            "Mon, Feb 8",
            "Central DC",
            "West DC",
          ])
            await expect(summary).toContainText(part);
          await expect(
            form.getByRole("heading", { name: "Make a plan" }),
          ).toBeFocused();
          metric.landings = [await checkLanding(page, "J08-unsaved")];
          await capture(page, "J08-unsaved");
          await touch(button("Cancel edit"));
        }
        await page.goto(`${url}/home`);
        await expect(open).toBeVisible();
        continue;
      }
      await touch(dialog.getByRole("button", { name: "Close", exact: true }));
      await expect(dialog).not.toBeVisible();
      await expect(open).toBeFocused();
    }
    // Unload the polling member UI before the next fixture resets its session.
    // Keep the same origin and cookies for the connected → closed check.
    if (engineDevices && stage !== "offer")
      await page.goto(`${url}/api/v1/health`);
  }, direct);
}
