import { mkdir } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));

async function start(page: Page) {
  await reset();
  const { a } = await finishReport(["I run on Saturdays."]);
  await login(page.request, "A");
  await page.goto(`${url}/review`);
  const running = page.getByRole("region", { name: "Running", exact: true });
  const matching = running.locator(".review-use").filter({
    has: page.getByText("Matching", { exact: true }),
  });
  const portrait = running.locator(".review-use").filter({
    has: page.getByText("In my portrait", { exact: true }),
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dates = button("Running end dates");
  const match = running.getByLabel("Matching end date", { exact: true });
  const share = running.getByLabel("Sharing end date", { exact: true });
  const use = running.getByLabel("Use for matching");
  const firm = running.getByLabel("Make this a requirement");
  const state = async () => (await a.get("me/profile")).review.facts[0];
  await expect(running).toBeVisible();
  return { matching, portrait, button, dates, match, share, use, firm, state };
}

test("S04 portrait-only approval keeps the unsaved matching choice, strength and end date", async ({
  page,
}) => {
  const { matching, portrait, button, use, firm, dates, match, share, state } =
    await start(page);
  await expect(matching).toContainText("Shero won’t use this to find someone.");
  await expect(matching.locator(".solid")).toHaveCount(0);
  await expect(portrait.locator(".solid")).toHaveText("Preview exact wording");
  await button("Matching options").click();
  await firm.check();
  await expect(matching).toContainText("Search pauses");
  await use.check();
  await expect(matching).toContainText("Currently off · Preference");
  await expect(matching).toContainText("Unsaved");
  await expect(matching).toContainText("Save to make this a requirement.");
  await expect(portrait.locator(".solid")).toHaveCount(0);
  await expect(
    matching.getByRole("button", { name: "Confirm for matching" }),
  ).toBeEnabled();
  await matching.evaluate((node) => node.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: ".local/inspection/s04-matching-draft.png" });
  await dates.click();
  await match.fill("2027-02-13");
  await share.fill("2027-02-11");
  await button("Preview exact wording").click();
  await expect(page.getByRole("dialog")).toContainText("Matching stays off");
  await button("Allow this wording").click();
  await expect(button("Stop sharing")).toBeVisible();
  expect(await state()).toMatchObject({
    strength: "preference",
    use_for_matching: false,
    matching_until: null,
    share_allowed: true,
    sharing_until: "2027-02-12T05:00:00.000Z",
  });
  await expect(use).toBeChecked();
  await expect(firm).toBeChecked();
  await expect(match).toHaveValue("2027-02-13");
  await expect(matching).toContainText("Unsaved");
  await button("Preview matching").click();
  await expect(page.getByRole("dialog")).toContainText(
    "You both enjoy weekend runs.",
  );
  await button("Confirm for matching").click();
  await expect(button("Stop using for matching")).toBeVisible();
  expect(await state()).toMatchObject({
    strength: "requirement",
    use_for_matching: true,
    matching_until: "2027-02-14T05:00:00.000Z",
    share_allowed: true,
    sharing_until: "2027-02-12T05:00:00.000Z",
  });
});

test("S04 matching keeps a proposed sharing date and subsequent edits require separate saves", async ({
  page,
}) => {
  const { matching, portrait, button, use, dates, match, share, state } =
    await start(page);
  await use.check();
  await dates.click();
  await match.fill("2027-02-13");
  await share.fill("2027-02-12");
  await button("Confirm for matching").click();
  await expect(button("Stop using for matching")).toBeVisible();
  await expect(share).toHaveValue("2027-02-12");
  await expect(portrait).toContainText("Unsaved");
  expect(await state()).toMatchObject({
    matching_until: "2027-02-14T05:00:00.000Z",
    share_allowed: false,
    sharing_until: null,
  });
  await button("Preview exact wording").click();
  await expect(page.getByRole("dialog")).toContainText("Feb 12, 2027");
  await button("Allow this wording").click();
  await expect(button("Stop sharing")).toBeVisible();
  await dates.click();
  await match.fill("2027-02-15");
  await share.fill("2027-02-14");
  await matching.getByRole("button", { name: "Save matching" }).click();
  await expect(matching).toContainText("Matching through Feb 15, 2027");
  await expect(portrait).toContainText("Sharing through Feb 12, 2027");
  await expect(share).toHaveValue("2027-02-14");
  expect((await state()).sharing_until).toBe("2027-02-13T05:00:00.000Z");
  await match.fill("2027-02-07");
  await expect(button("Save matching")).toBeDisabled();
  await portrait.getByRole("button", { name: "Save sharing date" }).click();
  await expect(portrait).toContainText("Sharing through Feb 14, 2027");
  await expect(match).toHaveValue("2027-02-07");
  await expect(button("Save matching")).toBeDisabled();
  expect((await state()).matching_until).toBe("2027-02-16T05:00:00.000Z");
  await match.fill("2027-02-11");
  await button("Stop sharing").click();
  await expect(button("Preview exact wording")).toBeVisible();
  await expect(match).toHaveValue("2027-02-11");
  expect(await state()).toMatchObject({
    matching_until: "2027-02-16T05:00:00.000Z",
    share_allowed: false,
  });
  await page.reload();
  await dates.click();
  await expect(match).toHaveValue("2027-02-15");
});

test("S04 a new matching edit retires the receipt and gives matching the only primary action", async ({
  page,
}) => {
  const { matching, portrait, button, use, state } = await start(page);
  await button("Preview exact wording").click();
  await button("Allow this wording").click();
  await button("Stop sharing").click();
  const receipt = "Sharing stopped. Matching is still off.";
  await expect(
    page.getByRole("status").filter({ hasText: receipt }),
  ).toBeVisible();
  const saved = await state();
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") writes.push(request.url());
  });
  await use.check();
  await expect(page.locator("main")).not.toContainText(receipt);
  await expect(matching).toContainText("Currently off · Preference");
  await expect(matching).toContainText("Unsaved");
  await expect(matching).toContainText("Save to use this as a preference.");
  await expect(matching.locator(".solid")).toHaveText("Save matching");
  await expect(portrait.locator(".solid")).toHaveCount(0);
  const preview = button("Preview exact wording");
  await expect(preview).toBeEnabled();
  await preview.click();
  await expect(page.getByRole("dialog")).toContainText("Matching stays off.");
  await button("Cancel").click();
  await expect(preview).toBeFocused();
  await expect(use).toBeChecked();
  await use.uncheck();
  await expect(matching).not.toContainText("Unsaved");
  await expect(matching.locator(".solid")).toHaveCount(0);
  await expect(portrait.locator(".solid")).toHaveText("Preview exact wording");
  await expect(page.locator("main")).not.toContainText(receipt);
  expect(await state()).toEqual(saved);
  expect(writes).toEqual([]);
});

test("S04 saving Running keeps Travel’s unsaved matching choice, requirement and date across detail changes", async ({
  page,
}) => {
  await reset();
  const { a, review } = await finishReport([
    "I run on Saturdays.",
    "I can travel 30 minutes.",
  ]);
  const original = review.review.facts.find((f) => f.field === "travel_limit");
  expect(original).toMatchObject({
    use_for_matching: false,
    strength: "preference",
    matching_until: null,
    share_allowed: false,
  });
  const current = async () =>
    (await a.get("me/profile")).review.facts.find(
      (f) => f.field === "travel_limit",
    );
  await login(page.request, "A");
  await page.goto(`${url}/review`);
  const travel = page.getByRole("region", {
    name: "Travel limit",
    exact: true,
  });
  const use = travel.getByLabel("Use for matching");
  const firm = travel.getByLabel("Make this a requirement");
  const date = travel.getByLabel("Matching end date", { exact: true });
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST")
      writes.push(new URL(request.url()).pathname);
  });
  await use.check();
  await firm.check();
  await travel.getByRole("button", { name: "Travel limit end dates" }).click();
  await date.fill("2027-02-13");
  await page.getByRole("link", { name: /See source for Running/ }).click();
  const running = page.getByRole("region", { name: "Running", exact: true });
  await expect(running).toBeFocused();
  await running.getByRole("button", { name: "Preview exact wording" }).click();
  await page.getByRole("button", { name: "Allow this wording" }).click();
  await expect(
    running.getByRole("button", { name: "Stop sharing" }),
  ).toBeVisible();
  expect(await current()).toEqual(original);
  expect(writes).toEqual(["/api/v1/me/profile/confirm"]);
  await page.getByRole("link", { name: /See source for Travel limit/ }).click();
  await expect(travel).toBeFocused();
  await expect(use).toBeChecked();
  await expect(firm).toBeChecked();
  await expect(date).toHaveValue("2027-02-13");
  await expect(travel).toContainText("Unsaved");
  await page.screenshot({ path: ".local/inspection/s04-travel-draft.png" });
  await travel.getByRole("button", { name: "Confirm for matching" }).click();
  await expect(
    travel.getByRole("button", { name: "Stop using for matching" }),
  ).toBeVisible();
  expect(await current()).toMatchObject({
    use_for_matching: true,
    strength: "requirement",
    matching_until: "2027-02-14T05:00:00.000Z",
    share_allowed: false,
  });
  expect(writes).toEqual([
    "/api/v1/me/profile/confirm",
    "/api/v1/me/profile/confirm",
  ]);
  expect(await a.get("me/profile/portrait")).toEqual({
    photos: [],
    wording: ["I enjoy weekend runs"],
  });
});

test("S04 a foreground check hides obsolete drafts after another tab changes the profile", async ({
  page,
  context,
}) => {
  const { use, dates, match, button, state } = await start(page);
  await use.check();
  await dates.click();
  await match.fill("2027-02-13");
  const other = await context.newPage();
  await other.goto(`${url}/review`);
  await other.getByRole("button", { name: "Preview exact wording" }).click();
  await other.getByRole("button", { name: "Allow this wording" }).click();
  await expect(
    other.getByRole("button", { name: "Stop sharing" }),
  ).toBeVisible();
  await other.close();
  await page.bringToFront();
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  const refresh = page.getByRole("link", { name: "Refresh review" });
  await expect(refresh).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Unsaved");
  await expect(match).toHaveCount(0);
  await expect(button("Confirm for matching")).toHaveCount(0);
  await refresh.click();
  await expect(button("Stop sharing")).toBeVisible();
  await expect(use).not.toBeChecked();
  await expect(page.locator("main")).not.toContainText("Unsaved");
  expect(await state()).toMatchObject({
    use_for_matching: false,
    matching_until: null,
    share_allowed: true,
  });
});
