import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execute } from "../packages/db/commands";
import { pool } from "../packages/db/core";
import * as fixtures from "../packages/providers/fixture-speech";
import { member, reset } from "./helpers";

const clip = { voice: "gb", clip: "U07" };
let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "shero-voice-"));
  vi.stubEnv("SHERO_BROWSER_HARNESS", "1");
  vi.stubEnv("SHERO_EVALUATION_DIRECTORY", dir);
  await reset();
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

test("No voice fixture route or selector in an ordinary session, even after opting in", async () => {
  const a = await member("A", false);
  await a.post("me/consents", { voice: true });
  const spy = vi.spyOn(fixtures, "decodeFixture");
  for (const key of ["SHERO_BROWSER_HARNESS", "SHERO_EVALUATION_DIRECTORY"]) {
    const original = process.env[key];
    vi.stubEnv(key, undefined);
    expect(await a.get("me/setup")).not.toHaveProperty("offline_clips");
    await expect(a.post("me/voice/fixture", clip)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    vi.stubEnv(key, original);
  }
  expect(spy).not.toHaveBeenCalled();
});

test("Reject extra inputs, unlisted samples and a changed audio manifest", async () => {
  for (const input of [
    { ...clip, transcript: "No hint" },
    { ...clip, clip: "U66" },
    { ...clip, voice: "other" },
    { ...clip, clip: "U1" },
  ]) {
    expect(fixtures.voiceFixture.safeParse(input).success).toBe(false);
  }
  await writeFile(join(dir, "audio.json"), "{}");
  await expect(fixtures.decodeFixture(clip)).rejects.toMatchObject({
    code: "UNAVAILABLE",
  });
});

test("Only a current grant permits decoding. Successful reads leave no command receipt or profile change", async () => {
  const a = await member("A", false);
  const mock = vi
    .spyOn(fixtures, "decodeFixture")
    .mockResolvedValue({ heard: "Is my jog invisible?" });
  await expect(a.post("me/voice/fixture", clip)).rejects.toMatchObject({
    code: "VOICE_PERMISSION_REQUIRED",
  });
  expect(mock).not.toHaveBeenCalled();
  await a.post("me/consents", { voice: true });
  expect(await a.get("me/setup")).toMatchObject({ offline_clips: true });
  await a.post("interviews", {});
  const before = await a.get("me/profile");
  await expect(a.post("me/voice/fixture", clip)).resolves.toEqual({
    heard: "Is my jog invisible?",
  });
  expect(mock).toHaveBeenCalledOnce();
  expect(await a.get("me/profile")).toEqual(before);
  const result = await pool.query(
    "SELECT count(*)::int AS count FROM command_receipts WHERE path='me/voice/fixture'",
  );
  expect(result.rows[0].count).toBe(0);
});

test.each(["withdraw", "renew", "cancel"])(
  "A late local result is discarded on %s",
  async (action) => {
    const a = await member("A", false);
    await a.post("me/consents", { voice: true });
    const controller = new AbortController();
    const mock = vi
      .spyOn(fixtures, "decodeFixture")
      .mockImplementation(async (_input, signal) => {
        expect(signal).toBe(controller.signal);
        if (action === "cancel") controller.abort();
        else {
          await a.post("me/consents", { voice: false });
          if (action === "renew") await a.post("me/consents", { voice: true });
        }
        return { heard: "Is my jogging visible?" };
      });
    await expect(
      execute(
        a.owner,
        "POST",
        "me/voice/fixture",
        clip,
        crypto.randomUUID(),
        undefined,
        controller.signal,
      ),
    ).rejects.toMatchObject({ code: "VOICE_PERMISSION_REQUIRED" });
    expect(mock).toHaveBeenCalledOnce();
  },
);
