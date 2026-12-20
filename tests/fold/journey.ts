import { expect, type Locator, type Page } from "@playwright/test";
import { apiFor, member, reset } from "../helpers";
import { expiringOffer } from "../offer-checks";
import { checkVoiceStep } from "../recovery-journey";
import { input, url } from "../services";

export type Fixture = {
  capture: (page: Page, name: string) => Promise<void>;
  changeDisplay: (page: Page) => Promise<void>;
  interruptOffer: (
    page: Page,
    whileAway?: () => Promise<void>,
  ) => Promise<Page>;
  touch: (item: Locator) => Promise<void>;
};
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

export async function runFoldJourney(page: Page, fixture: Fixture) {
  const { capture, touch, changeDisplay, interruptOffer } = fixture;
  const checks: string[] = [];
  function pass(check: string) {
    checks.push(check);
    console.log("PASS", check);
  }
  async function signIn(p: Page) {
    await p.goto(`${url}/join`);
    await touch(button(p, "Start as member A"));
    await expect(button(p, "Start as member A")).toHaveCount(0);
  }
  await reset(true);
  const owner = await member("A", false);
  await owner.post("interviews", {});
  await signIn(page);
  await expect(page.locator("main h1")).toBeVisible();
  await page.goto(`${url}/interview`);
  const field = page.getByLabel("Your answer");
  const choose = (name: string) => touch(button(page, name));
  await field.fill(input);
  await choose("Send answer");
  await expect(page.locator("main h1")).toContainText("You mentioned running");
  await choose("Talk");
  await choose("Allow simulated voice");
  const sample = page.getByLabel("Voice sample");
  for (const first of [true, false]) {
    if (!first) await choose("Try again");
    await sample.selectOption("silence");
    await choose("Play answer");
    await expect(first ? button(page, "Type instead") : field).toBeFocused();
    await checkVoiceStep(first ? "voice-miss" : "voice-type");
  }
  await expect(field).toHaveValue("");
  pass(
    "Two simulated misses restored text on the same question with one saved turn",
  );
  await choose("Talk");
  await sample.selectOption("plans");
  await choose("Show partial");
  await expect(page.getByText(/Unsent caption/).first()).toBeVisible();
  await choose("Mute");
  await expect(button(page, "Type instead")).toBeFocused();
  await checkVoiceStep("voice-muted");
  await choose("Type instead");
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("I can meet");
  await checkVoiceStep("voice-draft");
  await capture(page, "draft");
  await changeDisplay(page);
  await expect(field).toHaveValue("I can meet");
  await expect(button(page, "Finish")).toBeDisabled();
  await capture(page, "draft-continued");
  await choose("Pause");
  await expect(
    page.getByText("Draft on this page", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText("I can meet");
  await choose("Resume");
  await expect(field).toHaveValue("I can meet");
  await expect(field).toBeFocused();
  await checkVoiceStep("voice-draft");
  await choose("Discard draft");
  await expect(field).toHaveValue("");
  await checkVoiceStep("voice-draft");
  pass(
    "Muted partial survived in this tab, pause and resume. Discard kept only the original answer",
  );
  // Leave the interview before resetting the separate, fixed-clock proposal.
  await page.goto(`${url}/join`);
  page = await expiringOffer(page, {
    signIn,
    touch,
    interruptOffer,
    pass: (_, message) => pass(message),
    async capture(p, step, controls) {
      for (const name of controls) {
        const role = [
          "Review my decision",
          "Safety Center",
          "Check my readiness",
        ].includes(name)
          ? "link"
          : "button";
        const target = p.getByRole(role, { name, exact: true }).last();
        await expect(target).toBeVisible();
        // Measure in CSS pixels before WebView scales coordinates into
        // the host surface (44px can round to 43.999969 in a remote box).
        const size = await target.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return Math.min(rect.width, rect.height);
        });
        expect(size, name).toBeGreaterThanOrEqual(44);
      }
      await capture(p, step);
    },
  });
  const blocks = (await owner.get("me/controls")).blocked;
  await touch(page.getByRole("link", { name: "Safety Center", exact: true }));
  await expect(page.locator("main h1")).toHaveText("Safety Center");
  await capture(page, "safety");
  await page.getByRole("combobox", { name: "Concern" }).selectOption("scam");
  await choose("Save safety report");
  const receipt = page.getByRole("heading", {
    name: /Safety report saved locally/,
  });
  await expect(receipt).toBeFocused();
  const { cases } = await apiFor("safety").get("safety/cases");
  expect(cases).toHaveLength(1);
  expect(cases[0].category).toBe("scam");
  const short = cases[0].id.slice(0, 8);
  await expect(receipt).toContainText(short);
  await page.reload();
  await touch(page.getByRole("link", { name: "Check my reports" }));
  const reports = page.getByRole("region", { name: "Your reports" });
  await expect(reports).toContainText(short);
  await expect(reports).toContainText("Awaiting response");
  await expect(reports).not.toContainText(/scam|Member D/i);
  expect((await owner.get("me/controls")).blocked).toEqual(blocks);
  expect((await apiFor("D").get("operations/appeals")).reports).toEqual([]);
  pass(
    "After closure the same private safety receipt survived reload, without a block or disclosure to D",
  );
  return checks;
}
