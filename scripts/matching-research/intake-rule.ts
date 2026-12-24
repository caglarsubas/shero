import assert from "node:assert/strict";
import {
  checkContext,
  profile,
  regimes,
  verify,
  type Context,
} from "./intake-data";
import { predict, validate, type Fit, type Model } from "./intake-model";
import type { Sample } from "./intake-sample";
import { loadModel as current, type Model as Baseline } from "./loss-model";
import { certify, menu, type Menu, type Mode } from "./loss-rule";
import type { Input } from "./loss-sample";
import {
  approval,
  loadModel as earlier,
  type Fit as Prior,
} from "./slot-model";

export const sources = () => ({ current: current(), prior: earlier().fit });
export type Sources = ReturnType<typeof sources>;
export function adjust(input: Input, c: Context, fit: Fit, conditional = true) {
  checkContext(input, c);
  return (a: number, b: number, p: number) =>
    predict(fit, profile(c, input, a, b, p), conditional).risk;
}
export function menus(x: Input, c: Context, f: Fit, refs: Sources) {
  const { current, prior } = refs;
  return {
    current: menu(current.fit, prior, x),
    conditional: menu(current.fit, prior, x, adjust(x, c, f)),
    pooled: menu(current.fit, prior, x, adjust(x, c, f, false)),
  };
}
export const modes = [
  "current",
  "conditional",
  "openCurrent",
  "openConditional",
  "qualifiedCurrent",
  "qualifiedConditional",
  "limitsCurrent",
  "limitsConditional",
  "openPooled",
] as const;
export type Policy = (typeof modes)[number];
export function source(k: Policy) {
  if (!modes.includes(k)) throw Error("UNKNOWN_INTAKE_POLICY");
  if (k === "openPooled") return "pooled";
  return k === "current" || k.endsWith("Current") ? "current" : "conditional";
}
export function rank(k: Policy, s: ReturnType<typeof menus>) {
  const mode: Mode = k.startsWith("open")
    ? "openPaired"
    : k.startsWith("qualified")
      ? "priorPaired"
      : "limits";
  return s[source(k)].recommend(mode);
}
const proofKey = (key: string, variable: boolean) =>
  `${key}/${regimes[+variable]}`;
export function choose(
  k: Policy,
  slots: ReturnType<typeof menus>[],
  c: Context,
  m: Model,
  base: Baseline,
) {
  for (const [i, s] of slots.entries()) {
    const o = rank(k, s);
    if (!o) continue;
    if (k === "current" && approval(base.support[o.group]) !== "accept")
      return null;
    if (
      k === "conditional" &&
      approval(m.support[proofKey(o.group, c.variable)]) !== "accept"
    )
      return null;
    return { i, index: o.index };
  }
  return null;
}
// Online form consumes only the current menu, observed context and frozen fit.
export function rule(model: Model, prior: Prior, base: Baseline, c: Context) {
  validate(model);
  let used = false;
  return (input: Input) => {
    if (used) return 0;
    const s: Menu = menu(base.fit, prior, input, adjust(input, c, model.fit));
    const proposal = s.recommend("limits");
    if (!proposal) return 0;
    used = true;
    return approval(model.support[proofKey(proposal.group, c.variable)]) ===
      "accept"
      ? proposal.index
      : 0;
  };
}
export function lock(fit: Fit, refs: Sources, rows: Sample[]): Model {
  verify("evidence", rows);
  const groups = new Map<string, Parameters<typeof certify>[0]>();
  for (const r of rows)
    for (const slot of r.slots) {
      const x = slot.input;
      const o = menu(
        refs.current.fit,
        refs.prior,
        x,
        adjust(x, r, fit),
      ).recommend("limits");
      if (!o) continue;
      const key = proofKey(o.group, r.variable);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)?.push({ team: r.id, slot, index: o.index });
      break;
    }
  const model = {
    fit,
    support: Object.fromEntries([...groups].map(([k, v]) => [k, certify(v)])),
  };
  validate(model);
  assert(
    Object.values(model.support).reduce((n, v) => n + v.teams, 0) <=
      rows.length,
  );
  return model;
}
