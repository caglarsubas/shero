import { createHash } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { tick } from "../apps/worker/jobs";
import { pool } from "../packages/db/core";
import { reset } from "./helpers";
import { finishReport } from "./report-fixtures";

beforeEach(async () => reset());

// Recreate the rows left by the migration. V1 hashed the first permitted
// span of each turn, in this property order, without fact or occasion IDs.
async function legacy(state: "ready" | "queued" | "stale") {
  const { a, review } = await finishReport([
    "I run on Saturdays. I want commitment.",
    "I can travel 30 minutes.",
  ]);
  const [run, intent, travel] = review.review.facts;
  expect(intent.source_turn_id).toBe(run.source_turn_id);
  expect(travel.source_turn_id).not.toBe(run.source_turn_id);
  const citations = [run, travel].map(
    ({ source_turn_id, evidence_span: { start, end }, quote, field }) => ({
      source_turn_id,
      evidence_span: { start, end },
      quote,
      field,
    }),
  );
  const digest = createHash("sha256")
    .update(JSON.stringify(state === "stale" ? citations.slice(1) : citations))
    .digest("hex");
  if (state === "ready") {
    await tick();
    await pool.query(
      `UPDATE report_sections SET passages=NULL,evidence=$2,edited=true,
         observation='I like to have time to myself.' WHERE member_id=$1`,
      [a.owner, citations[0]],
    );
  }
  await pool.query(
    "UPDATE report_runs SET schema_version=1,source_digest=$2 WHERE member_id=$1",
    [a.owner, digest],
  );
  return a;
}

test("P0-02 an edited legacy opening stays readable without inventing sections or queuing work", async () => {
  const a = await legacy("ready");
  const report = await a.get("me/report");
  expect(report).toMatchObject({
    state: "ready",
    content: {
      schema_version: 1,
      edited: true,
      observation: "I like to have time to myself.",
      quote: "I run on Saturdays",
      sections: [],
    },
  });
  expect(await tick()).toBe(false);
  expect(await a.get("me/report")).toEqual(report);
  expect(await a.countRuns()).toBe(1);
});

test("P0-02 an authorized queued legacy job upgrades in place and uses all current spans", async () => {
  const a = await legacy("queued");
  await tick();
  const report = await a.get("me/report");
  expect(report).toMatchObject({
    state: "ready",
    report_revision: 1,
    attempt: 1,
    content: { schema_version: 2 },
  });
  const sections = report?.content?.sections ?? [];
  expect(sections).toHaveLength(10);
  expect(sections.find((s) => s.key === "vision")?.evidence[0]?.quote).toBe(
    "I want commitment",
  );
  expect(await a.countRuns()).toBe(1);
});

test("P0-02 a stale legacy digest is retired before provider dispatch", async () => {
  const a = await legacy("stale");
  const provider = vi.fn(async () => null);
  await tick({ provider });
  expect(provider).not.toHaveBeenCalled();
  expect(await a.get("me/report")).toBeNull();
  expect(await a.countRuns()).toBe(1);
});
