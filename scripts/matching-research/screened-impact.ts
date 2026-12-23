import assert from "node:assert/strict";
import type { Decision, Team } from "./continuation-replay";
import type { StreamDesign } from "./continuous-trial";
export const zero = () => ({
  people: 0,
  opportunities: 0,
  delayed: 0,
  missed: 0,
  gains: 0,
  recovered: 0,
});
export const affected = () => ({
  all: zero(),
  later: zero(),
  single: zero(),
  both: zero(),
  future: zero(),
  futureSingle: zero(),
  otherPool: zero(),
  tail: zero(),
});
export type Impact = ReturnType<typeof affected>;
// Score each branch by stable (pool, admission) on a common tape. Compare
// exact first openings, including a delay inside the four-decision window.
export const followUp = () => ({ resolved: 0, unresolved: 0, incomplete: 0 });
export function record(
  out: Impact,
  arrival: number,
  single: boolean,
  old: number,
  next: number,
  week: number,
  same: boolean,
  active: number,
  length: number,
  follow?: ReturnType<typeof followUp>,
) {
  if (arrival + 4 > length) return;
  assert(
    [old, next].every(
      (w) => w === -1 || (Number.isInteger(w) && w >= arrival && w < length),
    ),
  );
  if ((old >= 0 && old < week) || (next >= 0 && next < week))
    assert.equal(old, next);
  const deadline = arrival + 4;
  if (deadline <= week || (old >= 0 && old < week)) return;
  const before = old >= 0 && old < deadline ? old : Infinity,
    after = next >= 0 && next < deadline ? next : Infinity;
  if (follow && after > before) {
    if (next > before && next <= before + 4) follow.resolved++;
    else if (before + 4 >= length) follow.incomplete++;
    else follow.unresolved++;
  }
  const groups = [out.all];
  if (arrival > 0) groups.push(out.later);
  if (single) groups.push(out.single);
  if (single && arrival > 0) groups.push(out.both);
  if (arrival > week) {
    groups.push(out.future);
    if (single) groups.push(out.futureSingle);
  }
  if (!same) groups.push(out.otherPool);
  if (arrival >= active) groups.push(out.tail);
  for (const g of groups) {
    g.people++;
    g.opportunities += +Number.isFinite(before);
    g.delayed += +(after > before && Number.isFinite(after));
    g.missed += +(after > before && !Number.isFinite(after));
    g.gains += +(after < before);
    g.recovered += +(after > before && next > before && next <= before + 4);
  }
}
export const loses = (g: ReturnType<typeof zero>) => g.delayed + g.missed > 0;
export function impact(
  team: Team,
  d: StreamDesign,
  week: number,
  pool: number,
  original: Decision,
  swap: Decision,
) {
  const out = affected();
  for (const [i, p] of team.entries()) {
    const a = original.rows[i].trial.run.history,
      b = swap.rows[i].trial.run.history;
    const { context, tape } = p.world.pool.w;
    assert.equal(a.first.length, tape.arrival.length);
    assert.equal(b.first.length, a.first.length);
    for (const [id, t] of tape.arrival.entries())
      record(
        out,
        t,
        context[id].constrained,
        a.first[id],
        b.first[id],
        week,
        i === pool,
        d.activeWeeks,
        a.rounds.length,
      );
  }
  return out;
}
