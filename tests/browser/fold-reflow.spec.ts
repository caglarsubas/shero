import { mkdir } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { offered } from "../connect";
import { reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(() => reset());

// Resizing a live page exercises the layout transition. These CSS dimensions
// don't model the device hinge, system keyboard or an activity restart.
async function proposal(page: Page) {
  const { a, d } = await offered();
  const before = await Promise.all(
    [a, d].map((m) => m.get("me/introductions")),
  );
  await page.setViewportSize({ width: 412, height: 880 });
  await login(page.request, "A");
  await page.goto(`${url}/proposal`);
  await page.getByRole("link", { name: "Review my decision" }).tap();
  await expect(page.locator("#your-decision")).toBeFocused();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  return async () =>
    expect(
      await Promise.all([a, d].map((m) => m.get("me/introductions"))),
    ).toEqual(before);
}

async function reachable(control: Locator) {
  await expect(control).toBeFocused();
  await expect(control).toBeInViewport({ ratio: 1 });
  expect(
    await control.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const hit = document.elementFromPoint(
        b.left + b.width / 2,
        b.top + b.height / 2,
      );
      return el.contains(hit);
    }),
  ).toBe(true);
}

test("M15 the decision shortcut stays visible through unfolding, rotation and a narrow split", async ({
  page,
}) => {
  const unchanged = await proposal(page);
  for (const [width, height] of [
    [840, 777],
    [877, 320],
    [320, 320],
    [412, 880],
  ]) {
    await page.setViewportSize({ width, height });
    await reachable(page.locator("#your-decision"));
    await expect(page.locator("main time")).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  // Simulate reading back up the card before the browser bars resize.
  await page.evaluate(() => {
    window.dispatchEvent(new Event("touchmove"));
    window.scrollTo(0, 0);
  });
  await expect(page.locator("main time")).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 412, height: 720 });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(page.locator("main time")).toBeInViewport({ ratio: 1 });
  await unchanged();
});

test("M15 shrinking during a pass review keeps the private reason, Cancel and its return target reachable", async ({
  page,
}) => {
  const unchanged = await proposal(page);
  const pass = page.getByRole("button", { name: "Pass", exact: true });
  await pass.tap();
  const modal = page.getByRole("dialog");
  const reason = modal.getByLabel("Private reason");
  await reason.selectOption("timing");
  const cancel = modal.getByRole("button", { name: "Cancel" });
  await cancel.focus();
  await page.setViewportSize({ width: 877, height: 320 });
  await reachable(cancel);
  await expect(modal.getByRole("heading")).toBeInViewport({ ratio: 1 });
  await expect(reason).toBeInViewport({ ratio: 1 });
  await expect(modal.getByRole("button", { name: "Pass" })).toBeInViewport({
    ratio: 1,
  });
  await expect(reason).toHaveValue("timing");
  await page.screenshot({ path: ".local/inspection/m15-landscape-cancel.png" });
  await cancel.press("Enter");
  await expect(modal).toHaveCount(0);
  await reachable(pass);
  await unchanged();
});

test("M15 a narrow safety review shows the full choice at double text and leaves reporting optional", async ({
  page,
}) => {
  const unchanged = await proposal(page);
  const report = page.getByRole("button", { name: "Report", exact: true });
  await report.tap();
  const modal = page.getByRole("dialog");
  const choice = modal.getByLabel("Concern");
  await choice.selectOption("other");
  await page.evaluate(() => {
    const root = document.documentElement;
    root.style.fontSize = `${2 * parseFloat(getComputedStyle(root).fontSize)}px`;
  });
  await page.setViewportSize({ width: 320, height: 540 });
  const label = modal.getByText("You chose “Other safety concern”", {
    exact: true,
  });
  await expect(label).toBeVisible();
  await expect(choice).toHaveValue("other");
  expect(
    await modal.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await label.scrollIntoViewIfNeeded();
  await expect(label).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: ".local/inspection/m15-large-concern.png" });
  await modal.getByRole("button", { name: "Cancel" }).tap();
  await reachable(report);
  await report.tap();
  await expect(choice).toHaveValue("");
  await expect(label).toHaveCount(0);
  await unchanged();
});
