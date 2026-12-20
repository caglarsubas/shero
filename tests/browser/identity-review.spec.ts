import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";
import { apiFor, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(async () => stop(web));
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function inspect(page: Page, name: string) {
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  for (const width of [320, 390, 749, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const scale of ["200%", "100%"])
      expect(
        await page.evaluate(async (size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return document.documentElement.scrollWidth <= innerWidth;
        }, scale),
      ).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // Full-page captures include the area above the current scroll position.
  // Return to the top so offscreen fixed elements stay outside the image.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({
    path: `.local/inspection/m19-${name}.png`,
    fullPage: true,
  });
}

for (const decision of [
  "Ask for a new capture",
  "Approve photo check",
] as const) {
  test(`P0-03 photo appeals · ${decision} keeps the lead private and search off`, async ({
    page,
    browser,
  }) => {
    await reset();
    const a = await member("A", false);
    const interview = await a.post("interviews", {});
    await a.post(`interviews/${interview.id}/finish`, {
      request_private_report: false,
      expected_interview_revision: interview.revision,
    });
    await login(page.request, "A");
    await page.goto(`${url}/setup/photos`);
    await button(page, "Add Park").click();
    await button(page, "Start simulated checks").click();
    await button(page, "Request an appeal").click();
    await expect(button(page, "Check appeal status")).toBeVisible();
    const staff = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    const retry = decision.startsWith("Ask");
    try {
      await login(staff.request, "safety");
      await staff.goto(`${url}/home`);
      await button(staff, "Check assigned appeals").click();
      const panel = staff.getByRole("region", { name: "Photo appeals" });
      await expect(panel).toContainText("Capture failed");
      await expect(panel).not.toContainText(
        /Member A|Park|ROUTE-X|@|weeknights/,
      );
      if (retry) await inspect(staff, "photo-appeals");
      await button(staff, decision).click();
      await staff.keyboard.press("Escape");
      await expect(button(staff, decision)).toBeFocused();
      await button(staff, decision).click();
      await staff
        .getByRole("dialog")
        .getByRole("button", { name: "Confirm decision" })
        .click();
      await expect(panel).toContainText("No assigned photo appeals");
      await button(page, "Check appeal status").click();
      await expect(page.locator("#check-results")).toBeFocused();
      await expect(button(page, "Request an appeal")).toHaveCount(0);
      if (retry) {
        await expect(
          page.getByText("New capture requested", { exact: true }),
        ).toBeVisible();
        await inspect(page, "retry-request");
        await button(page, "Retry capture").click();
      } else await expect(page.getByText(/Appeal approved/)).toBeVisible();
      await expect(page.locator("#check-results")).toHaveText(
        "Your lead is still private",
      );
      await expect(page.getByLabel("Share Park")).not.toBeChecked();
      expect((await a.get("me/home")).gate?.eligible).toBe(false);
      expect((await a.get("me/profile/portrait")).photos).toEqual([]);
      await page.reload();
      await expect(
        page.getByText("Simulated pass", { exact: true }),
      ).toHaveCount(3);
    } finally {
      await staff.close();
    }
  });
}

test("P0-03 a stop before intake explains what is paused and keeps reporting reachable", async ({
  page,
}) => {
  await reset();
  const support = apiFor("support");
  await support.post("operations", {
    action: "coverage",
    primary: true,
    backup: false,
    expected_revision: 0,
  });
  await login(page.request, "A");
  await page.goto(`${url}/join`);
  await expect(
    page.getByRole("heading", { name: "New interviews are paused" }),
  ).toBeVisible();
  await expect(button(page, "Redeem invitation")).toHaveCount(0);
  await inspect(page, "paused-intake");
  await page
    .getByRole("link", { name: "Safety Center", exact: true })
    .first()
    .click();
  await expect(page.locator("main")).toContainText(
    "outgoing messages are paused",
  );
  await page.getByRole("combobox", { name: "Concern" }).selectOption("scam");
  await button(page, "Save safety report").click();
  await expect(page.getByText("Safety report saved locally")).toBeVisible();
  await page.goto(`${url}/help`);
  await expect(page.locator("main")).toContainText(
    "There are no staffed hours",
  );
  await expect(
    page.getByRole("link", { name: "Account settings" }),
  ).toBeVisible();
});
