import { mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { connect } from "../connect";
import { apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(async () => stop(web));
test.beforeEach(async () => reset());

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const reports = (page: Page) =>
  page.getByRole("region", { name: "Your reports" });
async function safetyCenter(page: Page) {
  await login(page.request, "A");
  await page.goto(`${url}/help/safety`);
}

test("M10 a reporter can check a private receipt from an incident stop through the final appeal", async ({
  page,
}) => {
  const owner = apiFor("A");
  const peer = apiFor("B");
  const staff = apiFor("safety");
  await apiFor("support").post("operations", {
    action: "stop",
    expected_revision: 0,
  });
  await safetyCenter(page);
  const concern = page.getByRole("combobox", { name: "Concern" });
  expect((await concern.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await concern.selectOption("scam");
  await button(page, "Save safety report").press("Enter");
  await expect(page.getByText(/Safety report saved locally/)).toBeVisible();
  const [{ id }] = (await staff.get("safety/cases")).cases;
  const short = id.slice(0, 8);
  const followup = `operations/appeals/${id}` as const;
  const task = `operations/cases/${id}` as const;
  expect(await owner.get("operations/appeals")).toEqual({
    reports: [{ id, state: "open", revision: 0 }],
  });
  expect(await peer.get("operations/appeals")).toEqual({ reports: [] });
  await expect(
    peer.post(followup, { expected_revision: 0 }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    owner.post(followup, { expected_revision: 0 }),
  ).rejects.toMatchObject({ code: "STALE" });
  const receipt = page.getByRole("heading", {
    name: /Safety report saved locally/,
  });
  await expect(receipt).toBeFocused();
  await expect(receipt).toContainText(short);
  const region = reports(page);
  await expect(region).toContainText("Awaiting response");
  await page.screenshot({ path: ".local/inspection/m10-safety-receipt.png" });
  await page.reload();
  await page.getByRole("link", { name: "Check my reports" }).press("Enter");
  await expect(
    region.getByRole("heading", { name: "Your reports" }),
  ).toBeFocused();
  await expect(region).toContainText(short);
  await expect(button(page, "Appeal decision")).toHaveCount(0);
  await staff.post(task, {
    action: "urgent",
    reason: "danger",
    expected_revision: 0,
  });
  await staff.post(task, { action: "acknowledge", expected_revision: 1 });
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(region).toContainText("Acknowledged");
  await expect(region).not.toContainText(
    /danger|scam|urgent|responder|deadline/i,
  );
  expect(await owner.get("operations/appeals")).toEqual({
    reports: [{ id, state: "acknowledged", revision: 2 }],
  });
  await staff.post(task, { action: "resolve", expected_revision: 2 });
  await expect(button(page, "Appeal decision")).toBeVisible({ timeout: 9000 });
  await button(page, "Appeal decision").press("Enter");
  const status = region.getByRole("heading", { name: /Appeal pending/ });
  await expect(status).toBeFocused();
  await expect(status).toHaveCSS("outline-style", "solid");
  await expect(button(page, "Appeal decision")).toHaveCount(0);
  await expect(
    peer.post(followup, { expected_revision: 4 }),
  ).rejects.toMatchObject({ status: 404 });
  await staff.post(task, { action: "uphold", expected_revision: 4 });
  await expect(region).toContainText("Decision upheld", { timeout: 9000 });
  await expect(button(page, "Appeal decision")).toHaveCount(0);
  await expect(
    owner.post(followup, { expected_revision: 5 }),
  ).rejects.toMatchObject({ code: "STALE" });
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const scale of [2, 1]) {
      expect(
        await page.evaluate(async (scale) => {
          const root = document.documentElement;
          root.style.removeProperty("font-size");
          if (scale === 2)
            root.style.fontSize = `${parseFloat(getComputedStyle(root).fontSize) * 2}px`;
          await document.fonts.ready;
          return root.scrollWidth - innerWidth;
        }, scale),
      ).toBe(0);
    }
  }
});

test("M10 reporting and blocking a closed conversation updates both controls without leaking evidence", async ({
  page,
}) => {
  const { a, d, id } = await connect();
  await a.post(`connections/${id}/close`, {});
  await safetyCenter(page);
  await button(page, "Report").click();
  const dialog = page.getByRole("dialog");
  const concern = dialog.getByLabel("Concern");
  expect((await concern.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await concern.selectOption("harassment");
  await dialog.getByRole("checkbox", { name: /Block now/ }).check();
  await dialog.getByRole("button", { name: "Save safety report" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(button(page, "Unblock D")).toBeVisible();
  const region = reports(page);
  await expect(region).toContainText("Awaiting response");
  await expect(region).not.toContainText(/harassment|Member D/i);
  expect(await d.get("operations/appeals")).toEqual({ reports: [] });
  const [{ id: reportId }] = (await apiFor("safety").get("safety/cases")).cases;
  expect(await a.get("operations/appeals")).toEqual({
    reports: [{ id: reportId, state: "open", revision: 0 }],
  });
  await button(page, "Unblock D").press("Enter");
  await dialog.getByRole("button", { name: "Unblock D" }).press("Enter");
  const blocked = page.getByRole("heading", { name: "Blocked accounts" });
  await expect(blocked).toBeFocused();
  await expect(button(page, "Unblock D")).toHaveCount(0);
  expect((await a.get("me/connections")).connections[0].closed).toBe(true);
  await page.getByLabel("Fictional member letter").fill("D");
  await button(page, "Block account").press("Enter");
  await expect(blocked).toBeFocused();
  await expect(button(page, "Unblock D")).toBeVisible();
  await expect(region).toContainText(reportId.slice(0, 8));
  await page.screenshot({
    path: ".local/inspection/m10-safety-block.png",
    fullPage: true,
  });
});

test("M10 an unavailable status hides the prior decision and keeps safety reporting accessible", async ({
  page,
}) => {
  const a = apiFor("A");
  const { id } = await a.post("safety/reports", { category: "scam" });
  const task = `operations/cases/${id}` as const;
  await apiFor("safety").post(task, {
    action: "acknowledge",
    expected_revision: 0,
  });
  await apiFor("safety").post(task, {
    action: "resolve",
    expected_revision: 1,
  });
  await safetyCenter(page);
  await expect(button(page, "Appeal decision")).toBeVisible();
  const path = "**/api/v1/operations/appeals";
  await page.route(path, (route) => route.abort());
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  const region = reports(page);
  await expect(
    region.getByText(/can’t confirm the latest status/),
  ).toBeVisible();
  await expect(button(page, "Appeal decision")).toHaveCount(0);
  await expect(region).not.toContainText(id.slice(0, 8));
  await page.getByRole("combobox", { name: "Concern" }).selectOption("other");
  await button(page, "Save safety report").click();
  await expect(page.getByText(/Safety report saved locally/)).toBeVisible();
  expect((await a.get("operations/appeals")).reports).toHaveLength(2);
  await page.unroute(path);
  await region.getByRole("button", { name: "Try again" }).click();
  await expect(region).toContainText("Awaiting response");
  const appeal = button(page, "Appeal decision");
  await expect(appeal).toHaveAccessibleDescription(new RegExp(id.slice(0, 8)));
  await region.screenshot({ path: ".local/inspection/m10-safety-status.png" });
});
