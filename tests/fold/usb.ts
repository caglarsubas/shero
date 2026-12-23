// Explicit opt-in only. A separate local package owns the WebView capture,
// so neither the launcher nor another app can enter an evidence file.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import {
  _android,
  chromium,
  expect,
  type Page,
  type Browser,
} from "@playwright/test";
import { runExactReview } from "./exact-review";
import { runAsk, type AskMetrics } from "./ask";
import { editingBounds, runTrips } from "./trips";
import { runImage } from "./image";
import { runMemory } from "./memory";
import { runPool } from "./pool";
import { runPrivacy } from "./privacy";
import { runAccess } from "./access";
import { runInteraction } from "./mic-interaction";
import { decoderIdentity } from "./mic-decoder";
import { runMicrophone } from "./microphone";
import { runOffline } from "./offline";
import { runFraud } from "./fraud";
import { runAdmin } from "./admin";
import { runVoice } from "./voice";
import { runReport } from "./report";
import { runIdentity } from "./identity";
import { prepareTest } from "../../packages/db/bootstrap";
import { config } from "../../packages/db/config";
import { pool } from "../../packages/db/core";
import { startWeb, stop, url } from "../services";
import { type Fixture, runDraftRecovery, runFoldJourney } from "./journey";

const mode = process.argv[2];
const pkg = "local.shero.fold";
const sdk =
  process.env.ANDROID_HOME ?? `${process.env.HOME}/Library/Android/sdk`;
const adb = `${sdk}/platform-tools/adb`;
const env = { ...process.env };
delete env.ANDROID_SERIAL;
const foldable = mode === "--fold-avd";
const recovery = mode === "--recovery" || mode === "--recovery-avd";
const memory = mode === "--memory" || mode === "--memory-avd";
const checkPool = mode === "--pool" || mode === "--pool-avd";
const identity = mode === "--identity" || mode === "--identity-avd";
const fraud = ["--fraud-cover", "--fraud-inner", "--fraud-avd"].includes(mode);
const controlled = process.env.SHERO_MIC_DIAGNOSTIC === "1";
const mic = ["--mic-inner", "--mic-cover", "--mic-s22"].includes(mode);
const speech = mode === "--speech-cover" || mode === "--speech-inner";
const requestedPanel =
  mode === "--mic-cover" ||
  mode === "--speech-cover" ||
  mode === "--fraud-cover" ||
  mode === "--trips-cover" ||
  mode === "--review-cover" ||
  mode === "--image-cover" ||
  mode === "--ask-cover"
    ? "CLOSED"
    : mode === "--mic-inner" ||
        mode === "--speech-inner" ||
        mode === "--fraud-inner" ||
        mode === "--trips-inner" ||
        mode === "--review-inner" ||
        mode === "--image-inner" ||
        mode === "--ask-inner"
      ? "OPENED"
      : undefined;
const trips = ["--trips-cover", "--trips-inner", "--trips-s22"].includes(mode);
const s22 = ["--trips-s22", "--ask-s22", "--mic-s22"].includes(mode);
const ask =
  mode === "--ask-s22" ||
  ["--ask-cover", "--ask-inner", "--ask-avd"].includes(mode);
const image = ["--image-cover", "--image-inner", "--image-avd"].includes(mode);
const scopedEmulator =
  mode === "--fraud-avd" ||
  mode === "--review-avd" ||
  mode === "--review-before-avd" ||
  mode === "--image-avd" ||
  mode === "--ask-avd";
const scopedHost = scopedEmulator || !!requestedPanel || s22;
const privacy = mode === "--privacy-avd";
const access = mode === "--access-avd";
const admin = mode === "--admin" || mode === "--admin-avd";
const voice = mode === "--voice" || mode === "--voice-avd";
const rich = mode === "--report" || mode === "--report-avd";
const fixedScreen =
  scopedHost ||
  privacy ||
  recovery ||
  memory ||
  checkPool ||
  identity ||
  rich ||
  voice ||
  admin ||
  access;
const emulator =
  scopedEmulator ||
  privacy ||
  access ||
  mode === "--admin-avd" ||
  mode === "--voice-avd" ||
  mode === "--report-avd" ||
  mode === "--identity-avd" ||
  mode === "--pool-avd" ||
  mode === "--memory-avd" ||
  mode === "--avd" ||
  mode === "--recovery-avd" ||
  foldable;
delete env.SHERO_FOLD_AVD;
delete env.SHERO_USB_MIC;
if (
  controlled &&
  (!mic ||
    process.env.SHERO_USB_MIC ||
    process.env.SHERO_SPEAKER_PRESENT ||
    process.env.SHERO_MIC_RESUME_AFTER)
)
  throw Error("SCRIPTED_CONTROL_ONLY");
const expectedDecoder =
  "4b12aad6175e2165269a73de9d7328cc4872a1058672eac6e3a9018bafeb9af9";
const checkDecoder = () =>
  decoderIdentity(
    process.env.SHERO_EVALUATION_DIRECTORY ?? "",
    expectedDecoder,
  );
if (mic) {
  if (
    process.env.SHERO_MICROPHONE !== "1" ||
    !process.env.SHERO_EVALUATION_DIRECTORY ||
    (!controlled && process.env.SHERO_SPEAKER_PRESENT !== "1")
  )
    throw Error("A consenting speaker and the private decoder are required");
  if (!controlled) {
    await checkDecoder();
    env.SHERO_USB_MIC = "1";
  }
}
if (emulator) env.SHERO_FOLD_AVD = foldable ? "fold" : "1";
const host = (
  action: "start" | "capture" | "home" | "resume" | "restart" | "stop",
) =>
  execFileSync(
    "bash",
    ["tests/fold/host.sh", action, ...(s22 ? ["s22"] : [])],
    {
      env,
      maxBuffer: 24_000_000,
      stdio: ["ignore", "pipe", "inherit"],
    },
  );

async function rehearse() {
  if (
    !config.test ||
    config.slot !== "fold" ||
    process.argv.length !== 3 ||
    !(mode === "--usb" || mode === "--unfold" || emulator || fixedScreen)
  )
    throw Error(
      "Use --avd, --fraud-avd, --ask-avd, --image-avd, --review-avd, --review-before-avd, --privacy-avd, --access-avd, --admin-avd, --voice-avd, --report-avd, --identity-avd, --pool-avd, --memory-avd or --recovery-avd on Shero_UAT_API36, or --fold-avd on Shero_Fold_API36. Use --mic-s22, --trips-s22 or --ask-s22 only on an authorized, unlocked Galaxy S22 Ultra. Use --fraud-cover, --fraud-inner, --trips-cover, --trips-inner, --ask-cover, --ask-inner, --image-cover, --image-inner, --review-cover, --review-inner, --usb, --admin, --voice, --report, --identity, --unfold, --pool, --memory or --recovery only on an authorized, unlocked Fold7.",
    );
  await prepareTest();
  const web = await startWeb();
  const initialBuild = (
    await readFile("apps/web/.next/BUILD_ID", "utf8")
  ).trim();
  if (mic && process.env.SHERO_MIC_BUILD !== initialBuild) {
    await stop(web);
    throw Error("UNEXPECTED_MIC_BUILD");
  }
  const dir = `.local/fold/${Date.now()}`;
  let installed = false;
  let reviewBrowser: Browser | undefined;
  let reviewRoute: { serial: string; port: string } | undefined;
  let attached: Awaited<ReturnType<typeof _android.devices>> = [];
  async function detach() {
    if (reviewBrowser || reviewRoute) {
      try {
        await reviewBrowser?.close();
      } finally {
        if (reviewRoute)
          execFileSync(
            adb,
            [
              "-s",
              reviewRoute.serial,
              "forward",
              "--remove",
              `tcp:${reviewRoute.port}`,
            ],
            { env, stdio: "ignore" },
          );
      }
    }
    const devices = attached;
    attached = [];
    await Promise.all(devices.map((d) => d.close()));
  }
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    host("start");
    installed = true;
    const serial = emulator
      ? foldable
        ? "emulator-5586"
        : "emulator-5584"
      : execFileSync(adb, ["-d", "get-serialno"], {
          env,
          encoding: "utf8",
        }).trim();
    // Never record ADB output, device identifiers or unrelated windows.
    const shell = (...args: string[]) =>
      execFileSync(adb, ["-s", serial, "shell", ...args], {
        env,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        maxBuffer: 8_000_000,
      }).trim();
    async function foreground() {
      await expect
        .poll(
          () =>
            shell("dumpsys", "window")
              .split("\n")
              .some(
                (s) => s.includes("mCurrentFocus=") && s.includes(` ${pkg}/`),
              ),
          {
            timeout: 8000,
            message: "The test host must be in the foreground.",
          },
        )
        .toBe(true);
    }
    function panel() {
      if (emulator) return;
      const state = shell("cmd", "device_state", "state").split("\n")[0];
      const requests = shell("dumpsys", "device_state");
      const posture =
        state.match(/Committed state: [^\n]*name='(CLOSED|OPENED)'/)?.[1] ??
        null;
      const override = requests.match(
        /^\s*Override Request active:\s*(true|false)/im,
      )?.[1];
      const overrideActive = /Override Request active:\s*true/i.test(requests)
        ? true
        : override === "false"
          ? false
          : null;
      if ((mode === "--unfold" || fixedScreen) && overrideActive !== false)
        throw Error(
          "Cannot verify automatic panel selection. An Android test override is active or its status is unknown.",
        );
      if (s22) {
        if (!state.includes("name='DEFAULT'"))
          throw Error("Expected the Galaxy S22 Ultra default display.");
        return { posture: "DEFAULT", overrideActive };
      }
      if (requestedPanel && posture !== requestedPanel)
        throw Error("The requested physical display is not active.");
      return { posture, overrideActive };
    }
    async function testPage() {
      // Playwright's Android discovery inspects every connected device.
      // For scoped runs attach only to our verified temporary host.
      if (scopedHost) {
        if (requestedPanel || s22) {
          if (
            shell("getprop", "ro.product.model") !==
              (s22 ? "SM-S908E" : "SM-F966B") ||
            shell("getprop", "ro.kernel.qemu") === "1" ||
            shell("am", "get-current-user") !== "0"
          )
            throw Error(s22 ? "USB_S22_REQUIRED" : "USB_FOLD7_REQUIRED");
          panel();
          const stamp = (
            await readFile(".local/fold-host/active/stamp", "utf8")
          ).trim();
          if (
            !stamp ||
            !shell("dumpsys", "package", pkg)
              .split("\n")
              .some((line) => line.trim() === `versionName=${stamp}`)
          )
            throw Error("TEST_HOST_REQUIRED");
        } else if (serial !== "emulator-5584") throw Error("PIXEL_REQUIRED");
        await foreground();
        const pid = shell("pidof", pkg);
        if (!/^\d+$/.test(pid)) throw Error("TEST_HOST_REQUIRED");
        const reviewPort = execFileSync(
          adb,
          [
            "-s",
            serial,
            "forward",
            "--no-rebind",
            "tcp:0",
            `localabstract:webview_devtools_remote_${pid}`,
          ],
          { env, encoding: "utf8" },
        ).trim();
        if (!/^\d+$/.test(reviewPort)) throw Error("NO_TEST_HOST_PORT");
        reviewRoute = { serial, port: reviewPort };
        reviewBrowser = await chromium.connectOverCDP(
          `ws://127.0.0.1:${reviewPort}/devtools/browser`,
          { timeout: 10000, noDefaults: true },
        );
        const pages = reviewBrowser.contexts().flatMap((c) => c.pages());
        if (pages.length !== 1) throw Error("EXPECTED_ONE_TEST_PAGE");
        return pages[0];
      }
      attached = await _android.devices({ omitDriverInstall: true });
      const phone = attached.find((d) => d.serial() === serial);
      if (!phone || (!emulator && phone.model() !== "SM-F966B"))
        throw Error("Expected one USB Fold7.");
      return (await phone.webView({ pkg }, { timeout: 15000 })).page();
    }
    async function attach() {
      const page = await testPage();
      page.setDefaultTimeout(10000);
      await page.waitForURL(`${url}/**`);
      await foreground();
      await page.waitForFunction(() => !document.hidden);
      return page;
    }
    async function background(whileAway?: () => Promise<void>) {
      await detach();
      host("home");
      await expect
        .poll(
          () =>
            shell("dumpsys", "activity", "activities")
              .split("* Hist ")
              .some(
                (s) =>
                  s.split("\n")[0].includes(`${pkg}/.Rehearsal`) &&
                  s.includes("state=STOPPED"),
              ),
          { timeout: 10000 },
        )
        .toBe(true);
      await whileAway?.();
      host("resume");
      return attach();
    }
    const page = await attach();
    const initial = panel();
    if (initial && fixedScreen && !initial.posture)
      throw Error("Start on the open inner display or closed cover.");
    if (mode === "--unfold" && initial?.posture !== "CLOSED")
      throw Error("Start on the closed cover display.");
    const engine = await page.evaluate(
      () => navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0],
    );
    const captures: Array<{
      name: string;
      width: number;
      height: number;
      scale: number;
      overflow: number;
      imeVisible?: boolean;
    }> = [];
    const width = (p: Page) => p.evaluate(() => innerWidth);
    let resumedDuringUnfold = false;
    const fixture: Fixture = {
      async touch(target) {
        // Playwright pointers stay inside the test WebView. Never send
        // coordinates to whichever app might own the device display.
        await foreground();
        await target.click();
      },
      async capture(p, name) {
        await foreground();
        await p.evaluate(async () => {
          await document.fonts.ready;
        });
        if (!mic) await wait(400);
        const layout = await p.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
          scale: devicePixelRatio,
          overflow: document.documentElement.scrollWidth - innerWidth,
        }));
        expect(layout.overflow).toBe(0);
        // Prove that the software keyboard is actually present for both
        // message lengths. Only the app surface enters the screenshot.
        const draft =
          name === "03-keyboard" ||
          name === "04-retry" ||
          name === "19-edited" ||
          name === "11-typed" ||
          name === "J07-unsent" ||
          name === "J07-multiline";
        let imeVisible: boolean | undefined;
        if (
          (ask || trips || controlled) &&
          (draft ||
            name === "12b-settled" ||
            name === "09-unchanged" ||
            name === "J08-unsaved" ||
            name === "J04-preview")
        ) {
          const shown = shell(
            "dumpsys",
            "input_method",
            "|",
            "grep",
            "mInputShown=",
          ).match(/\bmInputShown=(true|false)\b/);
          if (!shown) throw Error("UNKNOWN_KEYBOARD_STATE");
          imeVisible = shown[1] === "true";
          expect(imeVisible).toBe(draft);
        }
        if (trips && ["03-keyboard", "04-retry", "19-edited"].includes(name)) {
          observations.push({
            frame: name,
            bounds: await editingBounds(p, name),
          });
        }
        const png = host("capture");
        if (trips && (name === "07-played" || name === "05-sample")) {
          // Current media device class only. Never save volume, device names,
          // personal app data, Bluetooth addresses or other audio diagnostics.
          const media = shell(
            "dumpsys",
            "audio",
            "|",
            "grep",
            "-A",
            "12",
            "--",
            "'- STREAM_MUSIC:'",
            "|",
            "grep",
            "-m",
            "1",
            "'Devices:'",
            "||",
            "true",
          );
          const route = /bluetooth|a2dp|ble_headset/i.test(media)
            ? "bluetooth"
            : /wired|usb|headset/i.test(media)
              ? "external"
              : /speaker/i.test(media)
                ? "speaker"
                : "unknown";
          observations.push({ frame: name, mediaOutput: route });
        }
        const screen = panel();
        if (screen && fixedScreen)
          expect(screen.posture).toBe(initial?.posture);
        if (screen && mode === "--unfold")
          expect(screen.posture).toBe(name === "draft" ? "CLOSED" : "OPENED");
        if (
          png.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
          png.toString("ascii", png.length - 8, png.length - 4) !== "IEND"
        )
          throw Error("App capture failed.");
        await writeFile(`${dir}/${name}.png`, png);
        captures.push({ name, ...layout, ...screen, imeVisible });
        console.log("Verified", name, layout.width, layout.height);
      },
      async changeDisplay(p) {
        if (mode !== "--unfold" && !foldable) return;
        const closed = () =>
          foldable
            ? shell("cmd", "device_state", "state").includes("name='CLOSED'")
            : panel()?.posture === "CLOSED";
        if (!closed()) throw Error("Start on the closed cover display.");
        const before = await width(p);
        if (foldable) {
          execFileSync(adb, ["-s", serial, "emu", "unfold"], {
            env,
            stdio: "ignore",
          });
        } else
          console.log(
            "Unfold the phone within ten minutes. Keep it unlocked and leave the draft untouched.",
          );
        await expect
          .poll(
            async () =>
              (foldable ? !closed() : panel()?.posture === "OPENED") &&
              (await width(p)) > before + 100,
            {
              timeout: foldable ? 90000 : 600000,
            },
          )
          .toBe(true);
        await wait(700);
        await foreground();
        if (mode === "--unfold") {
          // Android can briefly hide a still-live WebView during a real
          // panel switch. Only resume a page that still owns the draft.
          const resume = p.getByRole("button", { name: "Resume", exact: true });
          await expect(resume.or(p.getByLabel("Your answer"))).toBeVisible();
          if (await resume.isVisible()) {
            await expect(
              p.getByText("Draft on this page", { exact: true }),
            ).toBeVisible();
            await expect(p.locator("main")).not.toContainText("I can meet");
            await fixture.touch(resume);
            resumedDuringUnfold = true;
          }
        }
      },
      async interruptOffer(p, whileAway) {
        await p.evaluate(() => {
          document.addEventListener(
            "visibilitychange",
            () => {
              if (document.hidden)
                document.documentElement.dataset.concealed = String(
                  !document.querySelector(
                    "main article, dialog[open], main time",
                  ) &&
                    !/Member D|Withdraw|I’d like to meet|Private reason/.test(
                      document.querySelector("main")?.textContent ?? "",
                    ),
                );
            },
            { once: true },
          );
        });
        const resumed = await background(whileAway);
        expect(
          await resumed.evaluate(
            () => document.documentElement.dataset.concealed,
          ),
        ).toBe("true");
        return resumed;
      },
    };
    const measurements: AskMetrics[] = [];
    const observations: object[] = [];
    const runScoped = () =>
      controlled
        ? runInteraction(page, fixture, observations, dir)
        : mic
          ? runMicrophone(
              page,
              fixture,
              observations,
              s22 ? "s22" : mode === "--mic-inner" ? "inner" : "cover",
              dir,
            )
          : speech
            ? runOffline(page, fixture, observations)
            : fraud
              ? runFraud(page, fixture)
              : trips
                ? runTrips(page, fixture, observations)
                : ask
                  ? runAsk(page, fixture, measurements)
                  : image
                    ? runImage(page, fixture)
                    : runExactReview(
                        page,
                        fixture,
                        mode === "--review-before-avd",
                      );
    const checks = scopedHost
      ? await runScoped()
      : privacy
        ? await runPrivacy(page, fixture)
        : access
          ? await runAccess(page, fixture)
          : admin
            ? await runAdmin(page, fixture)
            : voice
              ? await runVoice(page, fixture)
              : rich
                ? await runReport(page, fixture)
                : identity
                  ? await runIdentity(page, fixture)
                  : checkPool
                    ? await runPool(page, fixture)
                    : memory
                      ? await runMemory(page, fixture)
                      : recovery
                        ? await runDraftRecovery(page, {
                            touch: fixture.touch,
                            capture: fixture.capture,
                            background,
                            async restart() {
                              await detach();
                              host("restart");
                              return attach();
                            },
                          })
                        : await runFoldJourney(page, fixture);
    if (
      (fraud || ask || trips || speech || mic) &&
      (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim() !==
        initialBuild
    )
      throw Error("BUILD_CHANGED");
    const receipt = {
      build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
      finished: new Date().toISOString(),
      synthetic: !mic || controlled,
      ...(controlled
        ? {
            fictionalAccount: true,
            source: "scripted-recovery",
            panel: initial,
          }
        : mic
          ? {
              fictionalAccount: true,
              decoder: await checkDecoder(),
              source: "live-mic",
              panel: initial,
            }
          : {}),
      environment: foldable
        ? "Shero_Fold_API36 emulator"
        : emulator
          ? "Shero_UAT_API36 emulator"
          : s22
            ? "USB Galaxy S22 Ultra SM-S908E"
            : "USB Fold7 SM-F966B",
      android: shell("getprop", "ro.build.version.release"),
      api: shell("getprop", "ro.build.version.sdk"),
      engine,
      mode,
      unfoldedDuringDraft: mode === "--unfold" || foldable,
      resumedDuringUnfold,
      checks,
      captures,
      ...(trips || speech || mic ? { observations } : {}),
      ...(ask ? { measurements } : {}),
      scope: controlled
        ? "Scripted recovery only. No microphone permission, volunteer, decoder or recognition score."
        : mic
          ? "Live, voluntary microphone test with fictional prompts only. App-only frames mask input fields. First-attempt scores are separate from requested lookups."
          : speech
            ? "Local synthetic audio through route-marker 09cebedf. No microphone or personal speech."
            : "Automated WebView interaction only. No human, TalkBack or speech score.",
    };
    await writeFile(`${dir}/run.json`, `${JSON.stringify(receipt, null, 2)}\n`);
    console.log("Verified", checks.length, "checks in", dir);
  } finally {
    try {
      await detach();
    } finally {
      try {
        await stop(web);
      } finally {
        if (installed) {
          host("stop");
          console.log(
            emulator
              ? "Temporary app and emulator mappings removed."
              : "Temporary application and USB mapping removed.",
          );
        }
      }
    }
  }
}
rehearse()
  .catch((e) => {
    // Only known categorical failures may leave the microphone harness.
    if (
      mic &&
      e instanceof Error &&
      [
        "TRACK_OR_LOOKUP",
        "REVIEW_ORDER",
        "UNEXPECTED_MOTION",
        "MIC_SESSION_LOST",
        "MIC_SURFACE_UNAVAILABLE",
        "PROFILE_CHANGED",
        "MISSING_TEST_NAVIGATION",
      ].includes(e.message)
    )
      console.error("Microphone check:", e.message);
    // Suppress command lines and identifiers on device errors.
    console.error(
      (!mic || controlled) && e instanceof Error && !("cmd" in e)
        ? e.message
        : "USB test stopped. Check the connection and host cleanup.",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
