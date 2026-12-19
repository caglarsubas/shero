// Automated companion to the guided Apple Simulator checkpoints in ios.ts.
// This uses Playwright WebKit, a marked test database and synthetic data only.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { devices, expect, webkit, type Page } from "@playwright/test";
import { config } from "../packages/db/config";
import { pool } from "../packages/db/core";
import { apiFor, reset } from "./helpers";
import { input, startWeb, startWorker, stop, url } from "./services";

if (!config.test || config.slot !== "uatwk")
  throw Error("ISOLATED_WEBKIT_UAT_DB_REQUIRED");

const member = apiFor("A");
const support = apiFor("support");
const device = devices["iPhone 15 Pro"];
const steps: string[] = [];
const pass = (name: string) => {
  steps.push(name);
  console.log("PASS", name);
};
const profile = `${url}/api/v1/me/profile`;
const review = `${url}/review`;

async function signedOut(page: Page) {
  await expect(
    page.getByRole("button", { name: "Start as member A" }),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    /What I heard|Saturday|30 minutes|Safety report saved/,
  );
  expect((await page.request.get(profile)).status()).toBe(401);
}

async function journey(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  const heading = (name: string) =>
    page.getByRole("heading", { name, exact: true });
  await page.goto(`${url}/join`);
  await button("Start as member A").tap();
  await button("Redeem invitation").tap();
  for (const label of [
    "I control this local account",
    "Washington, DC",
    "18 or older",
    "I agree to service processing",
  ]) {
    const field = page.getByLabel(label);
    await field.tap();
    await expect(field).toBeChecked();
  }
  await button("Start typing").tap();
  const answer = page.getByLabel("Your answer");
  await answer.tap();
  await expect(answer).toBeFocused();
  expect((await member.get("me/setup")).can_interview).toBe(true);
  expect((await member.get("me/home")).interview?.status).toBe("active");
  await answer.fill(input);
  // Resize with an unsent draft. This tests reflow, not the iOS keyboard.
  for (const viewport of [
    { width: device.viewport.height, height: device.viewport.width },
    device.viewport,
  ]) {
    await page.setViewportSize(viewport);
    await expect(answer).toHaveValue(input);
    await answer.scrollIntoViewIfNeeded();
    await expect(answer).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  pass("interview");

  await button("Send answer").tap();
  await expect(page.getByText(/Saved answer/)).toBeVisible();
  const consent = page.getByLabel("Prepare a private reflection");
  await consent.tap();
  await expect(consent).toBeChecked();
  await button("Finish").tap();
  await expect(heading("Saturday")).toBeVisible();
  await expect(heading("20 minutes")).toBeVisible();
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "ready",
    { timeout: 15_000 },
  );
  expect((await member.get("me/report"))?.state).toBe("ready");
  expect(
    (await member.get("me/profile")).review.facts.some(
      (f) => f.value === "Saturday",
    ),
  ).toBe(true);
  pass("review");

  await button("Change a detail").tap();
  await page
    .getByLabel("What should I change?")
    .fill("I can travel 30 minutes.");
  await button("Preview changes").tap();
  await button("Confirm selected changes").tap();
  await expect(heading("30 minutes")).toBeVisible();
  await page.reload();
  await expect(heading("30 minutes")).toBeVisible();
  await expect(heading("20 minutes")).toHaveCount(0);
  const travel = (await member.get("me/profile")).review.facts.filter(
    (f) => f.field === "travel_limit",
  );
  expect(travel.map((f) => f.value)).toEqual(["30 minutes"]);
  pass("corrected");

  await support.post("operations", { action: "stop", expected_revision: 0 });
  await link("Home").tap();
  await expect(
    page.getByText(/Introductions and outgoing messages are paused/),
  ).toBeVisible();
  expect((await member.get("me/home")).service_open).toBe(false);
  await link("Help").tap();
  await link("Safety Center").tap();
  await page.getByRole("combobox", { name: "Concern" }).selectOption("scam");
  await button("Save safety report").tap();
  await expect(page.getByText(/Safety report saved locally/)).toBeVisible();
  const reports = () =>
    pool
      .query(
        "SELECT 1 FROM safety_reports WHERE reporter_id=$1 AND category='scam'",
        [member.owner],
      )
      .then((result) => result.rowCount);
  expect(await reports()).toBe(1);
  pass("incident");

  // Make the authenticated review the history entry immediately before
  // settings. A Back traversal must reach that exact URL as a visitor.
  await page.goto(review);
  await expect(heading("30 minutes")).toBeVisible();
  expect((await page.request.get(profile)).status()).toBe(200);
  await link("About me").tap();
  await button("Delete account").tap();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete account", exact: true })
    .tap();
  await expect(page.getByText(/Account deleted/)).toBeVisible();
  await signedOut(page);
  await page.goBack();
  await expect(page).toHaveURL(review);
  await signedOut(page);
  const fresh = await page.context().newPage();
  await fresh.goto(review);
  await signedOut(fresh);
  expect((await member.get("me/setup")).deleted).toBe(true);
  await expect
    .poll(() => support.get("operations/deletions"), { timeout: 12_000 })
    .toMatchObject({
      pending: 0,
      reconciled: 1,
      recent: [{ confirmed: 5, total: 5 }],
    });
  expect(await reports()).toBe(1);
  pass("deletion");
}

await reset();
const web = await startWeb();
const worker = startWorker();
let browser: Awaited<ReturnType<typeof webkit.launch>> | undefined;
try {
  browser = await webkit.launch();
  const context = await browser.newContext(device);
  context.setDefaultTimeout(10_000);
  await journey(await context.newPage());
  const receipt = {
    completed_at: new Date().toISOString(),
    build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
    synthetic: true,
    browser: "Playwright WebKit",
    version: browser.version(),
    device_profile: "iPhone 15 Pro",
    steps,
    checks: [
      "Admission, consent, text focus and draft persistence on viewport rotation",
      "Saved fact and opted-in private reflection ready",
      "Corrected travel limit persisted once across reload",
      "Service pause notice and category-only safety report saved",
      "Deleted profile inaccessible on Back and a new tab sharing cookies",
      "One reconciled deletion, five simulated acknowledgements and retained safety report",
    ],
    limits:
      "Automated WebKit emulation only. Apple Simulator, software keyboard, physical devices and human acceptance were not evaluated.",
  };
  await mkdir(".local", { recursive: true });
  await writeFile(
    ".local/uat-webkit.json",
    `${JSON.stringify(receipt, null, 2)}\n`,
  );
} finally {
  await browser?.close();
  await stop(worker);
  await stop(web);
  await pool.end();
}
