import assert from "node:assert/strict";
import { label, type Row } from "./continuation-fit";
import { keys, phase, possible, vector } from "./continuation-model";
import type { Outcomes } from "./continuation-replay";
import {
  forecast,
  byState,
  type Fit,
  type Model,
  type Outcome,
} from "./immediate-model";
import {
  calibrated,
  evidence,
  outcomes,
  type Observation,
} from "./joint-gain-fit";
import { path, reason } from "./joint-gain-model";
import { fitEffects } from "./paired-fit";

export function which({
  before,
  after,
}: Pick<Outcomes, "before" | "after">): Outcome {
  if (before === 0) return after === 0 ? "both" : "originalOnly";
  return after === 0 ? "replacementOnly" : "neither";
}
export function targets(r: Outcomes) {
  const y = outcomes(r);
  const offer = y.improved && r.swap.offer && !r.original.offer;
  const meeting = y.improved && r.swap.meeting && !r.original.meeting;
  return { ...y, state: which(r), offer, meeting };
}
function prepare(r: Row) {
  const y = targets(r);
  assert(!y.improved || possible(r, "meeting"));
  assert(!y.offer || possible(r, "offer"));
  assert(!y.gain || !y.harm);
  return { r, y, x: vector(r), groups: path(r.key) };
}
type Case = ReturnType<typeof prepare>;
type Test = (t: Case) => boolean;
export function train(rows: Row[], calibration: Row[]): Fit {
  const a = rows.map(prepare),
    b = calibration.map(prepare);
  function model(include: Test, target: Test) {
    const sample = (pool: Case[]) =>
      pool
        .filter(include)
        .map((t) => ({ x: t.x, groups: t.groups, label: target(t) }));
    return calibrated(sample(a), sample(b));
  }
  const any: Test = (t) => t.y.state !== "neither";
  const discordant: Test = (t) => any(t) && t.y.state !== "both";
  const heads = {
    any: model(() => true, any),
    discordant: model(any, discordant),
    replacementWins: model(discordant, (t) => t.y.state === "replacementOnly"),
    original: model(
      () => true,
      (t) => t.r.before === 0,
    ),
    replacement: model(
      () => true,
      (t) => t.r.after === 0,
    ),
  };
  const partners = byState((k) => {
    const here: Test = (t) => t.y.state === k;
    return {
      improved: model(
        (t) => here(t) && possible(t.r, "meeting"),
        (t) => t.y.improved,
      ),
      offer: model(
        (t) => here(t) && t.y.improved && possible(t.r, "offer"),
        (t) => t.y.offer,
      ),
      alsoMeeting: model(
        (t) => here(t) && t.y.offer,
        (t) => t.y.meeting,
      ),
      otherHarm: model(
        (t) => here(t) && !t.y.gain && !t.y.immediate,
        (t) => t.y.harm,
      ),
    };
  });
  const verifyNeither = model(
    (t) => t.y.state === "neither" && t.y.improved,
    (t) => t.y.gain,
  );
  const rates = { initial: byState(() => 0), after: byState(() => 0) };
  for (const t of a) rates[phase(t.r)][t.y.state]++;
  return {
    recovery: fitEffects(rows.map(label), calibration.map(label)),
    heads,
    partners,
    verifyNeither,
    rates,
  };
}
export function withEvidence(fit: Fit, rows: Row[]): Model {
  const groups = new Map(keys.map((k) => [k, [] as Observation[]]));
  for (const r of rows) {
    const f = forecast(fit, r, r.key);
    if (reason("estimates", f, possible(r, "meeting")) !== "accept") continue;
    const group = groups.get(r.key);
    assert(group);
    group.push({ team: r.team, ...outcomes(r) });
  }
  return {
    fit,
    support: Object.fromEntries(
      [...groups].map(([key, group]) => [key, evidence(group)]),
    ),
  };
}
