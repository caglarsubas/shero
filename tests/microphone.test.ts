import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as speech from "../packages/providers/fixture-speech";
import { execute } from "../packages/db/commands";
import { pool } from "../packages/db/core";
import { member, reset } from "./helpers";
let dir: string;
const path = "me/voice/microphone";
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "shero-mic-"));
  vi.stubEnv("SHERO_BROWSER_HARNESS", "1");
  vi.stubEnv("SHERO_EVALUATION_DIRECTORY", dir);
  vi.stubEnv("SHERO_MICROPHONE", "1");
  await reset();
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});
async function ready() {
  const a = await member("A", false);
  await a.post("me/consents", { voice: true });
  const grant = ((await a.get("me/setup")) as { mic_grant?: string }).mic_grant;
  expect(grant).toMatch(/^[a-f0-9]{64}$/);
  return { a, grant };
}
test("No recording route outside a designated local microphone run", async () => {
  const { a, grant } = await ready();
  for (const key of [
    "SHERO_BROWSER_HARNESS",
    "SHERO_MICROPHONE",
    "SHERO_EVALUATION_DIRECTORY",
  ]) {
    const prev = process.env[key];
    vi.stubEnv(key, undefined);
    expect(await a.get("me/setup")).not.toHaveProperty("mic_grant");
    await expect(
      a.post(path, { grant, pcm: Buffer.alloc(4000, 1) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    vi.stubEnv(key, prev);
  }
  await a.post("me/consents", { voice: false });
  expect(await a.get("me/setup")).not.toHaveProperty("mic_grant");
  await expect(
    a.post(path, { grant, pcm: Buffer.alloc(4000, 1) }),
  ).rejects.toMatchObject({ code: "VOICE_PERMISSION_REQUIRED" });
});
test("Never send silence, mismatched encodings, stale grants or extra instructions to the decoder", async () => {
  const { a, grant } = await ready();
  for (const pcm of [
    null,
    "opaque",
    Buffer.alloc(3200),
    Buffer.alloc(3198, 1),
    Buffer.alloc(3201, 1),
    Buffer.alloc(480002, 1),
  ]) {
    await expect(a.post(path, { grant, pcm })).rejects.toMatchObject({
      code: "INVALID_FIELDS",
    });
  }
  await expect(
    a.post(path, { grant, pcm: Buffer.alloc(3200, 1), prompt: "hint" }),
  ).rejects.toMatchObject({ code: "INVALID_FIELDS" });
  await a.post("me/consents", { voice: false });
  await a.post("me/consents", { voice: true });
  await expect(
    a.post(path, { grant, pcm: Buffer.alloc(3200, 1) }),
  ).rejects.toMatchObject({ code: "VOICE_PERMISSION_REQUIRED" });
});
test.each(["cancel", "withdraw", "renew", "success"])(
  "Microphone read %s has no receipt, no profile mutation or lingering PCM",
  async (action) => {
    const { a, grant } = await ready();
    const ctrl = new AbortController(),
      pcm = Buffer.alloc(4000, 2);
    await a.post("interviews", {});
    const before = await a.get("me/profile");
    const mock = vi
      .spyOn(speech, "decodePcm")
      .mockImplementation(async (bytes, signal) => {
        expect(signal).toBe(ctrl.signal);
        expect(bytes.length).toBe(4000);
        if (action === "cancel") ctrl.abort();
        if (action === "withdraw" || action === "renew")
          await a.post("me/consents", { voice: false });
        if (action === "renew") await a.post("me/consents", { voice: true });
        return { heard: "Is my jog invisible?" };
      });
    const response = execute(
      a.owner,
      "POST",
      path,
      { pcm, grant },
      crypto.randomUUID(),
      undefined,
      ctrl.signal,
    );
    if (action === "success")
      await expect(response).resolves.toEqual({
        status: 200,
        data: { heard: "Is my jog invisible?" },
      });
    else
      await expect(response).rejects.toMatchObject({
        code: "VOICE_PERMISSION_REQUIRED",
      });
    expect(mock).toHaveBeenCalledOnce();
    expect(pcm.every((b) => !b)).toBe(true);
    expect(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM command_receipts WHERE path=$1",
          [path],
        )
      ).rows[0].n,
    ).toBe(0);
    expect(await a.get("me/profile")).toEqual(before);
  },
);
