import { beforeEach, expect, test } from "vitest";
import type { Fact, Field, Profile } from "../packages/contracts/interview";
import { context, pool, transaction } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { dispatchProposal } from "../packages/db/proposals";
import { requestReport } from "../packages/db/report";
import { tick } from "../apps/worker/jobs";
import { reviewedOffer } from "./connect";
import { advance, apiFor, member, reset } from "./helpers";

const a = apiFor("A");
const confirm = "me/profile/confirm";
const sharing = "me/profile/sharing";
const revoke = "me/permissions/revoke";
const portrait = "me/profile/portrait";
const line = "I enjoy weekend runs";
const midnight = 14 * 3600;
const stale = { code: "STALE", status: 409 };
beforeEach(async () => reset());

function detail(profile: Profile, field: Field = "running_day") {
  const f = profile.review.facts.find((f) => f.field === field);
  if (!f) throw Error(`Missing ${field}`);
  return f;
}
function saved(f: Fact) {
  return { matching: f.use_for_matching, sharing: f.share_allowed };
}
function change(
  profile: Profile,
  matching: boolean,
  shared: boolean,
  dates: object = {},
) {
  const f = detail(profile);
  return {
    expected_profile_revision: profile.profile_revision,
    facts: [
      {
        fact_id: f.fact_id,
        strength: f.strength,
        expected_uses: saved(f),
        use_for_matching: matching,
        share_allowed: shared,
        approved_wording: shared ? line : null,
        ...dates,
      },
    ],
  };
}
function choice(profile: Profile) {
  const f = detail(profile);
  return {
    fact_id: f.fact_id,
    expected_profile_revision: profile.profile_revision,
    expected_uses: saved(f),
  };
}
async function running() {
  await member("A", true);
  const interview = await a.post("interviews", {});
  const turn = await a.post(`interviews/${interview.id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    text: "I run on Saturdays.",
  });
  const profile = await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: true,
  });
  expect(profile.report?.state).toBe("queued");
  return profile;
}
async function check(profile: Profile, matching: boolean, shared: boolean) {
  expect(saved(detail(profile))).toEqual({ matching, sharing: shared });
  expect((await a.get(portrait)).wording).toEqual(shared ? [line] : []);
  const audience = await a.get("me/profile/audience");
  expect(audience.wording.map((f) => f.text)).toEqual(shared ? [line] : []);
  expect(audience.matching.map((f) => f.value)).toEqual(
    matching ? ["Saturday"] : [],
  );
}
async function grants(f: Fact) {
  return (
    await pool.query(
      "SELECT purpose,decided_at,valid_until FROM consent_events WHERE member_id=$1 AND subject=$2 ORDER BY decided_at,purpose",
      [a.owner, f.fact_id],
    )
  ).rows;
}

test("S04 a portrait-first choice does not renew when matching is enabled independently", async () => {
  const start = await running();
  await check(start, false, false);
  expect(await grants(detail(start))).toEqual([]);
  const only = await a.post(
    confirm,
    change(start, false, true, { sharing_end: "2027-03-14" }),
  );
  await check(only, false, true);
  expect(detail(only).sharing_until).toBe("2027-03-15T04:00:00.000Z");
  const events = await grants(detail(only));
  await advance(5);
  const both = await a.post(
    confirm,
    change(only, true, true, {
      matching_end: "2027-02-12",
      sharing_end: "2027-03-14",
    }),
  );
  await check(both, true, true);
  expect(detail(both)).toMatchObject({
    confirmed_at: detail(only).confirmed_at,
    matching_until: "2027-02-13T05:00:00.000Z",
    sharing_until: detail(only).sharing_until,
  });
  expect(
    (await grants(detail(both))).slice(events.length).map((row) => row.purpose),
  ).toEqual(["matching"]);
  const match = await a.post(revoke, { ...choice(both), purpose: "sharing" });
  await check(match, true, false);
  const privateFact = await a.post(revoke, {
    ...choice(match),
    purpose: "matching",
  });
  await check(privateFact, false, false);
  await expect(
    a.post(revoke, { ...choice(both), purpose: "matching" }),
  ).rejects.toMatchObject(stale);
});

test("S04 a portrait grant cannot use a private travel limit, a route, a raw quote, or another member's answer", async () => {
  await seedPool();
  const profile = await a.get("me/profile");
  const foreign = detail(await apiFor("B").get("me/profile"));
  for (const f of [
    detail(profile, "travel_limit"),
    detail(profile, "route"),
    detail(profile),
    foreign,
  ]) {
    const word = f === foreign ? line : f.quote;
    const input = {
      fact_id: f.fact_id,
      expected_uses: saved(f),
      strength: f.strength,
      use_for_matching: f.use_for_matching,
      share_allowed: true,
      approved_wording: word,
    };
    await expect(
      a.post(confirm, {
        expected_profile_revision: profile.profile_revision,
        facts: [input],
      }),
    ).rejects.toMatchObject({
      code: f === foreign ? "NOT_FOUND" : "UNAPPROVED_WORDING",
    });
  }
  expect(await a.get("me/profile")).toEqual(profile);
});

test("S04 matching-first exact approval records just the permitted wording and its own end date", async () => {
  const match = await a.post(
    confirm,
    change(await running(), true, false, { matching_end: "2027-02-14" }),
  );
  await check(match, true, false);
  const input = {
    ...choice(match),
    approved_wording: line,
    sharing_end: "2027-02-08",
  };
  for (const extra of [
    { approved_wording: "I run on Saturdays." },
    { approved_wording: `${line}.` },
    { matching_end: null },
    { reason: true },
    { use_for_matching: true },
    { actor: "B" },
  ]) {
    await expect(a.post(sharing, { ...input, ...extra })).rejects.toMatchObject(
      { status: 422 },
    );
  }
  const events = await grants(detail(match));
  await advance(5);
  const [one, two] = await Promise.all([
    a.post(sharing, input, "tap"),
    a.post(sharing, input, "tap"),
  ]);
  expect(one).toEqual(two);
  await check(one, true, true);
  expect(detail(one)).toMatchObject({
    confirmed_at: detail(match).confirmed_at,
    matching_until: detail(match).matching_until,
    sharing_until: "2027-02-09T05:00:00.000Z",
  });
  expect(
    (await grants(detail(one))).slice(events.length).map((row) => row.purpose),
  ).toEqual(["sharing"]);
  const only = await a.post(revoke, { ...choice(one), purpose: "matching" });
  await check(only, false, true);
  const off = await a.post(revoke, { ...choice(only), purpose: "sharing" });
  await check(off, false, false);
  expect(await a.post(sharing, input, "tap")).toEqual(off);
  await expect(a.post(sharing, input)).rejects.toMatchObject(stale);
});

test.each(["matching", "sharing"])(
  "S04 a %s expiry invalidates both an explicit date edit and a stale withdrawal with no revision bump",
  async (purpose) => {
    const both = await a.post(
      confirm,
      change(await running(), true, true, { [`${purpose}_end`]: "2027-02-08" }),
    );
    const edited = change(both, true, true, { [`${purpose}_end`]: null });
    const previous = await grants(detail(both));
    await advance(midnight);
    const fresh = await a.get("me/profile");
    expect(fresh.profile_revision).toBe(both.profile_revision);
    await check(fresh, purpose !== "matching", purpose !== "sharing");
    await expect(a.post(confirm, edited)).rejects.toMatchObject(stale);
    await expect(
      a.post(revoke, { ...choice(both), purpose }),
    ).rejects.toMatchObject(stale);
    expect(await grants(detail(both))).toEqual(previous);
    if (purpose === "sharing") {
      const decision = { ...choice(fresh), approved_wording: line };
      await expect(a.post(sharing, decision)).rejects.toMatchObject(stale);
      await check(
        await a.post(sharing, { ...decision, sharing_end: null }),
        true,
        true,
      );
    }
  },
);

test("S04 a matching limit expiring mid-preview cannot silently change an exact approval to a portrait-only grant", async () => {
  const before = await a.post(
    confirm,
    change(await running(), true, false, { matching_end: "2027-02-08" }),
  );
  await advance(midnight);
  await expect(
    a.post(sharing, { ...choice(before), approved_wording: line }),
  ).rejects.toMatchObject(stale);
  const after = await a.get("me/profile");
  await check(after, false, false);
  expect(after.profile_revision).toBe(before.profile_revision);
});

test("S04 one member's portrait line is insufficient for a joint reason", async () => {
  await seedPool();
  const cards = async () => {
    const ab = (await apiFor("reviewer").get("reviews")).pool?.options.find(
      (o) => o.members.join("") === "AB",
    );
    if (!ab?.cards[1]) throw Error("No pair");
    return ab.cards[1];
  };
  const together = "You both enjoy weekend runs.";
  expect((await cards()).reasons).toContain(together);
  const off = await a.post(
    confirm,
    change(await a.get("me/profile"), false, false),
  );
  expect(JSON.stringify(await cards())).not.toContain("runs");
  const only = await a.post(confirm, change(off, false, true));
  expect((await cards()).portrait).toContain(line);
  expect((await cards()).reasons).not.toContain(together);
  await a.post(confirm, change(only, true, true));
  expect((await cards()).reasons).toContain(together);
  const b = apiFor("B");
  await b.post(revoke, {
    ...choice(await b.get("me/profile")),
    purpose: "matching",
  });
  expect((await cards()).reasons).not.toContain(together);
  expect((await cards()).portrait).toContain(line);
});

async function correctTravel(who: typeof a, minutes: number) {
  const profile = await who.get("me/profile");
  const expected_profile_revision = profile.profile_revision;
  const edit = await who.post("me/edits/preview", {
    expected_profile_revision,
    text: `I can travel ${minutes} minutes.`,
  });
  const id = detail(profile, "travel_limit").fact_id;
  expect(edit.changes).toMatchObject([
    { fact_id: id, after: `${minutes} minutes` },
  ]);
  const corrected = await who.post(`me/edits/${edit.edit_id}/confirm`, {
    expected_profile_revision,
    fact_ids: [id],
  });
  const limit = detail(corrected, "travel_limit");
  expect(saved(limit)).toEqual({ matching: false, sharing: false });
  expect(limit.suggested_wording).toBeNull();
  expect(
    (await who.get("me/profile/audience")).matching.map((item) => item.id),
  ).not.toContain(id);
  expect((await who.get("me/home")).gate?.eligible).toBe(false);
  await advance(1);
  const renewed = await who.post("me/profile/matching", {
    expected_profile_revision: corrected.profile_revision,
    changes: [{ fact_id: id, expected_uses: saved(limit), allowed: true }],
  });
  await who.confirmReadiness();
  return detail(renewed, "travel_limit");
}

test("S04 an introduction checks the corrected travel limit privately and a stale tab cannot restore a withdrawn sentence", async () => {
  await seedPool();
  const before = await a.get("me/profile");
  expect(detail(before, "travel_limit").value).toBe("30 minutes");
  const photos = await a.get("me/photos");
  const extra = await a.post("me/photos", {
    action: "add",
    fixture: "studio",
    acknowledge_reset: true,
    expected_revision: photos.revision,
  });
  await a.post("me/verification", {
    action: "start",
    consent: true,
    expected_revision: extra.revision,
  });
  // The peer has a different limit so neither of A's values can be mistaken
  // for their own private check when scanning the entire response.
  await correctTravel(apiFor("D"), 45);
  const travel = await correctTravel(a, 20);
  const matching = await a.post(revoke, {
    ...choice(await a.get("me/profile")),
    purpose: "sharing",
  });
  const approval = { ...choice(matching), approved_wording: line };
  const active = await a.post(sharing, approval, "exact");
  await a.post("me/consents", { report: true });
  await transaction(async (db) => requestReport(await context(db, a.owner)));
  await tick();
  const reflection = (await a.get("me/report"))?.content;
  if (!reflection) throw Error("Missing private report");
  const { proposal, d } = await reviewedOffer();
  const path = `proposals/${proposal.id}` as const;
  expect(
    proposal.matching_checks?.find((f) => f.fact_id === travel.fact_id),
  ).toMatchObject({
    value: "20 minutes",
    revision: travel.revision,
    source_saved_at: travel.source_saved_at,
  });
  expect(proposal.used_changes).toEqual([
    "We checked your updated travel limit of 20 minutes.",
  ]);
  const received = await d.get(path);
  expect(received.card).toEqual(proposal.own_card);
  expect(received.card?.photos).toEqual(["park"]);
  expect(received.card?.portrait).toContain(line);
  expect(received.card?.reasons).toEqual([
    "You both want a committed relationship.",
  ]);
  const response = JSON.stringify(received);
  for (const secret of [
    travel.fact_id,
    travel.source_turn_id,
    detail(active).quote,
    reflection.observation,
    reflection.question,
    "ROUTE-X",
    "Saturday",
    "20 minutes",
    "30 minutes",
    "studio",
  ])
    expect(response).not.toContain(secret);
  await d.post(`${path}/decisions`, { decision: "accept" });
  const stopped = await a.post(revoke, {
    ...choice(active),
    purpose: "sharing",
  });
  expect((await a.get(portrait)).wording).not.toContain(line);
  expect(detail(stopped).use_for_matching).toBe(true);
  await expect(a.post(sharing, approval)).rejects.toMatchObject(stale);
  expect(await a.post(sharing, approval, "exact")).toEqual(stopped);
  while (await dispatchProposal()) {}
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
  for (const who of [a, d])
    expect(await who.get(path)).toMatchObject({
      state: "closed",
      card: null,
      own_card: null,
    });
});

test("S04 crossing a matching deadline while the approval write is blocked rolls back both the wording and the grant", async () => {
  const match = await a.post(
    confirm,
    change(await running(), true, false, { matching_end: "2027-02-08" }),
  );
  const f = detail(match);
  const events = await grants(f);
  const barrier = await pool.connect();
  try {
    await barrier.query("BEGIN");
    await barrier.query("SELECT FROM facts WHERE id=$1 FOR UPDATE", [
      f.fact_id,
    ]);
    const writing = expect(
      a.post(sharing, { ...choice(match), approved_wording: line }),
    ).rejects.toMatchObject(stale);
    let blocked = false;
    for (let attempt = 0; attempt < 150; attempt++) {
      const wait = await pool.query(
        "SELECT FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE 'UPDATE facts SET approved_wording%'",
      );
      if (wait.rowCount) {
        blocked = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await advance(midnight);
    await barrier.query("COMMIT");
    await writing;
    expect(blocked).toBe(true);
  } finally {
    await barrier.query("ROLLBACK");
    barrier.release();
  }
  expect(await grants(f)).toEqual(events);
  await check(await a.get("me/profile"), false, false);
});
