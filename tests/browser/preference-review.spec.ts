import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";
import { seedPool } from "../../packages/db/pairing";
import { apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const a = apiFor("A");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const checkbox = (page: Page, name: string) =>
  page.getByRole("checkbox", { name, exact: true });
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await seedPool();
  await login(page.request, "A");
});

async function inspect(page: Page) {
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"])
      expect(
        await page.getByRole("dialog").evaluate(async (dialog, size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return (
            dialog.scrollWidth <= dialog.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth &&
            [...dialog.querySelectorAll("button")].every(
              (b) => b.offsetHeight >= 44 && b.offsetWidth >= 44,
            )
          );
        }, size),
      ).toBe(true);
  }
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
}

test("M11 previews competing travel and time choices privately and focuses each group for independent repair", async ({
  page,
}) => {
  const before = await a.get("me/candidates");
  const audience = await a.get("me/profile/audience");
  await page.goto(`${url}/preferences`);
  await page.locator('[name="home_zone"]').selectOption("east");
  await checkbox(page, "Central DC").uncheck();
  await checkbox(page, "West DC").check();
  for (const option of ["Monday", "Tuesday", "Thursday"]) {
    await checkbox(page, `${option} 6–8 pm`).uncheck();
  }
  await checkbox(page, "Saturday 6–8 pm").check();
  const review = button(page, "Review preferences");
  await review.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("Check your meeting choices");
  await expect(dialog).toContainText("Outside your travel limit · West DC");
  await expect(dialog).toContainText("Outside your availability · Saturday");
  await expect(dialog).not.toContainText(/ROUTE-X|weekend runs/i);
  await expect(button(page, "Confirm and allow matching")).toHaveCount(0);
  await inspect(page);
  await page.screenshot({
    path: ".local/inspection/m11-preference-conflicts.png",
  });
  await button(page, "Edit areas").press("Enter");
  await expect(checkbox(page, "Central DC")).toBeFocused();
  await page.keyboard.press("Space");
  await review.click();
  await expect(dialog).toContainText("Fits your travel limit · Central DC");
  await button(page, "Edit times").click();
  await expect(checkbox(page, "Monday 6–8 pm")).toBeFocused();
  await page.keyboard.press("Space");
  await review.click();
  await expect(dialog).toHaveAccessibleName("Use for matching?");
  await expect(dialog).toContainText("Fits your availability · Monday");
  await expect(dialog).toContainText("Outside your availability · Saturday");
  await expect(dialog).toContainText("Outside your travel limit · West DC");
  await page.keyboard.press("Escape");
  await expect(review).toBeFocused();
  expect(await a.get("me/candidates")).toEqual(before);
  await review.click();
  await button(page, "Confirm and allow matching").click();
  await expect(page.getByText("Private preferences saved")).toBeVisible();
  expect((await a.get("me/candidates")).settings).toMatchObject({
    zones: ["central", "west"],
    windows: ["mon_evening", "sat_evening"],
  });
  const after = await a.get("me/profile/audience");
  expect(after).toEqual({
    ...audience,
    profile_revision: before.profile_revision + 1,
  });
});

test("M11 missing permission leaves a check unknown and a withdrawal invalidates an open preview", async ({
  page,
}) => {
  const profile = await a.get("me/profile");
  await page.goto(`${url}/preferences`);
  await button(page, "Review preferences").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Fits your availability");
  for (const field of ["availability", "travel_limit"])
    await a.post("me/permissions/revoke", {
      purpose: "matching",
      fact_id: profile.review.facts.find((f) => f.field === field)?.fact_id,
    });
  const current = await a.get("me/candidates");
  await button(page, "Confirm and allow matching").click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("alert").filter({ hasText: "changed elsewhere" }),
  ).toBeVisible();
  expect(await a.get("me/candidates")).toEqual(current);
  await page.reload();
  await button(page, "Review preferences").click();
  await expect(dialog).toContainText("No travel limit approved");
  await expect(dialog).toContainText("No availability approved");
  await expect(dialog).not.toContainText(
    /Weeknights|30 minutes|outside your|fits your/i,
  );
  expect((await a.get("me/home")).search).toBe("setup");
});

test("M11 search stays off when saving a conflict and when later fixing it", async ({
  page,
}) => {
  await page.goto(`${url}/preferences`);
  await page.locator('[name="home_zone"]').selectOption("east");
  await checkbox(page, "Central DC").uncheck();
  await checkbox(page, "West DC").check();
  await button(page, "Review preferences").click();
  await button(page, "Allow matching and keep search off").click();
  await expect(page.getByText("Private preferences saved")).toBeVisible();
  expect(await a.get("me/home")).toMatchObject({
    search: "setup",
    gate: { conflicts: ["area"] },
  });
  await checkbox(page, "Central DC").check();
  await button(page, "Review preferences").click();
  await button(page, "Confirm and allow matching").click();
  await expect(page.getByText("Private preferences saved")).toBeVisible();
  expect(await a.get("me/home")).toMatchObject({
    search: "setup",
    gate: { eligible: true, conflicts: [] },
  });
});
