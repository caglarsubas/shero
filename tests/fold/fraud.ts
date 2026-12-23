import { expect, type Page } from "@playwright/test";
import { fraudJourney, fraudStages } from "../fraud-journey";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function runFraud(
  page: Page,
  { capture, touch }: Pick<Fixture, "capture" | "touch">,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const click = (name: string) => touch(button(name));
  const desk = page.locator(".action-record");
  const snap = async (name: string) => {
    await desk.evaluate((e) => {
      if (
        e.closest("dialog") ||
        e.getBoundingClientRect().bottom > innerHeight - 12
      )
        e.scrollIntoView({ behavior: "instant", block: "center" });
    });
    await capture(page, name);
  };
  return fraudJourney(async (stage) => {
    const photos = fraudStages[stage];
    await page.goto(`${url}/join`);
    await touch(page.getByText("Try another local account", { exact: true }));
    const role =
      stage === "review" ? "safety" : stage === "second" ? "backup" : "D";
    await page.getByLabel("Fictional session").selectOption(role);
    await click("Open session");
    if (role !== "D") {
      await click("Confirm staff access");
      await click("Open case");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("Please send a gift card.");
      await expect(dialog).not.toContainText("Private unselected detail");
      if (stage === "review") {
        await capture(page, photos[0]);
        await click("Review evidence");
        await desk.getByLabel("Supporting evidence").selectOption("1");
        await desk.getByLabel("Reviewed finding").selectOption("money");
        await desk.getByLabel("Proportionate action").selectOption("restrict");
        await click("Review decision");
        await expect(desk).toContainText("Contact restricted for 24 hours");
        await snap("decision");
        await click("Apply decision");
      } else {
        await click("Review appeal");
        await expect(desk).toContainText("Important context is missing");
        await desk.getByLabel("Review outcome").selectOption("insufficient");
        await click("Review decision");
        await expect(desk).toContainText("Keep all blocks");
        await snap("reconsider");
        await click("Reverse finding");
      }
      await expect(desk).toHaveCount(0);
      await expect(dialog).toContainText("Resolved");
    } else {
      if (stage === "result") {
        await expect(
          page.getByRole("link", { name: "View your safety decisions" }),
        ).toBeVisible();
        await touch(
          page.getByRole("link", { name: "View your safety decisions" }),
        );
      }
      await expect(desk).toContainText(
        stage === "member" ? "Contact paused" : "Restriction lifted",
      );
      await expect(page.locator("main")).not.toContainText(
        /gift card|unselected detail|Queued before review/,
      );
      await snap(photos[0]);
      if (stage === "member") {
        await click("Appeal decision");
        await desk.getByLabel("Why ask for a review?").selectOption("context");
        await snap("appeal");
        await click("Submit appeal");
        await expect(desk).toContainText("Appeal received");
        await snap("received");
      }
    }
  });
}
