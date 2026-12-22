import assert from "node:assert/strict";
import { staffingWorld } from "./adaptive-fixtures";
import { prepare } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { cohorts } from "./benchmark-guarantee";
import { simulate } from "./benchmark-staffing";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import type { Round, Snapshot } from "./dynamic";
import { guaranteeController } from "./guarantee";
import type { Obligation } from "./recovery-obligations";
import { reviewRoster } from "./review-roster";
import { seed } from "./simulate";

// Inspect just the original deadline window after the replay closes.
// A later offer or exit cannot erase an escalation. A free neighbor
// is a possible extra pair, not proof that the roster could fund it.
export function deadlineBlock(
  { id, opened, due, escalated }: Obligation,
  decisions: Snapshot[],
  rounds: Pick<Round, "selected">[],
) {
  assert(escalated && opened >= 0 && due > opened);
  let present = false,
    edge = false,
    free = false;
  for (let week = opened + 1; week <= due; week++) {
    const s = decisions[week];
    assert.equal(s.week, week);
    const selected = rounds[week].selected;
    const taken = new Set(selected.flatMap(({ a, b }) => [a, b]));
    assert(!taken.has(id));
    const i = s.ids.indexOf(id);
    if (i < 0) continue;
    present = true;
    for (const { a, b } of s.edges) {
      if (a !== i && b !== i) continue;
      edge = true;
      if (!taken.has(s.ids[a === i ? b : a])) {
        assert.equal(selected.length, s.capacity);
        free = true;
      }
    }
  }
  if (!present) return "neverReady";
  if (!edge) return "noPartner";
  return free ? "fullBatch" : "partnersTaken";
}

const counts = () => ({
  escalated: 0,
  neverReady: 0,
  noPartner: 0,
  partnersTaken: 0,
  fullBatch: 0,
});

export function deadlineBenchmark() {
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads);
  const arm = references(study).previous;
  const panels = (["confirmation", "replication"] as const).map((panel) => {
    const design = cohorts[panel];
    const results = (["adaptiveBudget", "individual"] as const).map(
      (policy) => {
        const all = counts(),
          later = counts(),
          both = counts();
        for (let i = design.first; i < design.first + design.pools; i++) {
          const pool = staffingWorld(i, design.regime);
          const roster = reviewRoster(
            i,
            pool.w.tape.weeks.length,
            design.conditions,
          );
          const c = guaranteeController(
            pool,
            study,
            predict,
            fit.cut.lossMax,
            policy,
          );
          const { history, decisions } = simulate(
            pool,
            roster,
            arm,
            study,
            c.gate,
            c,
          );
          for (const r of c.book.report()) {
            if (!r.escalated) continue;
            const reason = deadlineBlock(r, decisions, history.rounds);
            const groups = [all];
            if (r.arrival > 0) {
              groups.push(later);
              if (r.oneWindow) groups.push(both);
            }
            for (const group of groups) {
              group.escalated++;
              group[reason]++;
            }
          }
        }
        return { policy, all, later, both };
      },
    );
    return { panel, ...design, results };
  });
  return { synthetic: true, seed, panels };
}

if (import.meta.main) console.log(JSON.stringify(deadlineBenchmark(), null, 2));
