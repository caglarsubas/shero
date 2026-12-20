// Explicit opt-in only. A separate local package owns the WebView capture,
// so neither the launcher nor another app can enter an evidence file.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { _android, expect, type Page } from "@playwright/test";
import { prepareTest } from "../../packages/db/bootstrap";
import { config } from "../../packages/db/config";
import { pool } from "../../packages/db/core";
import { startWeb, stop, url } from "../services";
import { runFoldJourney } from "./journey";

const mode = process.argv[2];
const pkg = "local.shero.fold";
const sdk =
  process.env.ANDROID_HOME ?? `${process.env.HOME}/Library/Android/sdk`;
const adb = `${sdk}/platform-tools/adb`;
const env = { ...process.env };
delete env.ANDROID_SERIAL;
const foldable = mode === "--fold-avd";
const emulator = mode === "--avd" || foldable;
delete env.SHERO_FOLD_AVD;
if (emulator) env.SHERO_FOLD_AVD = foldable ? "fold" : "1";
const host = (action: "start" | "capture" | "resume" | "stop") =>
  execFileSync("bash", ["tests/fold/host.sh", action], {
    env,
    maxBuffer: 24_000_000,
    stdio: ["ignore", "pipe", "inherit"],
  });

async function rehearse() {
  if (
    !config.test ||
    config.slot !== "fold" ||
    !["--usb", "--unfold", "--avd", "--fold-avd"].includes(mode)
  )
    throw Error(
      "Use --avd on Shero_UAT_API36 or --fold-avd on Shero_Fold_API36. Use --usb or --unfold only on an authorized, unlocked Fold7.",
    );
  await prepareTest();
  const web = await startWeb();
  const dir = `.local/fold/${Date.now()}`;
  let installed = false;
  let attached: Awaited<ReturnType<typeof _android.devices>> = [];
  async function detach() {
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
    function foreground() {
      if (
        !shell("dumpsys", "window")
          .split("\n")
          .some((s) => s.includes("mCurrentFocus=") && s.includes(`${pkg}/`))
      )
        throw Error("The test host must be in the foreground.");
    }
    async function attach() {
      attached = await _android.devices({ omitDriverInstall: true });
      const phone = attached.find((d) => d.serial() === serial);
      if (!phone || (!emulator && phone.model() !== "SM-F966B"))
        throw Error("Expected one USB Fold7.");
      const page = await (
        await phone.webView({ pkg }, { timeout: 15000 })
      ).page();
      page.setDefaultTimeout(10000);
      await page.waitForURL(`${url}/**`);
      foreground();
      return page;
    }
    const page = await attach();
    const engine = await page.evaluate(
      () => navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0],
    );
    const captures: Array<{
      name: string;
      width: number;
      height: number;
      scale: number;
      overflow: number;
    }> = [];
    const width = (p: Page) => p.evaluate(() => innerWidth);
    const checks = await runFoldJourney(page, {
      async touch(target) {
        // Playwright pointers stay inside the test WebView. Never send
        // coordinates to whichever app might own the device display.
        foreground();
        await target.click();
      },
      async capture(p, name) {
        foreground();
        await p.evaluate(async () => {
          await document.fonts.ready;
        });
        await wait(400);
        const layout = await p.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
          scale: devicePixelRatio,
          overflow: document.documentElement.scrollWidth - innerWidth,
        }));
        expect(layout.overflow).toBe(0);
        const png = host("capture");
        if (
          png.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
          png.toString("ascii", png.length - 8, png.length - 4) !== "IEND"
        )
          throw Error("App capture failed.");
        await writeFile(`${dir}/${name}.png`, png);
        captures.push({ name, ...layout });
        console.log("Verified", name, layout.width, layout.height);
      },
      async changeDisplay(p) {
        if (mode !== "--unfold" && !foldable) return;
        const closed = () =>
          shell("cmd", "device_state", "state").includes("name='CLOSED'");
        if (!closed()) throw Error("Start on the closed cover display.");
        const before = await width(p);
        if (foldable) {
          execFileSync(adb, ["-s", serial, "emu", "unfold"], {
            env,
            stdio: "ignore",
          });
        } else console.log("Unfold the phone now. Leave the draft untouched.");
        await expect
          .poll(async () => !closed() && (await width(p)) > before + 100, {
            timeout: 90000,
          })
          .toBe(true);
        await wait(700);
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
        await detach();
        foreground();
        shell("input", "keyevent", "KEYCODE_HOME");
        await expect
          .poll(() =>
            shell("dumpsys", "activity", "activities")
              .split("* Hist ")
              .some(
                (s) =>
                  s.split("\n")[0].includes(`${pkg}/.Rehearsal`) &&
                  s.includes("state=STOPPED"),
              ),
          )
          .toBe(true);
        await whileAway?.();
        host("resume");
        const resumed = await attach();
        expect(
          await resumed.evaluate(
            () => document.documentElement.dataset.concealed,
          ),
        ).toBe("true");
        return resumed;
      },
    });
    const receipt = {
      build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
      finished: new Date().toISOString(),
      synthetic: true,
      environment: foldable
        ? "Shero_Fold_API36 emulator"
        : emulator
          ? "Shero_UAT_API36 emulator"
          : "USB Fold7 SM-F966B",
      android: shell("getprop", "ro.build.version.release"),
      api: shell("getprop", "ro.build.version.sdk"),
      engine,
      unfoldedDuringDraft: mode === "--unfold" || foldable,
      checks,
      captures,
      scope:
        "Automated WebView interaction only. No human, TalkBack or speech score.",
    };
    await writeFile(`${dir}/run.json`, `${JSON.stringify(receipt, null, 2)}\n`);
    console.log("Verified", checks.length, "checks in", dir);
  } finally {
    try {
      await detach();
    } finally {
      await stop(web);
      if (installed) {
        host("stop");
        console.log("Temporary application and USB mapping removed.");
      }
    }
  }
}
rehearse()
  .catch((e) => {
    // Suppress command lines and identifiers on device errors.
    console.error(
      e instanceof Error && !("cmd" in e)
        ? e.message
        : "USB test stopped. Check the connection and host cleanup.",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
