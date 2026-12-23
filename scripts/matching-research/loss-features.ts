import assert from "node:assert/strict";
import type { Input, Waiting } from "./loss-sample";
import { localFeatures, optionFeatures } from "./slot-replay";
import type { Features } from "./slot-model";

export const scopes = ["person", "existing", "future"] as const;
export type Scope = (typeof scopes)[number];
export const contexts = [
  "busy",
  "pressure",
  "annual",
  "post",
  "claimSingle",
  "claimDeadline",
  "claimReady",
  "localCount",
  "priorNow",
] as const;
export const differences = [
  "replace",
  "nextSingle",
  "open",
  "gap",
  "immediate",
  "gain",
  "harm",
  "newDeadline",
  "newReady",
  "nextNow",
] as const;
export const personal = [
  "otherPool",
  "age",
  "lastWeek",
  "single",
  "later",
  "claim",
  "readyNow",
  "availableEdges",
  "degree",
  "onReference",
  "misses",
  "priorExposure",
] as const;
export const links = [
  "partner",
  "connected",
  "onlyLink",
  "sharedLinks",
  "singlePartner",
  "lastLink",
] as const;
export const names = {
  team: [
    ...contexts,
    "teamWaiting",
    "teamSingle",
    "teamExpiring",
    "season",
    "twoAlternatives",
    "bothOpen",
  ],
  differences,
  personal,
  links,
};
export const dimensions = (k: Scope) => ({
  spread:
    names.team.length +
    2 * differences.length +
    (k === "person" ? personal.length + 2 * links.length : 0),
  direction: differences.length + (k === "person" ? links.length : 0),
});
const read = (o: Features, k: (typeof optionFeatures)[number]) =>
  o.x[optionFeatures.indexOf(k)];
function option(input: Input, i: number) {
  if (i === 0) return undefined;
  const o = input.options.find((t) => t.index === i);
  if (!o) throw Error("UNKNOWN_LOSS_PARTNER");
  return o;
}
function side(o: Features | undefined, sample: Features) {
  return differences.map((k) => {
    if (!o) return k === "nextNow" ? read(sample, "priorNow") : 0;
    return k === "replace" ? 1 : read(o, k);
  });
}
export type Vector = { spread: number[]; direction: number[] };
// Swapping partners holds the spread fixed and negates every directional
// feature. The intercept is intentionally absent from the directional score.
function encode(common: number[], a: number[], b: number[]): Vector {
  const direction = a.map((v, i) => v - b[i]);
  return {
    spread: [
      ...common,
      ...a.map((v, i) => (v + b[i]) / 2),
      ...direction.map(Math.abs),
    ],
    direction,
  };
}
export function validateInput(input: Input) {
  const { options, people } = input;
  assert(options.length > 0 && options.filter((t) => t.nominee).length === 1);
  assert.equal(new Set(options.map((o) => o.index)).size, options.length);
  assert(
    Number.isInteger(input.pool) &&
      input.pool >= 0 &&
      input.pool < 4 &&
      Number.isInteger(input.week) &&
      input.week >= 0,
  );
  const ids = new Set<string>();
  for (const t of people) {
    assert(
      Number.isInteger(t.pool) &&
        t.pool >= 0 &&
        t.pool < 4 &&
        Number.isInteger(t.id) &&
        t.id >= 0,
    );
    assert(
      Number.isInteger(t.age) &&
        t.age >= 0 &&
        t.age < 4 &&
        t.later === input.week > t.age,
    );
    assert(typeof t.single === "boolean");
    ids.add([t.pool, t.id].join("/"));
  }
  assert.equal(ids.size, people.length);
  const local = people.filter((t) => t.pool === input.pool);
  for (const o of options) {
    assert(
      Number.isSafeInteger(o.index) &&
        o.index > 0 &&
        o.x.length === optionFeatures.length &&
        o.x.every(Number.isFinite),
    );
    assert(!o.qualified || o.open);
    assert.equal(o.people.length, local.length);
    for (const t of local) {
      const p = o.people.find((x) => x.id === t.id);
      assert(
        p && p.x.length === localFeatures.length && p.x.every(Number.isFinite),
      );
      assert.equal(p.x[localFeatures.indexOf("limited")], +t.single);
    }
    assert(contexts.every((k) => read(o, k) === read(options[0], k)));
  }
}
export function vectors(input: Input, a: number, b: number) {
  if (a === b) throw Error("SAME_LOSS_PARTNER");
  const l = option(input, a),
    r = option(input, b),
    sample = input.options[0];
  const team = encode(
    [
      ...contexts.map((k) => read(sample, k)),
      input.people.length / 40,
      input.people.filter((p) => p.single).length / 40,
      input.people.filter((p) => p.age === 3).length / 16,
      input.week / 52,
      +(!!l && !!r),
      +(!!l?.open && !!r?.open),
    ],
    side(l, sample),
    side(r, sample),
  );
  function person(p: Waiting): Vector {
    const local = input.pool === p.pool;
    const feature = (o: Features, k: (typeof localFeatures)[number]) => {
      if (!local) return 0;
      const found = o.people.find((t) => t.id === p.id);
      assert(found);
      return found.x[localFeatures.indexOf(k)];
    };
    const common = personal.map((k) => {
      switch (k) {
        case "otherPool":
          return +!local;
        case "single":
          return +p.single;
        case "age":
          return p.age / 3;
        case "lastWeek":
          return +(p.age === 3);
        case "later":
          return +p.later;
        default:
          return feature(sample, k);
      }
    });
    const link = (o: Features | undefined) => {
      const partner = o ? feature(o, "partner") : feature(sample, "incumbent");
      const connected = o
        ? feature(o, "connected")
        : feature(sample, "priorConnection");
      const only = o
        ? feature(o, "onlyLink")
        : feature(sample, "priorOnlyLink");
      const shared = o
        ? feature(o, "sharedLinks")
        : feature(sample, "priorShared");
      return [
        partner,
        connected,
        only,
        shared,
        partner * +p.single,
        connected * +(p.age === 3),
      ];
    };
    const x = encode(common, link(l), link(r));
    return {
      spread: [...team.spread, ...x.spread],
      direction: [...team.direction, ...x.direction],
    };
  }
  return { team, person };
}
