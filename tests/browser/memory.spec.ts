import { mkdir } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";
import axe from "axe-core";
import { seedPool } from "../../packages/db/pairing";
import { advance, apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

test.use({ timezoneId: "Asia/Tokyo" });

let web: Awaited<ReturnType<typeof startWeb>>;
const owner = apiFor("A");
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const row = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });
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

test("M17 a temporary requirement stops matching at DC midnight and an expired correction cannot be confirmed", async ({
  page,
}) => {
  await page.goto(`${url}/me`);
  await page.getByRole("link", { name: "What Shero remembers" }).click();
  await expect(
    page.getByRole("heading", { name: "What Shero remembers" }),
  ).toBeFocused();
  const travel = row(page, "Travel limit");
  await expect(travel).toContainText("Your words");
  await expect(travel).toContainText("Only you");
  await expect(button(travel, "Preview exact wording")).toHaveCount(0);
  await travel.getByLabel("Make this a requirement").check();
  await button(travel, "Travel limit end dates").press("Enter");
  const day = travel.getByLabel("Matching end date", { exact: true });
  await day.fill("2027-02-07");
  await expect(button(travel, "Save matching")).toBeDisabled();
  await button(travel, "7 days").press("Enter");
  await expect(day).toHaveValue("2027-02-14");
  await expect(travel).toContainText("Search pauses");
  const before = await owner.get("me/profile");
  await travel
    .locator(".memory-dates")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: ".local/inspection/m17-travel-preview.png" });
  await button(travel, "Save matching").click();
  await expect(travel.locator(".fact-meta h2")).toBeFocused();
  await expect(travel).toContainText("Matching through Feb 14, 2027");
  const saved = (await owner.get("me/profile")).review.facts.find(
    (f) => f.field === "travel_limit",
  );
  expect(saved).toMatchObject({
    matching_until: "2027-02-15T05:00:00.000Z",
    source_expires_at: before.review.facts.find(
      (f) => f.field === "travel_limit",
    )?.source_expires_at,
    share_allowed: false,
    strength: "requirement",
  });
  await advance(6 * 86400 + 14 * 3600 - 1);
  await page.reload();
  await expect(button(travel, "Stop using for matching")).toBeVisible();
  await expect(travel).toContainText("On · ");
  await button(travel, "Correct").click();
  await page
    .getByLabel("What should I change?")
    .fill("I can travel 20 minutes.");
  await button(page, "Preview changes").click();
  await expect(button(page, "Confirm selected changes")).toBeVisible();
  const main = page.getByRole("main");
  const inset = await main.evaluate((el) => getComputedStyle(el).paddingTop);
  await advance(1);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    page.getByRole("link", { name: "Refresh review" }),
  ).toBeVisible();
  await expect(button(page, "Confirm selected changes")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Your review has changed" }),
  ).toBeFocused();
  // Changing the main inset on focus can move the link during a WebKit press.
  await expect(main).toHaveCSS("padding-top", inset);
  const refreshed = page.waitForResponse(
    (response) =>
      response.url() === `${url}/review` &&
      response.request().isNavigationRequest(),
  );
  await page.getByRole("link", { name: "Refresh review" }).click();
  expect((await refreshed).ok()).toBe(true);
  await expect(travel).toContainText("Matching ended");
  await expect(travel.getByLabel("Make this a requirement")).toBeChecked();
  await expect(travel.getByLabel("Use for matching")).not.toBeChecked();
  await travel.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: ".local/inspection/m17-matching-ended.png" });
  await travel.getByLabel("Use for matching").check();
  await button(travel, "Save matching").click();
  await expect(travel.getByText("Matching ended")).toHaveCount(0);
  await expect(button(travel, "Stop using for matching")).toBeVisible();
});

test("M17 matching and portrait dates stay independent across save, reload and expiry", async ({
  page,
}) => {
  await page.goto(`${url}/review`);
  const running = row(page, "Running");
  const dates = button(running, "Running end dates");
  await dates.click();
  const matching = running.getByLabel("Matching end date", { exact: true });
  const sharing = running.getByLabel("Sharing end date", { exact: true });
  await matching.fill("2027-03-15");
  await sharing.fill("2027-02-08");
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      expect(
        await running.evaluate(async (el, size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            [...el.querySelectorAll("button,input[type=date]")]
              .filter((control) => !control.closest("dialog:not([open])"))
              .every((control) => control.getBoundingClientRect().height >= 44)
          );
        }, size),
      ).toBe(true);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addScriptTag({ content: axe.source });
  expect(
    await running.evaluate(async (el) =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(el)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await button(running, "Save sharing date").click();
  await expect(running).toContainText("Sharing through Feb 8, 2027");
  await expect(running).not.toContainText("Matching through Mar 15, 2027");
  await expect(matching).toHaveValue("2027-03-15");
  await button(running, "Save matching").click();
  await expect(running).toContainText("Matching through Mar 15, 2027");
  await page.reload();
  await dates.click();
  await expect(matching).toHaveValue("2027-03-15");
  await expect(sharing).toHaveValue("2027-02-08");
  await matching.fill("2027-03-16");
  await button(running, "Save matching").click();
  await expect(running).toContainText("Matching through Mar 16, 2027");
  const f = (await owner.get("me/profile")).review.facts.find(
    (f) => f.field === "running_day",
  );
  expect(f).toMatchObject({
    sharing_until: "2027-02-09T05:00:00.000Z",
    matching_until: "2027-03-17T04:00:00.000Z",
  });
  await advance(14 * 3600);
  await page.reload();
  await expect(running).toContainText("Sharing ended");
  await expect(running).toContainText("Suggested wording · Not shared");
  await expect(button(running, "Preview exact wording")).toBeEnabled();
  await expect(button(running, "Stop using for matching")).toBeVisible();
  await expect(running).toContainText("On · ");
  await button(page, "View portrait").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).not.toContainText(/weekend runs/i);
});
