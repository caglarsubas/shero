import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { advance, reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";

// Rendering must use DC even when the browser is on another calendar day.
test.use({ timezoneId: "Asia/Tokyo" });
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));

const midnight = "2027-05-10T04:00:00.000Z";
const noon = "2027-05-09T16:00:00.000Z";
const wholeDay = {
  label: "through May 9, 2027",
  sentence: "runs through May 9, 2027",
};
const partialDay = {
  label: "ends May 9, 2027 at 12:00 PM DC",
  sentence: "ends May 9, 2027 at 12:00 PM DC",
};
for (const scenario of [
  {
    name: "midnight source alone",
    source: midnight,
    sharing: { ...wholeDay, date: "", until: null },
    matching: { ...wholeDay, date: "", until: null },
  },
  {
    name: "equal midnight source and grant",
    source: midnight,
    sharing: { ...wholeDay, date: "2027-05-09", until: midnight },
    matching: { ...wholeDay, date: "2027-05-09", until: midnight },
  },
  {
    name: "midday source before either grant",
    source: noon,
    sharing: { ...partialDay, date: "2027-05-09", until: midnight },
    matching: {
      ...partialDay,
      date: "2027-05-11",
      until: "2027-05-12T04:00:00.000Z",
    },
  },
  {
    name: "earlier member dates across daylight saving time",
    source: noon,
    sharing: {
      date: "2027-03-13",
      until: "2027-03-14T05:00:00.000Z",
      label: "through Mar 13, 2027",
      sentence: "runs through Mar 13, 2027",
    },
    matching: {
      date: "2027-03-14",
      until: "2027-03-15T04:00:00.000Z",
      label: "through Mar 14, 2027",
      sentence: "runs through Mar 14, 2027",
    },
  },
]) {
  test(`S04 both uses agree from draft to reload with ${scenario.name}`, async ({
    page,
  }) => {
    const { source, sharing, matching } = scenario;
    await reset();
    // The fixture starts at 15:00 UTC. The interview retains each answer for 90 days.
    await advance((source === midnight ? 13 : 1) * 3600);
    const { a, review } = await finishReport(["I run on Saturdays."]);
    expect(review.review.facts[0].source_expires_at).toBe(source);
    await login(page.request, "A");
    await page.goto(`${url}/review`);
    const row = page.getByRole("region", { name: "Running", exact: true });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const dates = button("Running end dates");
    const impact = row.locator(".memory-impact");
    const preview = page.getByRole("dialog");
    const saved = row.locator(".use-end");
    await dates.click();
    if (sharing.date) {
      await row
        .getByLabel("Sharing end date", { exact: true })
        .fill(sharing.date);
      await expect(row.locator(".draft-use")).toContainText(sharing.label);
    }
    await expect(impact).toContainText(`sharing ${sharing.sentence}.`);
    await button("Preview exact wording").click();
    await expect(preview).toContainText(
      `If you approve, sharing ${sharing.sentence}.`,
    );
    if (source === midnight && !sharing.date)
      await page.screenshot({
        path: ".local/inspection/s04-midnight-preview.png",
      });
    await button("Allow this wording").click();
    await expect(saved).toHaveText([`Sharing ${sharing.label}`]);
    await row.getByLabel("Use for matching").check();
    if ((await dates.getAttribute("aria-expanded")) !== "true")
      await dates.click();
    if (matching.date) {
      await row
        .getByLabel("Matching end date", { exact: true })
        .fill(matching.date);
      await expect(row.locator(".draft-use")).toContainText(matching.label);
    }
    await expect(impact).toContainText(`Matching ${matching.sentence}.`);
    await button("Preview matching").click();
    await expect(preview).toContainText(
      `If you confirm, matching ${matching.sentence}.`,
    );
    await button("Confirm for matching").click();
    const labels = [`Matching ${matching.label}`, `Sharing ${sharing.label}`];
    await expect(saved).toHaveText(labels);
    expect((await a.get("me/profile")).review.facts[0]).toMatchObject({
      source_expires_at: source,
      sharing_until: sharing.until,
      matching_until: matching.until,
      share_allowed: true,
      use_for_matching: true,
    });
    await page.reload();
    await expect(saved).toHaveText(labels);
    if (source === midnight && !sharing.date)
      await page.screenshot({
        path: ".local/inspection/s04-midnight-saved.png",
      });
  });
}
