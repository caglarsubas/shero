import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import {
  appendFile,
  copyFile,
  mkdir,
  readFile,
  stat,
  writeFile,
} from "node:fs/promises";
import { resolve } from "node:path";
import { expect } from "@playwright/test";
import { seedTrips } from "../fold/trips";
import {
  accessJourney,
  accessStages,
  type AccessStage,
} from "../access-journey";
import {
  privacyJourney,
  privacyStages,
  type PrivacyStage,
} from "../privacy-journey";
import { exactReviewJourney, reviewScreens } from "../exact-review-journey";
import {
  askJourney,
  askPlan,
  engineDevices,
  engineShots,
  type AskStage,
} from "../ask-journey";
import { imageJourney, imageStages, type ImageStage } from "../image-journey";
import { prepareTest } from "../../packages/db/bootstrap";
import { config } from "../../packages/db/config";
import { pool } from "../../packages/db/core";
import { seedPool } from "../../packages/db/pairing";
import { reviewedOffer } from "../connect";
import { fraudJourney, fraudStages, type FraudStage } from "../fraud-journey";
import { adminJourney, adminStages, type AdminStage } from "../admin-journey";
import { voiceJourney, voiceShots } from "../voice-journey";
import { poolJourney, type PoolShot } from "../pool-journey";
import {
  reportJourney,
  reportStages,
  type ReportStage,
} from "../report-journey";
import {
  identityJourney,
  identityStages,
  type IdentityStage,
} from "../identity-journey";
import { deadlineJourney } from "../deadline-journey";
import { advance, apiFor, member, reset, start } from "../helpers";
import { input, startWeb, stop } from "../services";

const sim = (...args: string[]) =>
  execFileSync("xcrun", ["simctl", ...args], { encoding: "utf8" }).trim();

type Phone = { name: string; state: string; udid: string };
function target() {
  const devices = JSON.parse(sim("list", "devices", "available", "--json"))
    .devices as Record<string, Phone[]>;
  const booted = Object.entries(devices)
    .filter(([runtime]) => runtime.includes(".iOS-"))
    .flatMap(([runtime, list]) =>
      list
        .filter((d) => d.name === "Shero UAT" && d.state === "Booted")
        .map((d) => ({ ...d, runtime })),
    );
  if (booted.length !== 1)
    throw Error("Boot a single dedicated Shero UAT iPhone Simulator first.");
  return booted[0];
}

async function run() {
  if (!config.test || config.slot !== "rotation")
    throw Error("ISOLATED_ROTATION_DB_REQUIRED");
  if (
    process.argv.length > 3 ||
    (process.argv[2] &&
      ![
        "--ask",
        "--fraud",
        "--trips",
        "--image",
        "--review-before",
        "--review",
        "--privacy",
        "--access",
        "--admin",
        "--pool",
        "--identity",
        "--report",
        "--voice",
      ].includes(process.argv[2]))
  )
    throw Error(
      "Run pnpm test:rotation alone, with --ask, --fraud, --trips, --image, --review-before, --review, --privacy, --access, --admin, --voice, --pool, --report or --identity.",
    );
  const { udid, runtime } = target();
  await prepareTest();
  const dir = `.local/rotation/${Date.now()}`;
  const project = "Shero.xcodeproj";
  await mkdir(`${dir}/${project}`, { recursive: true, mode: 0o700 });
  // Xcode writes workspace files next to the project. Keep them out of source.
  for (const file of [`${project}/project.pbxproj`, "Rotation.swift"])
    await copyFile(`tests/rotation/${file}`, `${dir}/${file}`);
  const ask = process.argv[2] === "--ask";
  if (ask) {
    // Compile every stage once. Only the fixed test names become Swift code.
    // Passing the examples as encoded data keeps prompt text out of commands.
    const examples = (await askPlan()).map(({ stage, cases }) => {
      const payload = Buffer.from(JSON.stringify(cases)).toString("base64");
      return `func testAsk${stage}() throws { try runAsk("${payload}", member: ${stage !== "visitor"}, login: ${stage !== "visitor" && stage !== "closed"}, voice: ${stage === "voice"}, engine: ${engineDevices}, liveShots: ${JSON.stringify(engineShots)}) }`;
    });
    await appendFile(
      `${dir}/Rotation.swift`,
      `\nextension Rotation {\n${examples.join("\n")}\n}\n`,
    );
  }
  const port = 33218;
  const reportCases = {
    read: ["testReportRead", "/join"],
    return: ["testReportReturn", "/report"],
    sparse: ["testReportSparse", "/join"],
  } as const satisfies Record<ReportStage, readonly [string, string]>;
  const poolCases = {
    pool: ["testPool", "/join"],
    capacity: ["testCapacity", "/home"],
    "one-sided": ["testOneSided", "/home"],
    reviewed: ["testReviewedPair", "/home"],
    "closed-a": ["testOwnerClosure", "/proposal"],
    "closed-d": ["testPeerClosure", "/proposal"],
  } as const satisfies Record<PoolShot, readonly [string, string]>;
  const privacyCases = {
    hide: "testHideCard",
    allow: "testAllowAudience",
    request: "testAskPrivacy",
    collect: "testCollectCopy",
  } as const satisfies Record<PrivacyStage, string>;
  const accessCases = {
    recover: "testRecoverAccount",
    revoke: "testRemoveDevice",
    change: "testVerifyPhone",
  } as const satisfies Record<AccessStage, string>;
  const fraudCases = {
    review: "testFraudReview",
    member: "testFraudAppeal",
    second: "testFraudReversal",
    result: "testFraudResult",
  } as const satisfies Record<FraudStage, string>;
  const adminCases = {
    support: "testBatchSettings",
    primary: "testOfferHandoff",
    backup: "testAcceptHandoff",
  } as const satisfies Record<AdminStage, string>;
  const identityCases = {
    capture: ["testPhotoAppeal", "/join"],
    result: ["testPhotoRetry", "/setup/photos#check-results"],
    backup: ["testBackupResponse", "/setup/photos"],
  } as const satisfies Record<IdentityStage, readonly [string, string]>;
  const imageCases = {
    pending: "testImagePending",
    retry: "testImageRetry",
    unavailable: "testImageUnavailable",
  } as const satisfies Record<ImageStage, string>;
  async function runCase(
    test:
      | `testAsk${AskStage}`
      | (typeof imageCases)[ImageStage]
      | (typeof reportCases)[ReportStage][0]
      | (typeof identityCases)[IdentityStage][0]
      | (typeof poolCases)[PoolShot][0]
      | (typeof privacyCases)[PrivacyStage]
      | (typeof accessCases)[AccessStage]
      | (typeof fraudCases)[FraudStage]
      | (typeof adminCases)[AdminStage]
      | "testTravelUnchanged"
      | "testReviewBefore"
      | "testReviewCancel"
      | "testReviewApprove"
      | "testReviewWithdraw"
      | "testVoiceInterview"
      | "testPassReview"
      | "testDraftRecovery"
      | "testLimitedMatching"
      | "testWhyThisIntroduction"
      | "testMatchingExpired",
    files: string[],
    page = "/join",
  ) {
    const started = Date.now();
    sim("openurl", udid, `http://127.0.0.1:${port}${page}`);
    const logPath = `${dir}/${test}.log`;
    const log = openSync(logPath, "wx", 0o600);
    try {
      const result = spawnSync(
        "xcodebuild",
        [
          "-project",
          project,
          "-scheme",
          "SafariTests",
          "-destination",
          `platform=iOS Simulator,id=${udid}`,
          "-derivedDataPath",
          resolve(dir, "Derived"),
          "-parallel-testing-enabled",
          "NO",
          `-only-testing:SafariTests/Rotation/${test}`,
          "test",
        ],
        { cwd: dir, stdio: ["ignore", log, log] },
      );
      if (result.status !== 0) throw Error(`${test} failed. See ${logPath}`);
    } finally {
      closeSync(log);
    }
    const data = sim(
      "get_app_container",
      udid,
      "local.shero.rotation.SafariTests.xctrunner",
      "data",
    );
    const captures = [];
    for (const file of files) {
      const source = `${data}/tmp/${file}`;
      if ((await stat(source)).mtimeMs < started)
        throw Error("STALE_SCREENSHOT");
      const png = await readFile(source);
      if (png.toString("hex", 0, 8) !== "89504e470d0a1a0a")
        throw Error("INVALID_CAPTURE");
      const width = png.readUInt32BE(16);
      const height = png.readUInt32BE(20);
      if (width > height !== file.endsWith("landscape.png"))
        throw Error("WRONG_ORIENTATION");
      await writeFile(`${dir}/${file}`, png);
      let webViewPoints: { width: number; height: number } | undefined;
      if (ask) {
        const measurement = source.replace(/\.png$/, ".json");
        if ((await stat(measurement)).mtimeMs < started)
          throw Error("STALE_VIEWPORT");
        const frame = JSON.parse(await readFile(measurement, "utf8"));
        if (
          ![frame.width, frame.height].every(
            (value) =>
              typeof value === "number" && Number.isFinite(value) && value > 0,
          )
        )
          throw Error("INVALID_WEBVIEW_SIZE");
        webViewPoints = { width: frame.width, height: frame.height };
      }
      captures.push({ file, width, height, webViewPoints });
    }
    return captures;
  }

  const web = await startWeb(port);
  const initialBuild = (
    await readFile("apps/web/.next/BUILD_ID", "utf8")
  ).trim();
  try {
    if (process.argv[2] === "--trips") {
      const unchanged = await seedTrips();
      const captures = await runCase("testTravelUnchanged", [
        "retry.png",
        "opt-in.png",
        "played.png",
        "unchanged.png",
      ]);
      await unchanged();
      expect((await readFile("apps/web/.next/BUILD_ID", "utf8")).trim()).toBe(
        initialBuild,
      );
      const receipt = {
        build: initialBuild,
        finished: new Date().toISOString(),
        runtime,
        synthetic: true,
        browser: "Safari on iPhone Simulator",
        mode: "--trips",
        scope:
          "XCUITest with a fictional owner. The correction appeared after playback. No physical iPhone, microphone or acoustic measurement.",
        checks: [
          "Private commute shortcut and incomplete correction",
          "Opt-in and sample transcript",
          "Unchanged travel response, no confirmation",
          "Cancel preserved revision and reviewed facts",
        ],
        captures,
      };
      await writeFile(
        `${dir}/run.json`,
        `${JSON.stringify(receipt, null, 2)}\n`,
      );
      console.log("Verified Safari trip in", dir);
      return;
    }
    if (process.argv[2]) {
      const captures: Awaited<ReturnType<typeof runCase>> = [];
      const image = process.argv[2] === "--image";
      const preview =
        image ||
        process.argv[2] === "--review-before" ||
        process.argv[2] === "--review";
      const runPreview = () =>
        image
          ? imageJourney(async (stage) => {
              captures.push(
                ...(await runCase(
                  imageCases[stage],
                  imageStages[stage].map((name) => `${name}.png`),
                  stage === "pending" ? "/join" : `/setup/photos?step=${stage}`,
                )),
              );
            })
          : exactReviewJourney(
              process.argv[2] === "--review-before",
              async (stage) => {
                const tests = {
                  before: "testReviewBefore",
                  cancel: "testReviewCancel",
                  approve: "testReviewApprove",
                  withdraw: "testReviewWithdraw",
                } as const;
                captures.push(
                  ...(await runCase(
                    tests[stage],
                    reviewScreens[stage].map((name) => `${name}.png`),
                    stage === "approve" || stage === "withdraw"
                      ? "/review"
                      : "/join",
                  )),
                );
              },
            );
      const fraud = process.argv[2] === "--fraud";
      const checks = fraud
        ? await fraudJourney(async (stage) => {
            captures.push(
              ...(await runCase(
                fraudCases[stage],
                fraudStages[stage].map((s) => `${s}.png`),
              )),
            );
          })
        : ask
          ? await askJourney(async (stage, cases) => {
              captures.push(
                ...(await runCase(
                  `testAsk${stage}`,
                  [
                    ...cases.map((item) => `${item.shot}.png`),
                    ...(stage === "running" ? ["keyboard.png"] : []),
                    ...(engineDevices && stage === "connected"
                      ? [
                          "J07-unsent.png",
                          "J07-multiline.png",
                          "J08-unsaved.png",
                        ]
                      : []),
                  ],
                  stage === "closed" ? "/home" : "/join",
                )),
              );
            })
          : preview
            ? await runPreview()
            : process.argv[2] === "--privacy"
              ? await privacyJourney(async (stage) => {
                  captures.push(
                    ...(await runCase(
                      privacyCases[stage],
                      [
                        ...privacyStages[stage],
                        ...(stage === "collect" ? ["prompt"] : []),
                      ].map((name) => `${name}.png`),
                      stage === "hide" ? "/join" : `/me?step=${stage}`,
                    )),
                  );
                })
              : process.argv[2] === "--access"
                ? await accessJourney(async (stage) => {
                    captures.push(
                      ...(await runCase(
                        accessCases[stage],
                        accessStages[stage].map((name) => `${name}.png`),
                        stage === "recover" ? "/join" : `/me?step=${stage}`,
                      )),
                    );
                  })
                : process.argv[2] === "--admin"
                  ? await adminJourney(async (stage) => {
                      captures.push(
                        ...(await runCase(
                          adminCases[stage],
                          adminStages[stage].map((s) => `${s}.png`),
                        )),
                      );
                    })
                  : process.argv[2] === "--voice"
                    ? await voiceJourney(async () => {
                        captures.push(
                          ...(await runCase(
                            "testVoiceInterview",
                            voiceShots.map((s) => `${s}.png`),
                          )),
                        );
                      })
                    : process.argv[2] === "--report"
                      ? await reportJourney(async (stage) => {
                          const [name, path] = reportCases[stage];
                          captures.push(
                            ...(await runCase(
                              name,
                              reportStages[stage].map((s) => `${s}.png`),
                              path,
                            )),
                          );
                        })
                      : process.argv[2] === "--identity"
                        ? await identityJourney(async (stage) => {
                            const [name, path] = identityCases[stage];
                            const images = identityStages[stage].map(
                              (i) => `${i}.png`,
                            );
                            captures.push(
                              ...(await runCase(name, images, path)),
                            );
                          })
                        : await poolJourney(async (shot) => {
                            const [name, path] = poolCases[shot];
                            captures.push(
                              ...(await runCase(name, [`${shot}.png`], path)),
                            );
                          });
      if (
        (ask || fraud) &&
        (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim() !==
          initialBuild
      )
        throw Error("BUILD_CHANGED");
      const receipt = {
        build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
        finished: new Date().toISOString(),
        runtime,
        synthetic: true,
        browser: "Safari on iPhone Simulator",
        mode: process.argv[2],
        scope: fraud
          ? "Safari with synthetic members and two separate safety responders. No live enforcement or external notices."
          : ask
            ? "Native Safari controls with typed synthetic requests and one explicitly activated voice sample. Web view in XCUI points and screenshot in pixels. No live speech or real accounts."
            : preview
              ? image
                ? "Safari with a fictional owner, synthetic photo examples and simulated checks. No uploaded bytes or real providers."
                : "Safari with a fictional owner reviewing one text answer and a stopped report worker."
              : process.argv[2] === "--privacy"
                ? "Safari with a synthetic owner, reviewer, peer, support and export worker. Verifies response redemption only, not file retention."
                : process.argv[2] === "--access"
                  ? "Safari UI on fictional member sessions with synthetic contact verification. No real contact or external notifications."
                  : process.argv[2] === "--admin"
                    ? "Automated Safari UI for simulated staff, schedule, audit and handoff. No real case or responder."
                    : process.argv[2] === "--voice"
                      ? "Automated Safari UI with deterministic speech fixtures and service assertions. No microphone or human speech."
                      : process.argv[2] === "--report"
                        ? "Automated Safari UI with synthetic interviews and a deterministic local worker. No participants or live providers."
                        : "Automated Safari UI with local service commands and a synthetic reviewer. No participants or live delivery.",
        checks,
        captures,
      };
      await writeFile(
        `${dir}/run.json`,
        `${JSON.stringify(receipt, null, 2)}\n`,
      );
      console.log("Verified Safari journey in", dir);
      return;
    }
    // Member A's matching-only travel requirement expires well before the
    // evidence does. Safari sets the end date using the member's own controls.
    await reset();
    await seedPool();
    const owner = apiFor("A");
    const profile = await owner.get("me/profile");
    const travel = profile.review.facts.find((f) => f.field === "travel_limit");
    if (!travel) throw Error("MISSING_TRAVEL_FIXTURE");
    await owner.post("me/profile/confirm", {
      expected_profile_revision: profile.profile_revision,
      facts: [
        {
          fact_id: travel.fact_id,
          strength: "requirement",
          use_for_matching: true,
          share_allowed: false,
        },
      ],
    });
    const matching = await runCase("testLimitedMatching", [
      "matching-preview.png",
      "matching-saved.png",
    ]);
    const matchingUntil = "2027-02-15T05:00:00.000Z";
    const currentTravel = async () =>
      (await owner.get("me/profile")).review.facts.find(
        (f) => f.fact_id === travel.fact_id,
      );
    expect(await currentTravel()).toMatchObject({
      use_for_matching: true,
      matching_until: matchingUntil,
      strength: "requirement",
      share_allowed: false,
      source_expires_at: travel.source_expires_at,
    });

    // Release on day seven so the permission ends while readiness and the
    // 48-hour proposal itself would otherwise still be current.
    const elapsed = 6 * 86400;
    await advance(elapsed);
    await owner.confirmReadiness();
    await apiFor("D").confirmReadiness();
    const { proposal, d } = await reviewedOffer();
    const path = `proposals/${proposal.id}` as const;
    const other = await d.get(path);
    expect(other).toMatchObject({ state: "open", card: { actor: "A" } });
    expect(JSON.stringify(other)).not.toMatch(/30 minutes|ROUTE-X/);
    expect(JSON.stringify(other)).not.toContain(travel.fact_id);
    expect(proposal.matching_checks).toContainEqual(
      expect.objectContaining({
        fact_id: travel.fact_id,
        value: "30 minutes",
        expires_at: matchingUntil,
      }),
    );
    expect(Date.parse(proposal.expires_at)).toBeGreaterThan(
      Date.parse(matchingUntil),
    );
    const explanation = await runCase(
      "testWhyThisIntroduction",
      ["why.png", "checks.png"],
      "/proposal",
    );
    expect(await d.get(path)).toEqual(other);
    await advance(
      (Date.parse(matchingUntil) - Date.parse(start)) / 1000 - elapsed,
    );
    const expiry = await runCase(
      "testMatchingExpired",
      ["closed.png", "matching-ended.png"],
      "/proposal",
    );
    const closed = await owner.get(path);
    expect(closed).toMatchObject({
      server_time: matchingUntil,
      state: "closed",
      accepted: false,
      card: null,
      own_card: null,
      change_checks: [],
    });
    expect(await d.get(path)).toEqual(closed);
    expect(await currentTravel()).toMatchObject({
      use_for_matching: false,
      matching_expired: true,
      strength: "requirement",
      share_allowed: false,
      source_expires_at: travel.source_expires_at,
    });
    expect((await owner.get("me/home")).gate).toMatchObject({
      eligible: false,
      held_requirement: true,
    });
    expect((await pool.query("SELECT FROM decisions")).rowCount).toBe(0);

    await reset();
    const journey = await deadlineJourney();
    await journey.check("offer-deadline");
    const review = await runCase("testPassReview", [
      "portrait.png",
      "landscape.png",
    ]);
    await journey.check("offer-return");

    // Start the independent interview on a real clock. Record only the
    // acknowledged turn in advance. Safari types the unsent follow-up.
    await reset(true);
    const a = await member("A", false);
    const { id } = await a.post("interviews", {});
    const client_turn_id = crypto.randomUUID();
    const saved = await a.post(`interviews/${id}/turns`, {
      client_turn_id,
      text: input,
      mode: "text",
    });
    const draft = await runCase("testDraftRecovery", [
      "draft.png",
      "draft-landscape.png",
      "background-return.png",
      "paused.png",
      "resumed.png",
      "reloaded.png",
    ]);
    const current = await a.get(`interviews/${id}`);
    expect(current).toMatchObject({
      id,
      mode: "text",
      topic: "Making plans",
      prompt: saved.prompt,
      progress: saved.progress,
      last_answer: input,
      caption: null,
      capture_id: null,
      skipped: [],
    });
    expect(current.status).not.toBe("finished");
    // Both the background pause and the explicit pause had to be resumed.
    expect(current.revision).toBeGreaterThanOrEqual(saved.revision + 4);
    const { rows } = await pool.query(
      `SELECT
         (SELECT count(*)::int FROM turns WHERE member_id=$1) AS answers,
         (SELECT count(*)::int FROM turn_events WHERE interview_id=$2) AS events,
         EXISTS(SELECT 1 FROM turn_events
                WHERE interview_id=$2 AND client_turn_id=$3) AS original`,
      [a.owner, id, client_turn_id],
    );
    expect(rows).toEqual([{ answers: 1, events: 1, original: true }]);
    const receipt = {
      build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
      finished: new Date().toISOString(),
      runtime,
      synthetic: true,
      browser: "Safari on iPhone Simulator",
      checks: [
        "A previewed seven days and saved matching through February 14 in DC",
        "The matching deadline preserved the original source expiry and left sharing off",
        "Safari opened a reviewed explanation with shared direction, practicality and timing",
        "A saw the private travel check and could open its source without changing D’s view",
        "Both cards closed at midnight DC before the proposal deadline with zero decisions",
        "A saw matching end and the unresolved firm requirement held search",
        "Offer open with one minute remaining",
        "Pass and Cancel hittable in portrait and landscape",
        "Cancel returned to the unanswered offer in portrait",
        "Original deadline, unchanged peer view, zero decisions, two reservations and no chat",
        "Typed draft and disabled Finish survived portrait to landscape and back",
        "After backgrounding Safari the prompt, saved answer and draft stayed hidden until Resume",
        "Manual Pause kept the prompt visible and hid the draft until Resume",
        "Reload cleared the draft and retained the saved answer and question",
        "One stored answer and only its original turn receipt after reload",
      ],
      captures: [...matching, ...explanation, ...expiry, ...review, ...draft],
    };
    await writeFile(`${dir}/run.json`, `${JSON.stringify(receipt, null, 2)}\n`);
    console.log("Verified Safari rotation in", dir);
  } finally {
    await stop(web);
  }
}

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
