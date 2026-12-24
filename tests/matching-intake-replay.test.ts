import { expect, test } from "vitest";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { continuousWorld } from "../scripts/matching-research/continuous-world";
import { sample } from "../scripts/matching-research/intake-sample";
import {
  checkContext,
  counts,
  examples,
  exposure,
  group,
} from "../scripts/matching-research/intake-data";
import { features, type Fit } from "../scripts/matching-research/intake-model";
import { draw, summarize } from "../scripts/matching-research/intake-redraw";
import { rare } from "../scripts/matching-research/intake-assessment";
import { menus, sources } from "../scripts/matching-research/intake-rule";
import { panels } from "../scripts/matching-research/loss-references";
import { preview } from "../scripts/matching-research/loss-sample";
import { instruments } from "../scripts/matching-research/slot-references";
import { run } from "../scripts/matching-research/slot-replay";

const m = instruments(),
  refs = sources();
const first = 1812448,
  second = 1816220;
function neutral(): Fit {
  const head = (c: boolean) => {
    const x = features(
      {
        cell: "pressure/variable",
        p: 0.01,
        qualified: true,
        multiple: true,
        kind: "partners",
      },
      c,
    );
    return { risk: [-3, ...x.map(() => 0)], visible: [0, ...x.map(() => 0)] };
  };
  return { pooled: head(false), conditional: head(true) };
}
test("two forecast-qualified partners are kept in a three-partner menu without admitting the third", () => {
  const r = sample(first, "calibrate", m),
    t = r.slots.find((s) => s.input.week === 8);
  if (!t) throw Error("MISSING_CALIBRATION_SLOT");
  expect(group(r)).toBe("pressure/steady");
  expect(counts(t.input)).toEqual({ open: 3, qualified: 2 });
  expect(t.claim).toBe(24);
  expect(t.old).toBe(14);
  expect(t.outcomes.map((s) => s.partner)).toEqual([30, 33, 35]);
  const s = menus(t.input, r, neutral(), refs);
  expect(s.conditional.tested.map((t) => t.index)).toEqual([1, 2]);
  expect(s.conditional.raw.map((t) => t.index)).toEqual([1, 2, 3]);
  const points = examples(
    "calibrate",
    [{ ...r, slots: [t] }],
    refs.current.fit.future,
  );
  expect(points).toHaveLength(9);
  expect(
    points.filter((x) => x.kind === "partners" && x.qualified),
  ).toHaveLength(2);
  expect(points.every((x) => x.weight === 1)).toBe(true);
  expect(exposure(t, 1, 2).any).toBe(0);
  expect(exposure(t, 2, 1).any).toBe(0);
  expect(() =>
    checkContext(t.input, { panel: "standard", variable: false }),
  ).toThrow();
}, 90000);
test("varying arrivals reproduces the exact dispatch prefix while future conditions change", () => {
  const team = (replicate?: number) =>
    streamTeam(second, panels.pressure, m.config.setup, {
      variable: true,
      redraw: replicate === undefined ? undefined : { after: 12, replicate },
    });
  const base = team(),
    a = team(0),
    b = team(1),
    again = team(0);
  const history = (t: typeof base) => t.map((q) => q.world.pool.w.tape.arrival);
  expect(history(a)).not.toEqual(history(base));
  expect(history(a)).not.toEqual(history(b));
  expect(history(a)).toEqual(history(again));
  const original = run(base, panels.pressure, m);
  const t = original.slots.find((s) => s.week === 12 && s.pool === 1);
  if (!t) throw Error("MISSING_VARIABLE_SLOT");
  for (const path of [a, b]) {
    const r = run(path, panels.pressure, m);
    expect(r.slots.filter((s) => s.week <= 12)).toEqual(
      original.slots.filter((s) => s.week <= 12),
    );
    expect(preview(path, r.decision, t)).toEqual(
      preview(base, original.decision, t),
    );
  }
}, 90000);
test("new intake paths form repeated measurements of one team, never additional support", () => {
  const r = sample(second, "calibrate", m);
  const model = { fit: neutral(), support: {} };
  const choices = rare([r], model, refs);
  const target = choices.find((t) => t.week === 12 && t.pool === 1);
  if (!target) throw Error("MISSING_RARE_SLOT");
  const s = draw(target, "calibrate", m, model, refs.current.fit, 3);
  expect(s.directions).toHaveLength(4);
  expect(s.uniqueVolumes).toBeGreaterThan(1);
  for (const between of [true, false]) {
    const row = summarize([s], between);
    expect(row).toMatchObject({ teams: 1, slots: 1, directions: 2, draws: 6 });
    expect(row?.future).toBeLessThanOrEqual(6);
    expect(row?.single).toBeLessThanOrEqual(row?.future ?? 0);
  }
  expect(summarize([], true)).toBeNull();
}, 90000);
test("repeated intake is isolated from fixed caps, steady policies and invalid horizons", () => {
  const redraw = { after: 2, replicate: 0 };
  for (const opt of [
    { variable: false, redraw },
    { variable: true, redraw, suffix: { after: 2, cap: 5 as const } },
    { variable: true, redraw: { after: 2, replicate: -1 } },
    { variable: true, redraw: { after: 6, replicate: 0 } },
  ]) {
    expect(() => continuousWorld(1, "correlated", 7, opt)).toThrow(
      "INVALID_INTAKE_REDRAW",
    );
  }
});
