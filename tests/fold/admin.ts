import { expect, type Page } from "@playwright/test";
import { adminJourney, adminStages } from "../admin-journey";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function runAdmin(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  return adminJourney(async (stage) => {
    const names = adminStages[stage];
    await page.goto(`${url}/join`);
    await touch(page.getByText("Try another local account", { exact: true }));
    await page
      .getByLabel("Fictional session")
      .selectOption(stage === "primary" ? "safety" : stage);
    await touch(button("Open session"));
    await expect(button("Open case")).toHaveCount(0);
    await touch(button("Confirm staff access"));
    if (stage === "support") {
      await expect(button("Batch settings")).toContainText("5 pairs");
      await page
        .locator(".admin-panel")
        .evaluate((e) =>
          e.scrollIntoView({ block: "center", behavior: "instant" }),
        );
      await capture(page, names[0]);
      await touch(button("Batch settings"));
      await dialog.getByLabel("Pair limit").selectOption("3");
      await expect(button("Save settings")).toBeEnabled();
      await capture(page, names[1]);
      await touch(button("Save settings"));
      await expect(button("Change history")).toContainText("Version 1");
      await touch(button("Change history"));
      await expect(dialog).toContainText("3 pairs");
      await capture(page, adminStages.support[2]);
      await touch(button("Done"));
      await touch(button("Responder shifts"));
      await expect(dialog).toContainText("Shift ends");
      await capture(page, adminStages.support[3]);
      await touch(button("Save shift"));
      await expect(button("Change history")).toContainText("Version 2");
    } else if (stage === "primary") {
      await touch(button("Open case"));
      await expect(dialog).toContainText("Impersonation");
      await button("Offer handoff").scrollIntoViewIfNeeded();
      await capture(page, names[0]);
      await touch(button("Offer handoff"));
      await expect(dialog).toContainText("Handoff offered");
      await button("Cancel handoff").scrollIntoViewIfNeeded();
      await capture(page, names[1]);
    } else {
      await expect(button("Accept handoff")).toBeInViewport();
      await expect(page.locator("main")).not.toContainText("Impersonation");
      await expect(button("Open case")).toHaveCount(0);
      await capture(page, names[0]);
      await touch(button("Accept handoff"));
      await touch(button("Open case"));
      await expect(dialog).toContainText("Impersonation");
      await expect(dialog).toContainText("Respond by");
      await capture(page, names[1]);
    }
  });
}
