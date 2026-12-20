// Operator-guided real TalkBack on the dedicated emulator. Never toggle
// accessibility settings here, and never record a screen reader transcript.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { config } from "../packages/db/config";
import { pool } from "../packages/db/core";
import { adb, checkForeground } from "./android/device";
import {
  deadlineJourney,
  deadlineSteps,
  expireWhileAway,
} from "./deadline-journey";
import { reset } from "./helpers";
import { startWeb, stop } from "./services";

function checkService() {
  const state = adb("shell", "dumpsys", "accessibility").toString();
  if (
    !/Bound services:[^\n]*label=TalkBack[,\]]/.test(state) ||
    !state.includes("touchExplorationEnabled=true")
  )
    throw Error(
      "Enable TalkBack and touch exploration on the dedicated emulator first.",
    );
}
async function rehearse() {
  if (!config.test || config.slot !== "mobile" || !process.stdin.isTTY)
    throw Error("GUIDED_MOBILE_TEST_ONLY");
  checkService();
  const dir = `.local/talkback/${Date.now()}`;
  await mkdir(dir, { recursive: true });
  // Bind before resetting to avoid disturbing another running mobile test.
  const web = await startWeb();
  const cli = createInterface({ input: process.stdin, output: process.stdout });
  const checks: string[] = [];
  try {
    await reset();
    const offer = await deadlineJourney();
    adb("reverse", "tcp:33214", "tcp:33214");
    adb("shell", "am", "start", "-S", "-W", "-n", "local.shero.uat/.Rehearsal");
    console.log(
      "Use TalkBack next and previous gestures and double-tap to activate. Stop if the focus or action is wrong. Show only the fictional test.",
    );
    for (const [step, instruction] of deadlineSteps) {
      if (step === "offer-expired")
        await expireWhileAway((q) => cli.question(q), offer.expire);
      console.log(instruction);
      const focus = {
        "offer-deadline": "the decision shortcut",
        "offer-actions": "I’d like to meet",
        "offer-pass": "Cancel inside the unconfirmed pass dialog",
        "offer-return": "the decision heading or its no-answer explanation",
        "offer-yes": "the saved answer or its privacy explanation",
        "offer-expired": "Safety Center",
      }[step];
      if (
        (
          await cli.question(
            `Check accessibility focus on ${focus}, then type pass to verify and capture. `,
          )
        ).trim() !== "pass"
      )
        throw Error(`Stopped at ${step}`);
      await offer.check(step);
      checkService();
      checkForeground();
      await writeFile(`${dir}/${step}.png`, adb("exec-out", "screencap", "-p"));
      checks.push(step);
    }
    const receipt = {
      build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
      finished: new Date().toISOString(),
      synthetic: true,
      guided: true,
      environment: "Shero_UAT_API36 · Android System WebView",
      talkback_bound: true,
      touch_exploration: true,
      scope:
        "Observed focus and navigation with server checks. Speech comprehension and human acceptance pending.",
      checks,
    };
    await writeFile(`${dir}/run.json`, `${JSON.stringify(receipt, null, 2)}\n`);
    console.log("Verified", checks.length, "TalkBack checkpoints in", dir);
  } finally {
    cli.close();
    await stop(web);
    adb("reverse", "--remove", "tcp:33214");
  }
}
rehearse()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
