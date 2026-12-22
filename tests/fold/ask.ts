import { expect, type Locator, type Page } from "@playwright/test";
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
      includes(/block/i);
      includes(/report/i);
      break;
    case "J14":
      includes(/introduction/i);
      includes(/reviewer/i);
      includes(/current permissions/i);
      break;
    case "J15":
      includes(/pilot is free/i);
      includes(/billing is disabled/i);
      break;
  }
}

export type AskMetrics = {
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
        await act(button("Play sample"));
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
      await expect(title).toBeFocused();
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
      metrics.push({
        shot: item.shot,
        actions,
        menuTaps: 0,
        clarifications: 0,
        approvals: 0,
      });
      if (engineDevices && (item.id === "J07" || item.id === "J08")) {
        if (item.id === "J07") {
          const text = "Would you like to compare our favorite books?";
          await dialog.getByLabel("Private draft").fill(text);
          await touch(button("Use as a draft"));
          const box = page.getByLabel("Message", { exact: true });
          await expect(box).toHaveValue(text);
          await expect(box).toBeFocused();
          await capture(page, "J07-unsent");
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
  }, direct);
}
