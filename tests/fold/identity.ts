import { expect, type Page } from "@playwright/test";
import { identityJourney, identityStages } from "../identity-journey";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function runIdentity(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const result = page.locator("#check-results");
  async function record(name: string, label: string, action: string) {
    await expect(result).toHaveText(label);
    await expect(page.getByLabel("Share Park")).not.toBeChecked();
    await result.evaluate((e) =>
      e.scrollIntoView({ block: "start", behavior: "instant" }),
    );
    await expect(button(action)).toBeInViewport();
    await capture(page, name);
  }
  return identityJourney(async (stage) => {
    const names = identityStages[stage];
    if (stage === "capture") {
      await page.goto(`${url}/join`);
      await touch(button("Start as member A"));
      await expect(button("Member A")).toBeVisible();
      await page.goto(`${url}/setup/photos#check-results`);
      await expect(
        page.getByText("Simulated pass", { exact: true }),
      ).toHaveCount(2);
      await expect(
        page.getByText("Capture failed", { exact: true }),
      ).toBeVisible();
      await record(names[0], "Let’s try the photo again", "Request an appeal");
      await touch(button("Request an appeal"));
      await record(names[1], "Your appeal is waiting", "Check appeal status");
    } else if (stage === "result") {
      await touch(button("Check appeal status"));
      await expect(
        page.getByText("New capture requested", { exact: true }),
      ).toBeVisible();
      await record(names[0], "A new photo is needed", "Retry capture");
      await touch(button("Retry capture"));
      await expect(
        page.getByText("Simulated pass", { exact: true }),
      ).toHaveCount(3);
      await record(
        names[1],
        "Your lead is still private",
        "Review lead sharing",
      );
    } else {
      await page.goto(`${url}/setup/photos`);
      await expect(button("Start as member A")).toBeVisible();
      await expect(result).toHaveCount(0);
      await touch(page.getByText("Try another local account", { exact: true }));
      await page.getByLabel("Fictional session").selectOption("backup");
      await touch(button("Open session"));
      await expect(button("Confirm staff access")).toBeVisible();
      await expect(button("Open case")).toHaveCount(0);
      await capture(page, "factor");
      await touch(button("Confirm staff access"));
      await expect(
        page.getByRole("heading", { name: "Service paused" }),
      ).toBeVisible();
      await expect(page.locator("main")).toContainText("Backup responder", {
        ignoreCase: true,
      });
      await expect(page.locator("main")).toContainText(
        "Primary absent · Backup available",
      );
      await expect(button("Open case")).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await capture(page, "coverage");
      await touch(button("Open case"));
      const dialog = page.getByRole("dialog", { name: "Scam" });
      await expect(dialog).toContainText("Immediate danger");
      await expect(dialog).toContainText("Respond by");
      await expect(dialog).toContainText("No messages submitted.");
      await expect(button("Acknowledge")).toBeInViewport();
      await capture(page, "urgent");
      await touch(button("Acknowledge"));
      await expect(dialog).toContainText("Acknowledged");
      await expect(button("Resolve case")).toBeVisible();
      await capture(page, "response");
    }
  });
}
