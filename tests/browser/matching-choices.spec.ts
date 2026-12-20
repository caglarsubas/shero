import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";
import { member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async () => reset());

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const choose = (p: Page) => button(p, "Choose matching details").press("Enter");
const preview = (p: Page) => button(p, "Preview matching changes");
const heading = (p: Page, name: string) =>
  p.getByRole("heading", { name, exact: true });

async function open(page: Page, goal = "I want a committed relationship.") {
  const a = await member("A", true);
  const { id } = await a.post("interviews", {});
  const turn = await a.post(`interviews/${id}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: `${goal} I can travel 30 minutes. I can meet on weeknights. I run on Saturdays. Keep ROUTE-X private.`,
  });
  await a.post(`interviews/${id}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: true,
  });
  await login(page.request, "A");
  await page.goto(`${url}/review#essentials`);
  await expect(heading(page, "Your essentials")).toBeFocused();
  return a;
}

async function inspect(page: Page, name: string) {
  const panel = page.locator("#essentials");
  await expect(panel).not.toContainText(/ROUTE-X|Saturday/);
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const scale of [2, 1]) {
      expect(
        await panel.evaluate(async (el, scale) => {
          const root = document.documentElement;
          root.style.removeProperty("font-size");
          if (scale !== 1)
            root.style.fontSize = `${parseFloat(getComputedStyle(root).fontSize) * scale}px`;
          await document.fonts.ready;
          return [
            root.scrollWidth - innerWidth,
            ...[...el.querySelectorAll("label,button,a")]
              .filter((node) => node.getBoundingClientRect().height < 44)
              .map((node) => node.tagName),
          ];
        }, scale),
      ).toEqual([0]);
    }
  }
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run("#essentials")
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await panel.screenshot({
    path: `.local/inspection/m10-matching-${name}.png`,
  });
}

test("M10 a member can confirm selected details, revise and undo matching without sharing", async ({
  page,
}) => {
  const a = await open(page);
  const before = await a.get("me/profile");
  await choose(page);
  const panel = page.locator("#essentials");
  await expect(heading(page, "What can Shero use?")).toBeFocused();
  await expect(panel.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(preview(page)).toBeDisabled();
  await page.keyboard.press("Tab");
  const intent = panel.getByRole("checkbox", { name: /Relationship goal/ });
  await expect(intent).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await inspect(page, "choose");
  await preview(page).press("Enter");
  await expect(heading(page, "Check matching changes")).toBeFocused();
  await expect(panel).not.toContainText("30 minutes");
  expect(await a.get("me/profile")).toEqual(before);
  await inspect(page, "preview");
  await button(page, "Revise choices").press("Enter");
  await expect(panel.getByRole("checkbox", { checked: true })).toHaveCount(2);
  await button(page, "Cancel").press("Enter");
  await expect(heading(page, "Your essentials")).toBeFocused();
  expect(await a.get("me/profile")).toEqual(before);
  await choose(page);
  await expect(panel.getByRole("checkbox", { checked: true })).toHaveCount(0);
  for (const choice of await panel.getByRole("checkbox").all())
    await choice.check();
  await preview(page).click();
  await button(page, "Save matching choices").press("Enter");
  await expect(heading(page, "Your essentials")).toBeFocused();
  await expect(panel).toContainText("3 of 3 approved");
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "queued",
  );
  await page.reload();
  await button(page, "Review essentials").click();
  await expect(panel).toContainText("3 of 3 approved");
  expect((await a.get("me/profile/audience")).matching).toHaveLength(3);
  expect((await a.get("me/home")).search).toBe("setup");
  await choose(page);
  await intent.uncheck();
  await preview(page).click();
  await expect(panel).toContainText("can close a pending introduction");
  await button(page, "Save matching choices").click();
  await expect(panel).toContainText("2 of 3 approved");
  expect(
    (await a.get("me/profile/audience")).matching.map((m) => m.value).sort(),
  ).toEqual(["30 minutes", "Weeknights"]);
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
  expect(await a.countRuns()).toBe(1);
});

test("M10 a concurrent correction invalidates the entire permission preview", async ({
  page,
}) => {
  const a = await open(page);
  await choose(page);
  await page
    .locator("#essentials")
    .getByRole("checkbox", { name: /Travel limit/ })
    .check();
  await preview(page).click();
  const { profile_revision } = await a.get("me/profile");
  const edit = await a.post("me/edits/preview", {
    expected_profile_revision: profile_revision,
    text: "I can travel 20 minutes.",
  });
  await a.post(`me/edits/${edit.edit_id}/confirm`, {
    expected_profile_revision: profile_revision,
    fact_ids: [edit.changes[0].fact_id],
  });
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(heading(page, "Your review has changed")).toBeFocused();
  await expect(button(page, "Save matching choices")).toHaveCount(0);
  expect((await a.get("me/profile")).review.matching).toEqual([]);
});

test("M10 a restricted goal cannot be granted through the shortcut", async ({
  page,
}) => {
  await open(page, "I no longer want a committed relationship.");
  await expect(page.locator("#essentials")).toContainText("Private only");
  await expect(button(page, "Choose matching details")).toHaveCount(0);
});
