// Exercise the phone test script in a disposable desktop browser context.
// Input is a generated tone and the response is stubbed. No phone, volunteer,
// speech model or microphone accuracy claim belongs to this check.
import { chromium, expect } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { runInteraction } from "./fold/mic-interaction";
import { runMicrophone } from "./fold/microphone";
import { startWeb, stop } from "./services";
import { pool } from "../packages/db/core";
import { prepareTest } from "../packages/db/bootstrap";
const source = "resources/docs/ai-intelligence/live/microphone/";
const prompts = JSON.parse(await readFile(source + "prompts.json", "utf8")) as {
  id: string;
  text: string;
}[];
const ids = ["U07", "U08", "U48", "U12", "U13", "U03", "U53", "U54", "U56"];
const exits = process.env.SHERO_MIC_EXIT_CHECKS === "1";
if (
  exits &&
  (process.env.SHERO_MIC_RESUME_AFTER || process.env.SHERO_MIC_DIAGNOSTIC)
)
  throw Error("INDEPENDENT_CONTROL");
if (exits) process.env.SHERO_MIC_RESUME_AFTER = "U07";
const after = process.env.SHERO_MIC_RESUME_AFTER;
const offset = after === undefined ? 0 : ids.indexOf(after) + 1;
if (after !== undefined && (!offset || offset >= ids.length))
  throw Error("Invalid rehearsal offset");
const remaining = ids.length - offset;
const expectedReads = Math.max(0, 3 - offset);
await prepareTest();
const web = await startWeb();
const browser = await chromium.launch();
try {
  for (const width of [384, 411, 749]) {
    const dir = ".local/mic/" + (exits ? "exits-" : "runner-") + width;
    await mkdir(dir, { recursive: true });
    const page = await browser.newPage({
      viewport: {
        width,
        height: width === 384 ? 748 : width === 411 ? 869 : 750,
      },
      permissions: [],
      hasTouch: true,
      isMobile: true,
    });
    page.setDefaultTimeout(8500);
    const fixture = {
      touch: async (b: import("@playwright/test").Locator) => b.click(),
      capture: async (p: import("@playwright/test").Page, k: string) => {
        await p.screenshot({ path: dir + "/" + k + ".png" });
      },
    };
    if (process.env.SHERO_MIC_DIAGNOSTIC === "1") {
      const checked = await runInteraction(page, fixture, [], dir);
      console.log("Controlled", width, checked);
      await page.close();
      continue;
    }
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        value: {
          async getUserMedia() {
            const context = new AudioContext({ sampleRate: 16000 });
            const output = context.createMediaStreamDestination();
            await context.resume();
            const source = context.createOscillator();
            source.connect(output);
            source.start();
            return output.stream;
          },
        },
      });
    });
    let i = offset;
    await page.route("**/me/voice/microphone", async (r) => {
      await page.waitForTimeout(300);
      const next = ids[i++];
      const prompt = prompts.find((v) => v.id === next);
      if (!prompt) throw Error("UNKNOWN_PROMPT");
      await r.fulfill({
        json: { heard: exits ? "Good folks tell that I jog." : prompt.text },
      });
    });
    const events: object[] = [];
    const actor = async () => {
      const tap = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      for (let index = offset; index < ids.length; index++) {
        const cue = page.locator('[data-mic="ready"] aside');
        await expect(cue).toContainText("Test " + (index + 1) + " of");
        await expect(cue).toContainText("Wait for Listening");
        await page.waitForTimeout(200);
        await tap("Use microphone");
        await expect(
          page.locator('[data-mic="listening"] aside'),
        ).toContainText("Read aloud");
        await page.waitForTimeout(500);
        await tap("Stop & review");
        await page.locator(".ask-transcript").waitFor();
        await page.waitForTimeout(300);
        if (exits) {
          await expect(page.locator("[data-kind=unclear]")).toBeVisible();
          await expect(page.locator("[data-advance]")).toBeEnabled();
          if (width === 411) {
            await tap("Cancel");
            await expect(page.locator(".ask-compose input")).toBeFocused();
            await page.waitForTimeout(600);
            await expect(page.locator("[data-advance]")).toBeEnabled();
            await tap("Exit test");
          } else {
            await page.evaluate(() =>
              window.dispatchEvent(new Event("shero-voice-withdrawn")),
            );
            await expect(page.getByLabel("What I heard")).toHaveCount(0);
          }
          return;
        }
        if (index < 3) {
          await tap("Ask");
          await page.locator("[data-ask-journey]").waitFor();
          // Verify Next after two rechecks of the answer on a small phone.
          if (index === 0 && width === 384) await page.waitForTimeout(8200);
        } else if (index === 5) {
          await tap("Type instead");
          const field = page.locator(".ask-compose input");
          await expect(field).toBeFocused();
          await field.pressSequentially("Q");
          await expect(field).toHaveValue("Q");
          await field.press("Enter");
        } else if (index === 6) {
          await tap("Cancel");
          await expect(page.locator(".ask-compose input")).toHaveValue(
            offset <= 5 ? "Q" : "",
          );
        }
        await tap(index === ids.length - 1 ? "Finish test" : "Next prompt");
      }
    };
    const [checks] = await Promise.all([
      runMicrophone(page, fixture, events, "synthetic", dir),
      actor(),
    ]);
    if (exits) {
      const reason = JSON.parse(
        await readFile(dir + "/exit.json", "utf8"),
      ).reason;
      expect(reason).toBe(width === 411 ? "close" : "withdrawn");
      expect(events).toHaveLength(2);
      expect(events[0]).toMatchObject({
        id: "U08",
        ending: true,
        lookups: 0,
        activeAfter: 0,
        cancel: width === 411,
      });
      expect(events[1]).toMatchObject({
        unchanged: true,
        writes: 0,
        resumeAfter: "U07",
      });
      expect(
        JSON.parse(await readFile(dir + "/navigation.json", "utf8"))[0]
          .advances,
      ).toBe(0);
      console.log("Exit verified", width, reason);
      await page.close();
      continue;
    }
    expect(checks).toHaveLength(remaining);
    expect(checks.map((label) => label.slice(0, 3))).toEqual(ids.slice(offset));
    expect(events.at(-1)).toMatchObject({
      lookups: expectedReads,
      uploads: remaining,
      planned: ids,
      ...(after !== undefined && { resumeAfter: after }),
      writes: 0,
      unchanged: true,
    });
    if (process.env.SHERO_ASK_ENGINE === "1")
      for (const event of events.slice(0, expectedReads))
        expect(event).toMatchObject({ answer: true, model: true });
    const scores = JSON.parse(await readFile(dir + "/scores.json", "utf8"));
    for (const row of scores)
      expect(row).toMatchObject({
        source: "browser-fixture",
        missing: false,
        preAskLookups: 0,
        writes: 0,
      });
    const progress = JSON.parse(
      await readFile(dir + "/checkpoints.json", "utf8"),
    );
    const rechecks = JSON.parse(await readFile(dir + "/rechecks.json", "utf8"));
    expect(progress).toHaveLength(remaining);
    expect(rechecks).toHaveLength(remaining);
    if (width === 384 && !offset)
      expect(rechecks[0].refreshes).toBeGreaterThanOrEqual(2);
    for (const [i, event] of rechecks.entries()) {
      expect(event.id).toBe(scores[i].id);
      expect(progress[i].id).toBe(scores[i].id);
      expect(progress[i].word_edits).toBe(scores[i].word_edits);
      if (i >= expectedReads) expect(event.refreshes).toBe(0);
    }
    console.log(
      "Dry run",
      width,
      checks.length,
      "U07 refreshes",
      rechecks[0].refreshes,
    );
    await page.close();
  }
} finally {
  await browser.close();
  await stop(web);
  await pool.end();
}
