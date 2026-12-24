import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { report } from "./benchmark-intake-fit";
import { file, loadModel } from "./intake-model";
import { draw, summarize, repetitions, type Redraw } from "./intake-redraw";
import { sources } from "./intake-rule";
import { instruments } from "./slot-references";
import { round } from "./immediate-scores";
type Slot = ReturnType<typeof report>["rare"]["challenge"][number];
export function check(t: Slot, r: Redraw) {
  assert(
    t.team === r.team &&
      t.pool === r.pool &&
      t.week === r.week &&
      t.qualified ** 2 === r.directions.length,
  );
  assert(
    r.draws === repetitions &&
      r.uniqueVolumes >= 1 &&
      r.uniqueVolumes <= r.draws + 1,
  );
  for (const q of t.directions) {
    const p = r.directions.find((x) => x.a === q.a && x.b === q.b);
    assert(
      p &&
        p.original === q.originalFuture &&
        round(p.current) <= q.current &&
        round(p.conditional) <= q.conditional,
    );
  }
}
export function results(targets: Slot[], rows: Redraw[]) {
  assert(targets.length === rows.length);
  const keys = new Set<string>();
  for (const [i, t] of targets.entries()) {
    const key = [t.team, t.pool, t.week].join("/");
    assert(!keys.has(key));
    keys.add(key);
    check(t, rows[i]);
  }
  return {
    repetitions,
    partners: summarize(rows, true),
    againstOriginal: summarize(rows, false),
    rows,
  };
}
if (import.meta.main) {
  const targets: Slot[] = JSON.parse(readFileSync(file, "utf8")).rare.challenge;
  const m = loadModel(),
    refs = sources(),
    env = instruments();
  console.log(
    JSON.stringify(
      results(
        targets,
        targets.map((t) => draw(t, "challenge", env, m, refs.current.fit)),
      ),
      null,
      2,
    ),
  );
}
