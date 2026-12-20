import { mkdir } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import axe from "axe-core";
import { apiFor, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

test.use({ isMobile: false, hasTouch: false });
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await member("A", false);
  await login(page.request, "A");
});
const button = (page: Page | Locator, name: string) =>
  page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");

async function setTypeScale(page: Page, scale: number) {
  await page.evaluate(async (scale) => {
    const root = document.documentElement;
    root.style.removeProperty("font-size");
    if (scale !== 1)
      root.style.fontSize = `${scale * parseFloat(getComputedStyle(root).fontSize)}px`;
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
  }, scale);
}

async function reflow(page: Page) {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    for (const scale of [2, 1]) {
      await setTypeScale(page, scale);
      const results = await page.evaluate(() => {
        const root = document.documentElement;
        const modal = document.querySelector("dialog[open]");
        const targets = [
          ...document.querySelectorAll(
            modal
              ? "dialog[open] button,dialog[open] a"
              : "header button, header a",
          ),
        ];
        return {
          overflow:
            root.scrollWidth > innerWidth ||
            !!(modal && modal.scrollWidth > modal.clientWidth + 1),
          small: targets.filter((t) => {
            const box = t.getBoundingClientRect();
            return box.height < 44 || box.width < 44;
          }).length,
        };
      });
      expect(results, `${width}px at ${scale}x text`).toEqual({
        overflow: false,
        small: 0,
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

test("M12 skip repeated navigation and reach safety by keyboard without replacing deep links", async ({
  page,
  browserName,
}) => {
  await page.goto(`${url}/help#support`);
  await expect(
    page.getByRole("heading", { name: "Help and privacy" }),
  ).toBeVisible();
  const skip = page.getByRole("link", { name: "Skip to main content" });
  // WebKit on macOS traverses all links with Option-Tab.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await page.keyboard.press(tab);
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await expect(skip).toHaveCSS("outline-style", "solid");
  await page.screenshot({ path: ".local/inspection/m12-navigation-skip.png" });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page.locator("h1")).toHaveCSS("outline-style", "solid");
  await expect(page).toHaveURL(`${url}/help#support`);
  await page.keyboard.press(tab);
  await expect(page.getByRole("link", { name: "Safety Center" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main h1")).toHaveText("Safety Center");
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "Help" }),
  ).toHaveAttribute("aria-current", "location");
  await reflow(page);
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
});

test("M12 keyboard close and Escape return to the right trigger, and the orb restores the original question", async ({
  page,
}) => {
  await page.goto(`${url}/interview`);
  await button(page, "Start typing").press("Enter");
  const field = page.getByLabel("Your answer");
  await field.fill("I like a slow start.");
  const orb = button(page, "Talk to Shero");
  for (const trigger of [orb, button(page, "Member A")]) {
    await trigger.press("Enter");
    await expect(button(dialog(page), "Close")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
  await orb.press("Enter");
  await reflow(page);
  await button(dialog(page), "Return to interview").press("Enter");
  await expect(page.locator("main h1")).toBeFocused();
  await expect(field).toHaveValue("I like a slow start.");
  expect((await apiFor("A").get("me/setup")).voice).toBe(false);
});

test("M12 destructive confirmations expose consequences, start at the top at large type and restore focus on cancel", async ({
  page,
}) => {
  await page.goto(`${url}/me`);
  const trigger = button(page, "Delete account");
  await trigger.press("Enter");
  await expect(dialog(page)).toHaveAccessibleDescription(
    /This immediately removes your profile/,
  );
  await expect(button(dialog(page), "Cancel")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(trigger).toBeFocused();
  await page.setViewportSize({ width: 320, height: 580 });
  await setTypeScale(page, 2);
  await trigger.press("Enter");
  const title = dialog(page).getByRole("heading");
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
  expect(await dialog(page).evaluate((el) => el.scrollTop)).toBe(0);
  await page.screenshot({
    path: ".local/inspection/m12-navigation-confirm.png",
  });
  await reflow(page);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect((await apiFor("A").get("me/setup")).deleted).toBe(false);
});

test("M12 a failed Help request returns keyboard focus to the original action after dismissal", async ({
  page,
}) => {
  await page.goto(`${url}/help`);
  await page.route("**/api/v1/help", (r) => r.abort(), { times: 1 });
  const support = button(page, "Contact support");
  await support.press("Enter");
  await expect(page.locator(".error")).toBeFocused();
  await button(page, "Dismiss").press("Enter");
  await expect(support).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Ticket saved locally/)).toBeVisible();
});
