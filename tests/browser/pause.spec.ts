import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { connect } from "../connect";
import { advance, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

async function inspect(page: Page, name: string) {
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      const root = document.documentElement;
      const normal = root.scrollWidth - innerWidth;
      root.style.fontSize = "200%";
      const large = root.scrollWidth - innerWidth;
      root.style.removeProperty("font-size");
      return [normal, large];
    });
    expect(overflow).toEqual([0, 0]);
  }
  await page.screenshot({
    path: `.local/inspection/m8-pause-${name}.png`,
    fullPage: true,
  });
}

test("M8 a member can take a quiet break after meeting and control a private check-in without starting search", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    await mkdir(".local/inspection", { recursive: true });
    const { a, d, id } = await connect();
    const path = `connections/${id}/outcomes` as const;
    await a.post(path, {
      action: "attendance",
      attendance: "yes",
      met_on: "2027-02-08",
      expected_revision: 0,
    });
    await a.post(path, {
      action: "feedback",
      again: "yes",
      expected_revision: 1,
    });
    await login(page.request, "A");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const link = (name: string) =>
      page.getByRole("link", { name, exact: true });
    await page.goto(`${url}/connection`);
    await link("Private check-in").first().click();
    await link("Manage my search").click();
    await button("Pause search").click();
    const area = page.getByRole("region", { name: "Pause choices" });
    await expect(area).toBeVisible();
    await expect(link("Open connection")).toBeVisible();
    const seeing = area.getByLabel("Remember that I’m seeing someone");
    const check = area.getByLabel("Show a check-in here in three months");
    await expect(seeing).not.toBeChecked();
    await expect(check).not.toBeChecked();
    await seeing.check();
    await check.check();
    await button("Save pause choices").click();
    await expect(area).toContainText("May 8, 2027");
    await page.reload();
    await expect(area).toContainText("You’re seeing someone.");
    await button("Edit pause choices").click();
    await seeing.uncheck();
    await button("Cancel").click();
    await expect(area).toContainText("You’re seeing someone.");
    await inspect(page, "connected");
    expect((await d.get("me/home")).pause_choices).toBeNull();
    await advance(89 * 86400);
    await page.reload();
    await expect(area).toContainText("How’s your break going?");
    await inspect(page, "prompt");
    await button("Dismiss check-in").click();
    await expect(area).toContainText("No check-in scheduled.");
    await button("Clear pause choices").click();
    await expect(seeing).not.toBeChecked();
    await page.reload();
    await expect(check).not.toBeChecked();
    await expect(link("Review approved uses")).toBeVisible();
    await advance(2 * 86400);
    await page.reload();
    await expect(page.getByText(/Missing, expired or private/)).toContainText(
      "relationship intent",
    );
    await inspect(page, "expired");
    await button("Return to setup").click();
    await expect(area).toHaveCount(0);
    await expect(link("Open connection")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /My intent is current/ }),
    ).toHaveCount(0);
    expect((await a.get("me/home")).search).toBe("setup");
  } finally {
    await stop(web);
  }
});
