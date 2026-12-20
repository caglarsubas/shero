import { execFileSync } from "node:child_process";

export const serial = process.env.ANDROID_SERIAL ?? "emulator-5584";
const sdk =
  process.env.ANDROID_HOME ?? `${process.env.HOME}/Library/Android/sdk`;
export const adb = (...args: string[]) =>
  execFileSync(`${sdk}/platform-tools/adb`, ["-s", serial, ...args], {
    maxBuffer: 16_000_000,
  });
if (
  !/^emulator-\d+$/.test(serial) ||
  adb("emu", "avd", "name").toString().split(/\r?\n/)[0] !== "Shero_UAT_API36"
)
  throw Error("DEDICATED_EMULATOR_REQUIRED");
if (adb("shell", "getprop", "sys.boot_completed").toString().trim() !== "1")
  throw Error("WAIT_FOR_EMULATOR_BOOT");

export function checkForeground() {
  const current = adb("shell", "dumpsys", "window")
    .toString()
    .split("\n")
    .find((line) => line.includes("mCurrentFocus"));
  if (!current?.includes("local.shero.uat/"))
    throw Error("REHEARSAL_NOT_IN_FOREGROUND");
}
