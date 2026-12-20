import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { member, reset } from "./helpers";

beforeEach(async () => reset());

async function capture() {
  const a = await member("A", false);
  await a.post("me/consents", { voice: true });
  const interview = await a.post("interviews", {});
  const voice = (body: unknown, key?: string) =>
    a.post(`interviews/${interview.id}/voice`, body, key);
  const start = async () =>
    voice({
      action: "start",
      expected_interview_revision: (await a.get("interviews")).revision,
    });
  const { capture_id, revision } = await start();
  const final = { action: "final", capture_id, sample: "commitment" };
  const recover = {
    action: "recover",
    capture_id,
    expected_interview_revision: revision,
  };
  const count = async () =>
    (await pool.query("SELECT FROM turns WHERE member_id=$1", [a.owner]))
      .rowCount;
  return { a, start, voice, final, recover, count };
}

test("M12 recovery fences late speech and can itself lose its acknowledgement", async () => {
  const { voice, final, recover, count, start } = await capture();
  const key = randomUUID();
  const result = await voice(recover, key);
  expect(result).toMatchObject({
    mode: "text",
    capture_id: null,
    resolution: "draft",
    last_answer: null,
  });
  await expect(voice(final)).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  expect(await voice(recover, key)).toEqual(result);
  const next = await start();
  expect(await voice(recover, key)).toEqual({ ...next, resolution: "changed" });
  expect(await count()).toBe(0);
});

test("M12 checking a committed answer after withdrawal cannot resume capture or submit again", async () => {
  const { a, voice, final, recover, count } = await capture();
  await voice(final);
  await a.post("me/consents", { voice: false });
  expect(await voice(recover)).toMatchObject({
    resolution: "saved",
    mode: "text",
    capture_id: null,
  });
  expect((await a.get("me/setup")).voice).toBe(false);
  expect(await count()).toBe(1);
});

test("M12 recovery races final delivery under one member lock", async () => {
  const { voice, final, recover, count } = await capture();
  const [decision, delivery] = await Promise.all([
    voice(recover),
    voice(final).then(
      () => true,
      (e) => {
        expect(e.code).toBe("STALE_CAPTURE");
        return false;
      },
    ),
  ]);
  expect(decision).toMatchObject({
    resolution: delivery ? "saved" : "draft",
    capture_id: null,
  });
  expect(await count()).toBe(Number(delivery));
});
