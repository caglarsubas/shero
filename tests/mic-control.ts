// Optional, isolated transport control. No device, real microphone or provider.
// Feed pinned fictional waveforms through a MediaStream, the app's AudioWorklet,
// the real POST and local decoder. Cancel every review. Compare before edits.
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
import { runMicrophone } from "./fold/microphone";
import { startWeb, stop } from "./services";
import { pool } from "../packages/db/core";
import { prepareTest } from "../packages/db/bootstrap";

const root = process.env.SHERO_SYNTHETIC_CHECK;
if (
  !root ||
  process.env.SHERO_RUNTIME !== "test" ||
  process.env.SHERO_MICROPHONE !== "1" ||
  process.env.SHERO_SPEAKER_PRESENT ||
  process.env.SHERO_TEST_SLOT !== "miccontrol"
)
  throw Error("BROWSER_CONTROL_ONLY");
const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const raw = await readFile(
  "resources/docs/ai-intelligence/live/first-pass/audio.json",
);
if (
  hash(raw) !==
  "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b"
)
  throw Error("SCRIPT");
const manifest = JSON.parse(raw.toString());
const ids = ["U07", "U08", "U48", "U12", "U13", "U03", "U53", "U54", "U56"];
await prepareTest();
const web = await startWeb();
const browser = await chromium.launch();
try {
  for (const voice of ["gb", "us"]) {
    const dir = ".local/mic/control-" + voice;
    await mkdir(dir, { recursive: true });
    const clips = await Promise.all(
      ids.map(async (id) => {
        const audio = await readFile(join(root, voice, id + ".pcm"));
        if (hash(audio) !== manifest.clips[voice].sha256[id])
          throw Error("WAVEFORM");
        return audio.toString("base64");
      }),
    );
    const page = await browser.newPage({
      viewport: { width: 411, height: 869 },
      permissions: [],
      isMobile: true,
      hasTouch: true,
    });
    page.setDefaultTimeout(25000);
    await page.addInitScript((list: string[]) => {
      Object.defineProperty(navigator, "mediaDevices", {
        value: {
          async getUserMedia() {
            const raw = list.shift();
            if (!raw) throw Error("NO_CLIP");
            const pcm = new Int16Array(
              Uint8Array.from(atob(raw), (x) => x.charCodeAt(0)).buffer,
            );
            const ctx = new AudioContext({ sampleRate: 16000 });
            const output = ctx.createMediaStreamDestination();
            await ctx.resume();
            const source = ctx.createBufferSource();
            const buf = ctx.createBuffer(1, pcm.length, 16000);
            buf.copyToChannel(
              Float32Array.from(pcm, (v) => v / 32768),
              0,
            );
            source.buffer = buf;
            source.connect(output);
            source.onended = () => {
              document.documentElement.dataset.finished = "yes";
            };
            source.start(ctx.currentTime + 0.35);
            return output.stream;
          },
        },
      });
    }, clips);
    const events: object[] = [];
    const driver = async () => {
      const tap = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      for (const i of ids.keys()) {
        await expect(page.locator("[data-mic=ready] aside")).toContainText(
          "Test " + (i + 1) + " of",
        );
        await page.evaluate(
          () => delete document.documentElement.dataset.finished,
        );
        await tap("Use microphone");
        await page.locator("[data-mic=listening]").waitFor();
        await page.waitForFunction(
          () => document.documentElement.dataset.finished === "yes",
        );
        await page.waitForTimeout(250);
        await tap("Stop & review");
        await page.locator(".ask-transcript").waitFor();
        await page.waitForTimeout(220);
        await tap("Cancel");
        await tap(i === ids.length - 1 ? "Finish test" : "Next prompt");
      }
    };
    const [checked] = await Promise.all([
      runMicrophone(
        page,
        { touch: async (t) => t.click(), capture: async () => {} },
        events,
        "synthetic",
        dir,
      ),
      driver(),
    ]);
    expect(checked).toHaveLength(9);
    expect(events.at(-1)).toMatchObject({
      lookups: 0,
      writes: 0,
      unchanged: true,
      uploads: 9,
    });
    const scores = JSON.parse(await readFile(join(dir, "scores.json"), "utf8"));
    for (const s of scores)
      expect(s).toMatchObject({
        source: "browser-fixture",
        attempt: 1,
        missing: false,
        writes: 0,
        preAskLookups: 0,
      });
    console.log(
      "Synthetic",
      voice,
      "transports",
      scores.length,
      "normalized word errors",
      scores.reduce(
        (n: number, s: { word_edits: number }) => n + s.word_edits,
        0,
      ),
    );
    await page.close();
  }
} finally {
  await browser.close();
  await stop(web);
  await pool.end();
}
