import { expect, test, type Locator, type Page } from "@playwright/test";
import { seedPool } from "../../packages/db/pairing";
import { offered } from "../connect";
import { apiFor, member, reset } from "../helpers";
import { enter, input, login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
test.beforeEach(async () => {
  await reset();
});

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

// Check the whole hit box, including icon-only and wrapped controls. Two
// successive tap targets need a gutter even when they wrap onto separate rows.
async function targets(controls: Locator, count: number) {
  await expect(controls).toHaveCount(count);
  const findings = await controls.evaluateAll((items) => {
    const violations: string[] = [];
    const boxes = items.map((item) => item.getBoundingClientRect());
    items.forEach((item, i) => {
      const b = boxes[i];
      const label = item.getAttribute("aria-label") || item.textContent;
      if (b.width < 52 || b.height < 52)
        violations.push(`Small target ${label}`);
      if (
        item.scrollWidth > item.clientWidth + 1 ||
        b.left < 0 ||
        b.right > innerWidth
      )
        violations.push(`Overflow ${label}`);
      for (const other of boxes.slice(i + 1)) {
        const dx = Math.max(b.left - other.right, other.left - b.right);
        const dy = Math.max(b.top - other.bottom, other.top - b.bottom);
        if (Math.max(dx, dy) < 12) violations.push(`Crowded target ${label}`);
      }
    });
    return violations;
  });
  expect(findings).toEqual([]);
}

async function phone(page: Page, width: number, double = false) {
  await page.setViewportSize({ width, height: 667 });
  await page.evaluate(async (double) => {
    const root = document.documentElement;
    root.style.removeProperty("font-size");
    if (double)
      root.style.fontSize = `${2 * parseFloat(getComputedStyle(root).fontSize)}px`;
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
  }, double);
}

test("M14 sharing preview keeps both decisions within reach above the browser bar", async ({
  page,
}) => {
  const a = apiFor("A");
  await seedPool();
  for (const entry of (await a.get("me/profile/audience")).wording)
    await a.post("me/permissions/revoke", {
      fact_id: entry.id,
      purpose: "sharing",
    });
  await login(page.request, "A");
  await phone(page, 320);
  await page.goto(`${url}/review#sharing`);
  await button(page, "Preview relationship goal").tap();
  const cancel = button(page, "Cancel preview");
  const allow = button(page, "Allow this wording");
  await expect(cancel).toBeVisible();
  await expect(allow).toBeVisible();
  const choices = page.locator(".reason-actions button");
  await targets(choices, 2);
  for (const action of [cancel, allow]) {
    await expect(action).toBeInViewport({ ratio: 1 });
    expect(
      await action.evaluate((el) => el.getBoundingClientRect().bottom),
    ).toBeLessThanOrEqual(667 - 64);
  }
  await page.screenshot({ path: ".local/inspection/m14-sharing-narrow.png" });
  await phone(page, 320, true);
  await targets(choices, 2);
  await cancel.tap();
  await expect(button(page, "Preview relationship goal")).toBeFocused();
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
});

test("M14 voice controls stay separated when wrapped and recover a muted caption by touch", async ({
  page,
}) => {
  const a = apiFor("A");
  await member("A", false);
  await a.post("interviews", {});
  await enter(page, "A", false);
  await button(page, "Talk").tap();
  await button(page, "Allow simulated voice").tap();
  await expect(page.getByLabel("Voice sample")).toBeFocused();
  for (const double of [false, true]) {
    await phone(page, 320, double);
    await targets(page.locator(".voice-panel button, .voice-panel select"), 6);
  }
  await button(page, "Show partial").tap();
  await expect(button(page, "I’m done")).toBeVisible();
  await button(page, "Mute").tap();
  await expect(button(page, "I’m done")).toHaveCount(0);
  await button(page, "Type instead").tap();
  await expect(page.getByLabel("Your answer")).toHaveValue("I can meet");
  expect((await a.get("interviews")).last_answer).toBe(input);
});

test("M14 enlarged introduction keeps words intact and separates decision and safety targets", async ({
  page,
}) => {
  const { a } = await offered();
  await login(page.request, "A");
  await page.goto(`${url}/proposal`);
  await expect(button(page, "Pass")).toBeVisible();
  for (const width of [320, 390])
    for (const double of [false, true]) {
      await phone(page, width, double);
      const card = page.getByRole("article").locator(".introduction-portrait");
      const split = await card.evaluate((el) => {
        const words: string[] = [];
        const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const range = new Range();
        for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
          for (const match of (node.textContent ?? "").matchAll(/[A-Za-z]+/g)) {
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            if (range.getClientRects().length > 1) words.push(match[0]);
          }
        }
        return words;
      });
      expect(split).toEqual([]);
      if (width === 390 && double)
        await card.screenshot({
          path: ".local/inspection/m14-portrait-large.png",
        });
      await targets(
        page.locator(
          ".decision-summary a, section[aria-labelledby='your-decision'] button, .connection-controls button, .connection-controls a",
        ),
        7,
      );
    }
  await page.getByRole("link", { name: "Review my decision" }).tap();
  await button(page, "Report").tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await targets(dialog.locator("button,select"), 4);
  await dialog.getByRole("button", { name: "Cancel" }).tap();
  await expect(button(page, "Report")).toBeFocused();
  expect((await a.get("me/introductions")).proposal).toMatchObject({
    state: "open",
    accepted: false,
  });
});
