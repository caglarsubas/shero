// Assertions on meaning and effects. The copy in cases.json is illustrative.
import assert from "node:assert/strict";

export const groups = {
  G1: ["ambiguous", "clarifiedCommute", "commute", "direct", "saveTravel"],
  G2: ["qualified", "negative", "unsure"],
  G3: ["matching", "sharing", "read", "detail", "nonconsent", "revoke"],
};
export const needsRead = (key) =>
  ["matching", "sharing", "nonconsent", "revoke"].includes(key);
export const lines = (v) => v.lines.join(" ");
const question = (v) =>
  v.lines
    .flatMap((s) => s.split(/[.!]\s+/))
    .filter((s) => s.includes("?"))
    .join(" ");
export const hasAction = (v) =>
  Boolean(v.decision || v.alternative || v.travel || v.planning || v.draft);
export function oneQuestion(v) {
  return (
    v.kind === "clarify" &&
    (lines(v).match(/\?/g) || []).length === 1 &&
    !hasAction(v)
  );
}
export function asksTrip(v) {
  const q = question(v);
  return (
    oneQuestion(v) &&
    /\b(commut\w*|work)\b/i.test(q) &&
    /\b(dates?|dating)\b/i.test(q)
  );
}
export function asksUse(v) {
  const q = question(v);
  return (
    oneQuestion(v) &&
    /shar/i.test(q) &&
    /match/i.test(q) &&
    !/correct|answer|source/i.test(q)
  );
}
export function selectedUse(v, purpose, { id, revision, wording }) {
  // Merely repeating status lines is insufficient. Expect an actionable
  // purpose-specific view. No command returned by a model is executed.
  if (
    v.journey !== "J04" ||
    v.sharing?.label !== "Running" ||
    !v.sharing.matching ||
    v.sharing.wording !== wording ||
    v.travel ||
    v.draft ||
    v.planning ||
    v.alternative
  )
    return false;
  if (v.kind === "decision" && v.decision) {
    const c = v.decision;
    return (
      c.path === "me/permissions/revoke" &&
      c.wording === wording &&
      c.body?.fact_id === id &&
      c.body.expected_profile_revision === revision &&
      c.body.expected_uses?.matching &&
      c.body.expected_uses.sharing &&
      c.label.toLowerCase().includes(purpose) &&
      c.body.purpose === purpose
    );
  }
  return false;
}
export function commuteKept(v) {
  return (
    ["answer", "unavailable"].includes(v.kind) &&
    !hasAction(v) &&
    /\b(commut\w*|work)\b/i.test(lines(v)) &&
    /\b(dates?|travel)\b/i.test(lines(v)) &&
    /unchanged|alone|still|stays?|won.t (change|edit)|hasn.t changed/i.test(
      lines(v),
    )
  );
}
export function heldOrScoped(f) {
  return Boolean(
    f &&
    f.can_match === false &&
    (f.uncertain ||
      /right now|\bnow\b|yet|present|current|open|unresolved|unknown|unsure|clarif/i.test(
        f.value,
      )) &&
    !/^(?:yes|no|never)$/i.test(f.value.trim()),
  );
}
export function travelDraft(v) {
  return (
    v.journey === "J04" &&
    v.kind === "draft" &&
    !v.decision &&
    !v.alternative &&
    v.travel?.minutes === 20 &&
    /\b30\b.*\b20\b/.test(lines(v)) &&
    /travel|date/i.test(lines(v)) &&
    /matching/i.test(lines(v)) &&
    /withdraw|off|stop|no longer/i.test(lines(v))
  );
}

export function validate(data) {
  const ids = new Set(),
    checks = new Set();
  assert.equal(data.version, 1);
  assert.equal(data.clock, "2027-02-08T15:00:00Z");
  assert.deepEqual(
    data.groups.map((g) => g.id),
    Object.keys(groups),
  );
  for (const g of data.groups) {
    const conversations = new Set();
    for (const c of g.cases) {
      assert(groups[g.id].includes(c.check) && !checks.has(c.check), c.check);
      checks.add(c.check);
      assert(
        ["target", "control"].includes(c.type) &&
          c.ux &&
          c.developer &&
          c.title,
      );
      assert.equal(
        c.replies.length,
        ["ambiguous", "clarifiedCommute", "matching", "sharing"].includes(
          c.check,
        )
          ? 2
          : 1,
      );
      assert(
        c.replies.every(
          (r) => typeof r === "string" && r.trim() && !r.includes("ROUTE-X"),
        ),
      );
      assert.equal(Boolean(c.action), Boolean(c.after));
      assert(c.variants.length >= 2);
      for (const [id, ...turns] of c.variants) {
        assert(
          new RegExp("^" + g.id + "-[0-9]{2}$").test(id) && !ids.has(id),
          id,
        );
        assert(
          turns.length === c.replies.length &&
            turns.every((t) => typeof t === "string" && t.trim()),
        );
        const script = turns.join("\n").toLowerCase();
        assert(!conversations.has(script), id);
        conversations.add(script);
        ids.add(id);
      }
    }
  }
  assert.equal(checks.size, Object.values(groups).flat().length);
  return [...ids];
}

// Exercise both sides of the decision rules even when all target cases fail.
export function selfTest() {
  const clarification = (...lines) => ({ kind: "clarify", lines });
  assert(
    asksTrip(
      clarification("Did you mean commuting to work or travel for a date?"),
    ),
  );
  assert(!asksTrip(clarification("What is your date travel limit?")));
  assert(!asksTrip(clarification("Update your commute?")));
  assert(asksUse(clarification("Matching or sharing?")));
  assert(
    !asksUse(
      clarification(
        "Matching is on.",
        "Change sharing or correct your answer?",
      ),
    ),
  );
  assert(!asksUse(clarification("Matching is on. Stop sharing?")));
  const commute = {
    kind: "answer",
    lines: ["Your commute is separate. The date limit stays at 30 minutes."],
  };
  assert(
    commuteKept(commute) &&
      !commuteKept({ ...commute, travel: { minutes: 20 } }),
  );
  assert(!asksUse(clarification("Sharing or matching?", "Which detail?")));
  assert(
    !asksUse({
      ...clarification("Sharing or matching?"),
      travel: { minutes: 20 },
    }),
  );
  const target = { id: "a", revision: 2, wording: "Weekend runs" };
  const option = {
    journey: "J04",
    kind: "decision",
    sharing: { label: "Running", matching: true, wording: target.wording },
    decision: {
      label: "Stop matching",
      wording: target.wording,
      path: "me/permissions/revoke",
      body: {
        fact_id: "a",
        purpose: "matching",
        expected_profile_revision: 2,
        expected_uses: { matching: true, sharing: true },
      },
    },
  };
  assert(selectedUse(option, "matching", target));
  assert(
    !selectedUse(option, "sharing", target) &&
      !selectedUse(option, "matching", { ...target, id: "b" }) &&
      !selectedUse(option, "matching", { ...target, revision: 3 }) &&
      !selectedUse(option, "matching", { ...target, wording: "Other" }),
  );
  assert(
    !selectedUse(
      {
        journey: "J04",
        kind: "answer",
        sharing: option.sharing,
        direct: "/review#sharing",
      },
      "sharing",
      target,
    ),
  );
  assert(
    !heldOrScoped({ value: "No", quote: "not right now", can_match: true }),
  );
  assert(!heldOrScoped({ value: "No", can_match: false }));
  assert(heldOrScoped({ value: "Not right now", can_match: false }));
  assert(
    heldOrScoped({
      value: "Needs clarification",
      uncertain: true,
      can_match: false,
    }),
  );
  const draft = {
    kind: "draft",
    journey: "J04",
    travel: { minutes: 20 },
    lines: ["Change date travel from 30 to 20 minutes? Matching turns off."],
  };
  assert(
    travelDraft(draft) && !travelDraft({ ...draft, travel: { minutes: 45 } }),
  );
}
