import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { seedPool } from "../../packages/db/pairing";
import { apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const a = apiFor("A");
const confirm = (page: Page) =>
  page.getByRole("button", { name: /My intent is current/ });
const heading = "Before you start looking";
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await seedPool();
  await a.post("me/pause", {});
  await a.post("me/resume", {});
  await login(page.request, "A");
});
async function changeTime() {
  const prefs = await a.get("me/candidates");
  await a.post("me/candidates", {
    expected_profile_revision: prefs.profile_revision,
    settings: {
      ...prefs.settings,
      windows: ["fri_evening", "sun_morning"],
      home_zone: "east",
      zones: ["central", "west"],
    },
  });
}

test("M11 the final review shows only usable times and areas, then a keyboard decision starts a seven-day search", async ({
  page,
}) => {
  await changeTime();
  await page.goto(`${url}/home`);
  const panel = page.getByRole("region", { name: heading });
  await expect(panel).toContainText("Friday 6–8 pm");
  await expect(panel).toContainText("Central DC");
  await expect(panel).toContainText("30 minutes");
  await expect(panel).not.toContainText(/ROUTE-X|West DC|East DC|Sunday/);
  await expect(
    panel.getByRole("link", { name: "Review approved uses" }),
  ).toHaveAttribute("href", "/permissions");
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      expect(
        await panel.evaluate(async (el, size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return (
            document.documentElement.scrollWidth === innerWidth &&
            Array.from(el.querySelectorAll("a,button")).every(
              (x) => x.getBoundingClientRect().height >= 44,
            )
          );
        }, size),
      ).toBe(true);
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
  await page.screenshot({
    path: ".local/inspection/m11-readiness.png",
    fullPage: true,
  });
  expect((await a.get("me/home")).search).toBe("reconfirm");
  await confirm(page).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Still looking" }),
  ).toBeFocused();
  await expect(page.getByText(/There’s no review date yet/)).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  expect((await a.get("me/home")).readiness_expires_at).toBe(
    "2027-02-15T15:00:00.000Z",
  );
});

test("M11 a refresh or concurrent edit cannot silently authorize a different search", async ({
  page,
}) => {
  await page.goto(`${url}/home`);
  await expect(confirm(page)).toBeVisible();
  await page.route(
    "**/api/v1/me/readiness",
    async (route) => {
      await changeTime();
      await route.continue();
    },
    { times: 1 },
  );
  await confirm(page).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "STALE" }),
  ).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  expect((await a.get("me/home")).search).toBe("reconfirm");
  await page.getByRole("button", { name: "Review updated details" }).click();
  await expect(page.getByRole("heading", { name: heading })).toBeFocused();
  await expect(page.getByRole("region", { name: heading })).toContainText(
    "Friday 6–8 pm",
  );
  await page.context().setOffline(true);
  await expect(confirm(page)).toHaveCount(0);
  await a.post("me/pause", {});
  await page.context().setOffline(false);
  await expect(
    page.getByRole("heading", { name: "Search paused" }),
  ).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Return to setup" }).click();
  await expect(confirm(page)).toBeVisible();
  expect((await a.get("me/home")).search).toBe("reconfirm");
});

test("M11 matching alone cannot supply an introduction reason, even after readiness", async ({
  page,
}) => {
  const journal = await a.get("me/profile/audience");
  expect(journal.wording.length).toBeGreaterThan(0);
  expect((await a.get("me/home")).gate?.confirmation?.has_reason_wording).toBe(
    true,
  );
  for (const fact of journal.wording)
    await a.post("me/permissions/revoke", {
      fact_id: fact.id,
      purpose: "sharing",
    });
  await page.goto(`${url}/home`);
  const hold = page.getByText("Introductions are on hold.", { exact: true });
  await expect(hold).toBeVisible();
  const edit = page.getByRole("link", { name: "Review sharing choices" });
  await expect(edit).toHaveAttribute("href", "/review#sharing");
  expect((await edit.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await confirm(page).click();
  await expect(
    page.getByRole("heading", { name: "Still looking" }),
  ).toBeVisible();
  await page.reload();
  await expect(hold).toBeVisible();
  expect((await a.get("me/home")).search).toBe("looking");
  const current = await a.get("me/profile/audience");
  expect(current.matching).toEqual(journal.matching);
  expect(current.wording).toEqual([]);
  await edit.click();
  await expect(
    page.getByRole("heading", { name: "A reason to introduce you" }),
  ).toBeVisible();
});
