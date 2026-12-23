import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createConnection } from "node:net";
import { micEnabled } from "./mic-mode";
import { z } from "zod";
import { config } from "../db/config";
import { fail } from "../db/core";

export const voiceFixture = z.strictObject({
  voice: z.enum(["us", "gb"]),
  clip: z.string().regex(/^U(?:0[1-9]|[1-5][0-9]|6[0-5])$/),
});
const key = "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b";
const hash = (v: Buffer) => createHash("sha256").update(v).digest("hex");
export function offlineAvailable() {
  return (
    config.test &&
    process.env.SHERO_BROWSER_HARNESS === "1" &&
    !!process.env.SHERO_EVALUATION_DIRECTORY
  );
}

export async function decodeFixture(input: unknown, signal?: AbortSignal) {
  const dir = process.env.SHERO_EVALUATION_DIRECTORY;
  if (!dir || !offlineAvailable()) fail("NOT_FOUND", 404);
  const { clip, voice } = voiceFixture.parse(input);
  try {
    const manifest = await readFile(join(dir, "audio.json"));
    if (hash(manifest) !== key) fail("UNAVAILABLE", 503);
    const waveform = await readFile(join(dir, voice, `${clip}.pcm`));
    if (
      hash(waveform) !==
      JSON.parse(manifest.toString()).clips[voice].sha256[clip]
    )
      fail("UNAVAILABLE", 503);
    return await decodePcm(waveform, signal);
  } catch {
    fail("UNAVAILABLE", 503);
  }
}

export async function decodePcm(waveform: Buffer, signal?: AbortSignal) {
  const dir = process.env.SHERO_EVALUATION_DIRECTORY;
  if (!dir || !offlineAvailable()) fail("NOT_FOUND", 404);
  try {
    // No context, metadata or references go to the local recognizer.
    const data = await new Promise<string>((resolve, reject) => {
      const abort = AbortSignal.any([
        AbortSignal.timeout(20000),
        ...(signal ? [signal] : []),
      ]);
      abort.throwIfAborted();
      const client = createConnection({
        path: join(dir, "decoder.sock"),
        signal: abort,
        allowHalfOpen: true,
      });
      let text = "";
      client.setEncoding("utf8");
      client.once("connect", () => client.end(waveform));
      client.on("data", (s) => {
        text += s;
        if (text.length > 500) client.destroy(new Error("LIMIT"));
      });
      client.once("error", reject);
      client.once("end", () => resolve(text));
      client.once("close", () => reject(new Error("CLOSED")));
    });
    if (data === "\0" && micEnabled()) return { heard: "" };
    if (!data.trim() || data.length > 500 || /[\r\n]/.test(data))
      fail("UNAVAILABLE", 503);
    return { heard: data };
  } catch {
    fail("UNAVAILABLE", 503);
  }
}
