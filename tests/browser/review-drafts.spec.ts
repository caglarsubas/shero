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
  await expect(matching).toContainText("Off · Preference");
  await expect(matching).toContainText("Unsaved");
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
