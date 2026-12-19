import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { advance, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

test.use({ timezoneId: "Asia/Tokyo" });

test("M9 review shows DC source dates and hides an expired correction preview before cleanup", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    await mkdir(".local/inspection", { recursive: true });
    const a = await member("A", false);
    const interview = await a.post("interviews", {});
    const turn = await a.post(`interviews/${interview.id}/turns`, {
      client_turn_id: crypto.randomUUID(),
      mode: "text",
      text: "I can travel 20 minutes.",
    });
    await advance(86400);
    const next = await a.post(`interviews/${interview.id}/turns`, {
      client_turn_id: crypto.randomUUID(),
      mode: "text",
      text: "I run on Saturdays.",
    });
    expect(next.revision).toBeGreaterThan(turn.revision);
    const profile = await a.post(`interviews/${interview.id}/finish`, {
      expected_interview_revision: next.revision,
      request_private_report: false,
    });
    await a.post("me/profile/confirm", {
      expected_profile_revision: profile.profile_revision,
      facts: [
        {
          fact_id: profile.review.facts[0].fact_id,
          use_for_matching: true,
          share_allowed: false,
          strength: "preference",
        },
      ],
    });
    await advance(89 * 86400 - 1);
    await login(page.request, "A");
    await page.goto(`${url}/review`);
    const travel = page.getByRole("region", {
      name: "Travel limit",
      exact: true,
    });
    const running = page.getByRole("region", { name: "Running", exact: true });
    const link = page.getByRole("link", {
      name: /See source for Travel limit/,
    });
    await link.press("Enter");
    await expect(travel).toBeFocused();
    await expect(travel).toContainText("Source saved");
    await expect(travel.locator("time")).toHaveText([
      "Feb 8, 2027",
      "Feb 9, 2027",
      "May 9, 2027, 11:00 AM DC",
    ]);
    await expect(running).toContainText("Pending");
    await expect(travel).toContainText("Confirming won’t extend this date.");
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      for (const size of ["100%", "200%"]) {
        expect(
          await page.evaluate(async (fontSize) => {
            const root = document.documentElement;
            root.style.fontSize = fontSize;
            await document.fonts.ready;
            return root.scrollWidth - innerWidth;
          }, size),
        ).toBe(0);
      }
    }
    await page.evaluate(() =>
      document.documentElement.style.removeProperty("font-size"),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await travel.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.screenshot({ path: ".local/inspection/m9-source-dates.png" });
    await travel.getByRole("button", { name: "Correct" }).click();
    await page
      .getByLabel("What should I change?")
      .fill("I can travel 30 minutes.");
    await page.getByRole("button", { name: "Preview changes" }).click();
    const save = page.getByRole("button", { name: "Confirm selected changes" });
    await expect(save).toBeVisible();
    await advance(1);
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    const refresh = page.getByRole("link", { name: "Refresh review" });
    await expect(refresh).toBeVisible();
    await expect(save).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(
      /20 minutes|30 minutes/,
    );
    await page.screenshot({ path: ".local/inspection/m9-source-expired.png" });
    await refresh.press("Enter");
    await expect(running).toContainText("Saturday");
    await expect(travel).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(
      /20 minutes|30 minutes/,
    );
    await expect(page.locator("main")).toContainText(
      /Still needed .*travel limit/,
    );
  } finally {
    await stop(web);
  }
});
