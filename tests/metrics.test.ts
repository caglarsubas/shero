import { expect, test } from "vitest";
import type { Metrics } from "../packages/contracts/metrics";
import { pool } from "../packages/db/core";
import { execute } from "../packages/db/commands";
import { day } from "../packages/domain/account";
import {
  reportLatency,
  scorecard,
  type Entrant,
  type Meeting,
  type Run,
} from "../packages/domain/metrics";
import {
  cutoff,
  durations,
  sample,
  start,
  verification,
} from "../scripts/metrics";
import { advance, apiFor, reset } from "./helpers";

async function dashboard() {
  return (
    await execute(apiFor("support").owner, "GET", "operations/metrics", {})
  ).data as Metrics;
}

test("M5-03 duplicate observations do not inflate the two reference cohorts or turn silence into a negative", () => {
  const { ten, forty, day_29 } = verification();
  expect(ten.reach).toEqual({ count: 2, total: 10, rate: 0.2 });
  expect(ten.pairs).toMatchObject({
    confirmed: 3,
    paired: 2,
    positive: 1,
    one_sided: 1,
    disputed: 0,
    quality: { rate: 0.5 },
    coverage: { rate: 2 / 3 },
    lower: { rate: 1 / 3 },
    upper: { rate: 2 / 3 },
  });
  expect(ten.access).toMatchObject({
    delivered: 8,
    censored: 2,
    never_offered: 2,
    waits_14d: 2,
    max_wait_hours: 35 * 24,
  });
  expect(day_29.count).toBe(0);
  expect(forty.reach).toEqual({ count: 6, total: 40, rate: 0.15 });
  expect(forty.pairs).toMatchObject({
    confirmed: 6,
    paired: 5,
    positive: 3,
    quality: { rate: 0.6 },
    coverage: { rate: 5 / 6 },
  });
  const empty = scorecard([], [], [], cutoff);
  expect(empty.pairs.quality.rate).toBeNull();
  expect(empty.pairs.coverage.rate).toBeNull();
  expect(empty.reach.rate).toBeNull();
  expect(empty.access.median_wait_hours).toBeNull();
});

test("M5-03 use each person's readiness date, not the partner's, and close feedback after day 35", () => {
  const { entrants, meetings } = sample(10, 29);
  entrants[1].first_at = new Date(start + 5 * day);
  const score = (time: Date) => scorecard(entrants, [], meetings, time);
  expect(score(new Date(+cutoff - 1))).toMatchObject({
    pending: 10,
    mature: 0,
    reach: { rate: null },
  });
  expect(score(cutoff)).toMatchObject({
    pending: 1,
    mature: 9,
    reach: { count: 0, total: 9 },
  });
  const end = new Date(+cutoff + 5 * day);
  expect(score(end).reach).toEqual({ count: 1, total: 10, rate: 0.1 });
  const side = meetings[0].left;
  if (!side) throw Error("NO_ANSWER");
  side.feedback_at = new Date(+end + 1);
  expect(score(new Date(+end + 2)).reach.count).toBe(0);
});

test("M5-03 only the first jointly confirmed date per pair, disputed and one-sided stay separate", () => {
  const { entrants, meetings } = sample(10);
  const changed: Meeting = {
    ...meetings[1],
    id: "new",
    left: meetings[0].left,
    right: meetings[0].right,
    opened_at: new Date(start + day * 2),
  };
  meetings.push(changed);
  const right = meetings[2].right;
  if (!right) throw Error("NO_ANSWER");
  right.attendance = "no";
  right.met_on = null;
  expect(scorecard(entrants, [], meetings, cutoff).pairs).toMatchObject({
    disputed: 1,
    one_sided: 1,
    confirmed: 2,
    positive: 1,
  });
});

test("MK-11 cherry-picking improves conditional quality while reach and every unserved wait stay in scope", () => {
  const { ten, selective_delivery } = verification();
  expect(selective_delivery.pairs.quality.rate).toBe(1);
  expect(selective_delivery.reach).toEqual(ten.reach);
  expect(selective_delivery.access.never_offered).toBe(8);
  expect(selective_delivery.access.median_wait_hours).toBe(35 * 24);
});

test("M5-04 nearest-rank includes failures and timeouts last and retries cannot replace them", () => {
  const rows: Run[] = [
    ...durations(),
    { id: "f", status: "failed" },
    { id: "t", status: "timed_out" },
    { id: "r", status: "retry", ms: 10 },
    { id: "w", status: "withdrawn" },
    { id: "s", status: "superseded" },
  ];
  expect(reportLatency([...rows, ...rows])).toMatchObject({
    n: 12,
    missing: 2,
    on_time: 9,
    p90_ms: null,
    successful_p90_ms: 60000,
    meets_target: false,
    failed: 1,
    timed_out: 1,
    retries: 1,
    withdrawn: 1,
    superseded: 1,
  });
  expect(reportLatency(durations())).toMatchObject({
    p90_ms: 60000,
    meets_target: true,
  });
  expect(reportLatency(durations(61))).toMatchObject({
    p90_ms: 61000,
    meets_target: false,
  });
});

test("fairness breakdowns count only adequately sized input groups, including unserved people", () => {
  const { entrants, exposures } = sample(10);
  const modes = (n: number) =>
    scorecard(
      entrants.map((e, i): Entrant => ({
        ...e,
        mode: i < n ? "text" : "voice",
        corrections: i % 2,
        retries: 1,
        appeals: i % 2,
      })),
      exposures,
      [],
      cutoff,
    ).modes;
  expect(modes(4)).toEqual([]);
  expect(modes(6)).toEqual([]);
  expect(modes(5)).toMatchObject([
    {
      mode: "text",
      entrants: 5,
      delivered: 5,
      corrections: 2,
      appeals: 2,
      retries: 5,
    },
    { mode: "voice", entrants: 5, never_offered: 2 },
  ]);
});

test("M5-03 denial, first readiness frozen across absence, reenrollment and deletion with no stale restoration", async () => {
  await reset();
  for (const actor of ["A", "organizer", "safety", "reviewer"])
    await expect(
      execute(apiFor(actor).owner, "GET", "operations/metrics", {}),
    ).rejects.toMatchObject({ status: 403 });
  const j = apiFor("J");
  expect(await dashboard()).toMatchObject({
    entrants: 1,
    pairs: null,
    reach: null,
    modes: [],
  });
  await advance(10 * 86400);
  await j.post("me/pause", {});
  await j.post("me/resume", {});
  await j.post("me/readiness", { intent_current: true, can_meet: true });
  expect((await pool.query("SELECT first_at FROM first_ready")).rows).toEqual([
    { first_at: new Date(start) },
  ]);
  await j.delete("me", { confirm: true });
  expect((await pool.query("SELECT member_id FROM first_ready")).rows).toEqual([
    { member_id: null },
  ]);
  await pool.query(
    "INSERT INTO readiness(member_id,waiting_since,reconfirmed_at) SELECT $1,instant,instant FROM local_clock",
    [j.owner],
  );
  expect((await dashboard()).entrants).toBe(1);
  expect((await dashboard()).access.erased).toBe(1);
});

test("M5-04 real projection uses the first attempt, pending deadlines, source changes and withdrawals", async () => {
  await reset();
  const owner = apiFor("A").owner;
  for (const [i, row] of durations().entries()) {
    await pool.query(
      `INSERT INTO report_runs(member_id,report_revision,attempt,origin,state,started_at,deadline,ready_at,source_changed)
    SELECT $1,$2,1,'finish','ready',instant-$3*interval '1 millisecond',instant+interval '180 seconds',instant,false FROM local_clock`,
      [owner, i + 1, row.ms],
    );
  }
  expect((await dashboard()).reports).toMatchObject({
    p90_ms: 60000,
    n: 10,
    meets_target: true,
  });
  await pool.query(
    "UPDATE report_runs SET started_at=ready_at-interval '61 seconds' WHERE report_revision=9",
  );
  expect((await dashboard()).reports).toMatchObject({
    p90_ms: 61000,
    n: 10,
    meets_target: false,
  });
  await pool.query(
    "UPDATE report_runs SET state='failed',failed_at=ready_at,ready_at=NULL WHERE report_revision=1",
  );
  await pool.query(
    "UPDATE report_runs SET state='queued',deadline=ready_at,ready_at=NULL WHERE report_revision=2",
  );
  await pool.query(
    "UPDATE report_runs SET origin='retry',attempt=2 WHERE report_revision=3",
  );
  await pool.query(
    "UPDATE report_runs SET state='superseded',superseded_at=ready_at,ready_at=NULL WHERE report_revision=4",
  );
  expect((await dashboard()).reports).toMatchObject({
    p90_ms: null,
    n: 8,
    failed: 1,
    timed_out: 1,
    retries: 1,
    superseded: 1,
  });
  await pool.query(
    "INSERT INTO consent_events(member_id,purpose,subject,allowed,decided_at) SELECT $1,'report','',false,instant FROM local_clock",
    [owner],
  );
  expect((await dashboard()).reports).toMatchObject({
    withdrawn: 1,
    superseded: 0,
  });
});

// Isolate the measurement adapter from ranking and release, using only
// synthetic relational records. The same insertion is replayed twice.
test("M5-03 real support dashboard separates incomplete from mature, strips identifiers and all private text", async () => {
  await reset();
  const { meetings } = sample(10);
  const actors = [..."ABCDEFGHIJ"].map((name) => apiFor(name).owner);
  for (let i = 0; i < 2; i++) {
    await pool.query(
      "INSERT INTO readiness(member_id,waiting_since,reconfirmed_at) SELECT id,instant,instant FROM members CROSS JOIN local_clock WHERE role='member' ON CONFLICT(member_id) DO UPDATE SET reconfirmed_at=excluded.reconfirmed_at",
    );
  }
  for (const pair of meetings) {
    const a = actors[Number(pair.a)],
      b = actors[Number(pair.b)];
    const {
      rows: [connection],
    } = await pool.query(
      `
     WITH reviews AS (
       INSERT INTO pair_reviews(a,b,rev_a,rev_b,cards_digest,policy,created_at,valid_until,state,reviewer_id)
       SELECT $1,$2,1,1,'fixture','fixture',$3::timestamptz,$3::timestamptz+interval '1 day','released',id FROM members WHERE role='reviewer' RETURNING id
     ), released AS (
       INSERT INTO proposals(review_id,batch_id,a,b,state,released_at,expires_at)
       SELECT reviews.id,batch.id,$1,$2,'connected',$3,$3::timestamptz+interval '48 hours' FROM reviews CROSS JOIN review_batches batch RETURNING id
     ) INSERT INTO connections(proposal_id,opened_at) SELECT id,$3 FROM released RETURNING id`,
      [a, b, pair.opened_at],
    );
    for (const [member, answer] of [
      [a, pair.left],
      [b, pair.right],
    ] as const) {
      if (!answer) continue;
      for (let i = 0; i < 2; i++)
        await pool.query(
          `INSERT INTO outcomes(connection_id,member_id,revision,attendance,met_on,again,impression,answered_at,feedback_at)
      VALUES($1,$2,1,'yes',$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
          [
            connection.id,
            member,
            answer.met_on,
            answer.again,
            answer.again ? "PRIVATE_SENTINEL" : null,
            answer.answered_at,
            answer.feedback_at,
          ],
        );
    }
  }
  await advance(35 * 86400 - 1);
  expect(await dashboard()).toMatchObject({
    entrants: 10,
    mature: 0,
    pending: 10,
    reach: null,
  });
  await advance(1);
  const data = await dashboard();
  expect(data).toMatchObject({
    mature: 10,
    pending: 0,
    reach: { count: 2, total: 10 },
    pairs: {
      quality: { count: 1, total: 2 },
      coverage: { count: 2, total: 3 },
      one_sided: 1,
    },
  });
  expect(await dashboard()).toEqual(data);
  expect(JSON.stringify(data)).not.toMatch(
    /PRIVATE_SENTINEL|member_id|feedback_at|impression|source_id|00000000-|profile_revision|actor/,
  );
});

test("Offer access waits until day 28 and deduplicates delivery attempts, including late exposure separately", () => {
  const { entrants, exposures } = sample(10);
  const deadline = new Date(start + 28 * day);
  exposures[0].at = deadline;
  exposures.push({ ...exposures[1] }, { ...exposures[1], id: "second" });
  expect(
    scorecard(entrants, exposures, [], new Date(+deadline - 1)).access
      .offer_access,
  ).toEqual({ count: 0, total: 0, rate: null });
  expect(scorecard(entrants, exposures, [], deadline).access).toMatchObject({
    offer_access: { count: 7, total: 10, rate: 0.7 },
    delivered: 8,
    never_offered: 2,
    repeated: 1,
    total_exposures: 9,
  });
});

test("M5-03 voluntary groups require explicit participation and current research consent, no invitation labels or small cells", async () => {
  await reset();
  await pool.query(`INSERT INTO readiness(member_id,waiting_since,reconfirmed_at)
    SELECT id,instant,instant FROM members CROSS JOIN local_clock WHERE role='member' ON CONFLICT DO NOTHING;
    INSERT INTO permissions(member_id,purpose,subject,allowed,decided_at)
    SELECT id,purpose,'',true,instant FROM members CROSS JOIN local_clock CROSS JOIN unnest(ARRAY['processing','research']) purposes(purpose)
    WHERE role='member' ON CONFLICT(member_id,purpose,subject) DO UPDATE SET allowed=true, decided_at=excluded.decided_at;
    INSERT INTO setup_state(member_id,community_skipped) SELECT id,true FROM members WHERE actor IN('F','G','H','I','J')
    ON CONFLICT(member_id) DO UPDATE SET community_skipped=true;
    INSERT INTO community_claims(member_id,community_id,joined_at)
    SELECT id,'dc-walks',instant FROM members CROSS JOIN local_clock WHERE actor IN('A','B','C','D','E') ON CONFLICT DO NOTHING;`);
  expect((await dashboard()).voluntary).toEqual([]);
  await pool.query(`INSERT INTO permissions(member_id,purpose,subject,allowed,decided_at)
    SELECT id,'community_membership','dc-walks',true,instant FROM members CROSS JOIN local_clock
    WHERE actor IN('A','B','C','D','E') ON CONFLICT(member_id,purpose,subject) DO UPDATE SET allowed=true,decided_at=excluded.decided_at`);
  const data = await dashboard();
  expect(data.voluntary).toMatchObject([
    { mode: "joined", entrants: 5 },
    { mode: "skipped", entrants: 5 },
  ]);
  expect(JSON.stringify(data)).not.toContain("dc-walks");
  await pool.query(
    "UPDATE permissions SET allowed=false WHERE member_id=$1 AND purpose='research'",
    [apiFor("B").owner],
  );
  expect((await dashboard()).voluntary).toEqual([]);
  await advance(35 * 86400);
  expect(await dashboard()).toMatchObject({
    reach: { count: 0, total: 10, rate: 0 },
    pairs: null,
    access: {
      never_offered: 10,
      offer_access: { count: 0, total: 10, rate: 0 },
    },
  });
});
