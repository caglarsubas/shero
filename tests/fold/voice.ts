import { expect, type Locator, type Page } from "@playwright/test";
import { samples } from "../../packages/contracts/voice";
import { url } from "../services";
import { voiceJourney, type voiceShots } from "../voice-journey";
import type { Fixture } from "./journey";

export async function runVoice(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = page.getByLabel("Your answer");
  const heading = page.locator("main h1");
  async function record(
    name: (typeof voiceShots)[number],
    target: Locator = heading,
  ) {
    await expect(target).toBeVisible();
    await target.evaluate((node) =>
      node.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await capture(page, name);
  }
  return voiceJourney(async () => {
    await page.goto(`${url}/join`);
    await touch(button("Start as member A"));
    await touch(page.getByRole("link", { name: "Resume interview" }));
    await expect(field).toBeEditable();
    await expect(page.locator("#voice-notice")).toContainText(
      "Microphone access was denied",
    );
    await record("denied", page.locator("#voice-notice"));
    await touch(button("Talk"));
    await record("consent", button("Allow simulated voice"));
    await touch(button("Allow simulated voice"));
    await touch(button("Show partial"));
    await expect(page.getByTestId("partial")).toContainText("I want a");
    await record("caption", page.getByTestId("partial"));
    await touch(button("Edit full sample"));
    await expect(field).toHaveValue(samples.commitment.text);
    await expect(button("Finish")).toBeDisabled();
    await record("draft", field);
    await field.fill("I want commitment.");
    await touch(button("Pause"));
    await expect(heading).toHaveText("Take your time.");
    await expect(field).toHaveCount(0);
    await record("paused");
    await touch(button("Resume"));
    await expect(field).toHaveValue("I want commitment.");
    await touch(button("Send answer"));
    await expect(heading).toContainText("You mentioned commitment");
    await record("followup");
    await touch(button("Talk"));
    await touch(button("Show partial"));
    await expect(page.getByTestId("partial")).toContainText("I run on");
    await touch(button("I’m done"));
    await expect(heading).toContainText("You mentioned running");
    await record("weekend");
    await touch(button("Finish"));
    await expect(heading).toHaveText("What I heard");
    await expect(page.getByRole("heading", { name: "Saturday" })).toBeVisible();
    await record("review");
  });
}
