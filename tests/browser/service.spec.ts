import { mkdir } from "node:fs/promises";
import { expect, test, type Locator } from "@playwright/test";
import { pool } from "../../packages/db/core";
import { seedPool } from "../../packages/db/pairing";
import { reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

test("SH-10 support compares admission coverage and records acquisition and time separately", async ({
  page,
}) => {
  await reset();
  await seedPool();
  await pool.query("UPDATE review_batches SET capacity=3");
  const web = await startWeb();
  try {
    await mkdir(".local/inspection", { recursive: true });
    const capture = async (summary: Locator, width: number, name: string) => {
      const height = await summary.evaluate((element) =>
        Math.ceil(element.parentElement?.getBoundingClientRect().height ?? 0),
      );
      await page.setViewportSize({ width, height });
      await summary.evaluate((element) =>
        element.parentElement?.scrollIntoView(),
      );
      await page.screenshot({
        path: `.local/inspection/m6-${name}-${width}.png`,
      });
    };
    await page.setViewportSize({ width: 320, height: 800 });
    await login(page.request, "support");
    await page.goto(`${url}/home`);
    const weekly = page.getByText("Weekly service review", { exact: true });
    await weekly.click();
    await expect(
      page.getByText("6 / 7 · 85.7%", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("6 / 6 · 100%", { exact: true })).toBeVisible();
    await capture(weekly, 320, "weekly");
    await weekly.click();
    await page.getByText("First dates and feedback", { exact: true }).click();
    await expect(page.locator(".service-rate")).toHaveText("Unavailable");
    const costs = page.getByText("Service costs and staff time", {
      exact: true,
    });
    await costs.click();
    await page.getByLabel("Acquisition cents", { exact: true }).fill("2400");
    await page.getByLabel("Staff minutes", { exact: true }).fill("30");
    await page.getByRole("button", { name: "Add service entry" }).click();
    await expect(page.getByText("$3.00", { exact: true })).toBeVisible();
    await page.reload();
    await costs.click();
    await expect(page.getByText("$3.00", { exact: true })).toBeVisible();
    await expect(
      page.getByText("30 min", { exact: true }).first(),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await capture(costs, 390, "economics");
  } finally {
    await stop(web);
  }
});
