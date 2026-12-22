import { expect, test } from "vitest";
import { replay, type OfferResult } from "../scripts/matching-research/dynamic";
import type { Request } from "../scripts/matching-research/renewal";
import { outreachAudit } from "../scripts/matching-research/renewal-audit";
import { renewalWorld } from "../scripts/matching-research/renewal-fixtures";

// Member zero missed a chance in week zero. The wait reference in week
// one also serves two later arrivals, one of whom has only one window.
function run(
  kind: Request["kind"],
  full = false,
  outcome: OfferResult = "met",
  silent = false,
) {
  const world = renewalWorld(24000, "correlated");
  const { tape, context } = world.pool.w;
  const pair = { a: 0, b: 1 };
  const ordinary = [
    { a: 2, b: 3 },
    { a: 4, b: 5 },
  ];
  world.compatible = [pair, ...ordinary, { a: 0, b: 6 }];
  tape.arrival = [0, 0, 0, 0, 1, 1, 0];
  tape.initialWaitHours = tape.arrival.map(() => 0);
  for (const i of [0, 1, 2, 3, 4, 5])
    context[i].constrained = i === 0 || i === 4;
  tape.weeks = Array.from({ length: 6 }, (_, week) => {
    const active = kind === "renew" ? [1] : [0, 1];
    return {
      withdrawals: [],
      cancellations: [],
      reconfirmed:
        week === 0 ? [0, 6] : week === 1 ? [...active, 2, 3, 4, 5] : active,
      edges:
        week === 0
          ? [{ a: 0, b: 6 }]
          : week === 1
            ? [...ordinary, ...(kind === "renew" ? [pair] : [])]
            : [],
    };
  });
  for (const w of world.weeks)
    w.slots = [1, kind === "renew" ? 3 : 6, 3, 3, 1, 3, 1];
  const request: Request = {
    kind,
    id: 0,
    partner: 1,
    opened: 0,
    week: 1,
    full,
    original: [2, 3, 4, 5],
    confirmed: !silent,
    ...(kind === "renew" ? { windows: 3 } : { windows: 1, mover: 1 }),
    replies:
      kind === "renew"
        ? [
            silent
              ? { id: 0, role: "renew", answer: "silent" }
              : { id: 0, role: "renew", answer: "confirm", window: 1 },
          ]
        : [
            { id: 0, role: "keep", answer: "confirm", window: 1 },
            silent
              ? { id: 1, role: "move", answer: "silent" }
              : { id: 1, role: "move", answer: "confirm", window: 1 },
          ],
  };
  const history = replay(
    tape,
    full ? 2 : 3,
    (s) => (s.week ? s.reference : []),
    (_, a) => (a === 0 ? outcome : "met"),
    undefined,
    (s) => (s.week === 1 && request.confirmed ? pair : undefined),
  );
  return {
    world,
    request,
    history,
    audit: (...requests: Request[]) => outreachAudit(world, requests, history),
  };
}

test("one renewal prompts only the absent claimant, preserving the ordinary offers", () => {
  const { request, audit } = run("renew");
  expect(audit(request)).toMatchObject({
    requests: 1,
    renewals: 1,
    coordinations: 0,
    prompts: 1,
    people: 1,
    confirm: 1,
    renewYes: 1,
    confirmed: 1,
    offered: 1,
    met: 1,
    renewConfirmed: 1,
    renewOffered: 1,
    renewMet: 1,
    full: 0,
    original: 4,
    originalLater: 2,
    originalOneWindow: 1,
    originalBoth: 1,
    omitted: 0,
  });
  expect(() => audit()).toThrow();
});

test("a full review can omit later and single-window endpoints", () => {
  const { request, audit } = run("coordinate", true);
  expect(audit(request)).toMatchObject({
    requests: 1,
    coordinations: 1,
    prompts: 2,
    people: 2,
    oneWindowPrompts: 1,
    confirm: 2,
    moveYes: 1,
    keepYes: 1,
    coordinateConfirmed: 1,
    coordinateOffered: 1,
    coordinateMet: 1,
    full: 1,
    fullOffered: 1,
    fullMet: 1,
    omitted: 2,
    fullOmittedLater: 2,
    fullOmittedOneWindow: 1,
    fullOmittedBoth: 1,
  });
});

test("a full review can leave a confirmation unused and it expires before the next week", () => {
  const { world, request } = run("coordinate", true);
  const pair = { a: 0, b: 1 };
  const history = replay(
    world.pool.w.tape,
    2,
    (s) => (s.week === 1 ? s.edges.filter((e) => s.ids[e.a] !== 0) : []),
    undefined,
    undefined,
    (s) => (s.week === 1 ? pair : undefined),
  );
  const audit = () => outreachAudit(world, [request], history);
  expect(audit()).toMatchObject({
    confirmed: 1,
    fullConfirmed: 1,
    offered: 0,
    met: 0,
    omitted: 0,
  });
  history.rounds[2].selected.push(pair);
  expect(audit).toThrow();
});

test.each(["declined", "cancelled", "noShow"] as const)(
  "a %s offer was confirmed and selected, without a meeting",
  (outcome) => {
    const { request, audit } = run("coordinate", false, outcome);
    expect(audit(request)).toMatchObject({
      [outcome]: 1,
      decline: 0,
      confirmed: 1,
      offered: 1,
      met: 0,
    });
  },
);

test("a partial confirmation leaves the pair ineligible and prompts count both sides", () => {
  const { request, audit } = run("coordinate", false, "met", true);
  expect(audit(request)).toMatchObject({
    confirm: 1,
    silent: 1,
    prompts: 2,
    confirmed: 0,
    offered: 0,
  });
  expect(() => audit({ ...request, confirmed: true })).toThrow();
  request.replies[1].answer = "decline";
  expect(audit(request)).toMatchObject({
    decline: 1,
    declined: 0,
    confirmed: 0,
  });
});

test("a partner's decline, cooldown and two-prompt cap apply across weeks", () => {
  const { request, audit } = run("coordinate", false, "met", true);
  const later = { ...request, week: 3, original: [] };
  expect(audit(request, later)).toMatchObject({ prompts: 4, people: 2 });
  expect(() => audit(request, { ...later, week: 2 })).toThrow();
  expect(() => audit(request, later, { ...later, week: 5 })).toThrow();
  expect(() => audit(request, request)).toThrow();
  request.replies[1].answer = "decline";
  expect(() => audit(request, later)).toThrow();
});

test("invalid windows, a coerced move or a broken reference cannot pass", () => {
  const { world, request, audit } = run("coordinate");
  expect(() => audit({ ...request, mover: 0 })).toThrow();
  expect(() => audit({ ...request, windows: 3 })).toThrow();
  expect(() => audit({ ...request, original: [2, 3] })).toThrow();
  expect(() => audit({ ...request, opened: 1 })).toThrow();
  request.replies[0].window = 2;
  expect(() => audit(request)).toThrow();
  request.replies[0].window = 1;
  world.pool.w.context[1].constrained = true;
  expect(() => audit(request)).toThrow();
  world.pool.w.context[1].constrained = false;
  world.weeks[1].slots[1] = 2;
  expect(() => audit(request)).toThrow();
});

test("a renewal cannot invent an overlap, replace an ordinary offer, or expose another edge", () => {
  const { request, audit, history, world } = run("renew");
  world.weeks[1].slots[0] = 4;
  expect(() => audit(request)).toThrow();
  world.weeks[1].slots[0] = 1;
  const ordinary = history.rounds[1].selected.pop();
  expect(() => audit(request)).toThrow();
  if (ordinary) history.rounds[1].selected.push(ordinary);
  world.pool.w.tape.weeks[1].edges.push({ a: 1, b: 2 });
  expect(() => audit(request)).toThrow();
});
