import { mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { pool } from "../../packages/db/core";
import { apiFor, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const a = apiFor("A");
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const turns = async () =>
  (await pool.query("SELECT FROM turns WHERE member_id=$1", [a.owner]))
    .rowCount;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await member("A", false);
  await a.post("interviews", {});
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
  await button(page, "Talk").click();
  await button(page, "Allow simulated voice").click();
  await expect(page.getByLabel("Voice sample")).toBeEnabled();
});

async function inspect(page: Page, name: string) {
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      expect(
        await page.evaluate(async (size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("main button, main select")].every(
              (el) =>
                !el.getClientRects().length ||
                el.getBoundingClientRect().height >= 44,
            )
          );
        }, size),
      ).toBe(true);
    }
  }
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await page.screenshot({
    path: `.local/inspection/m12-voice-${name}.png`,
    fullPage: true,
  });
}

for (const drop of ["committed", "unsent", "truncated"] as const) {
  test(`M12 checking the ${drop} voice reply never resubmits the sample`, async ({
    page,
  }) => {
    await button(page, "Show partial").click();
    await expect(page.getByTestId("partial")).toBeVisible();
    const original = await a.get("interviews");
    let finals = 0,
      checks = 0;
    await page.route("**/interviews/*/voice", async (route) => {
      const payload = route.request().postDataJSON();
      if (payload.action === "final") {
        finals++;
        if (drop === "unsent") return route.abort();
        await route.fetch();
        return drop === "truncated"
          ? route.fulfill({
              status: 200,
              contentType: "application/json",
              body: "{",
            })
          : route.abort();
      }
      if (payload.action === "recover") {
        expect(Object.keys(payload).sort()).toEqual([
          "action",
          "capture_id",
          "expected_interview_revision",
        ]);
        checks++;
        if (drop === "unsent" && checks === 1) {
          await route.fetch();
          return route.abort();
        }
      }
      await route.continue();
    });
    await button(page, "I’m done").click();
    const check = button(page, "Check saved voice answer");
    await expect(check).toBeVisible();
    await expect(button(page, "I’m done")).toHaveCount(0);
    await expect(button(page, "Finish")).toHaveCount(0);
    expect(await page.evaluate(() => navigator.onLine)).toBe(true);
    if (drop === "committed") await inspect(page, "uncertain");
    await check.focus();
    await page.keyboard.press("Enter");
    if (drop === "unsent") {
      await expect(
        page.getByRole("alert").filter({ hasText: "OFFLINE" }),
      ).toBeVisible();
      await check.click();
      const draft = page.getByLabel("Your answer");
      await expect(draft).toBeFocused();
      await expect(draft).toHaveValue("I want a committed relationship.");
      expect((await a.get("interviews")).capture_id).toBeNull();
      expect(await turns()).toBe(0);
      await expect(
        a.post(`interviews/${original.id}/voice`, {
          action: "final",
          capture_id: original.capture_id,
          sample: "commitment",
        }),
      ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
      await draft.fill("I want a committed relationship.");
      await button(page, "Send answer").click();
      await expect(page.getByText(/Saved answer/)).toBeVisible();
    } else {
      await expect(page.getByText(/Your voice answer was saved/)).toBeVisible();
      await expect(page.getByTestId("partial")).toHaveCount(0);
      await expect(page.getByText(/Saved answer/)).toContainText(
        "I want a committed relationship.",
      );
    }
    expect(finals).toBe(1);
    expect(checks).toBe(drop === "unsent" ? 2 : 1);
    expect(await turns()).toBe(1);
  });
}

test("M12 two misses and a muted caption preserve one editable draft", async ({
  page,
}) => {
  const question = await page.locator("main h1").innerText();
  for (let i = 0; i < 2; i++) {
    await page.getByLabel("Voice sample").selectOption("silence");
    await button(page, "Play answer").click();
    if (i === 0) {
      await expect(button(page, "Try again")).toBeVisible();
      await expect(button(page, "Type instead")).toHaveAccessibleDescription(
        /I missed that/,
      );
      await inspect(page, "first-miss");
      await button(page, "Try again").click();
    }
  }
  const draft = page.getByLabel("Your answer");
  await expect(draft).toBeFocused();
  await expect(draft).toHaveAccessibleDescription(/I missed that again/);
  await expect(page.locator("main h1")).toHaveText(question);
  await button(page, "Talk").click();
  await page.getByLabel("Voice sample").selectOption("plans");
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toContainText("I can meet");
  await button(page, "Mute").click();
  await expect(page.getByText("Muted · Simulated")).toBeVisible();
  await expect(page.getByText(/Unsent caption · “I can meet”/)).toBeVisible();
  await inspect(page, "muted");
  await button(page, "Type instead").click();
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue("I can meet");
  expect(await turns()).toBe(0);
  await draft.fill("I can meet on weeknights.");
  await button(page, "Send answer").click();
  await expect(page.getByText(/Saved answer/)).toBeVisible();
  expect(await turns()).toBe(1);
});

test("M12 backgrounding an unfinished clip cancels playback and leaves its caption unsent", async ({
  page,
}) => {
  await page.evaluate(() => {
    // Retain the ended callback to simulate a late media event after stop.
    HTMLMediaElement.prototype.play = async function () {
      const ended = this.onended;
      document.addEventListener("late", () =>
        ended?.call(this, new Event("ended")),
      );
    };
  });
  await button(page, "Play answer").click();
  await expect(page.getByTestId("partial")).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("late"));
  });
  await expect(button(page, "Resume")).toBeVisible();
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("late"));
  });
  await button(page, "Resume").click();
  await expect(page.getByLabel("Your answer")).toHaveValue("I want a");
  expect(await turns()).toBe(0);
});
