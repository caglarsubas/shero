import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { richAnswers } from "../rich-fixture";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));

for (const list of ["single", "indexed"]) {
  test(`S04 ${list} approval and withdrawal keep the result, detail and portrait together`, async ({
    page,
  }) => {
    await reset();
    const { review } = await finishReport(
      list === "indexed" ? richAnswers : ["I run on Saturdays."],
    );
    const running = review.review.facts.find((f) => f.field === "running_day");
    if (!running) throw new Error("Missing running fixture");
    const path = `${url}/review#fact-${running.fact_id}`;
    await login(page.request, "A");
    await page.goto(path);
    const fact = page.getByRole("region", { name: "Running", exact: true });
    await expect(fact).toBeFocused();
    if (list === "indexed")
      await expect(page.getByLabel("All details")).toBeVisible();
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const result = page.locator(".review-result");
    const action = button("View portrait");
    const focus = fact.locator(".fact-meta h2");
    async function check(message: string, stage: string) {
      await expect(focus).toBeFocused();
      await expect(focus).toBeInViewport({ ratio: 1 });
      await expect(action).toBeInViewport({ ratio: 1 });
      await expect(result).toBeInViewport({ ratio: 1 });
      await expect(result).toHaveText(message);
      await expect(
        page.getByRole("status").filter({ hasText: message }),
      ).toHaveCount(1);
      await expect(page).toHaveURL(path);
      if (list === "indexed") {
        await expect(page.getByLabel("All details")).not.toBeInViewport();
      } else {
        await expect(
          page.getByRole("heading", { name: "What I heard" }),
        ).toBeInViewport({ ratio: 1 });
      }
      await page.screenshot({
        path: `.local/inspection/s04-${list}-${stage}.png`,
      });
      await action.click();
      const portrait = page.getByTestId("portrait-content");
      await expect(portrait).toBeVisible();
      if (stage === "saved")
        await expect(portrait).toContainText("I enjoy weekend runs");
      else await expect(portrait).not.toContainText("weekend runs");
      await button("Back to my choices").click();
      await expect(action).toBeFocused();
    }
    if (list === "indexed") {
      await button("Running end dates").click();
      await fact
        .getByLabel("Sharing end date", { exact: true })
        .fill("2027-06-15");
    }
    await button("Preview exact wording").first().click();
    await expect(page.getByRole("dialog")).toContainText(
      "If you approve, sharing ends May 9, 2027 at 11:00 AM DC.",
    );
    await button("Allow this wording").press("Enter");
    await check("Wording approved. Matching is still off.", "saved");
    await expect(
      fact.locator(".review-use").filter({ hasText: "In my portrait" }),
    ).toContainText("Sharing ends May 9, 2027 at 11:00 AM DC");
    await button("Stop sharing").press("Enter");
    await check("Sharing stopped. Matching is still off.", "withdrawn");
    await expect(fact).not.toContainText("Sharing ends");
  });
}
