import assert from "node:assert/strict";
import type { ScheduleEvidence } from "./arrival-audit";
import type { DeskTicket, TeamWeek } from "./shared-types";
import { teamSize } from "./shared-types";
import { verifyReleases } from "./standby-audit";
import {
  reference,
  type Menu,
  type Picked,
  type Person,
} from "./joint-allocation";
import { recoveryRounds } from "./recovery-obligations";

// Count actual people, not just cases carrying a group flag. Compare the
// same pool-local identities even when two people share one request.
function people(menus: Menu[], selected: Picked[], week: number) {
  const limited = new Set<string>(),
    later = new Set<string>();
  for (const { pool, index } of selected) {
    const m = menus.find((m) => m.pool === pool);
    assert(m?.partners[index]);
    for (const p of [m.claim, m.partners[index]]) {
      const key = `${pool}/${p.id}`;
      if (p.oneWindow) limited.add(key);
      if (p.arrival > 0 && week <= p.arrival + 3) later.add(key);
    }
  }
  return { limited, later };
}
export function checkAccess(
  menus: Menu[],
  before: Picked[],
  funded: Picked[],
  week: number,
  pooled: boolean,
) {
  const a = people(menus, before, week),
    b = people(menus, funded, week);
  assert(
    funded.length >= before.length &&
      new Set(funded.map((p) => p.pool)).size === funded.length,
  );
  for (const key of ["later", "limited"] as const) {
    assert(b[key].size >= a[key].size);
    if (!pooled) for (const id of a[key]) assert(b[key].has(id));
  }
}

// Reconcile the winning proposal with the actual pre-dispatch facts and
// setup calendar. The ordinary audit still checks consent, reviews, rolling
// budgets, response timing and the single-window move restriction.
export function verifyJoint(
  w: TeamWeek,
  proof: ScheduleEvidence,
  queue: DeskTicket[],
  byAge: (a: DeskTicket, b: DeskTicket) => number,
) {
  const { joint: plan, reservation, week, weekly, available } = w;
  assert(
    plan &&
      reservation &&
      proof.recovery?.minimum &&
      proof.recovery.joint === plan.method,
  );
  assert.equal(plan.menus.length, queue.length);
  const denials = Array<number>(teamSize).fill(0);
  for (const t of queue) {
    const m = plan.menus.find((m) => m.pool === t.pool);
    assert(
      m &&
        m.claim.id === t.id &&
        m.opened === t.opened &&
        m.kind === t.kind &&
        t.due === t.opened + recoveryRounds,
    );
    denials[t.pool] = t.denials;
    const valid = (p: Person) =>
      proof.arrival?.(t.pool, p.id) === p.arrival &&
      proof.limited?.(t.pool, p.id) === p.oneWindow &&
      p.arrival <= week;
    assert(valid(m.claim) && m.partners.every(valid));
    assert(m.claim.arrival === t.arrival && m.claim.oneWindow === t.oneWindow);
    const index: number =
      plan.funded.find((p) => p.pool === t.pool)?.index ?? 0;
    const other = m.partners[index];
    assert(
      other &&
        other.id === t.partner &&
        other.arrival === t.partnerArrival &&
        other.oneWindow === t.partnerLimited,
    );
    if (plan.method === "fixedPartners") assert.equal(index, 0);
  }
  const original = reference({ week, weekly, available, denials }, plan.menus);
  assert.deepEqual(plan.before, original.before);
  assert.deepEqual(
    queue.map((t) => t.pool),
    original.order,
  );
  checkAccess(
    plan.menus,
    plan.before,
    plan.funded,
    week,
    plan.method === "pooled",
  );
  const dispatch = new Map<number, number>();
  let monday = 0,
    held = 0,
    owner: number | null = null,
    guaranteed: number | null = null;
  for (const { pool } of plan.funded) {
    const t = queue.find((t) => t.pool === pool);
    assert(t && t.partnerArrival !== undefined);
    if ([t.arrival, t.partnerArrival].some((a) => a > 0 && a + 4 > week))
      owner ??= pool;
    if (t.oneWindow || t.partnerLimited) guaranteed ??= pool;
    held += t.reserve;
    monday += t.setup;
    dispatch.set(pool, monday);
  }
  assert(monday <= w.shiftCaps[0] && held <= available);
  assert.deepEqual(reservation, {
    mode: "dynamic",
    held,
    owner,
    guaranteed,
    opening: null,
    closing: null,
    releasedEarly: 0,
    releasedLate: 0,
    expired: [],
    reclaimed: 0,
  });
  return verifyReleases(
    w,
    proof,
    dispatch,
    () =>
      queue.filter((t) => t.due < week && !dispatch.has(t.pool)).sort(byAge),
    monday,
  );
}
