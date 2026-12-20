import { expect, test } from "@playwright/test";
import { pool } from "../../packages/db/core";
import { apiFor, reset } from "../helpers";
import { startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.beforeEach(async () => reset());
test.afterAll(() => stop(web));

test("P0-03 staff confirmation can be cancelled, expires and requires a new approval", async ({
  page,
}) => {
  await page.goto(`${url}/join`);
  await page.getByText("Try another local account").click();
  await page.getByLabel("Fictional session").selectOption("reviewer");
  const open = page.getByRole("button", { name: "Open session" });
  const dialog = page.getByRole("dialog", { name: "Staff sign-in" });
  const confirm = dialog.getByRole("button", { name: "Confirm staff access" });
  await open.click();
  await expect(dialog).toContainText("reviewer");
  expect((await page.request.get(`${url}/api/v1/reviews`)).status()).toBe(401);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(open).toBeFocused();
  expect((await pool.query("SELECT FROM session_challenges")).rowCount).toBe(0);
  await open.click();
  await expect(confirm).toBeVisible();
  await pool.query(
    "UPDATE session_challenges SET expires_at=clock_timestamp()",
  );
  await confirm.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "sign-in expired" }),
  ).toBeFocused();
  expect((await page.request.get(`${url}/api/v1/reviews`)).status()).toBe(401);
  await open.click();
  await confirm.click();
  await expect(
    page.getByRole("heading", { name: "Review queue" }),
  ).toBeVisible();
  expect((await page.request.get(`${url}/api/v1/reviews`)).status()).toBe(200);
  expect((await page.request.get(`${url}/api/v1/me/profile`)).status()).toBe(
    403,
  );
});

test("P0-03 a revoked member on the join page sees no private controls and must actively sign in again", async ({
  page,
}) => {
  await page.goto(`${url}/join`);
  const signIn = page.getByRole("button", { name: "Start as member A" });
  await signIn.click();
  const redeem = page.getByRole("button", { name: "Redeem invitation" });
  await expect(redeem).toBeVisible();
  const a = apiFor("A");
  expect(
    (await pool.query("DELETE FROM sessions WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(1);
  await redeem.click();
  await expect(
    page.getByText("Your session ended. Sign in again to continue."),
  ).toBeVisible();
  await expect(signIn).toBeVisible();
  await expect(redeem).toHaveCount(0);
  expect((await page.request.get(`${url}/api/v1/me/setup`)).status()).toBe(401);
  expect((await a.get("me/setup")).invited).toBe(false);
  await signIn.click();
  await expect(redeem).toBeVisible();
});
