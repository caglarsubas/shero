import type { Pair } from "./allocator";
import {
  finalize,
  review,
  type Review,
  candidates,
  rating,
  rules,
} from "./optional-model";
import { asOf, fixture } from "./preference-fixtures";
import { topics, type Member, type Topic } from "./preferences";
import { draws, n, potentialCalendar } from "./simulate";

export const designs = {
  ordinary: { first: 1100000, pools: 512, capacity: 5 },
  constrained: { first: 1101000, pools: 512, capacity: 2 },
} as const;
export const weeks = 8,
  active = 4,
  day = 86400000;
export const arrival = (i: number) => (i < 20 ? 0 : i < 30 ? 1 : 2);
const scopes = ["everyone", "single", "sole"] as const;
const methods = ["random", "matches", "mismatches"] as const;
export const masks = [
  "complete",
  ...scopes.flatMap((s) => methods.map((k) => `${s}/${k}`)),
];
export const ids = (graph: Pair[]) => graph.flatMap((e) => [e.a, e.b]);

// The policy sees just the current graph and permitted facts. First overlap
// keeps repeated offers to a pair out of the availability tape in every arm.
export function tape(index: number, balanced = false) {
  const people = fixture(index).people;
  const { possible, masks: cal } = potentialCalendar(index, weeks);
  const single = cal[0].map((v) => (v & (v - 1)) === 0);
  const graphs = cal.map(() => [] as Pair[]);
  for (const { a, b } of possible) {
    const w = cal.findIndex(
      (slots, t) => t >= arrival(b) && (slots[a] & slots[b]) !== 0,
    );
    if (w >= 0) graphs[w].push({ a, b });
  }
  const degree = graphs.map((g) => {
    const v = Array<number>(n).fill(0);
    for (const i of ids(g)) v[i]++;
    return v;
  });
  const sum = people.map((_, i) => degree[arrival(i)][i]);
  const draw = draws("optional/anchor", index);
  function shuffle<T>(xs: T[]) {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = draw(i + 1);
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  }
  // Only the fixture builder examines full synthetic answers to balance masks.
  // A missing fact disappears globally, even for a different chooser.
  const anchors = shuffle(
    people.flatMap((p, i) => {
      for (const e of shuffle(
        graphs[arrival(i)].filter((e) => e.a === i || e.b === i),
      )) {
        const partner = e.a === i ? e.b : e.a;
        const match = (t: Topic) =>
          people[partner].preferences.entries[t].accepts.includes(
            p.facts[t].value,
          );
        const matches = topics.filter(match);
        if (matches.length !== 2) continue;
        return [
          {
            i,
            partner,
            matches,
            mismatches: topics.filter((t) => !match(t)),
            random: shuffle([...topics]).slice(0, 2),
          },
        ];
      }
      return [];
    }),
  );
  // Additional sensitivity on the same fictional anchors. In this arm
  // both complementary two-topic masks remove five of ten priority units.
  const coin = draws("optional/balanced", index);
  const allowed = balanced
    ? anchors
        .filter(
          (t) =>
            t.matches.reduce(
              (x, k) => x + people[t.partner].preferences.entries[k].weight,
              0,
            ) === 5,
        )
        .map((t) => ({ ...t, random: coin(2) ? t.matches : t.mismatches }))
    : anchors;
  const subsets = {
    everyone: allowed,
    single: allowed.filter((e) => single[e.i]),
    sole: allowed.filter((e) => sum[e.i] === 1),
  };
  const size = Math.min(...scopes.map((s) => subsets[s].length));
  const views = [
    { mask: "complete", members: people as Member[], affected: [] as number[] },
  ];
  for (const scope of scopes) {
    const selected = subsets[scope].slice(0, size);
    for (const kind of methods) {
      const members: Member[] = [...people];
      for (const t of selected) {
        const q = people[t.i],
          facts: Member["facts"] = { ...q.facts };
        for (const key of t[kind]) delete facts[key];
        members[t.i] = { ...q, facts };
      }
      views.push({
        mask: `${scope}/${kind}`,
        members,
        affected: selected.map((t) => t.i),
      });
    }
  }
  return { people, graphs, degree, single, views, size, anchors: allowed };
}
export type Tape = ReturnType<typeof tape>;

export function illustration() {
  const [a, b, c] = structuredClone(fixture(1102000).people.slice(0, 3));
  const members = [a, b, c];
  for (const [i, t] of topics.entries()) {
    const yes = t === "running_day" ? "Monday" : "Yes",
      no = t === "running_day" ? "Tuesday" : "No";
    for (const v of members) {
      v.preferences.entries[t].weight = 1;
      v.preferences.entries[t].accepts = [yes];
      v.facts[t].value = yes;
    }
    b.facts[t].value = i < 2 ? yes : no;
    c.facts[t].value = i < 3 ? yes : no;
  }
  const graph: Review[] = [1, 2].map((i) => ({
    a: 0,
    b: i,
    reason: true,
    allowed: true,
  }));
  return { members, graph };
}
// Mirror the same candidates by reversing both endpoints for scoring only.
export function checks() {
  const { members, graph } = illustration();
  const now = asOf,
    later = now + 1;
  const test = (ms: Member[]) => {
    const [e] = candidates(ms, graph, later);
    const [reverse] = candidates([ms[1], ms[0]], [{ a: 0, b: 1 }], later);
    return {
      mirror: {
        ab: reverse.bounds.ab,
        ba: reverse.bounds.ba,
        observed: rating(reverse, rules.observed50).right,
      },
      ab: e.bounds.ab,
      ba: e.bounds.ba,
      observed: rating(e, rules.observed50).left,
      strictFloor: rating(e, rules.observed75).value.scored,
      observedChoice: review(ms, graph, later, "observed50", 1).batch[0].b,
      intervalChoice: review(ms, graph, later, "separated50", 1).batch[0].b,
    };
  };
  const change = (how: "expire" | "revoke" | "hideMatches") => {
    const copy = structuredClone(members);
    for (const t of how === "hideMatches"
      ? topics.slice(0, 2)
      : topics.slice(2)) {
      const f = copy[1].facts[t];
      if (how === "expire") f.matchingUntil = later;
      else f.revoked = true;
    }
    return copy;
  };
  const exp = change("expire");
  const preview = review(exp, graph, now, "observed50", 1);
  const firm = structuredClone(graph);
  firm[0].firm = [{ owner: 0, topic: "marriage", accept: "Yes" }];
  const missing: Member[] = structuredClone(members);
  delete missing[1].facts.marriage;
  return {
    full: test(members),
    hiddenMismatch: test(exp),
    hiddenMatch: test(change("hideMatches")),
    restored: test(structuredClone(members)),
    preview,
    expired: finalize(preview, exp, graph, later, "observed50", 1),
    revoked: finalize(preview, change("revoke"), graph, later, "observed50", 1),
    firmBefore: review(members, firm, now, "observed50", 1),
    missingFirm: finalize(preview, missing, firm, later, "observed50", 1),
  };
}
