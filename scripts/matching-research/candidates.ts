// Offline only. Start from freshly screened fictional Candidate snapshots.
// Source validation, grant ownership, original sharing decision, account and
// photo checks, slots, blocks, passes and review holds are upstream of this
// experiment. A Candidate cannot tell us about subsequent withdrawals.
import type { Field } from "../../packages/contracts/interview";
import {
  evaluatePair,
  fittingChoices,
  type Candidate,
  type FactReference,
} from "../../packages/domain/candidates";
import { permittedWording, uncertain } from "../../packages/domain/interview";
import { validateGraph, type Pair } from "./allocator";
import type { Calibrator } from "./calibration";
import { optimizeProtected } from "./protected";
import { opportunityCredits, type PriorityRule } from "./proactive";
import type { OpportunityRecord } from "./underserved";
import { optimizeHybrid, weakerFit, type HybridLimits } from "./hybrid";
import type { Forecast } from "./forecast";
import { optimizeUncertain, type UncertaintyOptions } from "./uncertainty";
import { selectPairs } from "./personalized";
import {
  current,
  isAnswer,
  reciprocal,
  topics,
  type Evidence,
  type Member,
  type PreferenceSheet,
} from "./preferences";

function matchingEvidence(ref: FactReference, now: number): Evidence | null {
  if (
    !ref.fact_id ||
    !Number.isSafeInteger(ref.revision) ||
    ref.revision < 1 ||
    !ref.matching_id ||
    !ref.permitted_at
  )
    return null;
  const confirmedAt = Date.parse(ref.confirmed_at);
  if (!(Date.parse(ref.source_saved_at) <= confirmedAt)) return null;
  const evidence = {
    confirmedAt,
    matchingAt: Date.parse(ref.permitted_at),
    sourceExpiresAt: Date.parse(ref.source_expires_at),
    matchingUntil:
      ref.matching_until === null ? null : Date.parse(ref.matching_until),
    revoked: false,
  };
  return current(evidence, now) ? evidence : null;
}

function project(
  person: Candidate,
  preferences: PreferenceSheet | null,
  now: number,
  role: "A" | "B",
) {
  if (
    person.actor !== person.presentation.actor ||
    !Number.isFinite(+person.reconfirmed_at) ||
    !person.presentation.photos.length
  )
    return null;
  const facts: Candidate["facts"] = {};
  const member: Member = {
    id: person.id,
    revision: person.revision,
    facts: {},
    preferences,
  };
  for (const field of Object.keys(person.facts) as Field[]) {
    const fact = person.facts[field];
    if (!fact) continue;
    const ref = person.references[field];
    const evidence = ref && matchingEvidence(ref, now);
    if (
      !evidence ||
      (fact.corrected && fact.fact_id !== ref?.fact_id) ||
      uncertain(fact.value)
    ) {
      if (fact.required) return null;
      continue;
    }
    const topic = topics.find((t) => t === field);
    if (topic) {
      if (!isAnswer(topic, fact.value)) {
        if (fact.required) return null;
        continue;
      }
      member.facts[topic] = { ...evidence, value: fact.value };
    }
    facts[field] = fact;
  }
  if (!facts.relationship_intent || !facts.travel_limit || !facts.availability)
    return null;

  // Card validation uses two local actor aliases because the rehearsal
  // schema only supports A–J. The original IDs still govern identity and
  // preference ownership. No card text or presentation input enters scoring.
  const approved = person.presentation.approved.filter(
    ({ field, can_explain, wording }) => {
      const ref = person.references[field];
      const fact = facts[field];
      return (
        can_explain &&
        fact &&
        permittedWording({ field, value: fact.value }, wording) &&
        ref?.sharing_id &&
        (ref.sharing_until === null || Date.parse(ref.sharing_until) > now)
      );
    },
  );
  const candidate = {
    ...person,
    facts,
    presentation: { ...person.presentation, actor: role, approved },
  };
  return { member, candidate };
}

// Null means there is no available, explainable pair. A viable pair can
// still lack evidence for a two-way preference assessment.
export function assessCandidates(
  a: Candidate,
  b: Candidate,
  left: PreferenceSheet | null,
  right: PreferenceSheet | null,
  now: Date,
) {
  if (!Number.isFinite(+now)) return null;
  const x = project(a, left, +now, "A");
  const y = project(b, right, +now, "B");
  if (!x || !y) return null;
  const { eligible, cards } = evaluatePair(x.candidate, y.candidate, now);
  if (!eligible || !cards) return null;
  return reciprocal(x.member, y.member, +now);
}

type Pool = readonly {
  candidate: Candidate;
  preferences: PreferenceSheet | null;
}[];

// Keep the same indices as the caller's immutable, wait-ordered pool.
// No missing edge can be reintroduced even if the profiles would fit.
function screen(pool: Pool, allowed: Pair[], capacity: number, now: Date) {
  if (!Number.isSafeInteger(+now) || +now < 0) throw new Error("INVALID_TIME");
  validateGraph(pool.length, allowed, capacity);
  if (new Set(pool.map(({ candidate }) => candidate.id)).size !== pool.length)
    throw new Error("DUPLICATE_MEMBER");
  const waits = pool.map(({ candidate }, i) => {
    const wait = +candidate.waiting_since;
    if (
      !Number.isFinite(wait) ||
      wait > +now ||
      (i > 0 && wait < +pool[i - 1].candidate.waiting_since)
    )
      throw new Error("INVALID_WAIT_ORDER");
    // Elapsed hours since entering the queue, independent of reconfirmation
    // and daylight saving time changes. Check the original ordering before rounding.
    return Math.floor((+now - wait) / 3600000);
  });
  const edges: (Pair & { result: ReturnType<typeof reciprocal> })[] = [];
  for (const { a, b } of allowed) {
    const left = pool[a],
      right = pool[b];
    const result = assessCandidates(
      left.candidate,
      right.candidate,
      left.preferences,
      right.preferences,
      now,
    );
    if (result) edges.push({ a, b, result });
  }
  return { waits, edges };
}

export function suggestForCandidates(
  pool: Pool,
  allowed: Pair[],
  capacity: number,
  now: Date,
): Pair[] {
  const { edges } = screen(pool, allowed, capacity, now);
  const rated = edges.map(({ a, b, result: { lower, upper, scored } }) => ({
    a,
    b,
    lower,
    upper,
    scored,
  }));
  return selectPairs(pool.length, rated, capacity).map(({ a, b }) => ({
    a,
    b,
  }));
}

export function suggestHybridForCandidates(
  pool: Pool,
  allowed: Pair[],
  capacity: number,
  now: Date,
  limits: HybridLimits,
): Pair[] {
  const { waits, edges } = screen(pool, allowed, capacity, now);
  // Preserve feasible edges with incomplete fit in the wait baseline.
  const rated = edges.map(({ a, b, result }) => ({
    a,
    b,
    fit: weakerFit(result),
  }));
  return optimizeHybrid(waits, rated, capacity, limits);
}

// Synthetic group membership must be supplied by stable ID. Never infer
// shared disruptions from text, location, or any outcome of an offer.
export function suggestProtectedForCandidates(
  pool: Pool,
  allowed: Pair[],
  capacity: number,
  now: Date,
  model: Calibrator,
  groups: ReadonlyMap<string, number>,
  deferred: readonly number[] = [],
  priority?: {
    prior: ReadonlyMap<string, OpportunityRecord>;
    rule?: PriorityRule;
  },
) {
  const { waits, edges } = screen(pool, allowed, capacity, now);
  const eligible = new Set(edges.flatMap(({ a, b }) => [a, b]));
  const signals = pool.map(({ candidate }, i) => {
    const group = groups.get(candidate.id);
    if (group === undefined) throw new Error("MISSING_GROUP");
    // Only read availability for people whose current evidence passed
    // screening. An isolated vertex cannot affect any offered pair.
    const windows = eligible.has(i)
      ? fittingChoices(
          candidate.settings,
          { availability: candidate.facts.availability?.value },
          now,
        ).windows
      : null;
    return {
      group,
      constrained: new Set(windows).size <= 1,
    };
  });
  const fits = edges.map(({ a, b, result }) => ({
    a,
    b,
    fit: weakerFit(result),
  }));
  const opportunity =
    priority &&
    opportunityCredits(
      pool.map(
        ({ candidate }) =>
          priority.prior.get(candidate.id) ?? {
            misses: 0,
            outside: 0,
            noOption: 0,
          },
      ),
      signals,
      priority.rule,
    );
  return optimizeProtected(waits, fits, capacity, deferred, signals, model, {
    opportunity,
  });
}

// Only today's screened graph may supply fallback partners. A forecast made
// before a grant or card expired must lose the corresponding edges as well.
export function suggestUncertainForCandidates(
  pool: Pool,
  allowed: Pair[],
  capacity: number,
  now: Date,
  prediction: Forecast,
  deferred: readonly number[] = [],
  options: UncertaintyOptions = {},
) {
  const { waits, edges } = screen(pool, allowed, capacity, now);
  const key = ({ a, b }: Pair) => a * pool.length + b;
  const eligible = new Set(edges.map(key));
  const fits = edges.map(({ a, b, result }) => ({
    a,
    b,
    fit: weakerFit(result),
  }));
  const continuations = prediction.continuations.map((graph) => {
    validateGraph(pool.length, graph, 0);
    return graph.filter((e) => eligible.has(key(e)));
  });
  return optimizeUncertain(
    waits,
    fits,
    capacity,
    deferred,
    { survival: prediction.survival, continuations },
    options,
  );
}
