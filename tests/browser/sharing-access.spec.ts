import { test, expect, type Page } from "@playwright/test";
import { seedPool } from "../../packages/db/pairing";
import { apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

const a = apiFor("A");
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const goal = "Preview relationship goal";
const cancel = "Cancel preview";
const allow = "Allow this wording";
const portrait = "Preview introduction";
const approved = "I’m looking for a committed relationship";
let web: Awaited<ReturnType<typeof startWeb>>;

test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await seedPool();
  for (const entry of (await a.get("me/profile/audience")).wording) {
    await a.post("me/permissions/revoke", {
      fact_id: entry.id,
      purpose: "sharing",
    });
  }
  await login(page.request, "A");
  await page.goto(`${url}/review#sharing`);
  await expect(button(page, goal)).toBeVisible();
});

test("M13 phone sharing decisions fit together above browser controls and cancel restores focus", async ({
  page,
}) => {
  // Leave room for Safari’s bottom toolbar even with compact browser chrome.
  for (const [width, height] of [
    [375, 667],
    [390, 710],
    [402, 780],
  ]) {
    await page.setViewportSize({ width, height });
    await button(page, goal).tap();
    const title = page.locator("main h1");
    await expect(title).toBeFocused();
    await expect(title).toHaveText("Check this wording");
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
    });
    const buttons = page.locator("main button");
    const targets = await buttons.evaluateAll((items) =>
      items.map((item) => {
        const { x, y, width, height, bottom } = item.getBoundingClientRect();
        return {
          hit:
            document
              .elementFromPoint(x + width / 2, y + height / 2)
              ?.closest("button") === item,
          adequate: width >= 44 && height >= 44,
          onscreen:
            y >= 0 && bottom <= (visualViewport?.height ?? innerHeight) - 64,
        };
      }),
    );
    expect(targets, `Both actions at ${width} × ${height}`).toEqual(
      Array(2).fill({ hit: true, adequate: true, onscreen: true }),
    );
    await expect(title).toBeInViewport({ ratio: 1 });
    await expect(title).toHaveAccessibleDescription(
      /reviewer.*person.*private/i,
    );
    if (width === 390)
      await page.screenshot({
        path: ".local/inspection/m13-sharing-actions.png",
      });
    await button(page, cancel).tap();
    await expect(button(page, goal)).toBeFocused();
  }
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
});

test("M13 read the approved portrait from sharing, close it by keyboard, then verify withdrawal", async ({
  page,
}) => {
  const view = button(page, portrait);
  const dialog = page.getByRole("dialog", { name: "What someone could see" });
  await button(page, goal).click();
  await button(page, allow).press("Enter");
  for (const shared of [true, false]) {
    await expect(page.locator("main h1")).toHaveText(
      shared ? "Sharing approved" : "Sharing stopped",
    );
    const current = await a.get("me/profile");
    await view.press("Enter");
    await expect(dialog).toBeVisible();
    const content = dialog.getByTestId("portrait-content");
    await expect(content).toContainText(
      shared ? approved : "No wording approved.",
    );
    await expect(content).not.toContainText(
      /You both want|Saturday|30 minutes|ROUTE-X/,
    );
    if (!shared) await expect(content).not.toContainText(approved);
    if (shared)
      await page.screenshot({
        path: ".local/inspection/m13-sharing-portrait.png",
      });
    await page.keyboard.press("Escape");
    await expect(view).toBeFocused();
    expect(await a.get("me/profile")).toEqual(current);
    if (shared) await button(page, "Stop sharing goal").click();
  }
});

test("M13 uncertain withdrawal checks the current choice once and focuses it without resending", async ({
  page,
}) => {
  await button(page, goal).click();
  await button(page, allow).click();
  let writes = 0;
  await page.route("**/api/v1/me/permissions/revoke", async (route) => {
    writes++;
    await route.fetch();
    await route.abort();
  });
  await button(page, "Stop sharing goal").click();
  const heading = page.getByRole("heading", {
    name: "Check your choices again",
  });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAccessibleDescription(
    /couldn’t confirm.*sharing is off/i,
  );
  await expect(page.locator("main")).not.toContainText(approved);
  await page.screenshot({ path: ".local/inspection/m13-sharing-check.png" });
  await button(page, "Review current choices").click();
  await expect(button(page, goal)).toBeVisible();
  expect(writes).toBe(1);
});

test("M13 loss of access hides the preview, then returns focus to the stale decision", async ({
  page,
  context,
}) => {
  await button(page, goal).click();
  await expect(button(page, allow)).toBeVisible();
  await context.setOffline(true);
  await expect(button(page, "Try again")).toBeFocused();
  await expect(page.locator("main")).not.toContainText(approved);
  await expect(button(page, allow)).toHaveCount(0);
  const fact = (await a.get("me/profile")).review.facts.find(
    (f) => f.field === "relationship_intent",
  );
  await a.post("me/permissions/revoke", {
    fact_id: fact?.fact_id,
    purpose: "matching",
  });
  await context.setOffline(false);
  const stale = page.getByRole("heading", { name: "Check your choices again" });
  await expect(stale).toBeFocused();
  await expect(stale).toHaveAccessibleDescription(/permissions changed/);
  await expect(button(page, allow)).toHaveCount(0);
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
});

test("M13 doubled text preserves complete approval and cancel controls without horizontal scrolling", async ({
  page,
}) => {
  await button(page, "Preview running").click();
  await expect(button(page, cancel)).toBeVisible();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 650 });
    const result = await page.evaluate(async () => {
      const root = document.documentElement;
      root.style.removeProperty("font-size");
      root.style.fontSize = `${2 * parseFloat(getComputedStyle(root).fontSize)}px`;
      await document.fonts.ready;
      const controls = [...document.querySelectorAll("main button")];
      return {
        overflow: root.scrollWidth > innerWidth,
        targets: controls.length,
        fits: controls.every(
          (x) =>
            x.clientWidth >= 44 &&
            x.clientHeight >= 44 &&
            x.scrollWidth <= x.clientWidth + 1,
        ),
      };
    });
    expect(result).toEqual({ overflow: false, targets: 2, fits: true });
    if (width === 320) {
      await button(page, cancel).evaluate((el) =>
        el.scrollIntoView({ block: "center" }),
      );
      await expect(button(page, cancel)).toBeInViewport({ ratio: 1 });
      await expect(button(page, allow)).toBeInViewport({ ratio: 1 });
      await page.screenshot({
        path: ".local/inspection/m13-sharing-large.png",
      });
    }
  }
  await button(page, cancel).press("Enter");
  await expect(button(page, "Preview running")).toBeFocused();
});
