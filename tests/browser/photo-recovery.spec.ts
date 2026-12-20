import { test, expect, type Page } from "@playwright/test";
import { member, reset, apiFor } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(async () => stop(web));
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test.beforeEach(async ({ page }) => {
  await reset();
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  await a.post(`interviews/${interview.id}/finish`, {
    request_private_report: false,
    expected_interview_revision: interview.revision,
  });
  await login(page.request, "A");
  await page.goto(`${url}/setup/photos`);
  await button(page, "Add Park").click();
  await expect(page.getByLabel("Share Park")).toBeFocused();
});

test("M11 a failed check and an appeal stay separate from photo disclosure and withdrawal", async ({
  page,
}) => {
  const a = apiFor("A");
  const share = page.getByLabel("Share Park");
  await button(page, "Start simulated checks").click();
  const heading = page.locator("#check-results");
  await expect(heading).toBeFocused();
  await expect(page.getByText("Capture failed")).toBeVisible();
  await button(page, "Request an appeal").click();
  await expect(page.getByText("Appeal pending", { exact: true })).toBeVisible();
  await page.goto(`${url}/setup/photos#check-results`);
  await page.reload();
  await expect(heading).toBeFocused();
  await expect(page.getByText(/No review date is set/)).toBeVisible();
  await button(page, "Add Coast").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("ends your pending appeal");
  await page.keyboard.press("Escape");
  await expect(button(page, "Add Coast")).toBeFocused();
  expect((await a.get("me/photos")).verification).toBe("appeal_pending");
  await button(page, "Retry capture").click();
  await expect(heading).toHaveText("Your lead is still private");
  await expect(share).not.toBeChecked();
  expect((await a.get("me/profile/portrait")).photos).toEqual([]);
  await button(page, "Review lead sharing").click();
  await expect(share).toBeFocused();
  await page.keyboard.press("Space");
  await expect(heading).toHaveText("Photo setup complete");
  await expect(heading).toBeFocused();
  expect((await a.get("me/profile/portrait")).photos).toEqual(["park"]);
  await button(page, "Withdraw verification permission").click();
  await expect(dialog).toContainText("sharing choices stay in place");
  await dialog
    .getByRole("button", { name: "Withdraw verification permission" })
    .click();
  await expect(page.getByText("Incomplete", { exact: true })).toHaveCount(3);
  await expect(share).toBeChecked();
  expect((await a.get("me/home")).gate?.eligible).toBe(false);
});

test("M11 resetting a pending appeal requires confirmation and a fresh check at narrow widths", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await button(page, "Start simulated checks").click();
  await button(page, "Request an appeal").click();
  await expect(page.getByText("Appeal pending", { exact: true })).toBeVisible();
  await button(page, "Add Coast").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(
    await page.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll("dialog[open]"),
      ].every((el) => el.scrollWidth <= el.clientWidth),
    ),
  ).toBe(true);
  await button(page, "Add and reset photo check").click();
  await expect(page.getByLabel("Share Coast")).toBeFocused();
  await expect(page.getByLabel("Share Coast")).not.toBeChecked();
  await expect(button(page, "Start simulated checks")).toBeVisible();
  await expect(button(page, "Retry capture")).toHaveCount(0);
  expect((await apiFor("A").get("me/photos")).checks).toMatchObject({
    account: true,
    adult: true,
    photo: false,
    complete: false,
  });
});

test("M11 a stale retry cannot override withdrawal or reuse superseded photos", async ({
  page,
}) => {
  const a = apiFor("A");
  await button(page, "Start simulated checks").click();
  await expect(button(page, "Retry capture")).toBeVisible();
  const { revision } = await a.get("me/photos");
  const current = await a.post("me/verification", {
    action: "withdraw",
    expected_revision: revision,
  });
  await button(page, "Retry capture").click();
  await expect(page.getByText(/changed elsewhere/)).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await button(page, "Reload saved choices").click();
  await expect(page.locator("#check-results")).toBeFocused();
  await expect(button(page, "Start simulated checks")).toBeVisible();
  expect(await a.get("me/photos")).toEqual(current);
});

for (const failure of ["lost", "truncated"] as const)
  test(`M11 a ${failure} sharing response hides outdated controls and only reads the saved decision`, async ({
    page,
  }) => {
    let writes = 0;
    let reads = 0;
    await page.route("**/me/photos", async (route) => {
      if (route.request().method() === "GET") {
        reads++;
        return route.continue();
      }
      writes++;
      const saved = await route.fetch();
      expect(saved.status()).toBe(200);
      if (failure === "lost") return route.abort("failed");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"photos":[',
      });
    });
    const share = page.getByLabel("Share Park");
    await share.click();
    await expect(page.getByText(/It may have saved/)).toBeVisible();
    await expect(share).toHaveCount(0);
    await button(page, "Reload saved choices").click();
    await expect(share).toBeChecked();
    expect((await apiFor("A").get("me/profile/portrait")).photos).toEqual([
      "park",
    ]);
    expect(writes).toBe(1);
    expect(reads).toBe(1);
  });
