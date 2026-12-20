import { expect, type Locator, type Page } from "@playwright/test";
import { pool } from "../../packages/db/core";
import { apiFor, member, reset } from "../helpers";
import { expiringOffer } from "../offer-checks";
import { checkVoiceStep } from "../recovery-journey";
import { input, url } from "../services";

type Interaction = {
  capture: (page: Page, name: string) => Promise<void>;
  touch: (item: Locator) => Promise<void>;
};
export type Fixture = Interaction & {
  changeDisplay: (page: Page) => Promise<void>;
  interruptOffer: (
    page: Page,
    whileAway?: () => Promise<void>,
  ) => Promise<Page>;
};
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function startInterview(page: Page, touch: Interaction["touch"]) {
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
  await page.getByLabel("Your answer").fill(input);
  await touch(button(page, "Send answer"));
  await expect(page.locator("main h1")).toContainText("You mentioned running");
  return { owner, signIn };
}

type RecoveryFixture = Interaction & {
  background: () => Promise<Page>;
  restart: (page: Page) => Promise<Page>;
};

export async function runDraftRecovery(page: Page, fixture: RecoveryFixture) {
  const { capture, touch } = fixture;
  const { owner } = await startInterview(page, touch);
  const { id, prompt } = await owner.get("interviews");
  const draft = "I can meet on weeknights.";
  const field = () => page.getByLabel("Your answer");
  const turns = async () =>
    (
      await pool.query(
        "SELECT id,mode FROM turns WHERE member_id=$1 AND origin='answer'",
        [owner.owner],
      )
    ).rows;
  const original = await turns();
  expect(original).toEqual([{ id: expect.any(String), mode: "text" }]);
  async function checkSaved(status: "active" | "paused") {
    expect(await owner.get("interviews")).toMatchObject({
      id,
      prompt,
      status,
      topic: "Making plans",
      mode: "text",
      last_answer: input,
      turn_count: 1,
      caption: null,
      skipped: [],
      ...(status === "paused" ? { active_clock_running: false } : {}),
    });
    expect(await turns()).toEqual(original);
    expect(
      await page.evaluate(
        (text) =>
          [localStorage, sessionStorage].some((s) =>
            JSON.stringify(s).includes(text),
          ),
        draft,
      ),
    ).toBe(false);
  }
  async function checkDraft() {
    await expect(page.locator("main h1")).toHaveText(prompt);
    await expect(field()).toHaveValue(draft);
    await expect(field()).toBeEditable();
    await expect(button(page, "Finish")).toBeDisabled();
    await checkSaved("active");
  }
  await field().fill(draft);
  await checkDraft();
  await capture(page, "typed-draft");
  // Sample the same lifecycle event, before a server reply can hide a leak.
  await page.evaluate(
    (privateText) => {
      document.addEventListener(
        "visibilitychange",
        () => {
          if (!document.hidden) return;
          const main = document.querySelector("main");
          document.documentElement.dataset.interviewConcealed = String(
            !!main &&
              !main.querySelector("textarea") &&
              !privateText.some((text) => main.textContent?.includes(text)),
          );
        },
        { once: true },
      );
    },
    [prompt, input, draft],
  );
  page = await fixture.background();
  await expect(page.locator("html")).toHaveAttribute(
    "data-interview-concealed",
    "true",
  );
  await expect(
    page.getByText("Draft on this page", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("main h1")).toHaveText("Take your time.");
  await expect(page.locator("main")).toContainText("Your place is saved.");
  await expect(page.locator("main")).not.toContainText(prompt);
  await expect(page.locator("main")).not.toContainText(input);
  await expect(page.locator("main")).not.toContainText(draft);
  await expect(field()).toHaveCount(0);
  await checkSaved("paused");
  await capture(page, "paused");
  await touch(button(page, "Resume"));
  await checkDraft();
  await expect(field()).toBeFocused();
  await capture(page, "resumed");

  // A cold start opens /join. Use the ordinary return path without
  // replacing cookies, restoring a page snapshot or injecting an answer.
  page = await fixture.restart(page);
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-interview-concealed",
    "true",
  );
  const login = button(page, "Start as member A");
  const link = page.getByRole("link", {
    name: "Resume interview",
    exact: true,
  });
  await expect(login.or(link)).toBeVisible();
  if (await login.isVisible()) await touch(login);
  await expect(page.locator("main")).toContainText(
    "Unsent text stays on the original page.",
  );
  await touch(link);
  const resume = button(page, "Resume");
  await expect(resume.or(field())).toBeVisible();
  if (await resume.isVisible()) {
    await expect(
      page.getByText("Draft on this page", { exact: true }),
    ).toHaveCount(0);
    await expect(page.locator("main")).toContainText(
      "Unsent text isn’t saved when this page closes.",
    );
    await touch(resume);
  }
  await expect(page.locator("main h1")).toHaveText(prompt);
  await expect(page.locator("main")).toContainText(input);
  await expect(page.locator("main")).not.toContainText(draft);
  await expect(field()).toHaveValue("");
  await expect(field()).toBeEditable();
  await expect(button(page, "Send answer")).toBeDisabled();
  await checkSaved("active");
  await capture(page, "restarted");
  return [
    "Typed draft disabled Finish and left the original saved turn unchanged",
    "Backgrounding paused the interview and hid the unsent text",
    "Resume restored the editable draft and focus on the same question in the same page",
    "After a fresh start, the saved answer and question returned once with an empty editor",
  ];
}

export async function runFoldJourney(page: Page, fixture: Fixture) {
  const { capture, touch, changeDisplay, interruptOffer } = fixture;
  const checks: string[] = [];
  function pass(check: string) {
    checks.push(check);
    console.log("PASS", check);
  }
  const { owner, signIn } = await startInterview(page, touch);
  const field = page.getByLabel("Your answer");
  const choose = (name: string) => touch(button(page, name));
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
