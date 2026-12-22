import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  adaptiveWorld,
  cohorts,
} from "../scripts/matching-research/adaptive-fixtures";
import { auditOrdinary } from "../scripts/matching-research/benchmark-adaptive";
import { fitCalibrator } from "../scripts/matching-research/calibration";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import {
  loadCache,
  providers,
  targets,
} from "../scripts/matching-research/multi-language";
import old from "../scripts/matching-research/multi-pilot/cases.json";
import notes from "../scripts/matching-research/adaptive-pilot/cases.json";

test("every entrant has four observed rounds and the pool splits never overlap", () => {
  let end = 14400;
  for (const name of Object.keys(cohorts) as (keyof typeof cohorts)[]) {
    const { first, pools, rolling, styles } = cohorts[name];
    expect(first).toBeGreaterThanOrEqual(end);
    end = first + pools;
    expect(() => adaptiveWorld(name, pools)).toThrow("INVALID_POOL");
    const pool = adaptiveWorld(name, 0);
    const { tape } = pool.w;
    expect(tape.weeks.length).toBe(rolling ? 11 : 8);
    expect(tape.arrival.filter((t) => t === 0)).toHaveLength(rolling ? 12 : 24);
    for (const [id, t] of tape.arrival.entries()) {
      expect(tape.weeks[t].reconfirmed).toContain(id);
      expect(tape.weeks.length - t).toBeGreaterThanOrEqual(4);
      for (const week of tape.weeks.slice(0, t))
        expect(week.reconfirmed).not.toContain(id);
    }
    const visible = new Set<string>();
    for (const [t, week] of pool.visible.entries()) {
      for (const note of week.members) visible.add(note);
      for (const { a, b } of tape.weeks[t].edges) visible.add(week.pair(a, b));
    }
    const expected = notes.cases.filter((c) =>
      styles.some((i) => c.id.slice(1).startsWith(`${i}-`)),
    );
    expect(expected).toHaveLength(33);
    expect(visible).toEqual(new Set(expected.map((x) => x.state)));
  }
});
test("each runner scored the exact frozen new text with no reused prompts or missing targets", () => {
  expect(new Set([...old.cases, ...notes.cases].map((x) => x.state)).size).toBe(
    132,
  );
  const read = (name: string) =>
    readFileSync(
      new URL(
        `../scripts/matching-research/adaptive-pilot/${name}.json`,
        import.meta.url,
      ),
    );
  expect(createHash("sha256").update(read("cases")).digest("hex")).toBe(
    "70c56d7c5fce503a0678a55a36d95082703b2a8fdb9a325c9eadde6d8609c3cc",
  );
  const score = loadCache("adaptive-pilot");
  const outputs = providers.map(
    (p) =>
      JSON.parse(read(p === "decider" ? "alternative" : p).toString()).scores,
  );
  let count = 0;
  for (const c of notes.cases) {
    for (const t of targets)
      if (c.targets.includes(t)) {
        expect(score(c.state, t)).toEqual(outputs.map((o) => o[c.id][t]));
        count++;
      }
  }
  expect(count).toBe(162);
  expect(() => score(old.cases[0].state, "readiness")).toThrow(
    "UNKNOWN_LANGUAGE_INPUT",
  );
});

test("ordinary staffing audit counts dropped places even if the shorter staffed list is served in full", () => {
  const guard = fitCalibrator(1000, 3);
  const pool = adaptiveWorld("rolling", 2);
  const decisions: Snapshot[] = [];
  const history = replay(
    pool.w.tape,
    2,
    (s) => {
      decisions.push(s);
      return s.reference;
    },
    pool.resolve,
  );
  expect(history.rounds.every((r) => !r.displaced.length)).toBe(true);
  const audit = auditOrdinary(
    pool,
    decisions,
    history,
    guard,
    undefined,
    () => {
      throw new Error("no language needed");
    },
  );
  expect(audit.omittedLater).toBeGreaterThan(0);
  expect(audit.omittedOneWindow).toBeGreaterThan(0);
  expect(audit.omittedBoth).toBeLessThanOrEqual(
    Math.min(audit.omittedOneWindow, audit.omittedLater),
  );
});
