import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { apiFor, member, reset } from "./helpers";

beforeEach(async () => reset());
const form = {
  basics: {
    intent: "I want a committed relationship.",
    availability: "I can meet on weeknights.",
    travel: "I can travel 20 minutes.",
  },
  client_turn_id: crypto.randomUUID(),
};

test("M6 form only starts after admission, stores one unapproved answer and resumes safely", async () => {
  await expect(apiFor("A").post("interviews", form)).rejects.toMatchObject({
    code: "SETUP_REQUIRED",
  });
  const a = await member("A", false);
  const key = crypto.randomUUID();
  const [first, retry] = await Promise.all([
    a.post("interviews", form, key),
    a.post("interviews", form, key),
  ]);
  expect(first).toEqual(retry);
  expect(first.last_answer).toEqual(Object.values(form.basics).join(" "));
  expect(first.mode).toBe("text");
  expect(first.topic).toBe("Your week");
  await expect(
    a.post("interviews", { ...form, client_turn_id: crypto.randomUUID() }),
  ).rejects.toMatchObject({ code: "STALE" });
  expect(
    (await pool.query("SELECT 1 FROM turns WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(1);
  const finished = await a.post(`interviews/${first.id}/finish`, {
    expected_interview_revision: first.revision,
    request_private_report: false,
  });
  expect(finished.review).toMatchObject({
    matching: [],
    portrait: [],
    missing_required: [],
    confirmed_fact_ids: [],
  });
  expect(finished.review.facts.map((f) => f.quote)).toEqual(
    Object.values(form.basics).map((s) => s.slice(0, -1)),
  );
  expect(await a.countRuns()).toBe(0);
  expect((await a.post("interviews", form, key)).status).toBe("finished");
});

test("M6 rejects forged or empty forms without starting the clock and never fills an omitted answer", async () => {
  const a = await member("A", false);
  for (const basics of [
    {},
    { intent: "I want children." },
    { travel: "I can travel 30 minutes.", share_allowed: true },
  ]) {
    await expect(a.post("interviews", { ...form, basics })).rejects.toThrow();
    expect(await a.get("interviews")).toBeNull();
  }
  const start = await a.post("interviews", {
    ...form,
    basics: { availability: "I can meet on weekends." },
  });
  const { review } = await a.post(`interviews/${start.id}/finish`, {
    expected_interview_revision: start.revision,
    request_private_report: false,
  });
  expect(review.facts.map((f) => f.value)).toEqual(["Weekends"]);
  expect(review.missing_required).toEqual([
    "relationship_intent",
    "travel_limit",
  ]);
});
