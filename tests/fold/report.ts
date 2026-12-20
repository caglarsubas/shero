import { expect, type Page } from "@playwright/test";
import { reportJourney } from "../report-journey";
import { richEdit } from "../rich-fixture";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function runReport(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const story = button("Your story"),
    contrast = button("Your potential blind spots");
  const record = async (name: string, selector: string) => {
    const top = page.locator(selector);
    await expect(top).toBeVisible();
    await top.evaluate((e) =>
      e.scrollIntoView({ block: "start", behavior: "instant" }),
    );
    if (name === "opening")
      await page.evaluate(() =>
        window.scrollBy({ top: -34, behavior: "instant" }),
      );
    await capture(page, name);
  };
  return reportJourney(async (stage) => {
    if (stage === "return") await page.goto(`${url}/report`);
    else {
      await page.goto(`${url}/join`);
      await touch(button("Start as member A"));
      await touch(
        page.getByRole("link", { name: "My report", exact: true }).first(),
      );
    }
    await expect(button("Explore my report")).toBeVisible();
    if (stage === "read") await record("opening", "main h1");
    await touch(button("Explore my report"));
    await expect(page.locator(".section-toggle")).toHaveCount(10);
    if (stage === "sparse") {
      await expect(page.getByText("Still open", { exact: true })).toHaveCount(
        9,
      );
      await touch(contrast);
      await expect(button("See my words")).toHaveCount(0);
      await record("sparse", "#heading-blind_spots");
      await touch(button("Skip"));
      await expect(contrast).toHaveAttribute("aria-expanded", "false");
      return;
    }
    if (stage === "read") {
      await record("contents", "#report-sections");
      await touch(story);
      await touch(button("See my words"));
      await expect(page.locator("#passage-story blockquote")).toContainText(
        "I run on Saturdays",
      );
      await record("words", "#heading-story");
      await touch(button("Edit this passage"));
      await page
        .getByRole("textbox", { name: "Private passage", exact: true })
        .fill(richEdit);
      await touch(button("Preview passage"));
      await expect(button("Confirm passage edit")).toBeVisible();
      await record("preview", "#heading-story");
      await touch(button("Confirm passage edit"));
      await expect(page.locator("#passage-story")).toContainText(richEdit);
      await record("edited", "#heading-story");
      return;
    }
    await touch(contrast);
    await touch(button("See my words"));
    await expect(page.locator("#passage-blind_spots blockquote")).toHaveCount(
      2,
    );
    await record("contrast", "#heading-blind_spots");
    await touch(story);
    await expect(page.locator("#passage-story")).toContainText(richEdit);
    await touch(button("Remove"));
    await touch(button("Remove passage"));
    await expect(page.locator("#section-story")).toContainText("Removed");
    await record("removed", "#heading-story");
  });
}
