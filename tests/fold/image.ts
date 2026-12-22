import { expect, type Locator, type Page } from "@playwright/test";
import { imageJourney, imageStages } from "../image-journey";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function runImage(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const help = page.getByRole("link", { name: "Get help", exact: true });
  const retry = button("Try again");
  const remove = button("Remove photo");
  const heading = page.getByRole("heading", { level: 1 });
  async function reachable(target: Locator) {
    await expect(target).toBeEnabled();
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeInViewport({ ratio: 1 });
    expect(
      await target.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return (
          box.width >= 44 &&
          box.height >= 44 &&
          el.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            ),
          )
        );
      }),
    ).toBe(true);
  }
  async function withheld() {
    await expect(
      page.locator(
        "main img, main .fixture-portrait, main input[type=file], main [id^=share-]",
      ),
    ).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(
      /\b(?:park|studio|coast|csam|incident|escalation)\b/i,
    );
    await reachable(help);
    await reachable(remove);
  }
  return imageJourney(async (stage) => {
    const [first, second] = imageStages[stage];
    if (stage === "pending") {
      await page.goto(`${url}/join`);
      await touch(button("Start as member A"));
      await touch(
        page.getByRole("link", { name: "About me", exact: true }).first(),
      );
      await touch(page.getByRole("link", { name: "Photos and verification" }));
      await expect(heading).toHaveText("Checking your photo");
      await withheld();
      await expect(retry).toHaveCount(0);
      const check = button("Check status");
      await reachable(check);
      await capture(page, first);
      await touch(check);
      await expect(
        page.getByText("Still checking", { exact: true }),
      ).toBeVisible();
      await withheld();
      await touch(remove);
      await expect(heading).toHaveText("Choose a lead photo");
      await expect(page.locator(".portrait-row")).toHaveCount(0);
      await capture(page, second);
      return;
    }
    await page.goto(`${url}/setup/photos`);
    await expect(heading).toHaveText("Photo unavailable");
    await withheld();
    await reachable(retry);
    if (stage === "retry") {
      await capture(page, first);
      await touch(retry);
      await expect(heading).toHaveText("Choose a lead photo");
      const row = page.getByRole("article", { name: "Park", exact: true });
      await expect(row).toContainText("Approved");
      await expect(row.locator(".fixture-portrait")).toBeVisible();
      await expect(row.getByLabel("Share Park")).not.toBeChecked();
      await row.evaluate((el) =>
        el.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await expect(row.getByLabel("Share Park")).toBeInViewport({ ratio: 1 });
      await capture(page, second);
      return;
    }
    await touch(retry);
    await expect(
      page.getByText("Photo still unavailable", { exact: true }),
    ).toBeVisible();
    await expect(heading).toHaveText("Photo unavailable");
    await withheld();
    await capture(page, first);
    await touch(help);
    await expect(heading).toHaveText("Help and privacy");
    await expect(
      page.getByRole("link", { name: "Safety Center" }).first(),
    ).toBeVisible();
    await capture(page, second);
  });
}
