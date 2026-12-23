import assert from "node:assert/strict";
import { costs } from "./async-renewal";
import { featureNames } from "./continuous-history";
import type { Candidate, StreamDesign, StreamPolicy } from "./continuous-trial";
import {
  estimate,
  stratum,
  type Instrument,
  type Forecast,
} from "./counterfactual-model";
import { review } from "./counterfactual-policy";
import {
  commonNames,
  memberHistory,
  currentFacts,
  type DecisionState,
} from "./counterfactual-state";
import type { DeskOpening } from "./shared-desk";
import type { Assignment } from "./shared-replay";

export const names = [
  ...commonNames,
  "paced",
  "minutes",
  "staff",
  "affordable",
  "previousDenials",
  "otherDenials",
  "claimWait",
  "due",
  "stillTimely",
  "repeatExposure",
  "fragile",
  "priorIndividual",
  "priorAccess",
  "priorFutureRepeat",
  "priorFutureAccess",
  "priorBenefit",
] as const;
export type Input = {
  x: number[];
  legacy: ReturnType<typeof review>;
  futureAccess: number;
  futureRepeat: number;
  timely: boolean;
  due: boolean;
  affordable: boolean;
};
export type Choice = { allow: boolean; rank: number };
export type Rule = (input: Input) => Choice;
export const previous: Rule = ({ legacy }) => ({
  allow: !legacy.block,
  rank: legacy.rank,
});

export function inputs(
  c: Candidate,
  s: DecisionState,
  p: Forecast,
  window: DeskOpening,
  paced: boolean,
  instrument: Instrument,
): Input {
  if (window.week !== c.snapshot.week || s.week !== window.week)
    throw new Error("WRONG_OPENING");
  const { week, opened, kind } = c.proposal;
  const reserve =
    costs.case + costs.verify + costs.perPrompt * (kind === "renew" ? 1 : 2);
  const due = !!c.checkpoint.features[featureNames.indexOf("deadline")];
  const timely = s.members.some((m) => m.endpoint && m.within28);
  const affordable = window.available >= reserve;
  const scaled = (x: number, n: number) => Math.min(1, x / n);
  const max = (key: "added" | "access" | "benefit") =>
    Math.max(...p.members.map((m) => m[key]));
  const x = [
    ...s.common,
    +paced,
    scaled(window.available, 40),
    scaled(window.weekly, 40),
    +affordable,
    scaled(window.denials[c.pool], 4),
    scaled(Math.max(...window.denials.filter((_, i) => i !== c.pool)), 4),
    scaled(week - opened, 8),
    +due,
    +timely,
    +!!c.checkpoint.doubles.length,
    scaled(c.checkpoint.fragile.length, 4),
    scaled(max("added"), 0.025),
    scaled(max("access"), 0.06),
    scaled(p.futureRepeat, 0.25),
    scaled(p.futureAccess, 0.5),
    scaled(max("benefit"), 0.4),
  ];
  validateInputs(x);
  return {
    x,
    legacy: review(
      p,
      instrument.thresholds[stratum(s)],
      "deadlineReserve",
      timely,
    ),
    futureAccess: p.futureAccess,
    futureRepeat: p.futureRepeat,
    timely,
    due,
    affordable,
  };
}
export function validateInputs(x: number[]) {
  if (
    x.length !== names.length ||
    !x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
  )
    throw new Error("INVALID_PROPOSAL_FEATURES");
}

export type Observe = (
  c: Candidate,
  input: Input,
  choice: Choice,
  selected: boolean,
  state: DecisionState,
) => void;
export function proposalPolicy(
  team: Assignment[],
  d: StreamDesign,
  instrument: Instrument,
  paced: boolean,
  rule: Rule = previous,
  observe?: Observe,
  preserve?: (s: DecisionState, selected: boolean) => boolean,
): StreamPolicy & Required<Pick<StreamPolicy, "rank" | "allow">> {
  const books = team.map(() => memberHistory()),
    facts = team.map((t) => currentFacts(t.world));
  let opening: DeskOpening | undefined;
  function decide(c: Candidate, selected: boolean) {
    assert(opening);
    const s = books[c.pool].snapshot(c, facts[c.pool], d, selected);
    const input = inputs(
      c,
      s,
      estimate(instrument.models, s),
      opening,
      paced,
      instrument,
    );
    let choice = rule(input);
    if (choice.allow && preserve && !preserve(s, selected))
      choice = { allow: false, rank: -1 };
    // The experimental rules can only tighten the individual limits.
    if (
      (input.legacy.block && choice.allow) ||
      !Number.isFinite(choice.rank) ||
      (choice.allow ? choice.rank < 0 : choice.rank !== -1)
    )
      throw new Error("INVALID_PROPOSAL_RULE");
    observe?.(c, input, choice, selected, s);
    return choice;
  }
  return {
    desk: "together",
    adaptive: true,
    model: "none",
    paceBudget: paced,
    opening(w) {
      opening = w;
    },
    rank: (c) => decide(c, false).rank,
    allow: (c) => decide(c, true).allow,
    record(i, s, p, a) {
      books[i].record(s, p, a);
    },
  };
}
