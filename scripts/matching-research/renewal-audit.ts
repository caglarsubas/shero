import assert from "node:assert/strict";
import { waitReference, type Pair } from "./allocator";
import type { replay } from "./dynamic";
import { contactLimits, type Request } from "./renewal";
import type { renewalWorld } from "./renewal-fixtures";

type World = ReturnType<typeof renewalWorld>;
type History = ReturnType<typeof replay>;
const key = (a: number, b: number) => `${Math.min(a, b)}/${Math.max(a, b)}`;
const single = (n: number) =>
  Number.isInteger(n) && n > 0 && n < 64 && (n & (n - 1)) === 0;
const endpoints = ({ a, b }: Pair) => [a, b];

// Rebuild the pre-request reference using only ordinary edges, before
// any added window or staffing transfer. A non-full reference must be
// maximal even when given one more slot.
function checkOriginal(
  world: World,
  r: Request,
  ready: Set<number>,
  edges: Pair[],
) {
  const { arrival, initialWaitHours } = world.pool.w.tape;
  const wait = (id: number) => initialWaitHours[id] - 168 * arrival[id];
  const ids = [...ready].sort((a, b) => wait(b) - wait(a) || a - b);
  const local = edges.map(({ a, b }) => {
    const x = ids.indexOf(a),
      y = ids.indexOf(b);
    return { a: Math.min(x, y), b: Math.max(x, y) };
  });
  assert.equal(typeof r.full, "boolean");
  const cap = r.original.length / 2 + Number(!r.full);
  const { batch } = waitReference(ids.length, local, cap);
  assert.deepEqual(
    r.original,
    batch.flatMap(({ a, b }) => [ids[a], ids[b]]),
  );
}

// An absent claimant may decline or stay silent even if there is no
// feasible overlap. Coordination asks only a flexible person to move.
function checkWindows(world: World, r: Request, ready: Set<number>) {
  const { id, partner, windows, mover, kind, replies } = r;
  const slots = world.weeks[r.week].slots;
  assert(ready.has(partner));
  assert(Number.isInteger(windows) && windows > 0 && windows < 64);
  if (kind === "renew") {
    assert(!ready.has(id));
    assert.equal(mover, undefined);
    assert.equal(windows, slots[partner]);
    assert.equal(replies.length, 1);
  } else {
    assert.equal(kind, "coordinate");
    assert(
      ready.has(id) &&
        slots[id] &&
        slots[partner] &&
        !(slots[id] & slots[partner]),
    );
    assert(mover === id || mover === partner);
    assert(!world.pool.w.context[mover].constrained && !single(slots[mover]));
    assert(single(windows) && windows & slots[mover === id ? partner : id]);
    assert.equal(replies.length, 2);
  }
  for (const [i, p] of replies.entries()) {
    assert.equal(p.id, i === 0 ? id : partner);
    assert.equal(
      p.role,
      kind === "renew" ? "renew" : p.id === mover ? "move" : "keep",
    );
    if (p.answer === "confirm") {
      assert(p.window !== undefined && single(p.window) && windows & p.window);
      if (p.role !== "move") assert(slots[p.id] & p.window);
    } else {
      assert(p.answer === "decline" || p.answer === "silent");
      assert.equal(p.window, undefined);
    }
  }
  assert.equal(
    r.confirmed,
    replies.every((p) => p.answer === "confirm"),
  );
}

export function outreachAudit(
  world: World,
  contacts: readonly Request[],
  history: History,
) {
  const { tape, context } = world.pool.w;
  assert.equal(history.rounds.length, tape.weeks.length);
  const counts = {
    requests: contacts.length,
    renewals: 0,
    coordinations: 0,
    prompts: 0,
    people: 0,
    confirm: 0,
    silent: 0,
    decline: 0,
    laterPrompts: 0,
    oneWindowPrompts: 0,
    bothPrompts: 0,
    renewPrompts: 0,
    keepPrompts: 0,
    movePrompts: 0,
    renewYes: 0,
    keepYes: 0,
    moveYes: 0,
    confirmed: 0,
    offered: 0,
    met: 0,
    cancelled: 0,
    declined: 0,
    noShow: 0,
    renewConfirmed: 0,
    renewOffered: 0,
    renewMet: 0,
    coordinateConfirmed: 0,
    coordinateOffered: 0,
    coordinateMet: 0,
    full: 0,
    fullConfirmed: 0,
    fullOffered: 0,
    fullMet: 0,
    original: 0,
    originalLater: 0,
    originalOneWindow: 0,
    originalBoth: 0,
    omitted: 0,
    omittedLater: 0,
    omittedOneWindow: 0,
    omittedBoth: 0,
    fullOmitted: 0,
    fullOmittedLater: 0,
    fullOmittedOneWindow: 0,
    fullOmittedBoth: 0,
  };
  const addressed = new Map<
    number,
    { last: number; count: number; stopped: boolean }
  >();
  const seen = new Set<string>(),
    gone = new Set<number>();
  let next = 0;
  for (const [week, round] of history.rounds.entries()) {
    const events = tape.weeks[week];
    for (const i of events.withdrawals) gone.add(i);
    const ready = new Set(events.reconfirmed.filter((i) => !gone.has(i)));
    const ordinary = events.edges.filter(
      ({ a, b }) => ready.has(a) && ready.has(b) && !seen.has(key(a, b)),
    );
    const r = contacts[next]?.week === week ? contacts[next++] : undefined;
    const proposed = r && key(r.id, r.partner);
    if (r) {
      const { id, partner, opened } = r;
      assert(
        Number.isInteger(opened) && opened >= tape.arrival[id] && opened < week,
      );
      assert(
        id !== partner &&
          tape.arrival[partner] <= week &&
          !gone.has(id) &&
          !gone.has(partner),
      );
      assert(!seen.has(key(id, partner)));
      assert(world.compatible.some(({ a, b }) => key(a, b) === proposed));
      const busy = new Set(ordinary.flatMap(endpoints));
      assert(!busy.has(id) && !busy.has(partner));
      checkOriginal(world, r, ready, ordinary);
      checkWindows(world, r, ready);
      for (const p of r.replies) {
        const prior = addressed.get(p.id);
        if (prior) {
          assert(
            !prior.stopped &&
              prior.count < contactLimits.perMember &&
              week - prior.last >= contactLimits.minGap,
          );
        }
        addressed.set(p.id, {
          last: week,
          count: (prior?.count ?? 0) + 1,
          stopped: p.answer === "decline",
        });
        counts.prompts++;
        counts[p.answer]++;
        const later = tape.arrival[p.id] > 0,
          one = context[p.id].constrained;
        counts.laterPrompts += Number(later);
        counts.oneWindowPrompts += Number(one);
        counts.bothPrompts += Number(later && one);
        counts[`${p.role}Prompts`]++;
        counts[`${p.role}Yes`] += Number(p.answer === "confirm");
      }
    }
    const selected = new Set(round.selected.flatMap(endpoints));
    assert.equal(selected.size, round.selected.length * 2);
    for (const { a, b } of round.selected) {
      const k = key(a, b);
      assert(
        ordinary.some((e) => e.a === a && e.b === b) ||
          (r?.confirmed && k === proposed),
      );
      seen.add(k);
      if (history.completed[a] === week) gone.add(a);
      if (history.completed[b] === week) gone.add(b);
    }
    if (!r) continue;
    const isPair = ({ a, b }: Pair) => key(a, b) === proposed;
    const offered = round.selected.some(isPair);
    const cancelled = round.cancelled.some(isPair),
      declined = round.declined?.some(isPair) ?? false,
      noShow = round.noShow?.some(isPair) ?? false;
    const met = history.completed[r.id] === week;
    assert.equal(met, history.completed[r.partner] === week);
    assert.equal(
      Number(met) + Number(cancelled) + Number(declined) + Number(noShow),
      Number(offered),
    );
    if (!r.full) {
      if (r.withheld) assert(r.confirmed);
      assert.equal(offered, r.confirmed && !r.withheld);
      assert.equal(
        round.selected.length,
        r.original.length / 2 + Number(offered),
      );
    }
    counts.cancelled += Number(cancelled);
    counts.declined += Number(declined);
    counts.noShow += Number(noShow);
    counts.confirmed += Number(r.confirmed);
    counts.offered += Number(offered);
    counts.met += Number(met);
    counts.renewals += Number(r.kind === "renew");
    counts.coordinations += Number(r.kind === "coordinate");
    counts[`${r.kind}Confirmed`] += Number(r.confirmed);
    counts[`${r.kind}Offered`] += Number(offered);
    counts[`${r.kind}Met`] += Number(met);
    counts.full += Number(r.full);
    counts.fullConfirmed += Number(r.full && r.confirmed);
    counts.fullOffered += Number(r.full && offered);
    counts.fullMet += Number(r.full && met);
    // These are wait-reference endpoints, not the optimizer's preview.
    // The staffing harness separately checks the exact ordinary pairs.
    for (const i of r.original) {
      const later = tape.arrival[i] > 0,
        one = context[i].constrained;
      counts.original++;
      counts.originalLater += Number(later);
      counts.originalOneWindow += Number(one);
      counts.originalBoth += Number(later && one);
      if (selected.has(i)) continue;
      counts.omitted++;
      counts.omittedLater += Number(later);
      counts.omittedOneWindow += Number(one);
      counts.omittedBoth += Number(later && one);
      counts.fullOmitted += Number(r.full);
      counts.fullOmittedLater += Number(r.full && later);
      counts.fullOmittedOneWindow += Number(r.full && one);
      counts.fullOmittedBoth += Number(r.full && later && one);
    }
  }
  assert.equal(next, contacts.length);
  counts.people = addressed.size;
  return counts;
}
