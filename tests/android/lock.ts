// Only the named, credential-free Pixel emulator. Never operate a USB phone.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { _android, expect } from "@playwright/test";
import { config } from "../../packages/db/config";
import { pool } from "../../packages/db/core";
import { runDraftRecovery } from "../fold/journey";
import { startWeb, stop, url } from "../services";
import { adb, checkForeground, serial } from "./device";

const pkg = "local.shero.uat";
const port = "tcp:33214";
const keyguard = () =>
  adb("shell", "dumpsys", "window", "policy")
    .toString()
    .split("KeyguardServiceDelegate")
    .at(1) ?? "";
const power = () =>
  adb("shell", "dumpsys", "power")
    .toString()
    .match(/mWakefulness=(\w+)/)?.[1];
const key = (code: string) => adb("shell", "input", "keyevent", code);
let attached: Awaited<ReturnType<typeof _android.devices>> = [];
async function detach() {
  const devices = attached;
  attached = [];
  for (const d of devices) await d.close();
}
async function attach() {
  checkForeground();
  attached = await _android.devices({ omitDriverInstall: true });
  const d = attached.find((d) => d.serial() === serial);
  if (!d) throw Error("MISSING_EMULATOR");
  const page = await (await d.webView({ pkg }, { timeout: 15000 })).page();
  page.setDefaultTimeout(10000);
  await page.waitForURL(`${url}/**`);
  await page.waitForFunction(() => !document.hidden);
  return page;
}
async function launch() {
  adb("shell", "am", "start", "-S", "-W", "-n", `${pkg}/.Rehearsal`);
  return attach();
}
function requireSwipeOnly() {
  if (!/\bsecure=false\b/.test(keyguard()))
    throw Error("USE_CREDENTIAL_FREE_TEST_AVD");
}
// API 36's delegate may cache inputRestricted=false while the monitor
// below it already reports a locked display. Require both monitor fields.
function restricted() {
  const state = keyguard();
  if (
    state.includes("mIsShowing=true") &&
    state.includes("mInputRestricted=true")
  )
    return true;
  if (
    state.includes("mIsShowing=false") &&
    state.includes("mInputRestricted=false")
  )
    return false;
  return null;
}
async function lock() {
  checkForeground();
  requireSwipeOnly();
  await detach();
  key("KEYCODE_SLEEP");
  try {
    await expect.poll(power, { timeout: 10000 }).toBe("Asleep");
    await expect.poll(restricted, { timeout: 10000 }).toBe(true);
    console.log("Verified screen asleep with input restricted.");
  } finally {
    key("KEYCODE_WAKEUP");
  }
  await expect.poll(power).toBe("Awake");
  requireSwipeOnly();
  await expect.poll(() => keyguard().includes("showing=true")).toBe(true);
  await wait(800);
  // Swipe up on the default Pixel 7 lock screen. Never enter a credential.
  adb("shell", "input", "swipe", "540", "2000", "540", "350", "350");
  await expect.poll(restricted).toBe(false);
  console.log("Verified swipe lock released on the dedicated emulator.");
  await wait(500);
  return attach();
}

async function run() {
  if (!config.test || config.slot !== "mobile" || serial !== "emulator-5584")
    throw Error("ISOLATED_MOBILE_ONLY");
  requireSwipeOnly();
  if (
    adb("shell", "locksettings", "get-disabled").toString().trim() !== "false"
  )
    throw Error("ENABLE_SWIPE_ON_DEDICATED_EMULATOR");
  expect(restricted()).toBe(false);
  expect(power()).toBe("Awake");
  const dir = `.local/lock/${Date.now()}`;
  await mkdir(dir, { recursive: true });
  const web = await startWeb();
  let mapped = false;
  try {
    adb("reverse", "--no-rebind", port, port);
    mapped = true;
    const captures: string[] = [];
    const checks = await runDraftRecovery(await launch(), {
      touch: async (item) => {
        checkForeground();
        await item.click();
      },
      background: lock,
      restart: async () => {
        await detach();
        const pid = () => adb("shell", "pidof", pkg).toString().trim();
        const before = pid();
        const fresh = await launch();
        expect(pid()).not.toBe(before);
        return fresh;
      },
      capture: async (page, name) => {
        await page.evaluate(() => document.fonts.ready.then(() => true));
        await wait(500);
        checkForeground();
        expect(restricted()).toBe(false);
        const file = `${name}.png`;
        await writeFile(`${dir}/${file}`, adb("exec-out", "screencap", "-p"));
        captures.push(file);
      },
    });
    const receipt = {
      build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
      finished: new Date().toISOString(),
      synthetic: true,
      environment: "Shero_UAT_API36 emulator · Pixel 7 · swipe lock",
      lock: [
        "Asleep, input restricted",
        "Awake, keyguard showing",
        "Swiped up, input allowed",
      ],
      checks,
      captures,
    };
    await writeFile(`${dir}/run.json`, `${JSON.stringify(receipt, null, 2)}\n`);
    console.log("Verified", checks.length, "recovery checks in", dir);
  } finally {
    await detach();
    if (mapped) adb("reverse", "--remove", port);
    await stop(web);
  }
}
run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
