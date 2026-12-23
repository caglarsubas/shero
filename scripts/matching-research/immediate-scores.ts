import { byState, states, type Forecast, type Mass } from "./immediate-model";
import type { targets } from "./immediate-fit";
import { sum } from "./simulate";

type Scored = {
  y: ReturnType<typeof targets>;
  f: Pick<Forecast, "mass" | "conditional">;
  open: boolean;
};
export const round = (v: number) => Number(v.toFixed(7)) || 0;
export const brier = (t: Scored, p: Mass) =>
  sum(states.map((k) => (p[k] - Number(t.y.state === k)) ** 2));
export const loss = (t: Scored, p: Mass) =>
  -Math.log(Math.max(1e-15, p[t.y.state]));
// The realized-state subset evaluates a conditional prediction. A policy
// must instead weight its prediction by state probability on every row.
export function stateSummary(rows: Scored[]) {
  return byState((k) => {
    const realized = rows.filter((t) => t.y.state === k);
    const total = (fn: (t: Scored) => number) => round(sum(realized.map(fn)));
    const score = (
      key: "improved" | "offer" | "meeting" | "gain" | "harm",
    ) => ({
      observed: total((t) => +t.y[key]),
      predicted: total((t) => t.f.conditional[k][key]),
      brier: realized.length
        ? round(
            sum(
              realized.map(
                (t) => (t.f.conditional[k][key] - Number(t.y[key])) ** 2,
              ),
            ) / realized.length,
          )
        : null,
      contribution: round(
        sum(rows.map((t) => t.f.mass[k] * t.f.conditional[k][key])),
      ),
    });
    return {
      n: realized.length,
      open: total((t) => +t.open),
      predicted: round(sum(rows.map((t) => t.f.mass[k]))),
      improved: score("improved"),
      offer: score("offer"),
      meeting: score("meeting"),
      gain: score("gain"),
      harm: score("harm"),
    };
  });
}
