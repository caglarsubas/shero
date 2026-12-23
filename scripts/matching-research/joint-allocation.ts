import assert from "node:assert/strict";
import { allocate, type Reservation } from "./arrival-reservations";
import { costs } from "./async-renewal";
import { teamSize } from "./shared-types";
import type { DeskOpening } from "./shared-desk";
import { recoveryRounds } from "./recovery-obligations";
import { sum } from "./simulate";

export const methods = ["fixedPartners", "repair", "pooled", "joint"] as const;
export type Method = (typeof methods)[number];
export type Person = { id: number; arrival: number; oneWindow: boolean };
export type Menu = {
  pool: number;
  claim: Person;
  opened: number;
  kind: "renew" | "coordinate";
  partners: (Person & { rank: number })[];
};
export type Picked = { pool: number; index: number };
export type Plan = {
  method: Method;
  menus: Menu[];
  before: Picked[];
  funded: Picked[];
};
export function timely(p: Person, week: number) {
  return p.arrival > 0 && week - p.arrival < 4;
}
export const protectedPerson = (p: Person, week: number) =>
  p.oneWindow || timely(p, week);
export function setup(m: Menu) {
  return costs.case + costs.perPrompt * (m.kind === "renew" ? 1 : 2);
}
export function participants(m: Menu, index: number) {
  return [m.claim, m.partners[index]];
}
function validate(w: DeskOpening, menus: Menu[], method: Method) {
  const natural = (x: number) => Number.isSafeInteger(x) && x >= 0;
  const person = (p: Person) =>
    natural(p.id) &&
    natural(p.arrival) &&
    p.arrival <= w.week &&
    typeof p.oneWindow === "boolean";
  if (
    !methods.includes(method) ||
    ![w.week, w.weekly, w.available, ...w.denials].every(natural) ||
    w.denials.length !== teamSize ||
    w.available > w.weekly ||
    new Set(menus.map((m) => m.pool)).size !== menus.length ||
    menus.some(
      (m) =>
        !natural(m.pool) ||
        m.pool >= teamSize ||
        !person(m.claim) ||
        !natural(m.opened) ||
        m.opened < m.claim.arrival ||
        m.opened >= w.week ||
        !["renew", "coordinate"].includes(m.kind) ||
        !m.partners.length ||
        m.partners.length >= 40 ||
        new Set(m.partners.map((p) => p.id)).size !== m.partners.length ||
        m.partners.some(
          (p, i) =>
            !person(p) ||
            p.id === m.claim.id ||
            !Number.isFinite(p.rank) ||
            p.rank < 0 ||
            (i && p.rank > m.partners[i - 1].rank),
        ),
    )
  )
    throw new Error("INVALID_JOINT_MENU");
}

// Reconstruct Experiment 22 at the same opening. Partner choices and
// staffing decisions in later weeks can diverge between trajectories.
export function reference(w: DeskOpening, menus: Menu[]) {
  const rows = menus.map((m) => ({
    pool: m.pool,
    week: w.week,
    due: m.opened + recoveryRounds,
    denials: w.denials[m.pool],
    arrival: m.claim.arrival,
    oneWindow: m.claim.oneWindow,
    partnerArrival: m.partners[0].arrival,
    partnerLimited: m.partners[0].oneWindow,
    setup: setup(m),
    reserve: setup(m) + costs.verify,
  }));
  const turn = (i: number) => (i + teamSize - (w.week % teamSize)) % teamSize;
  rows.sort(
    (a, b) =>
      b.denials - a.denials ||
      Number(b.arrival + 3 === w.week) - Number(a.arrival + 3 === w.week) ||
      a.due - b.due ||
      Number(b.oneWindow) - Number(a.oneWindow) ||
      turn(a.pool) - turn(b.pool),
  );
  const baseline = allocate(
    rows,
    w.available,
    Math.ceil(w.weekly * 0.55),
    "dynamic",
    true,
  );
  return {
    order: rows.map((r) => r.pool),
    before: [...baseline.admitted].map((pool) => ({ pool, index: 0 })),
  };
}

export function coverage(week: number, menus: Menu[], picked: Picked[]) {
  const ids = new Set<number>();
  let limited = 0,
    later = 0,
    both = 0,
    urgent = 0;
  for (const { pool, index } of picked) {
    const m = menus.find((t) => t.pool === pool);
    assert(m);
    for (const p of participants(m, index)) {
      const recent = timely(p, week);
      if (recent || p.oneWindow) ids.add(teamSize * p.id + pool);
      limited += +p.oneWindow;
      later += +recent;
      both += +(recent && p.oneWindow);
      urgent += +(recent && p.arrival + 3 === week);
    }
  }
  return {
    ids,
    limited,
    later,
    both,
    urgent,
    groups: Number(limited > 0) + Number(later > 0),
  };
}
export function better(a: number[], b: number[]) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

// Enumerate feasible requests and admissions jointly. Each pool may
// contribute its claimant once. Skipping a pool leaves its original
// first choice available to Tuesday's and Wednesday's release queues.
export type Safeguard = {
  allow: (menu: Menu, index: number) => boolean;
  retainClaims: boolean;
};
export function solve(
  w: DeskOpening,
  menus: Menu[],
  method: Method,
  guard?: Safeguard,
): Plan {
  if (guard && method !== "joint") throw new Error("INVALID_JOINT_GUARD");
  validate(w, menus, method);
  const { before, order } = reference(w, menus);
  if (!menus.length || !w.available)
    return { method, menus, before, funded: before };
  const prior = coverage(w.week, menus, before);
  const keep = method !== "pooled";
  const first = Math.ceil(w.weekly * 0.55);
  const candidates = order.map((pool) => {
    const m = menus.find((v) => v.pool === pool);
    assert(m);
    const approved = before.some((r) => r.pool === pool);
    const mustKeep =
      keep &&
      approved &&
      (guard?.retainClaims ||
        participants(m, 0).some((p) => protectedPerson(p, w.week)));
    const fixed =
      method === "fixedPartners" ||
      (keep && approved && protectedPerson(m.partners[0], w.week));
    // Equally costly alternatives with the same access properties can
    // only differ on the final rank tie-break. The best appears first.
    const seen = new Set<string>();
    const choices = m.partners.flatMap((p, index) => {
      // Check the candidate before pruning equivalent access signatures.
      // A lower-ranked choice can pass a claimant floor that another fails.
      if (index && (fixed || (guard && !guard.allow(m, index)))) return [];
      const signature = [
        p.oneWindow,
        timely(p, w.week),
        p.arrival > 0 && p.arrival + 3 === w.week,
      ].join("/");
      if (seen.has(signature)) return [];
      seen.add(signature);
      return [{ pool, index }];
    });
    return { m, mustKeep, choices, approved };
  });
  function score(picked: Picked[]) {
    if (picked.length < before.length) return;
    const access = coverage(w.week, menus, picked);
    if (access.limited < prior.limited || access.later < prior.later) return;
    if (keep && [...prior.ids].some((i) => !access.ids.has(i))) return;
    const priority = candidates.map(({ m }) =>
      Number(picked.some((x) => x.pool === m.pool)),
    );
    const replaced = candidates.filter(
      (c, i) => c.approved && !priority[i],
    ).length;
    const swaps = picked.filter((x) => x.index > 0);
    const regret = sum(
      swaps.map((x) => {
        const m = menus.find((m) => m.pool === x.pool);
        assert(m);
        return m.partners[0].rank - m.partners[x.index].rank;
      }),
    );
    const gains =
      method === "repair" ? [] : [access.ids.size, access.urgent, access.both];
    if (
      picked !== before &&
      access.groups === prior.groups &&
      (method === "repair" ||
        !better(gains, [prior.ids.size, prior.urgent, prior.both]))
    )
      return;
    return [
      access.groups,
      ...gains,
      -replaced,
      -swaps.length,
      -regret,
      ...priority,
    ];
  }
  let best = before,
    quality = score(before);
  assert(quality);
  const picked: Picked[] = [];
  function visit(i: number, minutes: number, room: number) {
    if (i === candidates.length) {
      const next = score(picked);
      if (next && quality && better(next, quality)) {
        best = picked.slice();
        quality = next;
      }
      return;
    }
    const { m, mustKeep, choices } = candidates[i];
    const start = setup(m),
      cost = start + costs.verify;
    if (start <= room && cost <= minutes)
      for (const p of choices) {
        picked.push(p);
        visit(i + 1, minutes - cost, room - start);
        picked.pop();
      }
    if (!mustKeep) visit(i + 1, minutes, room);
  }
  if (method !== "repair" || prior.groups < 2) visit(0, w.available, first);
  // Preserve dispatch precedence for retained claims and use the
  // rotating team queue for any new admissions.
  const precedence = [...before.map((p) => p.pool), ...order];
  best.sort((a, b) => precedence.indexOf(a.pool) - precedence.indexOf(b.pool));
  return { method, menus, before, funded: best };
}

export function openingPlan(plan: Plan, week: number) {
  const admitted = new Set(plan.funded.map((p) => p.pool));
  const log: Reservation = {
    mode: "dynamic",
    held: 0,
    owner: null,
    guaranteed: null,
    opening: null,
    closing: null,
    reclaimed: 0,
    releasedEarly: 0,
    releasedLate: 0,
    expired: [],
  };
  for (const { pool, index } of plan.funded) {
    const m = plan.menus.find((t) => t.pool === pool);
    assert(m);
    log.held += setup(m) + costs.verify;
    const people = participants(m, index);
    if (people.some((p) => timely(p, week))) log.owner ??= pool;
    if (people.some((p) => p.oneWindow)) log.guaranteed ??= pool;
  }
  return { admitted, log, free: 0, idle: 0 };
}
