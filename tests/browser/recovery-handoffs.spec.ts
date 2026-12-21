import { mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { login, startWeb, stop, url } from "../services";
import { member, reset } from "../helpers";
import { pool } from "../../packages/db/core";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async () => {
  await reset();
  await member("A", false);
});
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).press("Enter");

test("FG-01 lost-contact handoff stays anonymous and review cannot open a member session", async ({
  page,
  browser,
}) => {
  await page.goto(`${url}/join`);
  await press(page, "Recover account");
  await press(page, "Request recovery link");
  await press(page, "Request human review");
  await expect(page.getByRole("dialog")).toContainText("Review requested");
  const staff = await browser.newPage({
    viewport: { width: 320, height: 800 },
  });
  try {
    await login(staff.request, "support");
    await staff.goto(`${url}/home`);
    const queue = staff.getByRole("region", {
      name: "Account recovery requests",
    });
    await expect(queue).toBeVisible();
    await expect(queue).not.toContainText(
      /Member A|example.invalid|01\d\d\b.*phone/,
    );
    await queue.scrollIntoViewIfNeeded();
    await expect(queue.getByRole("button")).toHaveCount(1);
    expect(
      await staff.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await staff.screenshot({ path: ".local/inspection/m23-human-review.png" });
    await press(staff, "Mark reviewed");
    await expect(queue).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Start as member A" }),
    ).toBeVisible();
    expect(
      (
        await pool.query(
          "SELECT FROM recovery_reviews WHERE reviewed_at IS NOT NULL",
        )
      ).rowCount,
    ).toBe(1);
  } finally {
    await staff.close();
  }
});

test("FG-01 sign-in report retries the original receipt after a lost response and the safety responder sees no contact", async ({
  page,
  browser,
}) => {
  await login(page.request, "A");
  await page.goto(`${url}/me#access`);
  await press(page, "Report unfamiliar activity");
  await page.route(
    "**/safety/reports",
    async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      await route.abort();
    },
    { times: 1 },
  );
  await press(page, "Report sign-in");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "couldn’t confirm the report",
  );
  await press(page, "Try report again");
  await expect(page.getByRole("dialog")).toContainText("Report saved");
  expect(
    (
      await pool.query(
        "SELECT FROM safety_reports WHERE category='unfamiliar_sign_in'",
      )
    ).rowCount,
  ).toBe(1);
  const staff = await browser.newPage();
  try {
    await login(staff.request, "safety");
    await staff.goto(`${url}/home`);
    await press(staff, "Open case");
    const detail = staff.getByRole("dialog", { name: "Unfamiliar sign-in" });
    await expect(detail).toContainText("No messages submitted");
    await expect(detail).not.toContainText(
      /example.invalid|Member A|Signed in ·|•••/,
    );
    await staff.screenshot({
      path: ".local/inspection/m23-private-report.png",
    });
  } finally {
    await staff.close();
  }
});
