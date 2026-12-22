import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { day } from "../packages/domain/account";
import {
  evaluatePair,
  type Candidate,
  type FactReference,
} from "../packages/domain/candidates";
import {
  privateOnly,
  suggestedWording,
  supportedClaims,
  uncertain,
} from "../packages/domain/interview";
import { fitCalibrator } from "../scripts/matching-research/calibration";
import {
  assessCandidates,
  suggestForCandidates,
  suggestHybridForCandidates,
  suggestProtectedForCandidates,
  suggestUncertainForCandidates,
} from "../scripts/matching-research/candidates";
import type { PreferenceSheet } from "../scripts/matching-research/preferences";

const now = new Date("2027-03-12T23:30:00Z");
const at = (ms: number) => new Date(+now + ms).toISOString();

// Synthetic, already screened members. Use the rehearsal vocabulary and
// share only the relationship goal. An eligible card needs that reason.
function person(id: string, days = "Saturdays"): Candidate {
  const member: Candidate = {
    id,
    actor: id,
    revision: 3,
    waiting_since: new Date(+now - 3 * day),
    reconfirmed_at: now,
    settings: {
      gender: "nonbinary",
      partners: ["nonbinary"],
      age: 32,
      min_age: 28,
      max_age: 38,
      smokes: "unknown",
      home_zone: "central",
      zones: ["central"],
      windows: ["fri_evening"],
      time_zone: "America/New_York",
    },
    facts: {},
    references: {},
    presentation: {
      actor: id,
      photos: ["park"],
      approved: [],
      community_allowed: false,
    },
    community_matching: false,
  };
  const claims = supportedClaims(
    "I want commitment. I can meet on weeknights. I can travel 20 minutes. " +
      `I want children. I run on ${days}. Keep ROUTE-X private.`,
    "10000000-0000-4000-8000-000000000001",
  );
  for (const claim of claims) {
    if (privateOnly(claim) || uncertain(claim.value)) continue;
    const { field, value } = claim;
    const wording = field === "relationship_intent" && suggestedWording(claim);
    const key = `${id}-${field}`;
    member.facts[field] = { value, required: false, corrected: false };
    member.references[field] = {
      fact_id: key,
      revision: 1,
      source_saved_at: at(-4000),
      confirmed_at: at(-3000),
      permitted_at: at(-2000),
      source_expires_at: at(day),
      matching_id: `match-${key}`,
      matching_until: null,
      sharing_id: wording ? `share-${key}` : null,
      sharing_until: null,
    };
    if (wording)
      member.presentation.approved.push({ field, wording, can_explain: true });
  }
  return member;
}

function sheet(p: Candidate): PreferenceSheet {
  const grant = {
    confirmedAt: +now - 5000,
    matchingAt: +now - 3000,
    matchingUntil: null,
    sourceExpiresAt: +now + day,
    revoked: false,
  };
  return {
    owner: p.id,
    revision: p.revision,
    entries: {
      running_day: { ...grant, accepts: ["Sunday"], weight: 3 },
      children: { ...grant, accepts: ["Yes"], weight: 1 },
    },
  };
}

const ab = { a: 0, b: 1 },
  ac = { a: 0, b: 2 },
  bc = { a: 1, b: 2 };
const limits = { maxDisplaced: 1, protectAfterHours: 336 };

function options() {
  return [person("A", "Sundays"), person("B"), person("C", "Sundays")].map(
    (candidate) => ({ candidate, preferences: sheet(candidate) }),
  );
}

test("the screened candidate shortlist rechecks both cards and never creates an excluded edge", () => {
  const members = options();
  expect(suggestForCandidates(members, [ab, ac], 1, now)).toEqual([ac]);
  expect(suggestForCandidates(members, [ab], 1, now)).toEqual([ab]);
  const ref = members[2].candidate.references.relationship_intent;
  assert(ref);
  ref.sharing_until = at(0);
  expect(suggestForCandidates(members, [ab, ac], 1, now)).toEqual([ab]);
  expect(suggestForCandidates(members, [ac], 1, now)).toEqual([]);
  members[2].candidate.waiting_since = new Date(at(-4 * day));
  expect(() => suggestForCandidates(members, [ab], 1, now)).toThrow(
    "INVALID_WAIT_ORDER",
  );
});

test("hybrid protects a waiting member at 336 elapsed hours despite fresh reconfirmation", () => {
  const members = options();
  members[0].candidate.waiting_since = new Date(at(-15 * day));
  members[1].candidate.waiting_since = new Date(at(-14 * day + 1));
  const before = structuredClone(members);
  const choose = (time: Date) =>
    suggestHybridForCandidates(members, [bc, ac, ab], 1, time, limits);
  expect(choose(now)).toStrictEqual([ac]);
  expect(
    suggestHybridForCandidates(members, [bc, ac, ab], 1, now, {
      ...limits,
      deferred: [1],
    }),
  ).toStrictEqual([ab]);
  expect(choose(new Date(at(1)))).toStrictEqual([ab]);
  expect(members).toEqual(before);
  members[1].candidate.waiting_since = new Date(at(-15 * day - 1));
  expect(() => choose(now)).toThrow("INVALID_WAIT_ORDER");
  expect(() => choose(new Date(NaN))).toThrow("INVALID_TIME");
});

test("hybrid only compares eligible, explainable and allowed pairs with complete evidence", () => {
  const members = options();
  const choose = (allowed = [ab, ac, bc]) =>
    suggestHybridForCandidates(members, allowed, 1, now, limits);
  expect(choose()).toStrictEqual([ac]);
  // Without BC, B's sole option is A, so displacement is prohibited.
  expect(choose([ab, ac])).toStrictEqual([ab]);
  expect(choose([ab])).toStrictEqual([ab]);
  expect(choose([])).toStrictEqual([]);
  const b = members[1].candidate,
    c = members[2].candidate;
  const priorAnswer = b.references.running_day;
  const newAnswer = c.references.running_day;
  const reason = c.references.relationship_intent;
  assert(priorAnswer && newAnswer && reason);
  priorAnswer.matching_until = at(0);
  // The current wait suggestion has partial coverage. Keep its two members.
  expect(choose()).toStrictEqual([ab]);
  priorAnswer.matching_until = null;
  newAnswer.source_expires_at = at(0);
  expect(choose()).toStrictEqual([ab]);
  newAnswer.source_expires_at = at(1);
  expect(choose()).toStrictEqual([ac]);
  reason.sharing_until = at(0);
  expect(choose()).toStrictEqual([ab]);
  expect(choose([ac])).toStrictEqual([]);
  reason.sharing_until = null;
  c.settings.min_age = 33;
  expect(choose()).toStrictEqual([ab]);
  expect(choose([ac])).toStrictEqual([]);
});

test("explicit preferences work in both directions without requiring public disclosure of answers", () => {
  const a = person("member-12"),
    b = person("member-21", "Sundays");
  const before = structuredClone([a, b]);
  const score = assessCandidates(a, b, sheet(a), sheet(b), now);
  expect(score).toEqual({
    ab: { lower: 1, upper: 1, coverage: 1 },
    ba: { lower: 0.25, upper: 0.25, coverage: 1 },
    lower: 0.4,
    upper: 0.4,
    scored: true,
  });
  expect(assessCandidates(b, a, sheet(b), sheet(a), now)).toEqual({
    ...score,
    ab: score?.ba,
    ba: score?.ab,
  });
  expect(assessCandidates(a, b, null, null, now)).toMatchObject({
    ab: null,
    ba: null,
    scored: false,
  });
  expect(assessCandidates(a, b, sheet(b), sheet(b), now)?.ab).toBeNull();
  expect(
    assessCandidates(a, b, { ...sheet(a), revision: 2 }, sheet(b), now)?.ab,
  ).toBeNull();
  expect([a, b]).toEqual(before);
});

test("source and grant failures remove optional evidence and hold mandatory evidence", () => {
  const a = person("A", "Sundays");
  const failures: Partial<FactReference>[] = [
    { source_saved_at: at(-1000) },
    { source_expires_at: at(0) },
    { confirmed_at: at(1) },
    { matching_id: null },
    { permitted_at: null },
    { permitted_at: at(-3500) },
    { permitted_at: at(1) },
    { matching_until: at(0) },
    { matching_until: "invalid" },
  ];
  for (const change of failures) {
    const b = person("B", "Sundays");
    assert(b.references.running_day && b.facts.running_day);
    Object.assign(b.references.running_day, change);
    expect(assessCandidates(a, b, sheet(a), sheet(b), now)?.ab).toEqual({
      lower: 0.25,
      upper: 1,
      coverage: 0.25,
    });
    b.facts.running_day.required = true;
    expect(evaluatePair(a, b, now).eligible).toBe(true);
    expect(assessCandidates(a, b, null, null, now)).toBeNull();
    for (const field of [
      "travel_limit",
      "relationship_intent",
      "availability",
    ] as const) {
      const c = person("C");
      const ref = c.references[field];
      assert(ref);
      Object.assign(ref, change);
      expect(assessCandidates(c, a, null, null, now)).toBeNull();
    }
  }
});

test("a shared reason must remain current even when the private match still qualifies", () => {
  const a = person("A"),
    b = person("B");
  expect(evaluatePair(a, b, now).cards).toHaveLength(2);
  const intent = b.references.relationship_intent;
  assert(intent);
  intent.sharing_until = at(1);
  expect(assessCandidates(a, b, null, null, now)).not.toBeNull();
  expect(assessCandidates(a, b, null, null, new Date(at(1)))).toBeNull();
  intent.sharing_until = null;
  intent.sharing_id = null;
  expect(assessCandidates(a, b, null, null, now)).toBeNull();
  a.presentation.approved = [];
  expect(evaluatePair(a, b, now).code).toBe("NO_SHARED_REASON");
  expect(assessCandidates(a, b, null, null, now)).toBeNull();
});

test("a share-only or corrected fact without fresh matching permission cannot justify a card", () => {
  const a = person("A"),
    b = person("B");
  for (const p of [a, b]) {
    assert(p.references.running_day);
    p.references.running_day.sharing_id = `share-${p.id}-running_day`;
    p.presentation.approved = [
      {
        field: "running_day",
        wording: "I enjoy weekend runs",
        can_explain: true,
      },
    ];
  }
  expect(assessCandidates(a, b, null, null, now)).not.toBeNull();
  const ref = b.references.running_day;
  assert(ref);
  assert(b.facts.running_day);
  b.facts.running_day.value = "Wednesday";
  expect(assessCandidates(a, b, null, null, now)).toBeNull();
  b.facts.running_day.value = "Saturday";
  ref.matching_until = at(0);
  expect(assessCandidates(a, b, null, null, now)).toBeNull();
  ref.matching_until = null;
  b.facts.running_day = {
    value: "Saturday",
    corrected: true,
    fact_id: "new-fact",
    required: false,
  };
  expect(assessCandidates(a, b, null, null, now)).toBeNull();
});

test("preference fit cannot override reciprocal filters, unknown requirements or expired readiness", () => {
  const a = person("A", "Sundays"),
    b = person("B", "Sundays");
  const assess = (m: Candidate) =>
    assessCandidates(a, m, sheet(a), sheet(m), now);
  expect(assess(b)?.lower).toBe(1);
  expect(assess({ ...b, presentation: a.presentation })).toBeNull();
  expect(assess(a)).toBeNull();
  expect(assess({ ...b, settings: { ...b.settings, min_age: 33 } })).toBeNull();
  expect(
    assess({ ...b, settings: { ...b.settings, partners: ["woman"] } }),
  ).toBeNull();
  expect(
    assess({ ...b, settings: { ...b.settings, windows: ["fri_late"] } }),
  ).toBeNull();
  expect(
    assess({ ...b, settings: { ...b.settings, zones: ["west"] } }),
  ).toBeNull();
  expect(assess({ ...b, reconfirmed_at: new Date(at(-7 * day)) })).toBeNull();
  assert(a.facts.children && b.references.children);
  a.facts.children.required = true;
  b.references.children.matching_until = at(0);
  expect(assess(b)).toBeNull();
});

function completePool() {
  const candidates = Array.from({ length: 6 }, (_, i) =>
    person(`member-${27 - i}`, "Sundays"),
  );
  const pool = candidates.map((candidate) => ({
    candidate,
    preferences: sheet(candidate),
  }));
  const all = candidates.flatMap((_, a) =>
    candidates.flatMap((_, b) => (a < b ? [{ a, b }] : [])),
  );
  return { candidates, pool, all };
}

test("an expired card cannot count as a backup partner under uncertainty", () => {
  const { candidates, pool, all } = completePool();
  const survival: number[][] = candidates.map((_, i) =>
    candidates.map((_, j) => (i === j ? 0 : 0.1)),
  );
  survival[0][2] = survival[2][0] = 1;
  const plan = (allowed = all) =>
    suggestUncertainForCandidates(pool, allowed, 1, now, {
      survival,
      continuations: [all],
    });
  expect(plan()).toStrictEqual([ac]);
  // AC leaves B three partners. Any two can withdraw. If one is ineligible
  // up front that guarantee no longer holds, even with a stale forecast.
  expect(plan(all.filter((e) => e.a !== 1 || e.b !== 5))).toStrictEqual([ab]);
  const reason = candidates[5].references.relationship_intent;
  assert(reason);
  reason.sharing_until = at(0);
  expect(plan()).toStrictEqual([ab]);
  reason.sharing_until = null;
  const answer = candidates[1].references.running_day;
  assert(answer);
  answer.matching_until = at(0);
  expect(plan()).toStrictEqual([ab]);
});

function protectedPool() {
  const { candidates, pool, all } = completePool();
  for (const p of candidates) p.settings.windows = ["fri_evening", "fri_late"];
  // Everyone agrees on fit. In this training slice, two flexible people
  // in the same group have lower cancellation risk. Only A and C share.
  const model = fitCalibrator(1000, 100);
  const groups = new Map(
    candidates.map((p, i) => [p.id, i === 2 ? 0 : i] as const).reverse(),
  );
  const choose = (allowed = all, deferred: number[] = []) =>
    suggestProtectedForCandidates(
      pool,
      allowed,
      1,
      now,
      model,
      groups,
      deferred,
    );
  return { candidates, pool, all, groups, model, choose };
}

test("protected offers use stable member IDs regardless of group map order", () => {
  const { candidates, groups, choose } = protectedPool();
  expect(choose()).toStrictEqual([ac]);
  groups.set(candidates[2].id, 2);
  groups.set(candidates[3].id, 0);
  expect(choose()).toStrictEqual([{ a: 0, b: 3 }]);
  groups.delete(candidates[3].id);
  expect(() => choose()).toThrow("MISSING_GROUP");
});

test("repeated misses apply by ID only after a fresh candidate screen", () => {
  const { candidates, pool, all, groups, model, choose } = protectedPool();
  const target = candidates[3];
  const prior = new Map([[target.id, { misses: 2, outside: 2, noOption: 0 }]]);
  const plan = () =>
    suggestProtectedForCandidates(pool, all, 1, now, model, groups, [], {
      prior,
    });
  expect(choose()).toStrictEqual([ac]);
  expect(plan()).toStrictEqual([{ a: 0, b: 3 }]);
  const reason = target.references.relationship_intent;
  assert(reason);
  reason.sharing_until = at(0);
  expect(plan()).toStrictEqual([ab]);
});

test("the wait reference keeps a deferred member or one with only one usable window", () => {
  const { candidates, all, choose } = protectedPool();
  expect(choose()).toStrictEqual([ac]);
  expect(choose(all, [1])).toStrictEqual([ab]);
  const b = candidates[1];
  b.settings.windows = ["fri_evening"];
  expect(choose()).toStrictEqual([ab]);
  // Confirmed availability is weeknights, so Saturday adds no flexibility.
  b.settings.windows = ["fri_evening", "sat_morning"];
  expect(choose()).toStrictEqual([ab]);
  b.settings.windows = ["fri_evening", "fri_late"];
  expect(choose()).toStrictEqual([ac]);
});

test("protected offers exclude expired evidence on proposed and backup edges", () => {
  const { candidates, choose } = protectedPool();
  const availability = candidates[2].references.availability;
  const reason = candidates[5].references.relationship_intent;
  assert(availability && reason);
  expect(choose()).toStrictEqual([ac]);
  availability.source_expires_at = at(0);
  expect(choose([ac])).toStrictEqual([]);
  expect(choose()).toStrictEqual([ab]);
  availability.source_expires_at = at(1);
  expect(choose()).toStrictEqual([ac]);
  // Removing F's card leaves B only two backups after an AC offer.
  reason.sharing_until = at(0);
  expect(choose()).toStrictEqual([ab]);
});
