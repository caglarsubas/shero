import { beforeEach, expect, test } from "vitest";
import { setTimeout as wait } from "node:timers/promises";
import { advance, apiFor, reset } from "./helpers";
import { dispatchProposal, sweepProposals } from "../packages/db/proposals";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import type { ReviewOption } from "../packages/contracts/proposals";
import { tick, sweep } from "../apps/worker/jobs";

const reviewer = apiFor("reviewer"),
  a = apiFor("A"),
  d = apiFor("D");
beforeEach(async () => {
  await reset();
  await seedPool();
});
function checked<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("MISSING_FIXTURE");
  return value;
}
async function snapshot() {
  return checked((await reviewer.get("reviews")).pool);
}
async function stats() {
  return (
    await pool.query(`SELECT
  (SELECT count(*)::int FROM proposals) offers,
  (SELECT count(*)::int FROM member_slots) slots,
  (SELECT count(*)::int FROM proposal_cards) cards,
  (SELECT count(*)::int FROM decisions) decisions,
  (SELECT count(*)::int FROM connections) connections,
  (SELECT count(*)::int FROM proposal_deliveries) deliveries,
  (SELECT count(*)::int FROM outbox WHERE event_type='proposal.released') jobs,
  (SELECT released FROM review_batches WHERE current_batch) released`)
  ).rows[0];
}
async function option(key: string) {
  const result = (await snapshot()).options.find(
    (x) => x.members.join("") === key,
  );
  if (!result) throw Error(`MISSING_PAIR_${key}`);
  return result;
}
async function ask(key: string) {
  const { members, expected_revisions } = await option(key);
  await reviewer.post("reviews", { members, expected_revisions });
  return option(key);
}
async function ready(key: string) {
  const draft = await ask(key);
  for (const actor of draft.members) {
    const api = apiFor(actor);
    const pending = (await api.get("me/introductions")).requests.filter(
      (r) => !r.confirmed,
    );
    expect(pending).toHaveLength(1);
    await api.post(`reviews/${pending[0].id}/intent`, { current: true });
  }
  return option(key);
}
function approve(x: ReviewOption, key?: string) {
  return reviewer.post(
    `reviews/${checked(x.review).id}/approve`,
    {
      expected_revisions: x.expected_revisions,
      review_version: checked(x.review).review_version,
    },
    key,
  );
}
async function release() {
  await approve(await ready("AD"));
  const proposal = checked((await a.get("me/introductions")).proposal);
  return {
    path: `proposals/${proposal.id}` as const,
    decide: `proposals/${proposal.id}/decisions` as const,
    proposal,
  };
}
async function revoke(
  actor: string,
  purpose: "sharing" | "matching" = "sharing",
) {
  const api = apiFor(actor);
  const { review } = await api.get("me/profile");
  const fact_id = review.facts.find(
    (f) => f.field === "relationship_intent",
  )?.fact_id;
  await api.post("me/permissions/revoke", { fact_id, purpose });
}
const yes = { decision: "accept" };

// A real PostgreSQL barrier. The two commands run on separate pooled
// connections and must both be lock-waiting before the barrier is removed.
async function race<T>(
  sql: string,
  work: () => Promise<T>[],
  beforeUnlock?: () => Promise<void>,
) {
  const barrier = await pool.connect();
  try {
    await barrier.query("BEGIN");
    await barrier.query(sql);
    const outcomes = Promise.allSettled(work());
    let count = 0;
    for (let i = 0; i < 250 && count < 2; i++) {
      await wait(10);
      count = (
        await pool.query(
          `SELECT count(*)::int n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid))>0`,
        )
      ).rows[0].n;
    }
    await beforeUnlock?.();
    await barrier.query("COMMIT");
    const result = await outcomes;
    expect(count).toBeGreaterThanOrEqual(2);
    return result;
  } finally {
    await barrier.query("ROLLBACK");
    barrier.release();
  }
}

test("MK-06 exact full, explainable and vetted coverage are independent", async () => {
  const first = await snapshot();
  expect(first.eligible).toMatchObject({
    degrees: [0, 1, 1, 1, 2, 2, 3],
    median: 1,
    coverage: 6 / 7,
    zero_share: 1 / 7,
    edges: 5,
  });
  expect(first.explainable).toEqual(first.eligible);
  expect(first.vetted.max_pairs).toBe(0);
  expect(
    first.options
      .filter((o) => o.suggested)
      .map((o) => o.members.join(""))
      .sort(),
  ).toEqual(["AD", "BC", "EF"]);
  expect(JSON.stringify(first)).not.toMatch(
    /ROUTE-X|Saturday|30 minutes|female|gender|confirmed_at|private report/i,
  );
  await apiFor("B").post("blocks", { actor: "C", blocked: true });
  expect((await snapshot()).eligible.coverage).toBe(4 / 7);
  await apiFor("B").post("blocks", { actor: "C", blocked: false });
  await revoke("D");
  const hidden = await snapshot();
  expect(hidden.eligible).toEqual(first.eligible);
  expect(hidden.explainable.coverage).toBe(4 / 7);
  await revoke("C", "matching");
  expect((await snapshot()).eligible.ready).toBe(6);
  await advance(7 * 86400);
  expect((await snapshot()).eligible.coverage).toBeNull();
});

test("M3-01 M3-05 requests are opaque, owner-only, require both intents and cannot bypass a hold", async () => {
  const draft = await ask("AD");
  const aReq = (await a.get("me/introductions")).requests[0];
  const dReq = (await d.get("me/introductions")).requests[0];
  expect(Object.keys(aReq).sort()).toEqual(["confirmed", "expires_at", "id"]);
  expect(aReq.id).not.toBe(dReq.id);
  await expect(
    a.post(`reviews/${dReq.id}/intent`, { current: true }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(approve(draft)).rejects.toMatchObject({
    code: "INTENT_REQUIRED",
  });
  const payload = {
    expected_revisions: draft.expected_revisions,
    review_version: checked(draft.review).review_version,
  };
  const path = `reviews/${checked(draft.review).id}/approve` as const;
  for (const user of ["A", "organizer", "support", "safety"])
    await expect(apiFor(user).post(path, payload)).rejects.toMatchObject({
      status: 403,
    });
  await expect(
    reviewer.post(path, { ...payload, override: true }),
  ).rejects.toMatchObject({ status: 422 });
  await reviewer.post(`reviews/${checked(draft.review).id}/hold`, {
    ...payload,
    reason: "clarify",
  });
  expect((await a.get("me/introductions")).requests).toEqual([]);
  await expect(approve(draft)).rejects.toMatchObject({ status: 409 });
  await expect(ask("AD")).rejects.toMatchObject({ code: "STALE_REVIEW" });
  const held = checked((await option("AD")).review);
  await reviewer.post(`reviews/${held.id}/resolve`, {
    ...payload,
    review_version: held.review_version,
  });
  const [newRequest] = (await d.get("me/introductions")).requests;
  await d.post(`reviews/${newRequest.id}/intent`, { current: false });
  const paused = (await option("AD")).review;
  expect(paused?.state).toBe("held");
  expect(paused).not.toHaveProperty("hold_reason");
  expect(await stats()).toMatchObject({ offers: 0, jobs: 0, slots: 0 });
});

test("M3-02 MK-07 race for A then retry the winning approval and duplicate delivery", async () => {
  const drafts = [await ready("AD"), await ready("AB")];
  const outcomes = await race(
    "SELECT id FROM members WHERE actor='A' FOR UPDATE",
    () => drafts.map((draft, i) => approve(draft, `release-${i}`)),
  );
  expect(outcomes.map((o) => o.status).sort()).toEqual([
    "fulfilled",
    "rejected",
  ]);
  const i = outcomes.findIndex((o) => o.status === "fulfilled");
  const other = outcomes[1 - i];
  expect(other).toMatchObject({ reason: { status: 409 } });
  await approve(drafts[i], `release-${i}`);
  expect(await stats()).toMatchObject({
    offers: 1,
    slots: 2,
    cards: 2,
    jobs: 2,
    released: 1,
  });
  await Promise.all([tick(), tick(), tick()]);
  while (await dispatchProposal()) {}
  expect(await stats()).toMatchObject({ deliveries: 2 });
  const waiting = await apiFor(i === 0 ? "B" : "D").get("me/introductions");
  expect(waiting).toEqual({ proposal: null, requests: [] });
  expect(
    (
      await pool.query(
        "select count(distinct c.member_id)::int n from proposal_deliveries d join proposal_cards c on c.id=d.card_id",
      )
    ).rows[0].n,
  ).toBe(2);
});

test.each([5, 1])(
  "MK-07 FG-18 disjoint approvals race over the last staffed place at cap %i which cannot be refunded",
  async (cap) => {
    const drafts = [await ready("AD"), await ready("EF")];
    if (cap === 5) await pool.query("UPDATE review_batches SET released=4");
    else {
      const support = apiFor("support");
      const { settings, revision } = await support.get("operations/admin");
      await support.post("operations/admin", {
        ...settings,
        action: "settings",
        expected_revision: revision,
        batch_limit: cap,
      });
    }
    expect((await snapshot()).capacity).toBe(cap);
    const outcomes = await race(
      "SELECT id FROM review_batches FOR UPDATE",
      () => drafts.map((x) => approve(x)),
    );
    expect(outcomes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.find((x) => x.status === "rejected")).toMatchObject({
      reason: { code: "BATCH_FULL" },
    });
    const winner = await apiFor(
      drafts[outcomes.findIndex((x) => x.status === "fulfilled")].members[0],
    );
    await winner.post("me/pause", {});
    expect(await stats()).toMatchObject({
      offers: 1,
      slots: 0,
      released: cap,
      jobs: 2,
    });
    expect((await snapshot()).options.some((x) => x.suggested)).toBe(false);
  },
);

test("M3-03 approval must reject stale revisions, expired requests and an operating stop", async () => {
  const x = await ready("AD");
  await revoke("D");
  await expect(approve(x)).rejects.toMatchObject({ code: "STALE_REVIEW" });
  const y = await ready("BC");
  await pool.query("update review_batches set enabled=false");
  await expect(approve(y)).rejects.toMatchObject({ status: 409 });
  await pool.query("update review_batches set enabled=true");
  await advance(86400);
  await expect(approve(y)).rejects.toMatchObject({ status: 409 });
  expect(await stats()).toMatchObject({ jobs: 0, offers: 0 });
});

test.each([
  "sharing",
  "matching",
  "processing",
  "block",
  "delete",
  "settings",
] as const)(
  "M3-03 %s after one yes closes both cards and suppresses queued work",
  async (change) => {
    const { path, decide } = await release();
    await a.post(decide, yes, "accept-once");
    if (change === "block")
      await d.post("blocks", { actor: "A", blocked: true });
    else if (change === "delete") await d.delete("me", { confirm: true });
    else if (change === "processing")
      await d.post("me/consents", { processing: false });
    else if (change === "settings") {
      const current = await d.get("me/candidates");
      await d.post("me/candidates", {
        settings: { ...current.settings, windows: ["tue_evening"] },
        expected_profile_revision: current.profile_revision,
      });
    } else await revoke("D", change);
    if (change === "delete")
      await expect(a.get(path)).rejects.toMatchObject({ status: 404 });
    else {
      expect(await a.get(path)).toMatchObject({
        card: null,
        own_card: null,
        state: "closed",
        used_changes: [],
      });
      expect((await a.post(decide, yes, "accept-once")).card).toBeNull();
    }
    while (await dispatchProposal()) {}
    expect(await stats()).toMatchObject({
      connections: 0,
      slots: 0,
      deliveries: 0,
      released: 1,
    });
  },
);
test("M3-03 live grant loss at dispatch suppresses even without a web read", async () => {
  await release();
  await pool.query(
    "update permissions set allowed=false where member_id=$1 AND purpose='photo_sharing'",
    [a.owner],
  );
  await tick();
  await tick();
  expect(await stats()).toMatchObject({ slots: 0, deliveries: 0 });
  expect(
    (
      await pool.query(
        "select 1 from job_effects where effect_type='proposal.suppressed'",
      )
    ).rowCount,
  ).toBe(2);
});
test("M8 MK-08 a live check links only to the owner's authorized correction and disappears on withdrawal", async () => {
  const { review, profile_revision } = await a.get("me/profile");
  const travel = checked(review.facts.find((f) => f.field === "travel_limit"));
  const { proposal, path } = await release();
  expect(proposal.change_checks).toEqual([
    {
      fact_id: travel.fact_id,
      label: "Travel limit",
      summary: "We checked your updated travel limit of 30 minutes.",
      result:
        "At least one meeting area fits your limit using the demo travel times.",
    },
  ]);
  expect(JSON.stringify(proposal.change_checks)).not.toMatch(
    /20 minutes|ROUTE-X|central|Thursday|turn_id|quote|Member D|selected|made you eligible/i,
  );
  const peer = await d.get(path);
  expect(peer.change_checks).toEqual([]);
  for (const target of [
    peer,
    proposal.card,
    proposal.own_card,
    await snapshot(),
  ]) {
    expect(JSON.stringify(target)).not.toContain(travel.fact_id);
    expect(JSON.stringify(target)).not.toContain("30 minutes");
  }
  await a.post("me/permissions/revoke", {
    purpose: "matching",
    fact_id: travel.fact_id,
    expected_profile_revision: profile_revision,
  });
  for (const member of [a, d])
    expect(await member.get(path)).toMatchObject({
      state: "closed",
      change_checks: [],
      used_changes: [],
    });
});

test("M8 an authorized value without correction evidence is never described as a change", async () => {
  await pool.query(
    `UPDATE turns t SET origin='retained' FROM facts f WHERE f.member_id=$1
     AND f.member_id=t.member_id AND f.source_turn_id=t.id AND f.field='travel_limit'`,
    [a.owner],
  );
  const { proposal } = await release();
  expect(proposal).toMatchObject({
    state: "open",
    change_checks: [],
    used_changes: [],
  });
});

test("M8 a matching grant older than its correction closes the offer and removes the explanation", async () => {
  const { path } = await release();
  await pool.query(
    `UPDATE permissions p SET decided_at=f.confirmed_at-interval '1 second'
     FROM facts f WHERE f.member_id=$1 AND f.member_id=p.member_id
       AND f.field='travel_limit' AND p.purpose='matching' AND p.subject=f.id::text`,
    [a.owner],
  );
  expect(await a.get(path)).toMatchObject({
    state: "closed",
    change_checks: [],
    used_changes: [],
  });
});

test("M3-04 MK-08 one private yes at 47h59m, then exact expiry and repeated sweep", async () => {
  const { path, decide, proposal } = await release();
  expect(proposal.used_changes).toEqual([
    "We checked your updated travel limit of 30 minutes.",
  ]);
  expect((await d.get(path)).used_changes).toEqual([]);
  await expect(apiFor("B").get(path)).rejects.toMatchObject({ status: 404 });
  await expect(reviewer.get(path)).rejects.toMatchObject({ status: 403 });
  await advance(48 * 3600 - 60);
  const before = await d.get(path);
  expect((await a.post(decide, yes, "a-yes")).accepted).toBe(true);
  expect(await d.get(path)).toEqual(before);
  await advance(60);
  await expect(d.post(decide, yes)).rejects.toMatchObject({ status: 409 });
  await sweepProposals();
  await sweepProposals();
  expect(await stats()).toMatchObject({
    slots: 0,
    decisions: 1,
    connections: 0,
  });
  expect(await d.get(path)).toMatchObject({
    card: null,
    own_card: null,
    accepted: false,
    state: "closed",
  });
  expect((await pool.query("SELECT close_reason FROM proposals")).rows).toEqual(
    [{ close_reason: "expired" }],
  );
});

test("M3-04 decision versus expiry checks time after locks", async () => {
  const { decide } = await release();
  await a.post(decide, yes);
  await advance(48 * 3600 - 1);
  await race(
    "SELECT id FROM members WHERE actor='A' FOR UPDATE",
    () => [d.post(decide, yes), d.post(decide, yes)],
    () => advance(1),
  );
  expect(await stats()).toMatchObject({
    slots: 0,
    connections: 0,
    decisions: 1,
  });
});
test("M3-04 timely simultaneous yeses transfer both slots and survive timer and pause until a block", async () => {
  const { path, decide } = await release();
  const received = await race(
    "SELECT id FROM members WHERE actor='A' FOR UPDATE",
    () => [a.post(decide, yes, "yes-a"), d.post(decide, yes, "yes-d")],
  );
  expect(received.map((x) => x.status)).toEqual(["fulfilled", "fulfilled"]);
  const result = await a.post(decide, yes, "yes-a");
  expect(result).toMatchObject({ state: "connected", card: null });
  expect(
    (
      await pool.query("select 1 from member_slots where connection_id=$1", [
        result.connection_id,
      ])
    ).rowCount,
  ).toBe(2);
  await advance(50 * 3600);
  await sweepProposals();
  await d.post("me/pause", {});
  expect((await d.get(path)).state).toBe("connected");
  await a.post("blocks", { actor: "D", blocked: true });
  expect((await d.get(path)).state).toBe("closed");
  expect(await stats()).toMatchObject({ connections: 1, slots: 0 });
});

test.each(["pass", "withdraw", "pause", "expired", "flag", "report"] as const)(
  "M3-05 neutral closure for %s with restricted reason and no replacement",
  async (reason) => {
    const { path, decide } = await release();
    if (reason === "expired") {
      await advance(48 * 3600);
      await sweepProposals();
    } else if (reason === "pause") await a.post("me/pause", {});
    else if (reason === "report")
      await a.post(decide, { decision: reason, category: "scam" });
    else if (reason === "pass")
      await a.post(decide, { decision: reason, reason: "timing" });
    else await a.post(decide, { decision: reason });
    const response = await d.get(path);
    expect(response).toEqual({
      id: response.id,
      server_time: response.server_time,
      expires_at: response.expires_at,
      state: "closed",
      connection_id: null,
      card: null,
      own_card: null,
      accepted: false,
      used_changes: [],
      change_checks: [],
    });
    expect(
      (await pool.query("SELECT close_reason FROM proposals")).rows[0]
        .close_reason,
    ).toBe(reason);
    await sweepProposals();
    expect(await stats()).toMatchObject({
      offers: 1,
      slots: 0,
      connections: 0,
      released: 1,
    });
    if (reason === "pass") {
      for (const actor of [a, d]) await actor.confirmReadiness();
      expect(
        (await snapshot()).options.some((p) => p.members.join("") === "AD"),
      ).toBe(false);
    }
    if (reason === "report")
      expect(
        (await pool.query("SELECT category FROM safety_reports")).rows,
      ).toEqual([{ category: "scam" }]);
  },
);

test("MK-07 a member cannot receive another offer in the same staffed batch", async () => {
  const { members, expected_revisions } = await option("AB");
  const { decide } = await release();
  await a.post(decide, { decision: "withdraw" });
  await a.confirmReadiness();
  const pool = await snapshot();
  expect(pool.eligible.ready).toBe(6);
  expect(pool.options.every((o) => !o.members.includes("A"))).toBe(true);
  await expect(
    reviewer.post("reviews", { members, expected_revisions }),
  ).rejects.toMatchObject({ code: "UNAVAILABLE_PAIR" });
  expect(await stats()).toMatchObject({ offers: 1, released: 1, slots: 0 });
});

test("M3-05 a disputed presentation is withheld in a later batch without recording a pass", async () => {
  const { decide } = await release();
  await a.post(decide, { decision: "flag" });
  await a.confirmReadiness();
  await pool.query("UPDATE review_batches SET current_batch=false");
  await pool.query("INSERT INTO review_batches(staffed_by) VALUES($1)", [
    reviewer.owner,
  ]);
  expect(
    (await snapshot()).options.every((o) => !o.members.includes("A")),
  ).toBe(true);
  expect((await pool.query("SELECT 1 FROM pair_exclusions")).rowCount).toBe(0);
  expect((await pool.query("SELECT 1 FROM accuracy_holds")).rowCount).toBe(2);
  // A's consent alone cannot display a community to C or resolve a flag.
  await a.post("me/communities", { action: "join", expected_revision: 0 });
  await a.post("me/communities", {
    action: "sharing",
    allowed: true,
    expected_revision: 1,
  });
  const after = await snapshot();
  expect(after.eligible.ready).toBe(6);
  expect(after.options.every((o) => !o.members.includes("A"))).toBe(true);
  await revoke("A");
  expect(
    (await snapshot()).options.some((o) => o.members.join("") === "AB"),
  ).toBe(true);
});

test("M3-01 pruning an old mandatory answer cannot silently remove a boundary", async () => {
  const profile = await a.get("me/profile");
  const preview = await a.post("me/edits/preview", {
    expected_profile_revision: profile.profile_revision,
    text: "I want children.",
  });
  const id = preview.changes[0].fact_id;
  const confirmed = await a.post(`me/edits/${preview.edit_id}/confirm`, {
    expected_profile_revision: preview.base_profile_revision,
    fact_ids: [id],
  });
  await a.post("me/profile/confirm", {
    expected_profile_revision: confirmed.profile_revision,
    facts: [
      {
        fact_id: id,
        strength: "requirement",
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  expect(
    (await snapshot()).options.every((x) => x.members.join("") !== "AD"),
  ).toBe(true);
  await pool.query(
    "UPDATE turns SET expires_at=(SELECT instant FROM local_clock) WHERE id=(SELECT source_turn_id FROM facts WHERE id=$1)",
    [id],
  );
  await sweep();
  expect(
    (await pool.query("SELECT 1 FROM facts WHERE id=$1", [id])).rowCount,
  ).toBe(0);
  expect(
    (await pool.query("SELECT 1 FROM readiness WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(0);
  expect(
    (await snapshot()).options.every((x) => x.members.join("") !== "AD"),
  ).toBe(true);
});

test("M3-02 discreet delivery respects permission and cannot reappear after revocation", async () => {
  await a.post("me/consents", { alerts: true });
  await release();
  while (await dispatchProposal()) {}
  expect((await a.get("me/controls")).inbox).toEqual([
    "You have an update from Shero.",
  ]);
  expect((await d.get("me/controls")).inbox).toEqual([]);
  await a.post("me/consents", { alerts: false });
  await a.post("me/consents", { alerts: true });
  expect((await a.get("me/controls")).inbox).toEqual([]);
  expect((await a.get("me/introductions")).proposal?.state).toBe("open");
});

test("M3-03 competing permission withdrawal and approval never leave a stale offer", async () => {
  const x = await ready("AD");
  const results = await race(
    "SELECT id FROM members WHERE actor='D' FOR UPDATE",
    () => [approve(x).then(() => true), revoke("D").then(() => true)],
  );
  expect(results[1].status).toBe("fulfilled");
  while (await dispatchProposal()) {}
  expect(await stats()).toMatchObject({ slots: 0, deliveries: 0 });
  expect((await a.get("me/introductions")).proposal?.card ?? null).toBeNull();
});

test.each([false, true])(
  "M3-03 a confirmed change of relationship goal cancels queued work, prior yes %s",
  async (accepted) => {
    const { path, decide } = await release();
    if (accepted) await a.post(decide, yes);
    const before = await d.get("me/profile");
    const preview = await d.post("me/edits/preview", {
      expected_profile_revision: before.profile_revision,
      text: "I no longer want a committed relationship.",
    });
    expect(preview.affected_outputs).toContain("pending_proposal");
    expect((await a.get(path)).state).toBe("open");
    const changed = await d.post(`me/edits/${preview.edit_id}/confirm`, {
      expected_profile_revision: before.profile_revision,
      fact_ids: [preview.changes[0].fact_id],
    });
    expect(
      changed.review.facts.find((f) => f.field === "relationship_intent"),
    ).toMatchObject({
      value: "Not seeking commitment",
      use_for_matching: false,
      suggested_wording: null,
    });
    expect((await a.get(path)).state).toBe("closed");
    while (await dispatchProposal()) {}
    expect(await stats()).toMatchObject({ slots: 0, deliveries: 0 });
  },
);
test("M3-03 a pause suppresses even an unanswered intent and resume cannot restore it", async () => {
  const draft = await ask("AD");
  const result = await a.post("me/pause", {});
  expect(result.introduction.requests).toEqual([]);
  expect((await d.get("me/introductions")).requests).toEqual([]);
  await a.post("me/resume", {});
  await a.confirmReadiness();
  await expect(approve(draft)).rejects.toMatchObject({ code: "STALE_REVIEW" });
});
test("M3-03 blocks immediately remove a delivered alert in the command response", async () => {
  await a.post("me/consents", { alerts: true });
  await release();
  while (await dispatchProposal()) {}
  const result = await a.post("blocks", { actor: "D", blocked: true });
  expect(result).toEqual({ blocked: ["D"], inbox: [] });
  expect(await stats()).toMatchObject({ slots: 0 });
});
test("M3-05 removing staff authorization before dispatch cancels both deliveries", async () => {
  const { path } = await release();
  await pool.query(
    "UPDATE pair_reviews SET state='held' WHERE state='released'",
  );
  while (await dispatchProposal()) {}
  expect((await a.get(path)).state).toBe("closed");
  expect(await stats()).toMatchObject({ slots: 0, deliveries: 0 });
});
