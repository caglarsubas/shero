import { strict as assert } from "node:assert";
import { mkdir, writeFile } from "node:fs/promises";
import { day } from "../packages/domain/account";
import {
  scorecard,
  reportLatency,
  type Entrant,
  type Exposure,
  type Meeting,
  type Run,
  type Observation,
} from "../packages/domain/metrics";

export const start = Date.parse("2027-02-08T15:00:00Z");
export const cutoff = new Date(start + 35 * day);
export function sample(count: 10 | 40, dayOffset = 10) {
  const entrants: Entrant[] = Array.from({ length: count }, (_, i) => ({
    id: String(i),
    first_at: new Date(start),
  }));
  const exposures: Exposure[] = [];
  const meetings: Meeting[] = [];
  function add(
    index: number,
    right: "yes" | "unsure" | "no" | "missing" | "absent",
  ) {
    const a = String(index * 2),
      b = String(index * 2 + 1);
    const date = new Date(start + (index === 0 ? dayOffset : 10) * day);
    const yes: Observation = {
      attendance: "yes",
      met_on: date.toISOString().slice(0, 10),
      answered_at: date,
      again: "yes",
      feedback_at: date,
    };
    for (const entrant of [a, b])
      exposures.push({ id: entrant, entrant, at: new Date(start + day) });
    meetings.push({
      id: a,
      a,
      b,
      opened_at: new Date(start + day),
      left: yes,
      right:
        right === "absent"
          ? null
          : right === "missing"
            ? { ...yes, again: null, feedback_at: null }
            : { ...yes, again: right },
    });
  }
  if (count === 10) {
    add(0, "yes");
    add(1, "unsure");
    add(2, "missing");
    add(3, "absent");
  } else {
    add(0, "yes");
    add(1, "yes");
    add(2, "yes");
    add(3, "no");
    add(4, "unsure");
    add(5, "missing");
  }
  return { entrants, exposures, meetings };
}
export function durations(ninth = 60): Run[] {
  return [10, 15, 20, 25, 30, 35, 40, 50, ninth, 110].map((seconds, i) => ({
    id: String(i),
    status: "success",
    ms: seconds * 1000,
  }));
}
export function verification() {
  const duplicate = <T>(items: T[]) => [...items, ...items];
  function run(count: 10 | 40, offset = 10, limit = Infinity) {
    const { entrants, exposures, meetings } = sample(count, offset);
    const chosen = meetings.slice(0, limit),
      served = exposures.slice(0, limit * 2);
    const result = scorecard(entrants, served, chosen, cutoff);
    assert.deepEqual(
      scorecard(
        duplicate(entrants),
        duplicate(served),
        duplicate(chosen),
        cutoff,
      ),
      result,
    );
    return result;
  }
  const ten = run(10),
    forty = run(40),
    late = run(10, 29),
    selected = run(10, 10, 1);
  assert.equal(ten.reach.rate, 0.2);
  assert.equal(ten.pairs.quality.rate, 0.5);
  assert.equal(ten.pairs.coverage.rate, 2 / 3);
  assert.equal(ten.pairs.one_sided, 1);
  assert.equal(forty.reach.rate, 0.15);
  assert.equal(forty.pairs.quality.rate, 0.6);
  assert.equal(forty.pairs.coverage.rate, 5 / 6);
  assert.equal(late.reach.count, 0);
  assert.equal(selected.reach.total, 10);
  const atTarget = reportLatency(durations()),
    lateReport = reportLatency(durations(61));
  assert.equal(atTarget.p90_ms, 60000);
  assert.equal(lateReport.meets_target, false);
  return {
    synthetic: true,
    kind: "arithmetic verification",
    duplicate_replay_equal: true,
    ten,
    forty,
    day_29: late.reach,
    selective_delivery: selected,
    latency: {
      at_target: atTarget,
      late: lateReport,
      failures: reportLatency([
        ...durations(),
        { id: "f", status: "failed" },
        { id: "t", status: "timed_out" },
      ]),
    },
  };
}
if (import.meta.main) {
  const data = verification();
  await mkdir(".local", { recursive: true });
  await writeFile(".local/metrics.json", `${JSON.stringify(data, null, 2)}\n`);
  console.log(
    "Synthetic scorecard checks passed. Aggregate results in .local/metrics.json",
  );
}
