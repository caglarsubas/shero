import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { advance, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

test("M6 topic progress, active time, a saved callback and an explicit return to a skipped question", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    const api = await member("A", false);
    await login(page.request, "A");
    await page.goto(`${url}/interview`);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Start typing").tap();
    const progress = page.locator(".interview-progress");
    const summary = progress.locator("summary");
    const time = progress.getByRole("timer");
    const heading = page.locator("main h1");
    const field = page.getByLabel("Your answer");
    await expect(summary).toContainText("0 of 5 answered");
    await advance(43);
    await field.fill(
      "I want commitment. I can meet on weeknights. I run Saturday.",
    );
    await button("Send answer").tap();
    await expect(summary).toContainText("3 of 5 answered");
    await expect(time).toHaveText("0:43 active");
    await advance(26);
    await button("Skip").tap();
    await expect(summary).toContainText("3 of 5 answered · 1 skipped");
    await expect(heading).toHaveAccessibleDescription(
      "You mentioned meeting on weeknights.",
    );
    await expect(heading).toHaveText(
      "How many minutes would you travel for a date?",
    );
    await button("Pause").tap();
    await expect(button("Resume")).toBeVisible();
    await advance(600);
    await page.reload();
    await expect(time).toHaveText("1:09 active");
    await button("Resume").tap();
    await expect(heading).toHaveAccessibleDescription(
      "You mentioned meeting on weeknights.",
    );
    await summary.press("Enter");
    const list = progress.getByRole("list", { name: "Core topics" });
    await expect(list.getByRole("listitem")).toHaveCount(5);
    await expect(list.locator('[aria-current="step"]')).toContainText("Travel");
    await expect(list.getByText("Skipped", { exact: true })).toBeVisible();
    await expect(time).toHaveText("1:09 active");
    await mkdir(".local/inspection", { recursive: true });
    await page.screenshot({
      path: ".local/inspection/m6-progress.png",
      fullPage: true,
    });
    await page.setViewportSize({ width: 320, height: 720 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "36px";
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    await field.fill("20");
    await expect(button("Revisit Boundaries")).toBeDisabled();
    await button("Discard draft").tap();
    await button("Revisit Boundaries").tap();
    await expect(heading).toHaveText(/couldn’t compromise/);
    await expect(summary).not.toContainText("skipped");
    await field.fill("No smoking.");
    await button("Send answer").tap();
    await expect(summary).toContainText("4 of 5 answered");
    await expect(heading).toHaveText(/travel/);
    await field.fill("20");
    await button("Send answer").tap();
    await expect(summary).toContainText("5 of 5 answered");
    await expect(button("Review now")).toBeVisible();
    expect((await api.get("interviews")).extended).toBe(false);
    await button("Go deeper · up to 5 more minutes").tap();
    await expect(heading).toHaveText(/You can skip this/);
    await button("Skip").tap();
    await expect(button("Review now")).toBeVisible();
    await expect(button("Go deeper · up to 5 more minutes")).toHaveCount(0);
    await expect(summary).toContainText("5 of 5 answered");
    expect((await api.get("interviews")).skipped).toEqual(["Optional depth"]);
  } finally {
    await stop(web);
  }
});
