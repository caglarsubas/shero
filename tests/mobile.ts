import { adb, serial, checkForeground } from "./android/device";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import {
  _android,
  webkit,
  devices,
  expect,
  type Page,
  type Locator,
} from "@playwright/test";
import { config } from "../packages/db/config";
import { pool } from "../packages/db/core";
import { apiFor, reset, advance } from "./helpers";
import { checkSetupStep, type SetupStep } from "./setup-journey";
import {
  checkVoiceStep,
  watchSharing,
  type VoiceStep,
  type ReasonStep,
} from "./recovery-journey";
import { offered } from "./connect";
import { deadlineJourney, type DeadlineStep } from "./deadline-journey";
import { input, startWeb, startWorker, stop, url } from "./services";

if (!config.test || config.slot !== "mobile")
  throw Error("ISOLATED_MOBILE_DB_REQUIRED");
const dir = ".local/mobile";
const button = (page: Page | Locator, name: string) =>
  page.getByRole("button", { name, exact: true });
const link = (page: Page | Locator, name: string) =>
  page.getByRole("link", { name, exact: true });
const checks: string[] = [];
const captures: string[] = [];
const androidLayout: Record<string, number> = {};
const pass = (name: string) => {
  checks.push(name);
  console.log("PASS", name);
};
let android: Page;
const platform = (p: Page) => (p === android ? "android" : "iphone-webkit");
async function touch(item: Locator) {
  const page = item.page();
  if (page !== android) return item.tap();
  // Android WebView has a system-managed browser context. Emit touch input
  // in the page viewport after Playwright has checked visibility and hit testing.
  await page.evaluate(() => {
    if (
      document.activeElement instanceof HTMLInputElement ||
      document.activeElement instanceof HTMLTextAreaElement
    )
      document.activeElement.blur();
  });
  await wait(300);
  await item.evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await item.click({ trial: true });
  await wait(320);
  await androidTouch(item);
}
async function androidTouch(item: Locator) {
  const box = await item.boundingBox();
  if (!box) throw Error("TARGET_MOVED");
  const session = await android.context().newCDPSession(android);
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await session.detach();
  }
  await wait(250);
}
async function capture(p: Page, name: string, target?: Locator) {
  await p.evaluate(async () => {
    await document.fonts.ready;
    document.querySelector<HTMLElement>(":focus")?.blur();
    window.scrollTo(0, 0);
  });
  if (target)
    await target.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await wait(350);
  await saveScreen(p, name);
}
async function saveScreen(p: Page, name: string) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  const file = `${platform(p)}-${name}.png`;
  if (p === android) {
    checkForeground();
    await writeFile(`${dir}/${file}`, adb("exec-out", "screencap", "-p"));
  } else await p.screenshot({ path: `${dir}/${file}` });
  captures.push(file);
  console.log("Captured", file);
}
async function visibleTarget(item: Locator) {
  const box = await item.evaluate((el) => {
    const { x, y, width, height, right, bottom } = el.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    return {
      x,
      y,
      width,
      height,
      right,
      bottom,
      onScreen:
        x >= left &&
        y >= top &&
        right <= left + (viewport?.width ?? innerWidth) &&
        bottom <= top + (viewport?.height ?? innerHeight),
      hit: el.contains(
        document.elementFromPoint(x + width / 2, y + height / 2),
      ),
    };
  });
  expect(box).toMatchObject({ onScreen: true, hit: true });
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  return box;
}
// The dedicated host fills the screen below the status bar. Recheck
// physical input as well as CDP events, before submitting any answers.
const taps: {
  target: string;
  position: string;
  requested: string;
  checked: boolean;
}[] = [];
async function nativeChoices(panel: Locator) {
  const windowDump = () => adb("shell", "dumpsys", "window").toString();
  const top = Number(
    windowDump().match(
      /type=statusBars frame=\[0,0\]\[\d+,(\d+)\] visible=true/,
    )?.[1],
  );
  if (!top) throw Error("Expected a visible Android status bar");
  for (const target of ["circle", "label"])
    for (const position of ["start", "center"])
      for (const name of ["Weekdays", "Weekends", "Weeknights"]) {
        const radio = panel.getByRole("radio", { name, exact: true });
        await expect(radio).not.toBeChecked();
        if (position === "start")
          await panel.evaluate((el) => el.scrollIntoView({ block: "start" }));
        else
          await radio.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await wait(350);
        const [x, y] = await radio.evaluate((el, which) => {
          const label = el.closest("label");
          if (!label) throw Error("Missing radio label");
          const box = (which === "circle" ? el : label).getBoundingClientRect();
          const x = box.x + box.width / 2,
            y = box.y + box.height / 2;
          if (!label.contains(document.elementFromPoint(x, y)))
            throw Error("Target obscured");
          return [
            Math.round(x * devicePixelRatio),
            Math.round(y * devicePixelRatio),
          ];
        }, target);
        if (
          !windowDump()
            .split("\n")
            .find((line) => line.includes("mCurrentFocus"))
            ?.includes("local.shero.uat")
        )
          throw Error("Wrong foreground");
        adb("shell", "input", "tap", String(x), String(y + top));
        await expect(radio).toBeChecked();
        await expect(panel.getByRole("radio", { checked: true })).toHaveCount(
          2,
        );
        taps.push({ target, position, requested: name, checked: true });
      }
  pass(
    "Android native input selected all 12 requested times across circles, labels and two scroll positions.",
  );
}
async function answerWithKeyboard(field: Locator) {
  // The regular helpers blur or scroll before tapping. Neither is allowed
  // between focusing this field and submitting the answer.
  const height = () =>
    android.evaluate(() => window.visualViewport?.height ?? innerHeight);
  const keyboardShown = () =>
    adb("shell", "dumpsys", "input_method")
      .toString()
      .includes("mInputShown=true");
  const before = await height();
  await visibleTarget(field);
  await androidTouch(field);
  await expect(field).toBeFocused();
  await expect.poll(keyboardShown).toBe(true);
  await expect
    .poll(height, {
      message:
        "Expected the docked Android keyboard. If Gboard shows a stylus toolbar, turn off Write in text fields on the test emulator.",
    })
    .toBeLessThan(before - 100);
  await android.keyboard.insertText(input);
  await expect(field).toHaveValue(input);
  const send = button(android, "Send answer");
  await expect(send).toBeEnabled();
  await expect(async () => {
    await visibleTarget(field);
    await visibleTarget(send);
  }).toPass({ timeout: 3000 });
  await saveScreen(android, "keyboard");
  await expect(field).toBeFocused();
  expect(keyboardShown()).toBe(true);
  const answer = await visibleTarget(field);
  const submit = await visibleTarget(send);
  androidLayout.initialHeight = before;
  androidLayout.heightWithKeyboard = await height();
  androidLayout.answerTop = answer.y;
  androidLayout.sendBottom = submit.bottom;
  await androidTouch(send);
}
async function checkCorrection() {
  const heading = android.getByRole("heading", { name: "Check your changes" });
  await expect(heading).toBeVisible();
  // Clear WebView's previous touch highlight on the non-action heading.
  // Neither the selected changes nor the confirmation button is touched here.
  await androidTouch(heading);
  await saveScreen(android, "correction");
  const revise = await visibleTarget(button(android, "Revise"));
  const cancel = await visibleTarget(button(android, "Cancel"));
  const gap = Math.max(cancel.x - revise.right, cancel.y - revise.bottom);
  expect(gap).toBeGreaterThanOrEqual(12);
  androidLayout.reviseWidth = revise.width;
  androidLayout.reviseHeight = revise.height;
  androidLayout.cancelWidth = cancel.width;
  androidLayout.cancelHeight = cancel.height;
  androidLayout.actionGap = gap;
}
async function signIn(p: Page, actor: string) {
  await p.goto(`${url}/join`);
  if (actor === "A") await touch(button(p, "Start as member A"));
  else {
    await touch(p.getByText("Try another local account", { exact: true }));
    await p.getByLabel("Fictional session").selectOption(actor);
    await touch(button(p, "Open session"));
  }
  await expect(button(p, "Start as member A")).toHaveCount(0);
  await expect(p.locator("main h1")).toBeVisible();
}
async function intake(p: Page) {
  await p.goto(`${url}/join`);
  await expect(button(p, "Start as member A")).toBeVisible();
  await capture(p, "welcome");
  await signIn(p, "A");
  await touch(button(p, "Redeem invitation"));
  for (const label of [
    "I control this local account",
    "Washington, DC",
    "18 or older",
    "I agree to service processing",
  ]) {
    const box = p.getByLabel(label);
    await touch(box);
    await expect(box).toBeChecked();
  }
  await touch(button(p, "Start typing"));
  const field = p.getByLabel("Your answer");
  await expect(field).toBeVisible();
  await capture(p, "interview");
  if (p === android) await answerWithKeyboard(field);
  else {
    await field.fill(input);
    await touch(button(p, "Send answer"));
  }
  const saved = p.getByText(/Saved answer/);
  await expect(saved).toBeVisible();
  await expect(saved).toContainText(input);
  const summary = p.locator(".interview-progress > summary");
  await expect(summary).toContainText("2 of 5 answered");
  await touch(summary);
  await expect(
    p.getByRole("list", { name: "Core topics" }).getByRole("listitem"),
  ).toHaveCount(5);
  await expect(p.getByRole("timer")).not.toHaveText("0:00 active");
  await capture(p, "progress", p.locator(".interview-progress"));
  await touch(summary);
  pass(
    platform(p) +
      " saved answer covers two core topics, all five visible on demand",
  );
  const owner = apiFor("A");
  const unsent = "I can meet on weeknights.";
  await field.fill(unsent);
  await touch(button(p, "Pause"));
  await expect(
    p.getByText("Draft on this page", { exact: true }),
  ).toBeVisible();
  await expect(p.locator("main")).not.toContainText(unsent);
  expect((await owner.get("me/home")).interview).toMatchObject({
    status: "paused",
    last_answer: input,
  });
  await capture(p, "draft-pause", p.locator("main h1"));
  await touch(button(p, "Resume"));
  await expect(field).toHaveValue(unsent);
  await expect(button(p, "Finish")).toBeDisabled();
  await touch(button(p, "Discard draft"));
  await expect(field).toHaveValue("");
  expect((await owner.get("me/home")).interview?.last_answer).toBe(input);
  pass(
    platform(p) +
      " paused with a hidden unsent draft, resumed and discarded it without a second answer",
  );
  await recoverVoice(p, field);
  await touch(p.getByLabel("Prepare a private reflection"));
  await expect(p.getByLabel("Prepare a private reflection")).toBeChecked();
  await touch(button(p, "Finish"));
  await expect(
    p.getByRole("heading", { name: "Saturday", exact: true }),
  ).toBeVisible();
  await expect(p.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "ready",
    { timeout: 15000 },
  );
  const previous = await owner.get("me/report");
  const priorProfile = await owner.get("me/profile");
  await touch(link(p, "My report"));
  await touch(button(p, "Edit reflection"));
  const observation = p.getByLabel("Private observation");
  const edited = "I like a quiet start to the weekend.";
  await observation.fill(edited);
  await touch(button(p, "Preview edit"));
  const editHeading = p.getByRole("heading", { name: "Check your edit" });
  await expect(editHeading).toBeFocused();
  await expect(p.getByText(edited, { exact: true })).toBeVisible();
  await capture(p, "reflection-edit", editHeading);
  await touch(button(p, "Revise"));
  await expect(observation).toHaveValue(edited);
  await touch(button(p, "Cancel"));
  await expect(button(p, "Edit reflection")).toBeFocused();
  expect(await owner.get("me/report")).toEqual(previous);
  expect(await owner.get("me/profile")).toEqual(priorProfile);
  await touch(link(p, "Back to review"));
  pass(
    platform(p) +
      " private reflection preview, revise and cancel preserved report and profile",
  );
  await touch(button(p, "Change a detail"));
  const draft = p.getByLabel("What should I change?");
  const correction = "I can travel 30 minutes.";
  await draft.fill(correction);
  await touch(button(p, "Preview changes"));
  if (p === android) {
    await checkCorrection();
    await androidTouch(button(p, "Revise"));
    await expect(draft).toHaveValue(correction);
    await touch(button(p, "Preview changes"));
    await expect(button(p, "Revise")).toBeVisible();
    await touch(button(p, "Cancel"));
    await expect(p.getByRole("heading", { name: "20 minutes" })).toBeVisible();
    await expect(p.getByRole("heading", { name: "30 minutes" })).toHaveCount(0);
    await touch(button(p, "Change a detail"));
    await expect(draft).toHaveValue("");
    await draft.fill(correction);
    await touch(button(p, "Preview changes"));
  }
  await touch(button(p, "Confirm selected changes"));
  await expect(p.getByRole("heading", { name: "30 minutes" })).toBeVisible();
  await p.reload();
  await expect(p.getByRole("heading", { name: "30 minutes" })).toBeVisible();
  // Each intake starts with fresh fixtures, before the paired exercise.
  // A successful reload must not depend on a second sign-in.
  const { rows } = await pool.query(
    `SELECT count(*)::int AS logins FROM session_receipts r
     JOIN sessions s ON s.id = r.session_id
     WHERE s.member_id = $1 AND r.method = 'POST'`,
    [apiFor("A").owner],
  );
  expect(rows[0].logins).toBe(1);
  const recap = p.getByRole("region", { name: "Your private summary" });
  await expect(recap).toContainText("You run on Saturdays.");
  await expect(recap).toContainText("travel 30 minutes");
  await expect(recap).not.toContainText(/20 minutes|Sunday/);
  await capture(p, "review");
  const running = p.getByRole("region", { name: "Running", exact: true });
  await touch(recap.getByRole("link", { name: /See source for Running/ }));
  await expect(running).toBeInViewport();
  await touch(running.getByLabel(/May share/));
  await touch(running.getByTestId("confirm-fact"));
  await expect(running.getByText("Stop sharing")).toBeVisible();
  await touch(button(p, "Preview introduction"));
  const portrait = p.getByRole("dialog");
  await expect(portrait.getByTestId("portrait-content")).toContainText(
    "I enjoy weekend runs",
  );
  await expect(portrait).not.toContainText(
    /Saturday|Sunday|travel|minutes|ROUTE-X/,
  );
  await capture(p, "portrait");
  await touch(button(p, "Close"));
  await touch(button(p, "Talk to Shero"));
  await touch(link(p, "Who can see what?"));
  const share = p.getByRole("region", { name: "In an introduction" });
  await expect(share).toContainText("I enjoy weekend runs");
  await expect(p.getByRole("region", { name: "For matching" })).toContainText(
    "No interview answers approved",
  );
  await expect(p.locator("main")).not.toContainText(
    /Saturday|Sunday|30 minutes/,
  );
  await capture(p, "audience");
  await touch(button(p, "Stop sharing"));
  await expect(share).toContainText("No wording approved.");
  await p.reload();
  await expect(share).toContainText("No wording approved.");
  await expect(p.getByRole("region", { name: "Only you" })).toContainText(
    "Running",
  );
  await capture(p, "withdrawn");
  await touch(button(p, "Preview introduction"));
  await expect(portrait).toContainText("No wording approved.");
  await expect(portrait).not.toContainText("weekend runs");
  await touch(button(p, "Close"));
  pass(
    platform(p) +
      " checks saved choices from the orb and withdraws sharing through reload and preview",
  );
  await touch(link(p, "Photos and verification"));
  await expect(
    p.getByRole("complementary", { name: "Photo example" }),
  ).toContainText("work badges");
  await capture(p, "photo-guide");
  pass(
    platform(p) +
      " corrected summary, source link, approved words only and illustrated photo guidance",
  );
  pass(
    platform(p) +
      " single sign-in, invitation, consent, typed answer, opted-in report, correction and reload",
  );
  await p.goto(`${url}/home`);
  const setup = p.getByRole("region", { name: "Search setup" });
  await expect(setup.getByText("No answer", { exact: true })).toHaveCount(2);
  await expect(setup.getByText("Matching off", { exact: true })).toHaveCount(1);
  await expect(link(setup, "Photos and verification")).toBeVisible();
  await expect(link(setup, "Meeting preferences")).toBeVisible();
  await capture(p, "search-setup", p.locator("main h1"));
  await touch(link(setup, "Review my details"));
  await expect(
    p.getByRole("heading", { name: "Your essentials", exact: true }),
  ).toBeInViewport();
  pass(
    platform(p) +
      " Home separates two missing answers and private travel, and opens essentials directly",
  );
  const panel = p.getByRole("region", { name: "Your essentials" });
  await expect(panel.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(button(p, "Preview answers")).toBeDisabled();
  for (const name of ["A committed relationship", "Weeknights"]) {
    const option = panel.getByRole("radio", { name, exact: true });
    const label = panel
      .locator("label")
      .filter({ has: p.getByRole("radio", { name, exact: true }) });
    await touch(label);
    await expect(option).toBeChecked();
  }
  if (p === android) await nativeChoices(panel);
  await capture(p, "essentials", panel);
  await touch(button(p, "Preview answers"));
  await expect(panel).toContainText("I can meet on weeknights.");
  await expect(panel).not.toContainText(/Saturday|Sunday|30 minutes/);
  await capture(p, "answers", panel);
  await touch(button(p, "Revise answers"));
  await expect(panel.getByLabel("Weeknights", { exact: true })).toBeChecked();
  await touch(button(p, "Preview answers"));
  await touch(button(p, "Save privately"));
  await expect(panel.getByText("Matching off", { exact: true })).toHaveCount(3);
  await p.reload();
  await touch(button(p, "Review essentials"));
  await expect(panel.getByRole("radio")).toHaveCount(0);
  await expect(panel.getByText("Matching off", { exact: true })).toHaveCount(3);
  await expect(panel).toContainText("30 minutes");
  await capture(p, "essentials-saved", panel);
  const approved = await apiFor("A").get("me/profile");
  expect(approved.review).toMatchObject({
    missing_required: [],
    matching: [],
    portrait: [],
  });
  await touch(panel.getByRole("link", { name: /Time to meet/ }));
  const when = p.getByRole("region", { name: "Time to meet", exact: true });
  await expect(when).toBeInViewport();
  await expect(when).toContainText("I can meet on weeknights");
  const source = approved.review.facts.find((f) => f.field === "availability");
  if (!source) throw Error("Missing availability");
  await expect(when.locator("time")).toHaveCount(3);
  expect(
    await when
      .locator("time")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("datetime")),
      ),
  ).toEqual([
    source.source_saved_at,
    source.confirmed_at,
    source.source_expires_at,
  ]);
  await expect(when).toContainText("Expires");
  await capture(p, "source-dates", when);
  pass(
    `${platform(p)} saved, confirmed and expiry dates match the private source`,
  );
  pass(
    platform(p) +
      " fills the two missing essentials after early Finish, revises and saves privately through reload",
  );
  await touch(button(p, "Choose matching details"));
  const options = p.getByRole("region", { name: "What can Shero use?" });
  await expect(options.getByRole("checkbox", { checked: true })).toHaveCount(0);
  const labels = options.locator("label");
  await expect(labels).toHaveCount(3);
  for (const label of await labels.all()) await touch(label);
  await expect(options.getByRole("checkbox", { checked: true })).toHaveCount(3);
  await capture(p, "matching", options);
  await touch(button(p, "Preview matching changes"));
  const changes = p.getByRole("region", { name: "Check matching changes" });
  await expect(changes).toContainText("30 minutes");
  await expect(changes).not.toContainText(/Saturday|Sunday/);
  expect(await owner.get("me/profile")).toEqual(approved);
  await capture(p, "matching-preview", changes);
  await touch(button(p, "Revise choices"));
  await expect(options.getByRole("checkbox", { checked: true })).toHaveCount(3);
  await touch(button(p, "Preview matching changes"));
  await touch(button(p, "Save matching choices"));
  await expect(panel).toContainText("3 of 3 approved");
  await p.reload();
  await touch(button(p, "Review essentials"));
  await expect(panel).toContainText("3 of 3 approved");
  await capture(p, "matching-saved", panel);
  const audience = await owner.get("me/profile/audience");
  expect(audience.matching.map((f) => f.value).sort()).toEqual([
    "30 minutes",
    "A committed relationship",
    "Weeknights",
  ]);
  expect(audience.wording).toEqual([]);
  expect((await owner.get("me/home")).search).toBe("setup");
  pass(
    platform(p) +
      " three matching decisions survive reload with an empty portrait and search still off",
  );
  await completeSetup(p);
  await p.goto("about:blank");
}

// WebView exposes the browser accessibility tree over its local debugging
// session. Check specific controls and save only a count, never the tree.
const androidControls: Record<string, number> = {};
async function checkAndroidControls(
  p: Page,
  step: VoiceStep | ReasonStep | DeadlineStep,
  names: string[],
) {
  if (p !== android) return;
  const session = await p.context().newCDPSession(p);
  try {
    const { nodes } = await session.send("Accessibility.getFullAXTree");
    for (const name of names)
      expect(
        nodes.some(
          (n) =>
            !n.ignored &&
            n.name?.value === name &&
            ["button", "textbox", "link"].includes(String(n.role?.value)),
        ),
        `Expected accessible control ${name} at ${step}`,
      ).toBe(true);
    androidControls[step] = names.length;
  } finally {
    await session.detach();
  }
}

async function recoverVoice(p: Page, field: Locator) {
  const prompt = p.locator("main h1");
  const question = await prompt.innerText();
  const select = p.getByLabel("Voice sample");
  const checkpoint = async (
    step: VoiceStep,
    controls: string[],
    target: Locator = prompt,
  ) => {
    await expect(prompt).toHaveText(question);
    await checkVoiceStep(step);
    await checkAndroidControls(p, step, controls);
    await capture(p, step, target);
  };
  await touch(button(p, "Talk"));
  await expect(p.getByRole("dialog")).toContainText(/no microphone/i);
  await touch(button(p, "Allow simulated voice"));
  for (const retry of [false, true]) {
    if (retry) await touch(button(p, "Try again"));
    await select.selectOption("silence");
    await touch(button(p, "Play answer"));
    if (!retry) {
      await expect(button(p, "Try again")).toBeVisible();
      await expect(button(p, "Type instead")).toBeVisible();
      await expect(button(p, "Type instead")).toBeFocused();
      await expect(button(p, "Type instead")).toHaveAccessibleDescription(
        /I missed that.*You mentioned running/,
      );
      await checkpoint("voice-miss", ["Try again", "Type instead"]);
    }
  }
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  await expect(field).toHaveAccessibleDescription(/You mentioned running/);
  await checkpoint("voice-type", ["Your answer", "Talk"]);
  pass(
    platform(p) +
      " two missed synthetic clips offer typing, then focus the original question with one saved answer",
  );
  await touch(button(p, "Talk"));
  await select.selectOption("plans");
  await touch(button(p, "Show partial"));
  const caption = p.getByRole("status").filter({ hasText: /Unsent caption/ });
  await expect(caption).toContainText("I can meet");
  await expect(button(p, "Finish")).toBeDisabled();
  await checkpoint(
    "voice-partial",
    ["Mute", "Type instead"],
    p.locator(".voice-panel"),
  );
  await touch(button(p, "Mute"));
  await expect(button(p, "Mute")).toHaveCount(0);
  await expect(caption).toContainText("I can meet");
  await expect(button(p, "Type instead")).toBeFocused();
  await expect(button(p, "Type instead")).toHaveAccessibleDescription(
    /I can meet/,
  );
  await checkpoint("voice-muted", ["Type instead"]);
  await touch(button(p, "Type instead"));
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("I can meet");
  await expect(button(p, "Finish")).toBeDisabled();
  await checkpoint("voice-draft", ["Your answer", "Discard draft"]);
  await touch(button(p, "Discard draft"));
  await expect(field).toHaveValue("");
  pass(
    platform(p) +
      " muted partial moves to typing and is discarded without saving a second turn",
  );
}

async function reviewReason(p: Page) {
  const verify = await watchSharing();
  const heading = (name: string) =>
    p.getByRole("heading", { name, exact: true });
  const go = button(p, "Preview relationship goal");
  const review = heading("A reason to introduce you");
  const preview = heading("Check this wording");
  const step = async (
    name: ReasonStep,
    target: Locator,
    controls: string[],
  ) => {
    await expect(target).toBeVisible();
    await verify(name);
    await checkAndroidControls(p, name, controls);
    // Let WebView finish the previous tap highlight before framing the result.
    if (p === android) await wait(650);
    await capture(p, name, target);
  };
  await touch(link(p, "Review sharing choices"));
  await expect(review).toBeVisible();
  await touch(go);
  await expect(p.locator("main")).toContainText(
    "You both want a committed relationship.",
  );
  for (const name of ["Cancel preview", "Allow this wording"]) {
    await expect(button(p, name)).toBeInViewport({ ratio: 1 });
  }
  await step("reason-preview", preview, [
    "Cancel preview",
    "Allow this wording",
  ]);
  await touch(button(p, "Cancel preview"));
  await expect(go).toBeEnabled();
  await step("reason-cancel", review, ["Preview relationship goal"]);
  await touch(go);
  await touch(button(p, "Allow this wording"));
  await step("reason-approved", heading("Sharing approved"), [
    "Stop sharing goal",
  ]);
  async function inspectPortrait(approved: boolean) {
    await touch(button(p, "Preview introduction"));
    const dialog = p.getByRole("dialog");
    const contents = dialog.getByTestId("portrait-content");
    await expect(
      contents.getByRole("img", { name: "Shared park portrait" }),
    ).toBeVisible();
    await expect(contents).toContainText(
      approved
        ? "I’m looking for a committed relationship"
        : "No wording approved.",
    );
    await expect(contents).not.toContainText(
      /You both|weeknights|minutes|Saturday|reflection/i,
    );
    if (!approved)
      await expect(contents).not.toContainText("committed relationship");
    await step(approved ? "reason-portrait" : "reason-private", dialog, [
      "Close",
    ]);
    await touch(button(dialog, "Close"));
    await expect(button(p, "Preview introduction")).toBeFocused();
  }
  await inspectPortrait(true);
  await touch(button(p, "Stop sharing goal"));
  await expect(heading("Sharing stopped")).toBeVisible();
  await capture(p, "reason-stopped", heading("Sharing stopped"));
  await inspectPortrait(false);
  pass(
    platform(p) +
      " confirms the portrait before and after withdrawal without changing matching",
  );
  await touch(link(p, "Check readiness"));
  await expect(p.getByText("Introductions are on hold.")).toBeVisible();
  await p.reload();
  await expect(p.getByText("Introductions are on hold.")).toBeVisible();
  await step("reason-withdrawn", heading("Before you start looking"), [
    "Review sharing choices",
  ]);
  pass(
    platform(p) +
      " previews, cancels, approves and withdraws only the goal sentence, with search still off",
  );
}

async function completeSetup(p: Page) {
  async function checkpoint(step: SetupStep, target?: Locator) {
    await checkSetupStep(step);
    // Let transient save notices clear before capturing the controls below.
    await p.evaluate(() =>
      Promise.allSettled(
        Array.from(document.querySelectorAll(".message span")).flatMap((el) =>
          el.getAnimations().map((animation) => animation.finished),
        ),
      ).then(() => undefined),
    );
    await capture(p, step, target);
  }
  const heading = (name: string) =>
    p.getByRole("heading", { name, exact: true });
  const photoLink = link(p, "Photos and verification");
  const ready = p.getByRole("button", { name: /My intent is current/ });
  await touch(link(p, "Check setup"));
  await touch(photoLink);
  await touch(button(p, "Add Park"));
  const share = p.getByLabel("Share Park");
  await expect(share).not.toBeChecked();
  await touch(button(p, "Start simulated checks"));
  await expect(p.getByText("Capture failed", { exact: true })).toBeVisible();
  await checkpoint("photo-failed", p.locator("#check-results"));
  await touch(button(p, "Request an appeal"));
  await expect(p.getByText("Appeal pending", { exact: true })).toBeVisible();
  await p.reload();
  await expect(p.getByText("Appeal pending", { exact: true })).toBeVisible();
  await checkpoint("photo-appeal", p.locator("#check-results"));
  await touch(button(p, "Retry capture"));
  await expect(heading("Your lead is still private")).toBeVisible();
  await expect(share).not.toBeChecked();
  await checkpoint("photo-private", p.locator("#check-results"));
  await touch(button(p, "Review lead sharing"));
  await touch(share);
  await expect(heading("Photo setup complete")).toBeVisible();
  await checkpoint("photo-shared", p.getByRole("article", { name: "Park" }));
  pass(
    platform(p) +
      " failed capture, persisted appeal, successful retry and separate lead sharing",
  );
  await touch(link(p, "Return Home").first());
  await expect(ready).toHaveCount(0);
  await touch(
    link(
      p.getByRole("region", { name: "Search setup" }),
      "Meeting preferences",
    ),
  );
  await p.locator('[name="gender"]').selectOption("woman");
  await p.getByLabel("My age").fill("30");
  await expect(p.locator('[name="smokes"]')).toHaveValue("unknown");
  const choose = async (name: string) =>
    touch(p.getByRole("checkbox", { name, exact: true }));
  await choose("Man");
  await p.getByLabel("Minimum age").fill("28");
  await p.getByLabel("Maximum age").fill("38");
  await p.locator('[name="home_zone"]').selectOption("east");
  await choose("West DC");
  await choose("Saturday 6–8 pm");
  const review = button(p, "Review preferences");
  await touch(review);
  const dialog = p.getByRole("dialog");
  await expect(dialog).toContainText("Check your meeting choices");
  await expect(dialog).toContainText("Outside your travel limit");
  await expect(dialog).toContainText("Outside your availability");
  await expect(
    button(dialog, "Allow matching and keep search off"),
  ).toBeVisible();
  await expect(button(p, "Confirm and allow matching")).toHaveCount(0);
  await checkpoint("preferences-conflict");
  await touch(button(p, "Edit areas"));
  for (const label of [
    "West DC",
    "Central DC",
    "Saturday 6–8 pm",
    "Monday 6–8 pm",
  ])
    await choose(label);
  await touch(review);
  await expect(dialog).toContainText("Fits your travel limit");
  await expect(dialog).toContainText("Fits your availability");
  await checkpoint("preferences-preview");
  await touch(button(p, "Confirm and allow matching"));
  await touch(link(p, "Check readiness"));
  const summary = heading("Before you start looking");
  await expect(summary).toBeVisible();
  await expect(p.getByText("Introductions are on hold.")).toBeVisible();
  await expect(ready).toBeVisible();
  await checkpoint("ready-review", summary);
  pass(
    platform(p) +
      " corrects time and area conflicts, saves private preferences and reviews before search",
  );
  await touch(ready);
  await expect(heading("Still looking")).toBeVisible();
  await expect(p.getByText("Introductions are on hold.")).toBeVisible();
  await expect(p.getByText(/There’s no review date yet/)).toBeVisible();
  await checkpoint("looking");
  await touch(button(p, "Pause search"));
  const pause = p.getByRole("region", { name: "Pause choices" });
  await expect(pause.getByRole("checkbox")).toHaveCount(2);
  await expect(pause.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await checkpoint("search-paused");
  await touch(button(p, "Return to setup"));
  await expect(ready).toBeVisible();
  await p.reload();
  await expect(ready).toBeVisible();
  await checkpoint("reconfirm");
  pass(
    platform(p) +
      " starts search explicitly, pauses and stays out of search through return and reload",
  );
  await reviewReason(p);
}

async function attachWebView() {
  attached = await _android.devices({ omitDriverInstall: true });
  const device = attached.find((d) => d.serial() === serial);
  if (!device) throw Error("MISSING_EMULATOR");
  const page = await (
    await device.webView({ pkg: "local.shero.uat" }, { timeout: 15000 })
  ).page();

  page.setDefaultTimeout(10000);
  return page;
}

// An attached Playwright session emulates continuous foreground focus.
// Detach before Home, then reconnect to the same WebView. Only retain a
// boolean confirming that the page was concealed on the actual transition.
async function interruptOffer(p: Page, whileAway?: () => Promise<void>) {
  await p.evaluate(() => {
    const root = document.documentElement;
    delete root.dataset.concealed;
    document.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden) return;
        const content = document.querySelector("main")?.textContent;
        root.dataset.concealed = String(
          content != null &&
            !/Member D|Withdraw|I’d like to meet|Private reason/.test(
              content,
            ) &&
            !document.querySelector("dialog[open]"),
        );
      },
      { once: true },
    );
  });
  if (p === android) {
    checkForeground();
    for (const device of attached) await device.close();
    attached = [];
    adb("shell", "input", "keyevent", "KEYCODE_HOME");
    await expect
      .poll(() =>
        adb("shell", "dumpsys", "activity", "activities")
          .toString()
          .split("* Hist ")
          .some(
            (entry) =>
              entry.split("\n")[0].includes("local.shero.uat/.Rehearsal") &&
              entry.includes("state=STOPPED"),
          ),
      )
      .toBe(true);
    await whileAway?.();
    adb("shell", "am", "start", "-W", "-n", "local.shero.uat/.Rehearsal");
    checkForeground();
    android = await attachWebView();
    p = android;
  } else {
    // Desktop WebKit has no app switcher. Inject visibility events there.
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        value: true,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await whileAway?.();
    await p.evaluate(() => {
      Reflect.deleteProperty(document, "hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  expect(
    await p.evaluate(() => document.documentElement.dataset.concealed),
    "Concealed before suspension",
  ).toBe("true");
  return p;
}

async function expiringOffer(p: Page) {
  await reset();
  const journey = await deadlineJourney();
  function controls() {
    const main = p.locator("main");
    const heading = main.locator("h1");
    const decision = link(p, "Review my decision");
    const accept = button(p, "I’d like to meet");
    const deadline = main.locator("time").first();
    return { main, heading, decision, accept, deadline };
  }
  let { main, heading, decision, accept, deadline } = controls();
  async function checkpoint(
    step: DeadlineStep,
    names: string[],
    target?: Locator,
  ) {
    await journey.check(step);
    await checkAndroidControls(p, step, names);
    if (target) await capture(p, step, target);
    else await saveScreen(p, step);
  }
  await signIn(p, "A");
  await touch(link(p, "View introduction"));
  await expect(heading).toHaveText("Would you like to meet?");
  await expect(deadline).toHaveAttribute("datetime", journey.deadline);
  await expect(main.getByRole("article", { name: /Member D/ })).toBeVisible();
  await checkpoint("offer-deadline", ["Review my decision"], heading);
  await touch(decision);
  await expect(accept).toBeInViewport();
  await expect(button(p, "Pass")).toBeVisible();
  await checkpoint("offer-actions", [
    "I’d like to meet",
    "Pass",
    "Report",
    "Block",
  ]);
  pass(
    platform(p) +
      " opens the reviewed card and reaches the private decision without recording an answer",
  );
  await touch(button(p, "Pass"));
  const dialog = p.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("Pass on this introduction?");
  await expect(dialog.getByRole("combobox")).toHaveValue("");
  await checkpoint("offer-pass", ["Pass", "Cancel"]);
  p = await interruptOffer(p);
  ({ main, heading, decision, accept, deadline } = controls());
  await expect(heading).toHaveText("Would you like to meet?");
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAccessibleDescription(/No answer was sent/);
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await expect(deadline).toHaveAttribute("datetime", journey.deadline);
  // Check the real return position before any capture can move the page.
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect(deadline).toBeInViewport({ ratio: 1 });
  await expect(main.getByText(/No answer was sent/)).toBeInViewport({
    ratio: 1,
  });
  await checkpoint("offer-return", ["Review my decision", "Pass"]);
  pass(
    platform(p) +
      " dismisses an unconfirmed pass, rechecks the card and restores focus without sending a decision",
  );
  await touch(decision);
  await touch(accept);
  await expect(heading).toHaveText("Your answer is saved");
  await expect(deadline).toHaveAttribute("datetime", journey.deadline);
  await expect(main.getByLabel("Message", { exact: true })).toHaveCount(0);
  await checkpoint("offer-yes", ["Withdraw"], heading);
  p = await interruptOffer(p, journey.expire);
  ({ main, heading } = controls());
  await expect(heading).toHaveText("This introduction has closed.");
  await expect(heading).toBeFocused();
  pass(
    platform(p) +
      " returns from an interruption at the deadline with focus on neutral closure",
  );
  for (const reload of [false, true]) {
    if (reload) await p.reload();
    await expect(heading).toHaveText("This introduction has closed.", {
      timeout: 10000,
    });
    await expect(main.getByRole("article")).toHaveCount(0);
    await expect(main).not.toContainText(
      /Member D|Your answer is saved|private yes|30 minutes|declined|expired/i,
    );
    await expect(button(p, "Withdraw")).toHaveCount(0);
    await expect(main.getByLabel("Message", { exact: true })).toHaveCount(0);
    await expect(link(p, "Safety Center")).toBeVisible();
  }
  await checkpoint(
    "offer-expired",
    ["Safety Center", "Check my readiness"],
    heading,
  );
  pass(
    platform(p) +
      " one private yes stays hidden from D and neutral closure survives reload at exactly 48 hours",
  );
  await p.goto("about:blank");
}

async function paired(a: Page, d: Page, staff: Page) {
  const fixture = await offered();
  for (const [p, actor] of [
    [a, "A"],
    [d, "D"],
  ] as const) {
    await signIn(p, actor);
    await p.goto(`${url}/proposal`);
    await expect(button(p, "I’d like to meet")).toBeVisible();
    await capture(p, "proposal");
    const changes = p.getByText("Which of my changes did Shero check?", {
      exact: true,
    });
    if (p === a) {
      await touch(changes);
      const update = p.getByRole("region", {
        name: "How your changes applied",
      });
      await expect(update).toContainText("30 minutes");
      await expect(update).toContainText(
        "At least one meeting area fits your limit",
      );
      await expect(
        update.getByRole("link", { name: /Review travel limit/ }),
      ).toBeVisible();
      await capture(p, "update", update);
      await touch(changes);
    } else {
      await expect(changes).toHaveCount(0);
      await expect(p.locator("main")).not.toContainText("30 minutes");
      pass(
        "A sees the check against the corrected travel limit. D sees no private change.",
      );
    }
    await touch(button(p, "I’d like to meet"));
    if (p === a) {
      await expect(p.locator("main h1")).toHaveText("Your answer is saved");
      await expect(p.getByLabel("Message", { exact: true })).toHaveCount(0);
    }
  }
  await expect(d.getByLabel("Message", { exact: true })).toBeVisible();
  await a.reload();
  pass("separate fictional members, no chat until both accept");
  const first = "How about tea after work?";
  const reply = "Sounds good. Let’s pick a public place.";
  for (const [p, other, message] of [
    [a, d, first],
    [d, a, reply],
  ] as const) {
    await p.getByLabel("Message", { exact: true }).fill(message);
    await touch(button(p, "Send"));
    await expect(other.locator(".thread-log")).toContainText(message, {
      timeout: 11000,
    });
  }
  const [{ id }] = (await fixture.a.get("me/connections")).connections;
  const [slot] = (
    await fixture.a.get(
      `connections/${id}/plans` as `connections/${string}/plans`,
    )
  ).windows;
  for (const p of [a, d]) {
    await expect(p.locator(".thread-log")).toContainText(reply);
    await capture(p, "chat", p.locator("#chat"));
    await p.reload();
    await touch(link(p, "Plan together"));
    await expect(
      p.getByRole("heading", { name: "Make a plan", exact: true }),
    ).toBeInViewport();
    await touch(button(p, "Choose times and places"));
    for (const label of ["Central DC", slot.label])
      await touch(p.getByLabel(label, { exact: true }));
    await touch(button(p, "Save availability"));
    await expect(p.getByText("My private availability")).toBeVisible();
  }
  const draft = d.getByRole("region", { name: "Your draft plan" });
  await expect(button(d, "Suggest this plan")).toBeDisabled();
  await touch(d.getByLabel(slot.label, { exact: true }));
  await expect(button(d, "Suggest this plan")).toBeDisabled();
  await touch(d.getByLabel(/Linden Reading Café/));
  await expect(draft).toContainText(slot.label);
  await expect(draft).toContainText("Linden Reading Café");
  // Let the transient save confirmation clear the draft before capturing it.
  await d.locator(".message").evaluate(async (node) => {
    await Promise.all(
      node
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished),
    );
  });
  await capture(d, "draft-plan", draft);
  expect(
    (await fixture.a.get(`connections/${id}/plans` as const)).suggestion,
  ).toBeNull();
  pass(
    "Plan together opens the choices. D’s exact time and public place stay private until sending.",
  );
  await touch(button(d, "Suggest this plan"));
  await expect(d.getByText("Your suggestion")).toBeVisible();
  await a.reload();
  const proposal = a.getByRole("region", { name: "Make a plan" });
  await expect(proposal).toContainText(slot.label);
  await expect(proposal).toContainText("Linden Reading Café");
  await capture(a, "suggested-plan", proposal);
  await touch(button(a, "Agree to this plan"));
  await expect(a.getByText("Agreed plan", { exact: true })).toBeVisible();
  await a.reload();
  await expect(a.getByText("Agreed plan", { exact: true })).toBeVisible();
  await capture(a, "plan", a.getByRole("region", { name: "Make a plan" }));
  pass(
    "two-way chat, overlapping availability and mutually agreed public plan",
  );
  await advance(12 * 3600);
  for (const [p, answer, note] of [
    [a, "Yes", "I liked the tea."],
    [d, "Unsure", "I need more time."],
  ] as const) {
    await p.reload();
    await touch(link(p, "Private check-in").first());
    await expect(p.locator("main h1")).toHaveText(
      "Did you get a chance to meet?",
    );
    await expect(p.locator("main")).not.toContainText("I liked the tea.");
    await touch(p.getByLabel("Yes, we met"));
    await p.getByLabel("When did you meet?").fill("2027-02-08");
    await touch(button(p, "Save attendance"));
    await touch(p.getByLabel(answer, { exact: true }));
    await p.getByLabel("What stood out?").fill(note);
    await p.getByLabel("What stood out?").blur();
    await touch(button(p, "Save private feedback"));
    await expect(button(p, "Edit feedback")).toBeVisible();
    await p.reload();
    await expect(button(p, "Edit feedback")).toBeVisible();
    await capture(p, "check-in");
  }
  await a.reload();
  await expect(button(a, "Edit feedback")).toBeVisible();
  await expect(a.locator("main")).not.toContainText("I need more time.");
  pass("private yes and unsure feedback separated after refresh");
  await advance(24 * 3600);
  await a.reload();
  const second = a.getByRole("region", { name: "Second date", exact: true });
  await touch(button(a, "Add second date check-in"));
  await touch(a.getByLabel("Yes, we met again", { exact: true }));
  await a.getByLabel("Second date (DC date)").fill("2027-02-09");
  await capture(a, "second-form", second);
  await touch(button(a, "Save second date answer"));
  await expect(button(a, "Edit second date")).toBeVisible();
  await a.reload();
  await expect(second).toContainText("2027-02-09");
  await expect(second).toContainText("Yes, we met again");
  await capture(a, "second-date", second);
  await d.reload();
  const peer = d.getByRole("region", { name: "Second date", exact: true });
  await expect(button(d, "Add second date check-in")).toBeVisible();
  await expect(peer).not.toContainText(/2027-02-09|Yes, we met again/);
  await expect(d.locator("main")).toContainText("I need more time.");
  await capture(d, "second-private", peer);
  pass(
    "one actual second date reported privately, peer still unanswered with first feedback unchanged",
  );
  const support = apiFor("support");
  await signIn(staff, "support");
  await touch(button(staff, "Stop new offers"));
  await touch(button(staff.getByRole("dialog"), "Stop new offers"));
  await expect(staff.getByText(/Incident stop active/)).toBeVisible();
  expect((await support.get("operations")).service_open).toBe(false);
  await capture(staff, "service-stop");
  await a.goto(`${url}/home`);
  await expect(
    a.getByText(/Introductions and outgoing messages are paused/),
  ).toBeVisible();
  await capture(a, "paused");
  await d.goto(`${url}/connection`);
  await expect(
    d.getByText(/Messages and plan changes are paused/),
  ).toBeVisible();
  await touch(button(d, "Block"));
  await touch(button(d.getByRole("dialog"), "Block"));
  await expect(d.locator("main h1")).toHaveText(
    "This introduction has closed.",
  );
  await touch(link(d, "Safety Center"));
  await touch(button(d, "Report"));
  const dialog = d.getByRole("dialog");
  await dialog.getByLabel("Concern").selectOption("other");
  await touch(button(dialog, "Show messages"));
  await touch(dialog.getByRole("checkbox", { name: /How about tea/ }));
  await expect(dialog).toContainText("1 selected");
  await capture(d, "safety");
  await touch(button(dialog, "Save safety report"));
  await expect(
    d.getByText("Safety report saved locally.", { exact: true }),
  ).toBeVisible();
  await a.goto(`${url}/connection`);
  await expect(a.locator("main h1")).toHaveText(
    "This introduction has closed.",
  );
  await expect(a.getByLabel("Message", { exact: true })).toHaveCount(0);
  pass(
    "incident stop, block and selected evidence report, contact closed for both",
  );
  await a.goto(`${url}/help/safety`);
  const reports = a.getByRole("region", { name: "Your reports" });
  await expect(reports).toContainText("No safety reports on file");
  await a.getByRole("combobox", { name: "Concern" }).selectOption("scam");
  await touch(button(a, "Save safety report"));
  await expect(
    a.getByRole("heading", { name: /Safety report saved locally/ }),
  ).toBeVisible();
  const [receipt] = (await fixture.a.get("operations/appeals")).reports;
  expect(receipt.state).toBe("open");
  await a.reload();
  await touch(link(a, "Check my reports"));
  await expect(reports).toContainText("Awaiting response");
  await expect(reports).toContainText(receipt.id.slice(0, 8));
  await expect(reports).not.toContainText(/scam|about tea|Member D/i);
  await capture(a, "safety-receipt", reports);
  pass(
    "Android verified only A’s open safety receipt after reload during the service stop",
  );
  await a.goto(`${url}/me`);
  await touch(button(a, "Delete account"));
  await touch(button(a.getByRole("dialog"), "Delete account"));
  await expect(a.getByText(/Account deleted/)).toBeVisible();
  await expect
    .poll(async () => (await support.get("operations/deletions")).reconciled, {
      timeout: 12000,
    })
    .toBe(1);
  await touch(button(staff, "Refresh checks"));
  await touch(staff.getByText(/Recent receipts/));
  await expect(staff.getByText(/5 of 5 processors confirmed/)).toBeVisible();
  expect((await fixture.a.get("me/setup")).deleted).toBe(true);
  pass(
    "account deletion while stopped and five simulated processor checks visible to support",
  );
}

await mkdir(dir, { recursive: true });
await reset();
const web = await startWeb();
let worker: ReturnType<typeof startWorker> | undefined;
let browser: Awaited<ReturnType<typeof webkit.launch>> | undefined;
let attached: Awaited<ReturnType<typeof _android.devices>> = [];
try {
  adb("reverse", "tcp:33214", "tcp:33214");
  adb("shell", "am", "start", "-S", "-W", "-n", "local.shero.uat/.Rehearsal");
  android = await attachWebView();
  browser = await webkit.launch();
  const web = await browser.newPage(devices["iPhone 15 Pro"]);
  for (const page of [android, web]) {
    page.setDefaultTimeout(10000);
    // Keep the member-facing clock live during intake. The paired scenario
    // below has its own fixed clock to exercise the later private check-in.
    await reset(true);
    worker = startWorker();
    await intake(page);
    await stop(worker);
  }
  for (const page of [android, web]) await expiringOffer(page);
  await reset();
  worker = startWorker();
  await paired(android, web, await browser.newPage(devices["iPhone 15 Pro"]));
  // A separate fixture checks the waiting member without changing the paired
  // outcome or relying on a previous login.
  await android.goto("about:blank");
  await web.goto("about:blank");
  await stop(worker);
  await reset();
  await advance(14 * 86400);
  const j = apiFor("J");
  await j.confirmReadiness();
  const reviewer = apiFor("reviewer");
  const { wait_review: waitReview } = await reviewer.get("reviews/waits/j");
  if (!waitReview) throw Error("Expected J's 14-day review");
  await reviewer.post("reviews/waits", {
    actor: "J",
    revision: waitReview.revision,
    reviewed: true,
    next_day: waitReview.days_available[0],
  });
  for (const page of [android, web]) {
    await signIn(page, "J");
    await page.goto(`${url}/home`);
    await expect(page.locator("main")).toContainText("Your wait was reviewed");
    await expect(page.locator("main")).toContainText(
      /Next DC review on .*February 23/,
    );
    await capture(page, "wait");
  }
  pass(
    "J sees the scheduled DC review after a 14-day wait on both mobile engines",
  );
  await touch(button(android, "Pause search"));
  const paused = android.getByRole("region", { name: "Pause choices" });
  await expect(paused).toBeVisible();
  await expect(paused.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await touch(paused.getByLabel("Remember that I’m seeing someone"));
  await touch(paused.getByLabel("Show a check-in here in three months"));
  await touch(button(paused, "Save pause choices"));
  await expect(paused).toContainText("You’re seeing someone.");
  await android.reload();
  await expect(paused).toContainText("May 22");
  await capture(android, "private-pause", paused);
  await touch(button(android, "Return to setup"));
  await expect(
    android.getByRole("button", { name: /My intent is current/ }),
  ).toBeVisible();
  await expect(paused).toHaveCount(0);
  await capture(android, "return");
  pass(
    "J voluntarily records a private pause and a later check-in. Return still requires fresh readiness.",
  );
  const viewport = (p: Page) =>
    p.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      scale: devicePixelRatio,
    }));
  const receipt = {
    build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
    finished: new Date().toISOString(),
    synthetic: true,
    interview_clock: "real time",
    android: {
      host: "Android Emulator · Pixel 7 · API 36 · system WebView",
      engine: await android.evaluate(
        () => navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0],
      ),
      viewport: await viewport(android),
      layoutCssPixels: androidLayout,
      native_taps: taps,
      accessible_controls: androidControls,
    },
    webkit: {
      host: "macOS Playwright WebKit · iPhone 15 Pro touch emulation",
      engine: browser.version(),
      viewport: await viewport(web),
    },
    iosSimulator: "not exercised by this run",
    manualAcceptance: "pending",
    checks,
    captures,
  };
  await writeFile(`${dir}/run.json`, `${JSON.stringify(receipt, null, 2)}\n`);
} finally {
  await browser?.close();
  for (const device of attached) await device.close();
  adb("reverse", "--remove", "tcp:33214");
  await stop(worker);
  await stop(web);
  await pool.end();
}
