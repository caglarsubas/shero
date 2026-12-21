import { expect, type Page } from "@playwright/test";
import { privacyJourney } from "../privacy-journey";
import { url } from "../services";
import type { Fixture } from "./journey";
export async function runPrivacy(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
) {
  const dialog = page.getByRole("dialog");
  const tap = (name: string) =>
    touch(page.getByRole("button", { name, exact: true }));
  async function record(name: string, label: string) {
    await expect(dialog).toContainText(label);
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await capture(page, name);
  }
  return privacyJourney(async (stage) => {
    if (stage === "hide") {
      await page.goto(`${url}/join`);
      await tap("Start as member A");
      await touch(
        page.getByRole("link", { name: "About me", exact: true }).first(),
      );
    } else await page.goto(`${url}/me?step=${stage}`);
    await tap("Privacy controls");
    if (stage === "hide") {
      await record("controls", "Standard");
      await tap("Change visibility");
      await record("visibility", "Turn on incognito?");
      await tap("Turn on incognito");
      await record("hidden", "On hold");
    } else if (stage === "allow") {
      await tap("Preview audience");
      await record("audience", "I enjoy weekend runs");
      await tap("Approve this audience");
      await record("approved", "One audience approved");
    } else if (stage === "request") {
      await tap("Disclosure history");
      await record("history", "One member · Introduction");
      await tap("Back to privacy");
      await tap("Privacy requests");
      await dialog.getByLabel("What do you need?").selectOption("profile");
      await record("correction", "Send request");
      await tap("Send request");
      await record("received", "Response due");
      await tap("Back to privacy");
      await tap("Download my data");
      await tap("Verify as A");
      await record("verify", "Request my copy");
      await tap("Request my copy");
      await record("queued", "Preparing your copy");
    } else {
      await tap("Privacy requests");
      await record("resolved", "Response ready");
      await tap("Back to privacy");
      await tap("Download my data");
      await record("ready", "Your copy is ready");
      await tap("Verify as B");
      await tap("Download JSON");
      await record("denied", "couldn’t verify");
      await tap("Verify as A");
      await tap("Download JSON");
      await expect(dialog).toContainText("Download link used");
    }
  });
}
