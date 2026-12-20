import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

// Run against the development server. The production browser suite doesn't
// replay mount effects. Each fresh context must mint exactly one cookie on
// first entry, even when the first response is deliberately delayed.
const origin = "http://127.0.0.1:3210";
const browser = await chromium.launch();
try {
  for (const width of [320, 390, 768, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const issues: string[] = [];
    let initialReads = 0;
    page.on("pageerror", () => issues.push("page error"));
    page.on("response", (r) => {
      if (r.url().startsWith(`${origin}/api/`) && !r.ok())
        issues.push(String(r.status()));
    });
    await page.route("**/api/v1/session", async (route) => {
      if (route.request().method() === "GET" && ++initialReads === 1)
        await new Promise((resolve) => setTimeout(resolve, 125));
      await route.continue();
    });
    await page.goto(`${origin}/join`);
    await page.getByText("Try another local account").click();
    assert.equal(initialReads, 1);
    await page.getByLabel("Fictional session").selectOption("reviewer");
    await page.getByRole("button", { name: "Open session" }).click();
    await page.getByRole("button", { name: "Confirm staff access" }).click();
    await expect(page.locator("main h1")).toHaveText("Review queue");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
    );
    await page
      .getByRole("banner")
      .getByRole("button", { name: "reviewer" })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sign out" })
      .click();
    await expect(
      page.getByRole("button", { name: "Start as member A" }),
    ).toBeVisible();
    assert.deepEqual(issues, []);
    console.log(
      `PASS local session at ${width}px. Single first read, simulated staff approval, queue and sign-out.`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
