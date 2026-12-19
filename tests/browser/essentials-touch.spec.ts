import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));

async function review(page: Page, direct = false) {
  await reset();
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  const turn = await a.post(`interviews/${interview.id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    text: "I run on Saturdays.",
    mode: "text",
  });
  await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: false,
  });
  await login(page.request, "A");
  await page.goto(`${url}/review${direct ? "#essentials" : ""}`);
  if (!direct)
    await page.getByRole("button", { name: "Review essentials" }).tap();
  await expect(
    page.getByRole("heading", { name: "Your essentials" }),
  ).toBeFocused();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  return page.getByRole("region", { name: "Your essentials" });
}

test("M9 selecting or clearing a detail keeps the next tap in place", async ({
  page,
  browserName,
}) => {
  const panel = await review(page);
  const choice = (name: string) =>
    panel.getByRole("radio", { name, exact: true });
  const clear = (name: string) =>
    panel.getByRole("button", { name: `Clear ${name}` });
  const positions = () =>
    panel.evaluate((el) => {
      const top = el.getBoundingClientRect().top;
      return Array.from(el.querySelectorAll("label,button.primary"), (node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y: Math.round(y - top), width, height };
      });
    });
  for (const width of [320, 390, 412, 768]) {
    await page.setViewportSize({ width, height: 839 });
    for (const scale of [1, 2]) {
      await page.evaluate((scale) => {
        const root = document.documentElement;
        root.style.removeProperty("font-size");
        root.style.fontSize = `${parseFloat(getComputedStyle(root).fontSize) * scale}px`;
      }, scale);
      const before = await positions();
      expect(before).toHaveLength(10);
      for (const box of before) {
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await choice("A committed relationship").tap();
      expect(await positions()).toEqual(before);
      for (const name of ["Weeknights", "Weekdays", "Weekends"]) {
        const radio = choice(name);
        await radio.tap();
        await expect(radio).toBeChecked();
      }
      for (const name of ["Weekdays", "Weekends", "Weeknights"]) {
        const radio = choice(name);
        await panel
          .locator("label")
          .filter({ has: page.getByRole("radio", { name, exact: true }) })
          .tap();
        await expect(radio).toBeChecked();
      }
      await choice("30 minutes").check();
      expect(await positions()).toEqual(before);
      if (width === 412 || width === 320) {
        await panel.getByRole("button", { name: "Preview answers" }).click();
        await expect(panel).toContainText("I can meet on weeknights.");
        await panel.getByRole("button", { name: "Revise answers" }).click();
        await expect(choice("Weeknights")).toBeChecked();
        await panel.screenshot({
          path: `.local/inspection/m9-touch-${browserName}-${width}-${scale}.png`,
        });
      }
      for (const name of [
        "relationship goal",
        "time to meet",
        "travel limit",
      ]) {
        await clear(name).tap();
        expect(await positions()).toEqual(before);
      }
      await expect(panel.getByRole("radio", { checked: true })).toHaveCount(0);
      await expect(
        panel.getByRole("button", { name: "Preview answers" }),
      ).toBeDisabled();
    }
  }
});

test("M9 the essentials shortcut focuses the panel and Clear returns keyboard focus to the answer", async ({
  page,
}) => {
  const panel = await review(page, true);
  await expect(
    panel.getByRole("heading", { name: "Your essentials" }),
  ).toBeInViewport({ ratio: 1 });
  const weeknights = panel.getByRole("radio", { name: "Weeknights" });
  await weeknights.focus();
  await page.keyboard.press("Space");
  await expect(weeknights).toBeChecked();
  await page.keyboard.press("ArrowRight");
  const weekends = panel.getByRole("radio", { name: "Weekends" });
  await expect(weekends).toBeChecked();
  await page.keyboard.press("Tab");
  const clear = panel.getByRole("button", { name: "Clear time to meet" });
  await expect(clear).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(weekends).toBeFocused();
  await expect(weekends).not.toBeChecked();
  await expect(clear).toBeHidden();
  await page.keyboard.press("Space");
  await panel.getByRole("button", { name: "Preview answers" }).click();
  await expect(panel).toContainText("I can meet on weekends.");
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("button", { name: "Review essentials" }),
  ).toBeFocused();
});
