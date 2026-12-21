import { mkdir } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";
import axe from "axe-core";
import { advance, apiFor, reset } from "../helpers";
import { seedPool } from "../../packages/db/pairing";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async () => reset());

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
async function open(page: Page, actor: string) {
  await login(page.request, actor);
  await page.goto(`${url}/home`);
}

async function inspect(page: Page, name: string) {
  for (const width of [1280, 749, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      const clipped = await page.evaluate(async (size) => {
        document.documentElement.style.fontSize = size;
        await document.fonts.ready;
        const modal = document.querySelector("dialog[open]");
        const scope =
          modal ??
          document.querySelector(".admin-panel") ??
          document.querySelector(".note");
        return {
          page: document.documentElement.scrollWidth > innerWidth,
          dialog: !!modal && modal.scrollWidth > modal.clientWidth,
          small: [...(scope?.querySelectorAll("button,select") ?? [])].flatMap(
            (el) => {
              if (!el.getClientRects().length) return [];
              const { width, height } = el.getBoundingClientRect();
              return width < 44 || height < 44
                ? [
                    {
                      control: el.getAttribute("aria-label") ?? el.textContent,
                      width,
                      height,
                    },
                  ]
                : [];
            },
          ),
        };
      }, size);
      expect(clipped, `${name} at ${width}px and ${size} text`).toEqual({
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
  await page.screenshot({ path: `.local/inspection/m22-${name}.png` });
}

test("FG-18 support changes the staffed limit, checks recorded settings and rolls back", async ({
  page,
}) => {
  await open(page, "support");
  await expect(button(page, "Batch settings")).toBeVisible();
  await inspect(page, "administration");
  await button(page, "Batch settings").press("Enter");
  const limit = dialog(page).getByLabel("Pair limit");
  const save = button(dialog(page), "Save settings");
  await expect(save).toBeDisabled();
  await expect(limit).toHaveValue("5");
  await expect(limit.getByRole("option")).toHaveCount(5);
  await dialog(page).getByLabel("Opens in DC").selectOption("9");
  await dialog(page).getByLabel("Closes in DC").selectOption("9");
  await expect(save).toBeDisabled();
  await expect(dialog(page)).toContainText("Choose a closing time");
  await dialog(page).getByLabel("Closes in DC").selectOption("18");
  await limit.selectOption("3");
  await inspect(page, "batch");
  await expect(limit).toHaveValue("3");
  await save.press("Enter");
  await expect(dialog(page)).toHaveCount(0);
  await expect(
    page.getByText("Batch settings saved", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await button(page, "Change history").click();
  await expect(dialog(page)).toContainText("3 pairs");
  await expect(dialog(page)).toContainText("09:00–18:00 DC");
  await inspect(page, "history");
  await button(dialog(page), "Restore version 0").click();
  await expect(dialog(page)).toContainText(
    "access, shifts and any incident stop stay unchanged",
  );
  await button(dialog(page), "Confirm rollback").click();
  await expect(button(page, "Batch settings")).toContainText("5 pairs");
  await expect(button(page, "Change history")).toContainText("Version 2");
});
test("FG-18 handoff keeps evidence private until acknowledgment and retires the old view", async ({
  page,
  browser,
}) => {
  await apiFor("A").post("safety/reports", { category: "impersonation" });
  await open(page, "safety");
  await expect(button(page, "Batch settings")).toHaveCount(0);
  await button(page, "Open case").click();
  await expect(button(dialog(page), "Offer handoff")).toBeVisible();
  await button(dialog(page), "Offer handoff").click();
  await expect(dialog(page)).toContainText("Handoff offered");
  await button(dialog(page), "Cancel handoff").click();
  await button(dialog(page), "Offer handoff").click();
  await expect(dialog(page)).toContainText("Handoff offered");
  const due = await dialog(page)
    .locator(".case-actions time")
    .getAttribute("datetime");
  await inspect(page, "outgoing");
  const backup = await browser.newPage();
  try {
    await open(backup, "backup");
    await expect(button(backup, "Accept handoff")).toBeVisible();
    await expect(backup.locator("main")).not.toContainText("Impersonation");
    await expect(button(backup, "Open case")).toHaveCount(0);
    await expect(backup.getByText("Pending handoff")).toBeVisible();
    await inspect(backup, "incoming");
    await button(backup, "Accept handoff").press("Enter");
    await expect(dialog(page)).toHaveCount(0, { timeout: 9000 });
    await expect(page.locator("main")).not.toContainText("Impersonation");
    await button(backup, "Open case").click();
    await expect(dialog(backup)).toContainText("Impersonation");
    expect(
      await dialog(backup)
        .locator(".case-actions time")
        .getAttribute("datetime"),
    ).toBe(due);
  } finally {
    await backup.close();
  }
});

test("FG-18 a competing update wins once and the stale draft cannot overwrite it", async ({
  page,
}) => {
  await open(page, "support");
  await button(page, "Batch settings").click();
  await dialog(page).getByLabel("Pair limit").selectOption("3");
  const admin = "operations/admin";
  const support = apiFor("support");
  await page.route("**/operations/admin", async (route) => {
    if (route.request().method() === "POST") {
      const { settings, revision } = await support.get(admin);
      await support.post(admin, {
        ...settings,
        action: "settings",
        expected_revision: revision,
        batch_limit: 4,
      });
    }
    await route.continue();
  });
  await button(dialog(page), "Save settings").click();
  await expect(page.getByText(/This changed elsewhere/)).toBeVisible();
  await expect(button(page, "Batch settings")).toContainText("4 pairs");
  expect((await support.get(admin)).revision).toBe(1);
});

test("FG-18 the new reviewer alone sees the batch and loses it when staff access is revoked", async ({
  page,
  browser,
}) => {
  await seedPool();
  const reviewer = await browser.newPage();
  const replacement = await browser.newPage();
  const pair = (p: Page) => p.locator('[aria-label="Pair A + D"]');
  try {
    await open(reviewer, "reviewer");
    await expect(pair(reviewer)).toBeVisible();
    await open(page, "support");
    await button(page, "Batch settings").click();
    await dialog(page).getByLabel("Reviewer").selectOption("reviewer2");
    await expect(dialog(page)).toContainText("Only Reviewer 2");
    await button(dialog(page), "Save settings").click();
    await expect(button(page, "Batch settings")).toContainText("Reviewer 2");
    await expect(pair(reviewer)).toHaveCount(0, { timeout: 10000 });
    await open(replacement, "reviewer2");
    await expect(pair(replacement)).toBeVisible();
    await button(page, "Staff access").click();
    await dialog(page).getByLabel("Staff member").selectOption("reviewer2");
    await dialog(page).getByLabel("Access duration").selectOption("0");
    await inspect(page, "access");
    await button(dialog(page), "Revoke access").click();
    await expect(button(page, "Staff access")).toContainText("3 of 4 active");
    await expect(pair(replacement)).toHaveCount(0, { timeout: 10000 });
    await button(page, "Staff access").click();
    await dialog(page).getByLabel("Staff member").selectOption("reviewer2");
    await button(dialog(page), "Save access").click();
    await expect(button(page, "Staff access")).toContainText("4 of 4 active");
    await replacement.reload();
    await expect(pair(replacement)).toHaveCount(0);
    await open(replacement, "reviewer2");
    await expect(pair(replacement)).toBeVisible();
  } finally {
    await reviewer.close();
    await replacement.close();
  }
});

test("FG-18 M5-01 shift expiry pauses service and a new shift does not resume it", async ({
  page,
}) => {
  await open(page, "support");
  await button(page, "Responder shifts").click();
  await dialog(page).getByLabel("Responder").selectOption("backup");
  await dialog(page).getByLabel("Duration").selectOption("1");
  await inspect(page, "shift");
  await button(dialog(page), "Save shift").click();
  await expect(button(page, "Change history")).toContainText("Version 1");
  await advance(3600);
  await button(page, "Refresh service status").click();
  await expect(
    page.getByRole("heading", { name: "Service paused" }),
  ).toBeVisible();
  await expect(button(page, "Restore service")).toHaveCount(0);
  await page.reload();
  await button(page, "Responder shifts").click();
  await dialog(page).getByLabel("Responder").selectOption("backup");
  await button(dialog(page), "Save shift").click();
  await expect(button(page, "Change history")).toContainText("Version 2");
  await expect(
    page.getByRole("heading", { name: "Service paused" }),
  ).toBeVisible();
  await expect(button(page, "Restore service")).toBeVisible();
});
