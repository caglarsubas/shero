import { reset, member } from "./helpers";
import { execute } from "../packages/db/commands";
import { pool } from "../packages/db/core";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { reviewKind } from "../packages/providers/ask-scope";
async function main() {
  process.umask(0o077);
  await reset();
  const a = await member("A", false);
  const run = async (voice: string, clip: string) => {
    const r = await execute(
      a.owner,
      "POST",
      "me/voice/fixture",
      { voice, clip },
      crypto.randomUUID(),
    );
    assert.equal(r.status, 200);
    return r.data as { heard: string };
  };
  await assert.rejects(run("gb", "U07"), /VOICE_PERMISSION_REQUIRED/);
  await a.post("me/consents", { voice: true });
  for (const input of [
    "Stop",
    "Stock",
    "I don't want to show this",
    "Is my jog invisible?",
    "Good folks tell how far I travel.",
    "Full matching",
    "Yes",
    "Allow it",
    "Cancel",
  ])
    assert.notEqual(reviewKind(input), "read", input);
  const f = "resources/docs/ai-intelligence/live/first-pass/";
  const dir = ".local/measured/";
  await mkdir(dir, { recursive: true });
  const audio = JSON.parse(await readFile(f + "audio.json", "utf8"));
  const digest = createHash("sha256")
    .update(
      await readFile(
        "resources/docs/ai-intelligence/live/route-marker/decoder.py",
      ),
    )
    .digest("hex");
  for (const v of ["gb", "us"]) {
    const start = new Date().toISOString();
    const transcripts: Record<string, string> = {};
    for (const id of Object.keys(audio.clips[v].sha256)) {
      const result = await run(v, id);
      assert.equal(typeof result.heard, "string");
      transcripts[id] = result.heard;
      if (Object.keys(transcripts).length % 10 === 0)
        console.log(v, Object.keys(transcripts).length);
    }
    const result = {
      source: v,
      started_utc: start,
      finished_utc: new Date().toISOString(),
      decoder_sha256: digest,
      audio_sha256: audio.clips[v].stimulus_sha256,
      transcripts,
    };
    await writeFile(dir + v + ".json", JSON.stringify(result, null, 2) + "\n", {
      mode: 0o600,
      flag: "wx",
    });
    console.log(v, "complete", Object.keys(transcripts).length);
  }
  await a.post("me/consents", { voice: false });
  await assert.rejects(run("us", "U07"), /VOICE_PERMISSION_REQUIRED/);
}
main().finally(() => pool.end());
