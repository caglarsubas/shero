// Guided UAT for the actual Apple Simulator. This runner never substitutes a
// desktop browser or marks a checkpoint complete on a screenshot alone.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { expect } from "@playwright/test";
import { config } from "../packages/db/config";
import { pool } from "../packages/db/core";
import { apiFor, reset } from "./helpers";
import {
  voiceSteps,
  checkVoiceStep,
  reasonSteps,
  watchSharing,
} from "./recovery-journey";
import {
  checkSetupStep,
  deletionCounts,
  type SetupStep,
} from "./setup-journey";
import {
  deadlineJourney,
  deadlineSteps,
  expireWhileAway,
} from "./deadline-journey";
import { input, startWeb, startWorker, stop, url } from "./services";

if (!config.test || config.slot !== "ios")
  throw Error("ISOLATED_IOS_DB_REQUIRED");
const sim = (...args: string[]) =>
  execFileSync("xcrun", ["simctl", ...args], { encoding: "utf8" }).trim();
type Device = { name: string; udid: string; state: string };
const name = "Shero UAT";
function target() {
  if (
    spawnSync("xcrun", ["--find", "simctl"], { stdio: "ignore" }).status !== 0
  )
    throw Error(
      "Blocked. Install and select Xcode with an iOS Simulator runtime. No simulator test ran.",
    );
  const all = JSON.parse(sim("list", "devices", "available", "--json"))
    .devices as Record<string, Device[]>;
  const phones = Object.entries(all)
    .filter(([runtime]) => runtime.includes(".iOS-"))
    .flatMap(([runtime, devices]) =>
      devices.filter((d) => d.name === name).map((d) => ({ ...d, runtime })),
    );
  if (phones.length !== 1)
    throw Error(
      "Create one dedicated iPhone named Shero UAT in Xcode Devices and Simulators.",
    );
  const phone = phones[0];
  if (!process.stdin.isTTY)
    throw Error("A tester must be present for guided Simulator acceptance.");
  if (phone.state === "Shutdown") sim("boot", phone.udid);
  sim("bootstatus", phone.udid, "-b");
  const developer =
    process.env.DEVELOPER_DIR ||
    execFileSync("xcode-select", ["-p"], { encoding: "utf8" }).trim();
  const hub = `${developer}/../Applications/DeviceHub.app`;
  if (existsSync(hub)) {
    execFileSync("open", [hub]);
    console.log(`In DeviceHub, open the booted iPhone named ${name}.`);
  } else {
    execFileSync("open", [
      "-a",
      "Simulator",
      "--args",
      "-CurrentDeviceUDID",
      phone.udid,
    ]);
  }
  return phone;
}
async function run() {
  const phone = target();
  const dir = `.local/ios/${Date.now()}`;
  await mkdir(dir, { recursive: true });
  // Use real elapsed time for the on-screen clock on this isolated phone.
  await reset(true);
  const web = await startWeb();
  const worker = startWorker();
  const cli = createInterface({ input: process.stdin, output: process.stdout });
  const steps: string[] = [];
  const a = apiFor("A");
  const sessionChecks: {
    step: string;
    active_sessions: number;
    login_receipts: number;
  }[] = [];
  let originalSession: string | undefined;
  async function checkSession(step: string) {
    // apiFor reads the fixture directly. Only Safari should create a login.
    // Compare the session in memory and keep IDs out of errors and evidence.
    const { rows } = await pool.query<{
      id: string;
      active: boolean;
      logins: number;
    }>(
      `SELECT s.id, s.expires_at > clock_timestamp() AS active,
              count(r.id)::int AS logins
       FROM sessions s
       LEFT JOIN session_receipts r ON r.session_id=s.id AND r.method='POST'
       WHERE s.member_id=$1 GROUP BY s.id`,
      [a.owner],
    );
    const expected = step === "deletion" ? 0 : 1;
    expect(rows.length, `Member sessions at ${step}`).toBe(expected);
    if (expected) {
      originalSession ??= rows[0].id;
      expect(rows[0].id === originalSession, `Same session at ${step}`).toBe(
        true,
      );
      expect(rows[0].active, `Live session at ${step}`).toBe(true);
      expect(rows[0].logins, `Single sign-in through ${step}`).toBe(1);
    }
    sessionChecks.push({
      step,
      active_sessions: rows.filter((row) => row.active).length,
      login_receipts: rows[0]?.logins ?? 0,
    });
  }
  async function screen(
    step: string,
    instruction: string,
    verify: () => Promise<void>,
  ) {
    console.log(instruction);
    if (
      (
        await cli.question(
          "With only the fictional test screen visible, type pass to verify and save a screenshot. ",
        )
      ).trim() !== "pass"
    )
      throw Error(`Not accepted at ${step}`);
    await verify();
    await checkSession(step);
    sim("io", phone.udid, "screenshot", `${dir}/${step}.png`);
    steps.push(step);
  }
  try {
    sim("openurl", phone.udid, `${url}/join`);
    await screen(
      "interview",
      "In Safari, start as A, redeem, confirm control, DC, adult and processing. Start typing. Focus the answer before toggling the keyboard on. Enter “" +
        input +
        "” Check that both the draft and Send are clear of the toolbar without scrolling or refocusing.",
      async () => {
        expect((await a.get("me/setup")).can_interview).toBe(true);
        expect((await a.get("me/home")).interview?.status).toBe("active");
      },
    );
    await screen(
      "progress",
      "Tap Send once with the keyboard still up. Verify the saved answer. Open the progress panel. Check two of five answered, five topics and the active clock.",
      async () => {
        const interview = (await a.get("me/home")).interview;
        expect(interview?.last_answer).toBe(input);
        expect(interview?.active_seconds).toBeGreaterThan(0);
        expect(interview?.progress).toHaveLength(5);
        expect(
          interview?.progress.filter((item) => item.status === "answered"),
        ).toHaveLength(2);
      },
    );
    await screen(
      "draft-pause",
      "Close progress. Type “I can meet on weeknights.” Leave it unsent and tap Pause. Check that the draft text is hidden, the open question is visible and leaving will clear the draft.",
      async () => {
        expect((await a.get("me/home")).interview).toMatchObject({
          status: "paused",
          last_answer: input,
        });
      },
    );
    await screen(
      "draft-resume",
      "Tap Resume. Verify the same unsent draft, the previous saved answer and the disabled Finish button. Do not send the draft.",
      async () => {
        expect((await a.get("me/home")).interview).toMatchObject({
          status: "active",
          last_answer: input,
        });
        expect(
          (await pool.query("SELECT FROM turns WHERE member_id=$1", [a.owner]))
            .rowCount,
        ).toBe(1);
      },
    );
    for (const [step, instruction] of voiceSteps)
      await screen(step, instruction, () => checkVoiceStep(step));
    await screen(
      "review",
      "Discard the draft, select the optional reflection, finish and wait for the ready notice. Verify Saturday and the 20-minute travel limit in the private summary.",
      async () => {
        expect((await a.get("me/report"))?.state).toBe("ready");
        expect(
          (await a.get("me/profile")).review.facts.some(
            (f) => f.value === "Saturday",
          ),
        ).toBe(true);
      },
    );
    async function checkTravel(expected: string) {
      const { facts } = (await a.get("me/profile")).review;
      expect(
        facts.filter((f) => f.field === "travel_limit").map((f) => f.value),
      ).toEqual([expected]);
    }
    await screen(
      "return",
      `Background Safari, then reopen it. If the local demo is running, open http://127.0.0.1:3210/join in a second tab and wait for it to load. Otherwise switch away from Safari and back. Return to the original review tab or open ${url}/review. Leave the review visible for at least 12 seconds for the report poll, then reload. Verify member A's private reflection is ready without signing in again. Stop if prompted to sign in.`,
      async () => {
        expect((await a.get("me/report"))?.state).toBe("ready");
        await checkTravel("20 minutes");
      },
    );
    const reflection = await a.get("me/report");
    const original = await a.get("me/profile");
    await screen(
      "reflection-edit",
      "Open My report, edit the private observation to “I like a quiet start to the weekend.” and preview. Check Before, After and the privacy statement. Do not confirm.",
      async () => {
        expect(await a.get("me/report")).toEqual(reflection);
        expect(await a.get("me/profile")).toEqual(original);
      },
    );
    await screen(
      "reflection-cancel",
      "Revise and check the text. Cancel and verify Edit reflection is available with the original observation.",
      async () => {
        expect(await a.get("me/report")).toEqual(reflection);
        expect(await a.get("me/profile")).toEqual(original);
      },
    );
    await screen(
      "correction",
      "Go Back to review. Change a detail to “I can travel 30 minutes.” Preview it. Tap Revise and check the draft. Preview again, cancel and check the old limit. Reopen and preview the change with both separate actions visible without scrolling.",
      () => checkTravel("20 minutes"),
    );
    await screen(
      "corrected",
      "Confirm selected changes, reload in Safari and verify the 30-minute travel limit.",
      () => checkTravel("30 minutes"),
    );
    await screen(
      "portrait",
      "Open the running source from the private summary. Approve sharing only the weekend wording, confirm, then open Preview introduction. Check that only the approved phrase appears, with no exact day or travel limit.",
      async () => {
        const { review } = await a.get("me/profile");
        expect(review.matching).toEqual([]);
        expect(review.portrait).toEqual(["I enjoy weekend runs"]);
        expect(await a.get("me/profile/portrait")).toEqual({
          wording: review.portrait,
          photos: [],
        });
      },
    );
    await screen(
      "audience",
      "Close the preview. Tap the orange orb and choose Who can see what? Check the exact weekend wording and no interview matching permissions. The exact day and travel time stay off this screen.",
      async () => {
        const choices = await a.get("me/profile/audience");
        expect(choices.wording.map((item) => item.text)).toEqual([
          "I enjoy weekend runs",
        ]);
        expect(choices.matching).toEqual([]);
        expect(choices.private_details).toHaveLength(2);
        expect(JSON.stringify(choices)).not.toMatch(
          /Saturday|Sunday|30 minutes/,
        );
      },
    );
    await screen(
      "withdrawn",
      "Tap Stop sharing. Reload and verify no wording is approved. Open Preview introduction to confirm the phrase is absent.",
      async () => {
        const choices = await a.get("me/profile/audience");
        expect(choices.wording).toEqual([]);
        expect(choices.private_details).toHaveLength(3);
        expect(await a.get("me/profile/portrait")).toEqual({
          wording: [],
          photos: [],
        });
        await checkTravel("30 minutes");
      },
    );
    await screen(
      "photo-guide",
      "Close the preview, open Photos and verification and check the illustrated solo photo guidance. Do not choose a photo.",
      async () => {
        const setup = await a.get("me/photos");
        expect(setup.photos).toEqual([]);
        expect(setup.verification).toBe("not_started");
      },
    );
    sim("openurl", phone.udid, `${url}/home`);
    const before = await a.get("me/profile");
    expect(before.review.missing_required).toEqual([
      "relationship_intent",
      "availability",
    ]);
    await screen(
      "search-setup",
      "On Home, check Finish setup. Verify two No answer labels, Matching off for travel, and separate photo and meeting steps. Search stays off.",
      async () => {
        expect(await a.get("me/home")).toMatchObject({
          search: "setup",
          candidate_settings: false,
          gate: {
            eligible: false,
            essentials: {
              relationship_intent: "needed",
              availability: "needed",
              travel_limit: "private",
            },
            checks: { has_photo: false },
          },
        });
      },
    );
    await screen(
      "essentials",
      "Tap Review my details. Verify Your essentials opens and both missing topics have no defaults. Choose A committed relationship and Weeknights. Leave the 30-minute limit alone.",
      async () => {
        expect(await a.get("me/profile")).toEqual(before);
      },
    );
    await screen(
      "answers",
      "Preview answers. Verify just the two new sentences and that matching and sharing will stay off.",
      async () => {
        expect(await a.get("me/profile")).toEqual(before);
      },
    );
    await screen(
      "essentials-saved",
      "Revise answers and check the choices remain selected. Preview again, save privately, reload and reopen Review essentials. Verify all three values and three Matching off labels.",
      async () => {
        const { review } = await a.get("me/profile");
        expect(review).toMatchObject({
          missing_required: [],
          matching: [],
          portrait: [],
        });
        expect(
          review.facts
            .filter((f) => f.confirmed)
            .map((f) => f.value)
            .sort(),
        ).toEqual([
          "30 minutes",
          "A committed relationship",
          "Saturday",
          "Weeknights",
        ]);
        await checkTravel("30 minutes");
        expect((await a.get("me/home")).gate?.eligible).toBe(false);
      },
    );
    await screen(
      "source-dates",
      "Follow Time to meet. Verify the original Weeknights wording and the Source saved, Last confirmed and Expires dates in DC time. Matching and sharing stay off.",
      async () => {
        const { review } = await a.get("me/profile");
        const fact = review.facts.find((f) => f.field === "availability");
        if (!fact) throw Error("Missing availability");
        expect(fact).toMatchObject({
          value: "Weeknights",
          confirmed: true,
          use_for_matching: false,
          share_allowed: false,
        });
        expect(Date.parse(fact.source_expires_at)).toBeGreaterThan(
          Date.parse(fact.source_saved_at),
        );
        expect(fact.confirmed_at).toBeTruthy();
      },
    );
    const privateAnswers = await a.get("me/profile");
    await screen(
      "matching",
      "Choose matching details. Check that the three controls start off. Choose goal, time and travel individually.",
      async () => {
        expect(await a.get("me/profile")).toEqual(privateAnswers);
      },
    );
    await screen(
      "matching-preview",
      "Preview matching changes. Verify the three values, no other details and no change to sharing or search.",
      async () => {
        expect(await a.get("me/profile")).toEqual(privateAnswers);
      },
    );
    await screen(
      "matching-saved",
      "Revise choices, confirm all three remain selected, preview again and save. Reload and open Review essentials. Check 3 of 3 approved and the link to setup.",
      async () => {
        const audience = await a.get("me/profile/audience");
        expect(audience.matching.map((f) => f.value).sort()).toEqual([
          "30 minutes",
          "A committed relationship",
          "Weeknights",
        ]);
        expect(audience.wording).toEqual([]);
        expect(await a.get("me/home")).toMatchObject({
          search: "setup",
          gate: { eligible: false, missing: [] },
        });
      },
    );
    const setupSteps: [SetupStep, string][] = [
      [
        "photo-failed",
        "Follow Check setup, then Photos and verification. Add Park, leave sharing off and start simulated checks. Check that account and adult passed while capture failed, with retry and appeal available.",
      ],
      [
        "photo-appeal",
        "Request an appeal. Reload and verify Appeal pending. No review time is promised and introductions remain on hold.",
      ],
      [
        "photo-private",
        "Retry capture. Verify three simulated passes, the appeal is over and Park is still private.",
      ],
      [
        "photo-shared",
        "Review lead sharing and explicitly select Share Park. Check Photo setup complete. No interview wording is shared.",
      ],
      [
        "preferences-conflict",
        "Return Home and open Meeting preferences. Use fictional Woman, 30, smoking unanswered, Man, 28–38, starting East DC. Select West DC and Saturday 6–8 pm. Review preferences. Check for both conflicts before saving.",
      ],
      [
        "preferences-preview",
        "Edit areas. Replace West with Central DC and Saturday with Monday 6–8 pm. Review preferences. Verify both fit. Nothing is saved yet.",
      ],
      [
        "ready-review",
        "Confirm and allow matching. Follow Check readiness and read Before you start looking. Verify the choices and the hold for missing shared wording, with search still off.",
      ],
      [
        "looking",
        "Confirm current intent and willingness to meet within 14 days. Verify Still looking, an expiry, the hold for missing wording and no invented review date.",
      ],
      [
        "search-paused",
        "Tap Pause search. Check that both optional choices are off.",
      ],
      [
        "reconfirm",
        "Return to setup and reload. Check that a fresh decision is required. Do not confirm again.",
      ],
    ];
    for (const [step, instruction] of setupSteps)
      await screen(step, instruction, () => checkSetupStep(step));
    const checkSharing = await watchSharing();
    for (const [step, instruction] of reasonSteps)
      await screen(step, instruction, () => checkSharing(step));
    await apiFor("support").post("operations", {
      action: "stop",
      expected_revision: 0,
    });
    sim("openurl", phone.udid, `${url}/home`);
    await screen(
      "incident",
      "Verify the service pause on Home. Open Help, then Safety Center. Save a fictional Scam report and verify the receipt.",
      async () => {
        expect((await a.get("me/home")).service_open).toBe(false);
        expect(
          (
            await pool.query(
              "SELECT 1 FROM safety_reports WHERE reporter_id=$1 AND category='scam'",
              [a.owner],
            )
          ).rowCount,
        ).toBe(1);
      },
    );
    const receipts = await a.get("operations/appeals");
    await screen(
      "safety-receipt",
      "Reload, choose Check my reports and verify the same receipt under Your reports with Awaiting response. No category or evidence should appear in that list.",
      async () => {
        expect(receipts.reports).toHaveLength(1);
        expect(receipts.reports[0].state).toBe("open");
        expect(await a.get("operations/appeals")).toEqual(receipts);
      },
    );
    await screen(
      "deletion",
      "Open About me, delete the local account and confirm. Wait for the welcome screen. Check that going back cannot reopen the profile.",
      async () => {
        expect((await a.get("me/setup")).deleted).toBe(true);
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  "SELECT 1 FROM deletion_receipts WHERE member_id=$1 AND reconciled_at IS NOT NULL",
                  [a.owner],
                )
              ).rowCount,
            { timeout: 10000 },
          )
          .toBe(1);
      },
    );
    await writeFile(
      `${dir}/postcheck.json`,
      `${JSON.stringify(await deletionCounts(), null, 2)}\n`,
    );
    // Keep the deletion audit above independent of the new A–D offer.
    // The following session uses a fixed clock and a fresh fictional A.
    await stop(worker);
    await reset();
    originalSession = undefined;
    const offer = await deadlineJourney();
    sim("openurl", phone.udid, `${url}/join`);
    for (const [step, instruction] of deadlineSteps) {
      if (step === "offer-expired")
        await expireWhileAway((q) => cli.question(q), offer.expire);
      await screen(step, instruction, () => offer.check(step));
    }
    await writeFile(
      `${dir}/run.json`,
      `${JSON.stringify(
        {
          synthetic: true,
          runtime: phone.runtime,
          build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
          guided: true,
          interview_clock: "real time",
          separate_fixture: {
            from: "offer-deadline",
            clock: "simulated",
            expires_at: offer.deadline,
          },
          steps,
          session_continuity: { verified: true, checkpoints: sessionChecks },
        },
        null,
        2,
      )}\n`,
    );
    console.log("Verified", steps.length, "guided checkpoints in", dir);
  } finally {
    cli.close();
    await stop(worker);
    await stop(web);
    await pool.end();
  }
}
run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
