import type { SearchSettings } from "../packages/contracts/candidates";
import type { Field } from "../packages/contracts/interview";
import { day } from "../packages/domain/account";
import { beforeEach, expect, test } from "vitest";
import { clock, pool, transaction } from "../packages/db/core";
import { seedCandidates, loadCandidates } from "../packages/db/candidates";
import {
  evaluatePair,
  intervals,
  overlaps,
  type Candidate,
} from "../packages/domain/candidates";
import { advance, apiFor, reset, start } from "./helpers";

beforeEach(async () => {
  await reset();
  await transaction(async (db) => seedCandidates(db, await clock(db)));
});

test("M3-01 MK-06 the eligible graph is derived from confirmed reciprocal inputs", async () => {
  await transaction(async (db) => {
    const now = await clock(db);
    const members = await loadCandidates(db, now);
    const eligible: string[] = [];
    for (const [index, a] of members.entries()) {
      for (const b of members.slice(index + 1)) {
        const result = evaluatePair(a, b, now);
        if (result.eligible) {
          expect(result.cards?.map((card) => card.actor)).toEqual([
            b.actor,
            a.actor,
          ]);
          eligible.push(a.actor + b.actor);
        }
      }
    }
    expect(members.map((x) => x.actor).join("")).toBe("ABCDEFG");
    expect(eligible).toEqual(["AB", "AC", "AD", "BC", "EF"]);
  });
});

const now = new Date(start);
async function read(letters: string) {
  return transaction(async (db) =>
    loadCandidates(
      db,
      await clock(db),
      Array.from(letters, (a) => apiFor(a).owner),
    ),
  );
}

async function edit(
  actor: string,
  text: string,
  field: Field,
  required = false,
) {
  const api = apiFor(actor);
  const { profile_revision } = await api.get("me/profile");
  const proposal = await api.post("me/edits/preview", {
    text,
    expected_profile_revision: profile_revision,
  });
  const change = proposal.changes.find((c) => c.field === field);
  if (!change) throw new Error("EXPECTED_EDIT");
  const profile = await api.post(`me/edits/${proposal.edit_id}/confirm`, {
    expected_profile_revision: profile_revision,
    fact_ids: [change.fact_id],
  });
  return api.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: [
      {
        fact_id: change.fact_id,
        strength: required ? "requirement" : "preference",
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
}

test("an older time-scoped No is readable but its firm filter holds search until corrected", async () => {
  const api = apiFor("A");
  await edit("A", "I don't want children", "children", true);
  expect((await read("A"))[0].facts.children?.required).toBe(true);
  // Recreate the pre-fix record where a real permission was granted on
  // a bare No even though its persisted source explicitly said right now.
  const quote = "I don't want children right now";
  await pool.query(
    "UPDATE turns SET text=$2 WHERE id=(SELECT source_turn_id FROM facts WHERE member_id=$1 AND field='children')",
    [api.owner, quote],
  );
  await pool.query(
    "UPDATE facts SET end_pos=length($2) WHERE member_id=$1 AND field='children'",
    [api.owner, quote],
  );
  const p = await api.get("me/profile");
  const child = p.review.facts.find((f) => f.field === "children");
  expect(child).toMatchObject({
    quote,
    value: "Not now · Longer term open",
    can_match: false,
    use_for_matching: false,
    confirmed: false,
  });
  expect(p.review.matching.join(" ")).not.toContain("Children");
  expect((await api.get("me/home")).gate).toMatchObject({
    held_requirement: true,
    eligible: false,
  });
  expect(await read("A")).toHaveLength(0);
  await expect(
    api.post("me/profile/confirm", {
      expected_profile_revision: p.profile_revision,
      facts: [
        {
          fact_id: child?.fact_id,
          strength: "requirement",
          use_for_matching: true,
          share_allowed: false,
        },
      ],
    }),
  ).rejects.toMatchObject({ code: "UNRESOLVED" });
  await pool.query(
    "UPDATE facts SET value='Yes' WHERE member_id=$1 AND field='children'",
    [api.owner],
  );
  await expect(api.get("me/profile")).rejects.toMatchObject({
    code: "INVALID_SOURCE",
  });
  await pool.query(
    "UPDATE facts SET value='No' WHERE member_id=$1 AND field='children'",
    [api.owner],
  );
  await edit("A", "I don't want children", "children", true);
  await api.confirmReadiness();
  const [fresh] = await read("A");
  expect(fresh.facts.children).toMatchObject({ value: "No", required: true });
});

test("MK-03 MK-08 private details stay out of both cards and corrections are attributed only on use", async () => {
  const a = apiFor("A");
  const own = await a.get("me/profile");
  expect(own.review.facts.find((f) => f.field === "route")).toMatchObject({
    value: "ROUTE-X",
    private_only: true,
  });
  const [initial, b] = await read("AB");
  expect(initial.facts.running_day?.value).toBe("Saturday");
  expect(JSON.stringify(initial)).not.toMatch(/ROUTE-X|quote|report|turn_id/);
  expect(await a.countRuns()).toBe(0);
  const before = evaluatePair(initial, b, now);
  expect(before.cards?.[1]).toEqual({
    actor: "A",
    photos: ["park"],
    portrait: [
      "I’m looking for a committed relationship.",
      "I enjoy weekend runs.",
    ],
    reasons: [
      "You both want a committed relationship.",
      "You both enjoy weekend runs.",
    ],
    difference: null,
  });
  expect(before.cards?.[0].photos).toEqual(["studio"]);
  expect(JSON.stringify(before.cards)).not.toMatch(
    /ROUTE-X|Saturday|Sunday|30 minutes|central|smok|gender|time_zone|verification|source|revision/,
  );
  expect(before.used[0]).toEqual([
    {
      fact_id: own.review.facts.find((f) => f.field === "travel_limit")
        ?.fact_id,
      label: "Travel limit",
      summary: "We checked your updated travel limit of 30 minutes.",
      result:
        "At least one meeting area fits your limit using the demo travel times.",
    },
  ]);
  expect(before.used[1]).toEqual([]);

  // This is a genuine newer confirmed correction with matching permission,
  // but nobody requires marriage. A timestamp cannot make it a reason.
  await advance(2);
  await edit("B", "I want marriage.", "marriage");
  const [left, right] = await read("AB");
  expect(right.facts.marriage).toMatchObject({ value: "Yes", corrected: true });
  expect(right.revision).toBeGreaterThan(b.revision);
  const after = evaluatePair(left, right, new Date(+now + 2000));
  expect(after.used).toEqual(before.used);
  expect(after.cards).toEqual(before.cards);
  expect(evaluatePair(right, left, new Date(+now + 2000)).used).toEqual([
    [],
    before.used[0],
  ]);
});

test("M3-01 mandatory children and non-smoker requirements hold on unknown, including members of the same community", async () => {
  for (const letter of ["A", "D"]) {
    const api = apiFor(letter);
    await api.post("me/communities", { action: "join", expected_revision: 0 });
    await api.post("me/communities", {
      action: "matching",
      allowed: true,
      expected_revision: 1,
    });
  }
  await edit("A", "I want children.", "children", true);
  let [a, d] = await read("AD");
  expect([a, d].every((m) => m.community_matching)).toBe(true);
  expect(evaluatePair(a, d, now)).toMatchObject({
    eligible: false,
    code: "REQUIREMENT_HOLD",
    cards: null,
  });
  await edit("D", "I do not want children.", "children");
  [a, d] = await read("AD");
  expect(evaluatePair(d, a, now).eligible).toBe(false);
  await edit("D", "I want children.", "children");
  await edit("D", "I need a non-smoker.", "boundary", true);
  [a, d] = await read("AD");
  const result = evaluatePair(a, d, now);
  expect(result.eligible).toBe(true);
  // D's optional answer to A's requirement cannot reveal A's private check.
  expect(result.used[0].map((item) => item.label)).toEqual([
    "Travel limit",
    "Children",
  ]);
  expect(result.used[1].map((item) => item.label)).toEqual(["Boundary"]);
  expect(evaluatePair(d, a, now).used).toEqual([
    result.used[1],
    result.used[0],
  ]);
  expect(JSON.stringify(result.cards)).not.toMatch(
    /children|smok|District Walks/i,
  );
  for (const smokes of ["unknown", "yes"] as const) {
    expect(
      evaluatePair({ ...a, settings: { ...a.settings, smokes } }, d, now).code,
    ).toBe("REQUIREMENT_HOLD");
  }
  await apiFor("A").post("me/communities", {
    action: "sharing",
    allowed: true,
    expected_revision: 2,
  });
  [a, d] = await read("AD");
  expect(JSON.stringify(evaluatePair(a, d, now).cards)).not.toContain(
    "District Walks",
  );
  await apiFor("D").post("me/communities", {
    action: "sharing",
    allowed: true,
    expected_revision: 2,
  });
  [a, d] = await read("AD");
  const cards = evaluatePair(d, a, now).cards;
  expect(
    cards?.every((c) => c.portrait.includes("I’m part of District Walks.")),
  ).toBe(true);
  await apiFor("A").post("me/communities", {
    action: "leave",
    expected_revision: 3,
  });
  [a, d] = await read("AD");
  expect(a.community_matching).toBe(false);
  expect(JSON.stringify(evaluatePair(a, d, now).cards)).not.toContain(
    "District Walks",
  );
});

test("M3-01 bilateral age, partner, schedule and travel checks apply in either direction", async () => {
  const [a, b] = await read("AB");
  const adjusted = (settings: Partial<SearchSettings>): Candidate => ({
    ...b,
    settings: { ...b.settings, ...settings },
  });
  const failures: [Partial<SearchSettings>, string][] = [
    [{ min_age: a.settings.age + 1 }, "RECIPROCAL_HOLD"],
    [{ age: a.settings.max_age + 1 }, "RECIPROCAL_HOLD"],
    [{ partners: ["man"] }, "RECIPROCAL_HOLD"],
    [{ zones: ["west"] }, "TRAVEL_HOLD"],
    [{ windows: ["wed_evening"] }, "SCHEDULE_HOLD"],
    [{ windows: ["sun_morning"] }, "SCHEDULE_HOLD"],
  ];
  for (const [settings, code] of failures) {
    const other = adjusted(settings);
    for (const result of [
      evaluatePair(a, other, now),
      evaluatePair(other, a, now),
    ]) {
      expect(result).toEqual({
        eligible: false,
        code,
        cards: null,
        used: [[], []],
      });
    }
  }
  const west = adjusted({ home_zone: "west", zones: ["east"] });
  const east: Candidate = {
    ...a,
    settings: { ...a.settings, home_zone: "central", zones: ["east"] },
  };
  expect(evaluatePair(east, west, now).code).toBe("TRAVEL_HOLD");
  expect(
    evaluatePair(
      east,
      {
        ...west,
        facts: {
          ...west.facts,
          travel_limit: {
            value: "35 minutes",
            required: false,
            corrected: false,
          },
        },
      },
      now,
    ).eligible,
  ).toBe(true);
  const same = adjusted({ min_age: a.settings.age, max_age: a.settings.age });
  expect(evaluatePair(a, same, now).eligible).toBe(true);
  expect(evaluatePair(a, a, now).eligible).toBe(false);
});

test("M3-01 only current permissions and supported wording generate a reason", async () => {
  let [a, d] = await read("AD");
  expect(evaluatePair(a, d, now).cards).toBeTruthy();
  const api = apiFor("A");
  const profile = await api.get("me/profile");
  const intent = profile.review.facts.find(
    (f) => f.field === "relationship_intent",
  );
  if (!intent) throw new Error("EXPECTED_INTENT");
  await api.post("me/permissions/revoke", {
    fact_id: intent.fact_id,
    purpose: "sharing",
  });
  [a, d] = await read("AD");
  expect(evaluatePair(a, d, now)).toMatchObject({
    eligible: true,
    code: "NO_SHARED_REASON",
    cards: null,
  });
  const remaining = await read("ABCDEFG");
  const all = remaining.flatMap((x, i) =>
    remaining
      .slice(i + 1)
      .filter((y) => evaluatePair(x, y, now).eligible)
      .map((y) => x.actor + y.actor),
  );
  expect(all).toEqual(["AB", "AC", "AD", "BC", "EF"]);
  // D still permits the presentation. A revoked permission alone removes
  // this reason even though the approved wording survives for D.
  expect(d.presentation.approved).toHaveLength(1);
  expect(
    evaluatePair(remaining[0], remaining[1], now).cards?.[0].reasons,
  ).toEqual(["You both enjoy weekend runs."]);
  const dIntent = (await apiFor("D").get("me/profile")).review.facts.find(
    (f) => f.field === "relationship_intent",
  );
  if (!dIntent) throw new Error("EXPECTED_INTENT");
  await apiFor("D").post("me/permissions/revoke", {
    fact_id: dIntent.fact_id,
    purpose: "matching",
  });
  expect((await read("AD")).map((m) => m.actor)).toEqual(["A"]);
  expect((await apiFor("D").get("me/profile")).review.portrait).toContain(
    "I’m looking for a committed relationship.",
  );
});

test("M3-01 altered evidence, stale grants, private facts and conflicting answers fail closed", async () => {
  await pool.query(
    "UPDATE facts SET approved_wording='Saturday, ROUTE-X' WHERE member_id=$1 AND field='running_day'",
    [apiFor("A").owner],
  );
  await pool.query(
    "UPDATE facts SET value='Sunday' WHERE member_id=$1 AND field='running_day'",
    [apiFor("B").owner],
  );
  await pool.query(
    "UPDATE facts SET value='120 minutes' WHERE member_id=$1 AND field='travel_limit'",
    [apiFor("C").owner],
  );
  await pool.query(
    "UPDATE permissions SET allowed=false WHERE member_id=$1 AND purpose='photo_sharing'",
    [apiFor("D").owner],
  );
  await pool.query(
    "UPDATE permissions SET allowed=false WHERE member_id=$1 AND purpose='verification'",
    [apiFor("E").owner],
  );
  await pool.query(
    "UPDATE permissions SET allowed=false WHERE member_id=$1 AND purpose='candidate_matching'",
    [apiFor("F").owner],
  );
  await pool.query("UPDATE turns SET expires_at=$1 WHERE member_id=$2", [
    now,
    apiFor("G").owner,
  ]);
  const members = await read("ABCDEFGJ");
  expect(members.map((m) => m.actor)).toEqual(["A", "B"]);
  expect(members[0].facts.running_day?.value).toBe("Saturday");
  expect(members[1].facts.running_day).toBeUndefined();
  expect(
    evaluatePair(members[0], members[1], now).cards?.every(
      (c) => c.portrait.length === 1 && c.reasons.length === 1,
    ),
  ).toBe(true);
});

test("DC weekly windows use half-open intersections and the local offset for each date", async () => {
  const [a] = await read("A");
  const friday: SearchSettings = { ...a.settings, windows: ["fri_evening"] };
  const late: SearchSettings = { ...a.settings, windows: ["fri_late"] };
  const beforeSpring = new Date("2027-03-12T23:30:00Z");
  const hours = intervals(friday, "Weeknights", beforeSpring);
  expect(hours).toEqual([
    { start: +beforeSpring, end: Date.parse("2027-03-13T01:00Z") },
    {
      start: Date.parse("2027-03-19T22:00Z"),
      end: Date.parse("2027-03-20T00:00Z"),
    },
    { start: Date.parse("2027-03-26T22:00Z"), end: +beforeSpring + 14 * day },
  ]);
  expect(overlaps(hours, intervals(late, "Fridays", beforeSpring))).toBe(false);
  expect(overlaps(hours, intervals(friday, "Weekends", beforeSpring))).toBe(
    false,
  );
  expect(intervals(friday, "Within the next two weeks", beforeSpring)).toEqual(
    hours,
  );
  expect(
    intervals(friday, "Weeknights", new Date("2027-11-01T12:00Z")).map((x) =>
      new Date(x.start).getUTCHours(),
    ),
  ).toEqual([22, 23]);
  expect(overlaps([{ start: 0, end: 10 }], [{ start: 10, end: 20 }])).toBe(
    false,
  );
  expect(overlaps([{ start: 0, end: 10 }], [{ start: 9, end: 20 }])).toBe(true);
});

test("M3-01 the seven-day boundary, pauses, future confirmations and suspensions remove candidates", async () => {
  const [a, b] = await read("AB");
  await pool.query("UPDATE members SET suspended=true WHERE actor='C'");
  await pool.query(
    "UPDATE readiness SET reconfirmed_at=$1 WHERE member_id=$2",
    [new Date(+now + 8 * day), apiFor("D").owner],
  );
  await apiFor("E").post("me/pause", {});
  await advance(7 * 86400 - 1);
  expect((await read("ABCDE")).map((m) => m.actor)).toEqual(["A", "B"]);
  await advance(1);
  expect(await read("ABCDE")).toHaveLength(0);
  expect(evaluatePair(a, b, new Date(+now + 7 * day)).code).toBe("NOT_READY");
});

test("Private matching settings are revisioned, owner-scoped, removable and safe to replay", async () => {
  const a = apiFor("A"),
    b = apiFor("B");
  const own = await a.get("me/candidates");
  const other = await b.get("me/candidates");
  if (!own.settings) throw new Error("EXPECTED_SETTINGS");
  for (const patch of [
    { age: 17 },
    { age: 18.2 },
    { max_age: 22, min_age: 23 },
    { partners: [] },
    { gender: "other identity" },
    { time_zone: "UTC" },
    { home_zone: "outside" },
    { zones: ["west", "west"] },
    { windows: [] },
    { address: "ROUTE-X" },
    { identity_filter: "unsupported" },
    { ethnicity: "unsupported" },
    { member_id: b.owner },
  ]) {
    await expect(
      a.post("me/candidates", {
        expected_profile_revision: own.profile_revision,
        settings: { ...own.settings, ...patch },
      }),
    ).rejects.toMatchObject({ code: "INVALID_FIELDS" });
  }
  expect(await a.get("me/candidates")).toEqual(own);
  expect(
    await a.post("me/candidates", {
      expected_profile_revision: own.profile_revision,
      settings: {
        ...own.settings,
        partners: own.settings.partners.toReversed(),
        windows: own.settings.windows.toReversed(),
      },
    }),
  ).toEqual(own);
  const body = {
    expected_profile_revision: own.profile_revision,
    settings: {
      ...own.settings,
      age: 40,
      windows: ["fri_late"],
      partners: ["agender", "woman"],
    },
  };
  const key = crypto.randomUUID();
  const updated = await a.post("me/candidates", body, key);
  expect(updated).toEqual({
    profile_revision: own.profile_revision + 1,
    settings: body.settings,
  });
  expect(await a.post("me/candidates", body, key)).toEqual(updated);
  expect(await b.get("me/candidates")).toEqual(other);
  await expect(a.post("me/candidates", body)).rejects.toMatchObject({
    code: "STALE",
  });
  const [left, right] = await read("AB");
  expect(evaluatePair(left, right, now)).toMatchObject({ eligible: false });
  const removed = await a.post("me/candidates", {
    expected_profile_revision: updated.profile_revision,
    settings: null,
  });
  expect(removed.settings).toBeNull();
  expect(await a.post("me/candidates", body, key)).toEqual(removed);
  expect(await read("A")).toHaveLength(0);
  await a.post("me/candidates", {
    expected_profile_revision: removed.profile_revision,
    settings: own.settings,
  });
  expect(await read("A")).toHaveLength(0);
  await a.confirmReadiness();
  expect(await read("A")).toHaveLength(1);
  await a.post("me/consents", { processing: false });
  await a.post("me/consents", { processing: true });
  expect((await a.get("me/candidates")).settings).toBeNull();
  expect(await read("A")).toHaveLength(0);
  await expect(apiFor("organizer").get("me/candidates")).rejects.toMatchObject({
    code: "ACCESS_DENIED",
  });
  await expect(apiFor("H").get("me/candidates")).rejects.toMatchObject({
    code: "SETUP_REQUIRED",
  });
  await expect(
    transaction(async (db) => seedCandidates(db, now)),
  ).rejects.toThrow("FRESH_POOL_REQUIRED");
});

test("Independent photo grants, activity captions and differences are reprojected in each direction", async () => {
  const b = apiFor("B");
  const original = await b.get("me/photos");
  const appended = await b.post("me/photos", {
    action: "add",
    fixture: "coast",
    acknowledge_reset: true,
    expected_revision: original.revision,
  });
  expect(await read("B")).toHaveLength(0);
  const verified = await b.post("me/verification", {
    action: "start",
    consent: true,
    expected_revision: appended.revision,
  });
  await b.confirmReadiness();
  let [left, right] = await read("AB");
  expect(evaluatePair(left, right, now).cards?.[0].photos).toEqual(["studio"]);
  await b.post("me/photos", {
    action: "share",
    photo_id: appended.photos[1].id,
    allowed: true,
    expected_revision: verified.revision,
  });
  const profile = await edit("B", "I run on Mondays.", "running_day");
  const running = profile.review.facts.find((f) => f.field === "running_day");
  if (!running) throw new Error("EXPECTED_RUNNING");
  [left, right] = await read("AB");
  expect(evaluatePair(left, right, now).cards?.[0].difference).toBeNull();
  const permit = async (use_for_matching: boolean, revision: number) =>
    b.post("me/profile/confirm", {
      expected_profile_revision: revision,
      facts: [
        {
          fact_id: running.fact_id,
          use_for_matching,
          share_allowed: true,
          approved_wording: "I enjoy weekday runs",
          strength: "preference",
        },
      ],
    });
  const shared = await permit(false, profile.profile_revision);
  [left, right] = await read("AB");
  const disclosure = evaluatePair(left, right, now).cards;
  expect(disclosure?.[0].portrait).toContain("I enjoy weekday runs");
  expect(disclosure?.[0].difference).toBeNull();
  expect(right.facts.running_day).toBeUndefined();
  expect(disclosure?.[1].portrait).toContain("I enjoy weekend runs.");
  await permit(true, shared.profile_revision);
  [left, right] = await read("AB");
  const cards = evaluatePair(left, right, now).cards;
  expect(cards?.[0].photos).toEqual(["studio", "coast"]);
  expect(cards?.[1].photos).toEqual(["park"]);
  expect(cards?.[0].difference).toContain("different points");
  expect(JSON.stringify(cards)).not.toMatch(
    /Monday|Saturday|ROUTE-X|30 minutes/,
  );
  await b.post("me/permissions/revoke", {
    fact_id: running.fact_id,
    purpose: "sharing",
  });
  [left, right] = await read("AB");
  expect(evaluatePair(left, right, now).cards?.[1].difference).toBeNull();
});
