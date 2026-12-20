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

async function correctionTargets(page: Page) {
  const revise = page.getByRole("button", { name: "Revise", exact: true });
  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  await expect(revise).toBeVisible();
  // Before any resizing or tap can scroll the preview, leave space for
  // Safari's bottom controls on a single-change preview.
  for (const action of [revise, cancel]) {
    await expect(action).toBeInViewport({ ratio: 1 });
    const box = await action.boundingBox();
    if (!box) throw Error("Missing correction action");
    expect(box.y + box.height).toBeLessThanOrEqual(device.viewport.height - 80);
  }
  const samples = [];
  for (const [width, scale] of [
    [device.viewport.width, 1],
    [320, 1],
    [320, 2],
  ]) {
    await page.setViewportSize({ ...device.viewport, width });
    const font = await page.evaluate((factor) => {
      const root = document.documentElement;
      const base = Number.parseFloat(getComputedStyle(root).fontSize);
      root.style.fontSize = `${base * factor}px`;
      return Number.parseFloat(getComputedStyle(root).fontSize);
    }, scale);
    const a = await revise.boundingBox();
    const b = await cancel.boundingBox();
    if (!a || !b) throw Error("Both correction actions must be rendered");
    for (const box of [a, b]) {
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    const gap = Math.max(b.x - a.x - a.width, b.y - a.y - a.height);
    expect(gap).toBeGreaterThanOrEqual(12);
    samples.push({ width, font, revise: a, cancel: b, gap });
    await page.evaluate(() =>
      document.documentElement.style.removeProperty("font-size"),
    );
  }
  await page.setViewportSize(device.viewport);
  return samples;
}

async function signedOut(page: Page) {
  await expect(
    page.getByRole("button", { name: "Start as member A" }),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    /What I heard|Saturday|30 minutes|Safety report saved/,
  );
  expect((await page.request.get(profile)).status()).toBe(401);
}

async function returnToReview(page: Page) {
  // Same WebKit cookie jar and host, different server. Sharing the marked
  // database here makes any accidental reuse visible on the peer as well.
  const port = 33216;
  const other = await page.context().newPage();
  const server = await startWeb(port);
  try {
    await other.goto(`http://127.0.0.1:${port}/join`);
    await expect(
      other.getByRole("button", { name: "Start as member A" }),
      "The second port must start signed out",
    ).toBeVisible();
    await other.getByText("Try another local account").tap();
    await other.getByLabel("Fictional session").selectOption("B");
    await other.getByRole("button", { name: "Open session" }).tap();
    const memberB = other.getByRole("button", {
      name: "Member B",
      exact: true,
    });
    await expect(memberB).toBeVisible();

    const poll = page.waitForResponse(`${url}/api/v1/me/report/status`, {
      timeout: 15000,
    });
    await page.bringToFront();
    const response = await poll;
    expect(response.status()).toBe(200);
    // Returning to Review must not fetch private prose into this tab.
    expect(await response.json()).toMatchObject({
      state: "ready",
      content: null,
    });
    await expect(page).toHaveURL(review);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Member A", exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId("report-state")).toHaveAttribute(
      "data-state",
      "ready",
    );
    await other.reload();
    await expect(memberB).toBeVisible();
    await page.bringToFront();
  } finally {
    await other.close();
    await stop(server);
  }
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
  await returnToReview(page);
  pass("return");

  const before = await member.get("me/profile");
  const draft = page.getByLabel("What should I change?");
  const correction = "I can travel 30 minutes.";
  await button("Change a detail").tap();
  await draft.fill(correction);
  await button("Preview changes").tap();
  const targets = await correctionTargets(page);
  await button("Revise").tap();
  await expect(draft).toHaveValue(correction);
  expect(await member.get("me/profile")).toEqual(before);
  await button("Preview changes").tap();
  await expect(button("Revise")).toBeVisible();
  await button("Cancel").tap();
  await expect(button("Change a detail")).toBeVisible();
  expect(await member.get("me/profile")).toEqual(before);
  await button("Change a detail").tap();
  await expect(draft).toHaveValue("");
  await draft.fill(correction);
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
  return targets;
}

await reset();
const web = await startWeb();
const worker = startWorker();
let browser: Awaited<ReturnType<typeof webkit.launch>> | undefined;
try {
  browser = await webkit.launch();
  const context = await browser.newContext(device);
  context.setDefaultTimeout(10_000);
  const correction_targets_css_px = await journey(await context.newPage());
  const receipt = {
    completed_at: new Date().toISOString(),
    build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
    synthetic: true,
    browser: "Playwright WebKit",
    version: browser.version(),
    device_profile: "iPhone 15 Pro",
    steps,
    correction_targets_css_px,
    checks: [
      "Admission, consent, text focus and draft persistence on viewport rotation",
      "Saved fact and opted-in private reflection ready",
      "Two ports in one WebKit context retained A and B through review polling and both reloads",
      "Revise preserves the draft and Cancel clears it. Both leave the profile unchanged. Separate touch targets at normal and doubled root font sizes",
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
