import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import axe from "axe-core";
import { member, reset } from "../helpers";
import { input, login, startWeb, stop, url } from "../services";

test("M7 member checks independent permissions, opens the source and stops one use", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    const a = await member("A", false);
    const interview = await a.post("interviews", {});
    const turn = await a.post(`interviews/${interview.id}/turns`, {
      mode: "text",
      text: input,
      client_turn_id: crypto.randomUUID(),
    });
    const { review, profile_revision } = await a.post(
      `interviews/${interview.id}/finish`,
      {
        expected_interview_revision: turn.revision,
        request_private_report: false,
      },
    );
    const running = review.facts.find((f) => f.field === "running_day");
    if (!running) throw Error("Missing running fixture");
    await a.post("me/profile/confirm", {
      expected_profile_revision: profile_revision,
      facts: [
        {
          fact_id: running.fact_id,
          use_for_matching: true,
          share_allowed: true,
          approved_wording: "I enjoy weekend runs.",
          strength: "preference",
        },
      ],
    });
    await login(page.request, "A");
    await page.goto(`${url}/review`);
    await page.getByRole("link", { name: "See approved uses" }).click();
    const titles = page.getByRole("heading", { name: "Who can see what?" });
    await expect(titles).toBeVisible();
    await expect(page.locator("main")).not.toContainText(
      /Sundays|20 minutes|I run on/,
    );
    const shared = page.getByRole("region", { name: "In an introduction" });
    await expect(shared).toContainText("I enjoy weekend runs.");
    await expect(shared).not.toContainText("Saturday");
    await expect(
      page.getByRole("region", { name: "For matching" }),
    ).toContainText("Running · Saturday");
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      for (const size of ["100%", "200%"]) {
        expect(
          await page.evaluate(async (s) => {
            document.documentElement.style.fontSize = s;
            await document.fonts.ready;
            return document.documentElement.scrollWidth - innerWidth;
          }, size),
        ).toBe(0);
      }
    }
    await page.evaluate(() =>
      document.documentElement.style.removeProperty("font-size"),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addScriptTag({ content: axe.source });
    const violations = await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((rule) => rule.id),
    );
    expect(violations).toEqual([]);
    await mkdir(".local/inspection", { recursive: true });
    await page.screenshot({
      path: ".local/inspection/m7-audience.png",
      fullPage: true,
    });
    await shared.getByRole("link", { name: "Review running" }).click();
    await expect(
      page.getByRole("region", { name: "Running", exact: true }),
    ).toBeFocused();
    await page.getByRole("button", { name: "Talk to Shero" }).click();
    await page.getByRole("link", { name: "Who can see what?" }).click();
    await page
      .getByRole("button", { name: "Stop sharing", exact: true })
      .click();
    await expect(shared).toContainText("No wording approved.");
    await expect(
      page.getByRole("heading", { name: "In an introduction" }),
    ).toBeFocused();
    await page.reload();
    await expect(shared).not.toContainText("weekend runs");
    await expect(
      page.getByRole("region", { name: "For matching" }),
    ).toContainText("Saturday");
    await page
      .getByRole("button", { name: "Stop matching", exact: true })
      .click();
    await expect(page.getByRole("region", { name: "Only you" })).toContainText(
      "Running",
    );
    await expect(page.locator("main")).not.toContainText("Saturday");
    await page.context().setOffline(true);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(titles).toHaveCount(0);
    await page.context().setOffline(false);
    await expect(titles).toBeVisible();
  } finally {
    await stop(web);
  }
});
