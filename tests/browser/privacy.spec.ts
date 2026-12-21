import { readFile } from "node:fs/promises";
import { seedPool } from "../../packages/db/pairing";
import { dispatchExport } from "../../packages/db/privacy-export";
import { pool } from "../../packages/db/core";
import type { Visibility } from "../../packages/contracts/privacy-visibility";
import { mkdir } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";
import axe from "axe-core";
import { advance, apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async () => {
  await reset();
  await seedPool();
});
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const press = async (page: Page, label: string) =>
  button(dialog(page), label).press("Enter");

async function inspect(page: Page, name: string) {
  const panel = dialog(page);
  await expect(panel).toBeVisible();
  expect(await panel.innerHTML()).not.toMatch(
    /[\da-f]{64}|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}/i,
  );
  for (const width of [1280, 749, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      const measured = await panel.evaluate(async (el, scale) => {
        const root = document.documentElement;
        root.style.fontSize = scale;
        await document.fonts.ready;
        return {
          page: root.scrollWidth > innerWidth,
          dialog: el.scrollWidth > el.clientWidth,
          small: [...el.querySelectorAll("button,select")].flatMap(
            (control) => {
              const { width, height } = control.getBoundingClientRect();
              return width < 44 || height < 44
                ? [{ width, height, name: control.textContent }]
                : [];
            },
          ),
        };
      }, size);
      expect(measured, `${name} ${width}px and ${size}`).toEqual({
        page: false,
        dialog: false,
        small: [],
      });
    }
  }
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await page.screenshot({ path: `.local/inspection/m24-${name}.png` });
}
const member = apiFor("A");
const visible = async () =>
  (await member.get("me/privacy/visibility")) as unknown as Visibility;
async function open(page: Page) {
  await login(page.request, "A");
  await page.goto(`${url}/me`);
  await button(page, "Privacy controls").press("Enter");
  await expect(dialog(page)).toContainText("Standard");
}
async function ask() {
  const staff = apiFor("reviewer");
  const pair = (await staff.get("reviews")).pool?.options.find(
    (x) => x.members.join("") === "AD",
  );
  if (!pair) throw Error("MISSING_PAIR");
  await staff.post("reviews", {
    members: pair.members,
    expected_revisions: pair.expected_revisions,
  });
}
test("FG-03 cancel, approve exactly one audience and withdraw before releasing the card", async ({
  page,
}) => {
  await ask();
  await open(page);
  await inspect(page, "privacy");
  await press(page, "Change visibility");
  await inspect(page, "visibility");
  await press(page, "Cancel");
  expect((await visible()).version).toBe(0);
  await press(page, "Change visibility");
  await press(page, "Turn on incognito");
  await expect(dialog(page)).toContainText("On hold");
  await press(page, "Preview audience");
  await expect(dialog(page)).toContainText("I enjoy weekend runs");
  await expect(dialog(page)).not.toContainText(
    /Member D|Saturday|travel limit/i,
  );
  await inspect(page, "preview");
  await press(page, "Cancel");
  expect((await visible()).pending[0].approved).toBe(false);
  await press(page, "Preview audience");
  await press(page, "Approve this audience");
  await expect(dialog(page)).toContainText("One audience approved");
  expect((await visible()).pending[0].approved).toBe(true);
  await press(page, "Review approval");
  await press(page, "Withdraw approval");
  await expect(dialog(page)).toContainText("Approval withdrawn");
  await press(page, "Disclosure history");
  await expect(dialog(page)).toContainText("Review team");
  await expect(dialog(page)).not.toContainText(
    /Member D|One member · Introduction/,
  );
  await inspect(page, "receipts");
});
test("FG-03 stale preview disappears on suspend or policy change and cannot restore a permission", async ({
  page,
}) => {
  await ask();
  await open(page);
  await press(page, "Change visibility");
  await press(page, "Turn on incognito");
  await press(page, "Preview audience");
  await page.context().setOffline(true);
  await expect(dialog(page)).not.toContainText("I enjoy weekend runs");
  await member.post("me/privacy/visibility", { incognito: false, version: 1 });
  await page.context().setOffline(false);
  await expect(dialog(page).getByRole("alert")).toContainText(
    "preview has changed",
  );
  await expect(button(dialog(page), "Approve this audience")).toHaveCount(0);
  await press(page, "Check latest status");
  await expect(dialog(page)).toContainText("Standard");
  expect((await visible()).version).toBe(2);
});
test("FG-03 request survives a dropped reply, anonymous support resolves and only the owner sees the result", async ({
  page,
  browser,
}) => {
  await open(page);
  await press(page, "Privacy requests");
  const selection = dialog(page).getByLabel("What do you need?");
  await selection.selectOption("profile");
  await page.route("**/me/privacy/requests", async (route) => {
    if (route.request().method() === "GET") return route.continue();
    const response = await route.fetch();
    expect(response.ok()).toBeTruthy();
    await route.abort();
  });
  await press(page, "Send request");
  await expect(dialog(page).getByRole("alert")).toContainText(
    "couldn’t confirm",
  );
  await expect(dialog(page)).toContainText("already open");
  await page.unroute("**/me/privacy/requests");
  await expect(dialog(page)).toContainText("Response due");
  expect((await pool.query("SELECT FROM privacy_requests")).rowCount).toBe(1);
  const staff = await browser.newPage({
    viewport: { width: 320, height: 760 },
  });
  try {
    await login(staff.request, "support");
    await staff.goto(`${url}/home`);
    const queue = staff.getByRole("region", { name: "Privacy requests" });
    await queue.getByRole("button", { name: "Start review" }).click();
    await expect(queue).toContainText("Under review");
    await expect(queue).not.toContainText(
      /Member A|example.invalid|weekend runs/,
    );
    await queue.scrollIntoViewIfNeeded();
    await staff.screenshot({ path: ".local/inspection/m24-support.png" });
    await queue.getByRole("button", { name: "Send private response" }).click();
    await expect(queue).toContainText("Private response recorded");
    await page.reload();
    await button(page, "Privacy controls").click();
    await press(page, "Privacy requests");
    await expect(dialog(page)).toContainText("Response ready");
    await inspect(page, "resolved");
    await dialog(page).getByRole("link", { name: "Review my details" }).click();
    await expect(page).toHaveURL(`${url}/review`);
  } finally {
    await staff.close();
  }
});
test("FG-03 export waits for a worker and downloads one owner-only file after a second identity check", async ({
  page,
}) => {
  await open(page);
  await press(page, "Download my data");
  await press(page, "Verify as B");
  await press(page, "Request my copy");
  await expect(dialog(page).getByRole("alert")).toContainText(
    "couldn’t verify",
  );
  await press(page, "Verify as A");
  await press(page, "Request my copy");
  await expect(dialog(page)).toContainText("Preparing your copy");
  await inspect(page, "queued");
  expect(await dispatchExport()).toBe(true);
  await press(page, "Check progress");
  await expect(button(dialog(page), "Download JSON")).toBeDisabled();
  await inspect(page, "ready");
  await press(page, "Verify as B");
  await press(page, "Download JSON");
  await expect(dialog(page).getByRole("alert")).toContainText(
    "couldn’t verify",
  );
  await press(page, "Verify as A");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    press(page, "Download JSON"),
  ]);
  expect(file.suggestedFilename()).toBe("shero-my-data.json");
  const content = await readFile(await file.path(), "utf8");
  const json = JSON.parse(content);
  expect(Object.keys(json).sort()).toEqual([
    "account",
    "generated_at",
    "matching",
    "permissions",
    "portrait",
  ]);
  expect(json.portrait).toContain("I enjoy weekend runs.");
  expect(content).not.toMatch(
    /token|case|example.invalid|member D|challenge|session|evidence/i,
  );
  await file.delete();
  await expect(dialog(page)).toContainText("Download link used");
  await expect(button(dialog(page), "Download JSON")).toHaveCount(0);
});
test("FG-03 an expired copy requires a new request without an automatic download", async ({
  page,
}) => {
  await open(page);
  await press(page, "Download my data");
  await press(page, "Verify as A");
  await press(page, "Request my copy");
  await expect(dialog(page)).toContainText("Preparing your copy");
  await advance(601);
  await press(page, "Check progress");
  await expect(dialog(page)).toContainText("Your copy expired");
  await expect(button(dialog(page), "Request my copy")).toBeDisabled();
});

test("FG-03 closing the panel before the download response prevents a late local save", async ({
  page,
}) => {
  await open(page);
  await press(page, "Download my data");
  await press(page, "Verify as A");
  await press(page, "Request my copy");
  await expect(dialog(page)).toContainText("Preparing your copy");
  await dispatchExport();
  await press(page, "Check progress");
  await expect(dialog(page)).toContainText("Your copy is ready");
  const saves: string[] = [];
  page.on("download", (file) => saves.push(file.suggestedFilename()));
  let proceed!: () => void;
  const gated = new Promise<void>((r) => {
    proceed = r;
  });
  let arrived!: () => void;
  const gotFile = new Promise<void>((r) => {
    arrived = r;
  });
  await page.route("**/me/privacy/export/download", async (route) => {
    const response = await route.fetch();
    arrived();
    await gated;
    await route.fulfill({ response });
  });
  await press(page, "Verify as A");
  await press(page, "Download JSON");
  await gotFile;
  await press(page, "Close");
  await expect(dialog(page)).toHaveCount(0);
  proceed();
  await button(page, "Privacy controls").click();
  await press(page, "Download my data");
  await expect(dialog(page)).toContainText("Download link used");
  expect(saves).toEqual([]);
});
