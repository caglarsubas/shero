import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import axe from "axe-core";
import { seedPool } from "../../packages/db/pairing";
import { pool } from "../../packages/db/core";
import { advance, reset, apiFor } from "../helpers";
import { login, url, startWeb, stop } from "../services";

test.use({ timezoneId: "Asia/Tokyo" });
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.beforeEach(async () => {
  await reset();
  await seedPool();
});
test.afterAll(() => stop(web));

test("P0-04 a reviewer can separate staffing from reciprocal supply, including an empty pool", async ({
  page,
}) => {
  await login(page.request, "reviewer");
  await pool.query("UPDATE review_batches SET capacity=1");
  await pool.query(
    "UPDATE readiness SET waiting_since=waiting_since-interval '15 days' WHERE member_id=$1",
    [apiFor("G").owner],
  );
  await page.goto(`${url}/home`);
  const panel = page.getByRole("region", { name: "DC pool" });
  for (const [label, value] of [
    ["Eligible", "6/7"],
    ["Explainable", "6/7"],
    ["This batch", "2/7"],
  ]) {
    await expect(
      panel.getByText(label, { exact: true }).locator(".."),
    ).toContainText(value);
  }
  await expect(panel).toContainText("1 of 7 with no options");
  await panel.locator("summary").press("Enter");
  await expect(panel).toContainText("Waiting at least 14 days · 1 of 7");
  await expect(panel).toContainText("86%");
  await expect(panel).toContainText("14%");
  await expect(panel).toContainText("Median options · 1");
  await expect(panel).toContainText("2 would have no options");
  await expect(panel).not.toContainText(/ROUTE-X|30 minutes|weeknights/);
  for (const width of [320, 390, 749, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const scale of ["200%", "100%"])
      expect(
        await panel.evaluate(async (_, s) => {
          document.documentElement.style.fontSize = s;
          await document.fonts.ready;
          return document.documentElement.scrollWidth <= innerWidth;
        }, scale),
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
  await panel.screenshot({ path: ".local/inspection/m18-supply.png" });
  await advance(7 * 86400);
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(panel).toContainText("No ready members.");
  await expect(panel.getByText("Unavailable", { exact: true })).toHaveCount(3);
  await expect(panel).not.toContainText(/NaN|0\/0|recruitment targets/);
});
test("P0-04 an optional last DC date survives reload and stops search at the last usable time", async ({
  page,
}) => {
  await login(page.request, "A");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${url}/preferences`);
  const end = page.getByLabel("Last available date (optional)");
  const preview = page.getByRole("button", { name: "Review preferences" });
  await end.fill("2027-02-07");
  await preview.click();
  await expect(end).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await end.fill("2027-02-08");
  await preview.click();
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("Through 2027-02-08 in DC");
  await expect(modal).toContainText("Fits your availability · Monday");
  await expect(modal).toContainText("Outside your availability · Tuesday");
  await page.screenshot({ path: ".local/inspection/m18-time-preview.png" });
  await modal
    .getByRole("button", { name: "Confirm and allow matching" })
    .click();
  await expect(page.getByText("Private preferences saved")).toBeVisible();
  await page.reload();
  await expect(end).toHaveValue("2027-02-08");
  for (const width of [320, 390, 749]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await end.evaluate(
        (e) =>
          e.getBoundingClientRect().right <= innerWidth &&
          e.getBoundingClientRect().height >= 44 &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await advance(10 * 3600);
  await page.goto(`${url}/home`);
  await expect(
    page.getByText("None of your chosen times fit your availability."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /My intent is current/ }),
  ).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(
    /DC pool|eligible pairs|longest wait/i,
  );
});
