import { mkdir } from "node:fs/promises";
import { expect, type Page, type Locator, test } from "@playwright/test";
import { connect, offered } from "../connect";
import { dispatchContact } from "../../packages/db/contact";
import { apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";
import { dispatchProposal } from "../../packages/db/proposals";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(async () => stop(web));
test.beforeEach(async () => reset());

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });

async function open(page: Page, actor: string, path = "/home") {
  await login(page.request, actor);
  await page.goto(url + path);
}
async function confirm(page: Page, label: string) {
  await button(page, label).click();
  await button(page.getByRole("dialog"), label).click();
}
async function inspect(page: Page, name: string) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `.local/inspection/${name}.png`,
    fullPage: true,
  });
}

test.describe("Narrow screen", () => {
  // Set the initial size before the browser opens. Firefox may stall resizing a blank tab.
  test.use({ viewport: { width: 320, height: 760 } });
  test("M5-01 MK-12 a coverage loss closes pending offers and only an explicit restart restores service", async ({
    page,
  }) => {
    const { a, d } = await offered();
    await open(page, "support");
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([
      320, 760,
    ]);
    await expect(heading(page, "Service running")).toBeVisible();
    const coverage = page.getByText("Manage responder coverage", {
      exact: true,
    });
    await coverage.click();
    const backup = page.getByLabel("Backup responder available");
    await backup.uncheck();
    await button(page, "Save coverage").click();
    await expect(heading(page, "Service paused")).toBeVisible();
    await expect(button(page, "Restore service")).toHaveCount(0);
    await inspect(page, "coverage-stop-320");
    await coverage.click();
    await backup.check();
    await button(page, "Save coverage").click();
    await expect(button(page, "Restore service")).toBeVisible();
    await expect(heading(page, "Service paused")).toBeVisible();
    await confirm(page, "Restore service");
    await expect(heading(page, "Service running")).toBeVisible();
    await dispatchProposal();
    for (const viewer of [a, d])
      expect((await viewer.get("me/introductions")).proposal).toMatchObject({
        state: "closed",
        card: null,
      });
    await confirm(page, "Stop new offers");
    await expect(page.getByText(/Incident stop active/)).toBeVisible();
    await confirm(page, "Pause admissions and outreach");
    await expect(page.getByText(/Shutdown rehearsal\./)).toBeVisible();
    await confirm(page, "Restore service");
    await expect(heading(page, "Service running")).toBeVisible();
  });
});

test("MK-10 safety escalates an assigned case, hears a private appeal and lifts the incident stop", async ({
  page: member,
  browser,
}) => {
  await open(member, "A", "/help/safety");
  await member.getByRole("combobox", { name: "Concern" }).selectOption("scam");
  await button(member, "Save safety report").click();
  await expect(member.getByText(/Safety report saved locally/)).toBeVisible();
  const safety = await browser.newPage({
    viewport: { width: 360, height: 810 },
  });
  try {
    await open(safety, "safety");
    await button(safety, "Open case").click();
    const dialog = safety.getByRole("dialog");
    await dialog.getByText("Escalate a serious incident").click();
    await dialog
      .getByRole("combobox", { name: "Reason" })
      .selectOption("danger");
    await button(dialog, "Mark urgent").click();
    await expect(dialog).toContainText("Immediate danger");
    await expect(dialog).toContainText("Respond by");
    await inspect(safety, "urgent-case-360");
    await button(dialog, "Acknowledge").click();
    await button(dialog, "Resolve case").click();
    await expect(dialog).toContainText("Resolved");
    await button(dialog, "Back to cases").click();
    await expect(heading(safety, "Service paused")).toBeVisible();
    await member.reload();
    await button(member, "Appeal decision").click();
    await expect(member.getByText(/Appeal pending/)).toBeVisible();
    await safety.reload();
    await expect(safety.getByText(/Appeal pending/)).toBeVisible();
    await expect(button(safety, "Restore service")).toHaveCount(0);
    await button(safety, "Open case").click();
    await button(dialog, "Reverse decision").click();
    await expect(dialog).toContainText("Decision reversed");
    await button(dialog, "Back to cases").click();
    await confirm(safety, "Restore service");
    await expect(heading(safety, "Service running")).toBeVisible();
    await member.reload();
    await expect(member.getByText(/Decision reversed/)).toBeVisible();
    await expect(member.getByText(/Immediate danger/)).toHaveCount(0);
  } finally {
    await safety.close();
  }
});

test("P0-03 an open case clears on reassignment and only the backup can respond", async ({
  page,
}) => {
  const reporter = apiFor("A");
  const { id } = await reporter.post("safety/reports", {
    category: "impersonation",
  });
  await open(page, "safety");
  await button(page, "Open case").click();
  const dialog = page.getByRole("dialog", { name: "Impersonation" });
  await expect(dialog).toBeVisible();
  await apiFor("support").post("operations", {
    action: "coverage",
    primary: false,
    backup: true,
    expected_revision: 0,
  });
  await expect(dialog).toHaveCount(0, { timeout: 9000 });
  await expect(page.getByText(/You’re off duty/)).toBeVisible();
  await expect(button(page, "Open case")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("Impersonation");
  await open(page, "backup");
  await expect(page.locator("main")).toContainText(
    "Primary absent · Backup available",
  );
  await button(page, "Open case").press("Enter");
  await button(dialog, "Acknowledge").press("Enter");
  await expect(
    dialog.getByRole("heading", { name: "Case status" }),
  ).toBeFocused();
  await expect(dialog).toContainText("Acknowledged");
  await expect(button(dialog, "Resolve case")).toBeVisible();
  expect((await reporter.get("operations/appeals")).reports).toEqual([
    { id, state: "acknowledged", revision: 2 },
  ]);
});

test("P0-03 coverage loss makes an open chat and plan read-only until restart", async ({
  page,
}) => {
  const { id, a } = await connect();
  await a.post(`connections/${id}/messages`, { text: "An earlier message" });
  await dispatchContact();
  await open(page, "A", "/connection");
  const draft = page.getByLabel("Message", { exact: true });
  await draft.fill("Keep my draft");
  const send = button(page, "Send");
  const times = button(page, "Choose times and places");
  await expect(send).toBeEnabled();
  await expect(times).toBeEnabled();
  const support = apiFor("support");
  await support.post("operations", {
    action: "coverage",
    primary: false,
    backup: true,
    expected_revision: 0,
  });
  await expect(send).toBeDisabled({ timeout: 9000 });
  await expect(times).toBeDisabled();
  await expect(
    page.getByText(/Messages and plan changes are paused/),
  ).toBeVisible();
  await expect(page.locator(".thread-log")).toContainText("An earlier message");
  await expect(draft).toHaveValue("Keep my draft");
  await expect(
    page.getByRole("link", { name: "Private check-in", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Safety Center", exact: true }).first(),
  ).toBeVisible();
  await inspect(page, "m19-paused-connection");
  await support.post("operations", {
    action: "coverage",
    primary: true,
    backup: true,
    expected_revision: 1,
  });
  await expect(send).toBeDisabled();
  await support.post("operations", { action: "resume", expected_revision: 2 });
  await expect(send).toBeEnabled({ timeout: 9000 });
  await expect(times).toBeEnabled();
  await expect(draft).toHaveValue("Keep my draft");
  await expect(
    page.getByText(/Messages and plan changes are paused/),
  ).toHaveCount(0);
  expect((await a.get(`connections/${id}/messages`)).messages).toHaveLength(1);
});

test("M5 support rehearses the budget cap and inspects aggregate outcomes without a member session", async ({
  page,
}) => {
  await open(page, "support");
  await expect(heading(page, "Service metrics")).toBeVisible();
  await expect(heading(page, "28-day member reach")).toBeVisible();
  await expect(page.getByText(/Actual spend \$0.00/)).toBeVisible();
  await page.getByText("Record a simulated cost", { exact: true }).click();
  await page.getByLabel("Test cents").fill("18000");
  await button(page, "Record test cost").click();
  await expect(
    page.getByText(/New admissions and simulated provider calls have stopped/),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText("$0.00 left", { exact: true })).toBeVisible();
  await inspect(page, "support-costs");
  await open(page, "A", "/join");
  await button(page, "Redeem invitation").click();
  await expect(
    page.getByRole("alert").filter({ hasText: "BUDGET_LIMIT" }),
  ).toBeVisible();
});
