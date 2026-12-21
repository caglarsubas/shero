import { beforeEach, expect, test } from "vitest";
import { advance, apiFor, reset, type Api } from "./helpers";
import { dispatchProposal } from "../packages/db/proposals";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import type { Visibility } from "../packages/contracts/privacy-visibility";
import type { ReviewOption } from "../packages/contracts/proposals";

const reviewer = apiFor("reviewer"),
  a = apiFor("A"),
  d = apiFor("D");
const mode = "me/privacy/visibility";
const approve = "me/privacy/approve";
const privacy = async (who: Api = a) =>
  (await who.get(mode)) as unknown as Visibility;
const toggle = async (
  who: Api = a,
  incognito = true,
  version = 0,
  key?: string,
) =>
  (await who.post(mode, { incognito, version }, key)) as unknown as Visibility;

beforeEach(async () => {
  await reset();
  await seedPool();
});

async function option(pair = "AD") {
  const item = (await reviewer.get("reviews")).pool?.options.find(
    (o) => o.members.join("") === pair,
  );
  if (!item) throw Error("Missing fixture");
  return item;
}
async function ask(pair = "AD") {
  const { members, expected_revisions } = await option(pair);
  await reviewer.post("reviews", { members, expected_revisions });
}
async function ready() {
  await ask();
  for (const user of [a, d]) {
    const [request] = (await user.get("me/introductions")).requests;
    await user.post(`reviews/${request.id}/intent`, { current: true });
  }
  return option();
}
function release({ review, expected_revisions }: ReviewOption) {
  if (!review) throw Error("Missing review");
  return reviewer.post(`reviews/${review.id}/approve`, {
    review_version: review.review_version,
    expected_revisions,
  });
}

test("FG-03 incognito mid-review hides both reviewer previews and fences a release even after two intent checks", async () => {
  const initial = await ready();
  const hidden = await toggle();
  expect(hidden.incognito).toBe(true);
  expect(hidden.pending).toHaveLength(1);
  expect((await option()).cards).toEqual([]);
  await expect(release(initial)).rejects.toMatchObject({ status: 409 });
  await expect(release(await option())).rejects.toMatchObject({ status: 409 });
  expect(await dispatchProposal()).toBe(false);
  expect((await d.get("me/introductions")).proposal).toBeNull();
});

function choice(current: Visibility, approved = true, index = 0) {
  const { id, preview } = current.pending[index];
  return { id, preview, approved, version: current.version };
}
const memberReceipts = (state: Visibility) =>
  state.history.filter((row) => row.audience === "member");

test("FG-03 approving one preview covers one audience only and does not replace either intent or peer approval", async () => {
  await toggle();
  await toggle(d);
  expect((await option()).cards).toEqual([]);
  await ask();
  const before = await privacy();
  const peer = await privacy(d);
  expect(before.history).toEqual([]);
  expect(before.pending[0]).toMatchObject({
    approved: false,
    photos: ["park"],
    wording: [
      "I’m looking for a committed relationship.",
      "I enjoy weekend runs.",
    ],
  });
  expect(before.pending[0].conditional).toContain(
    "You both want a committed relationship.",
  );
  expect(JSON.stringify(before)).not.toMatch(
    /ROUTE-X|studio|coast|30 minutes|Saturday|confirmed|review_id|actor/,
  );
  expect(before.pending[0].id).not.toBe(peer.pending[0].id);
  await expect(d.post(approve, choice(before))).rejects.toMatchObject({
    status: 409,
  });
  await a.post(approve, choice(before));
  expect((await option()).cards).toEqual([]);
  await d.post(approve, choice(peer));
  const first = await option();
  expect(first.cards).toHaveLength(2);
  expect(first.review).toMatchObject({ confirmed: 0, state: "waiting" });
  await expect(release(first)).rejects.toMatchObject({
    code: "INTENT_REQUIRED",
  });
  expect((await privacy()).history).toHaveLength(1);
  expect((await privacy()).history[0]).toMatchObject({
    audience: "reviewer",
    photos: 1,
  });
  await ask("AB");
  expect((await option("AB")).cards).toEqual([]);
  const another = await privacy();
  expect(another.pending.filter((p) => p.approved)).toHaveLength(1);
  const second = another.pending.find((p) => !p.approved);
  await expect(
    a.post(approve, {
      ...choice(before),
      version: another.version,
      id: second?.id,
    }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  for (const [user, request] of [
    [a, before.pending[0]],
    [d, peer.pending[0]],
  ] as const)
    await user.post(`reviews/${request.id}/intent`, { current: true });
  await release(await option());
  expect(memberReceipts(await privacy())).toHaveLength(0);
  const delivered = (await d.get("me/introductions")).proposal;
  expect(delivered?.card?.portrait).toEqual(before.pending[0].wording);
  const history = memberReceipts(await privacy());
  expect(history).toEqual([
    {
      receipt: expect.stringMatching(/^[a-f0-9]{64}$/),
      audience: "member",
      photos: 1,
      items: ["Relationship goal", "Running", "Shared reasons"],
      delivered_at: expect.any(String),
    },
  ]);
  expect(memberReceipts(await privacy(d))).toHaveLength(0);
  while (await dispatchProposal()) {}
  await d.get("me/home");
  expect(memberReceipts(await privacy())).toEqual(history);
  expect(memberReceipts(await privacy(d))).toHaveLength(1);
  expect((await privacy()).pending).toEqual([]);
});

test("FG-03 withdrawal invalidates the review form and replay cannot reinstate earlier sharing", async () => {
  await toggle();
  await ready();
  const initial = await privacy();
  const consent = choice(initial);
  await a.post(approve, consent, "first");
  const draft = await option();
  expect(draft.review?.state).toBe("ready");
  await a.post(approve, choice(await privacy(), false));
  await expect(release(draft)).rejects.toMatchObject({ status: 409 });
  await a.post(approve, consent, "first");
  expect((await privacy()).pending[0].approved).toBe(false);
  await expect(a.post(approve, consent)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await a.post(approve, choice(await privacy()));
  expect((await option()).cards).toHaveLength(2);
  await expect(release(draft)).rejects.toMatchObject({ status: 409 });
  await release(await option());
  expect((await d.get("me/home")).introduction.proposal?.card?.actor).toBe("A");
});

test.each(["expired", "blocked", "changed"])(
  "FG-03 a %s request cannot be approved from a saved preview",
  async (reason) => {
    await toggle();
    await ready();
    const body = choice(await privacy());
    if (reason === "expired") await advance(86400);
    if (reason === "blocked")
      await d.post("blocks", { actor: "A", blocked: true });
    if (reason === "changed") {
      const claim = (await a.get("me/profile")).review.facts.find(
        (f) => f.field === "running_day",
      );
      await a.post("me/permissions/revoke", {
        fact_id: claim?.fact_id,
        purpose: "sharing",
      });
    }
    await expect(a.post(approve, body)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect((await privacy()).pending).toEqual([]);
    expect((await privacy()).history).toEqual([]);
  },
);

test("FG-03 an undelivered offer is withdrawn immediately, including queued effects and stale links", async () => {
  const draft = await ready();
  await release(draft);
  const old = (await a.get("me/introductions")).proposal;
  if (!old) throw Error("Missing offer");
  const path = `proposals/${old.id}` as const;
  await a.post(`${path}/decisions`, { decision: "accept" });
  const hidden = await toggle();
  expect(memberReceipts(hidden)).toHaveLength(0);
  expect(await d.get(path)).toMatchObject({
    state: "closed",
    card: null,
    own_card: null,
  });
  await expect(
    d.post(`${path}/decisions`, { decision: "accept" }),
  ).rejects.toMatchObject({ status: 409 });
  while (await dispatchProposal()) {}
  expect((await pool.query("SELECT FROM member_slots")).rowCount).toBe(0);
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
  expect(
    (
      await pool.query(
        "SELECT FROM job_effects WHERE effect_type='proposal.suppressed'",
      )
    ).rowCount,
  ).toBe(2);
  await toggle(a, false, hidden.version);
  expect((await d.get(path)).card).toBeNull();
  expect(memberReceipts(await privacy())).toHaveLength(0);
});

test("FG-03 a delivered offer is withdrawn for both viewers without erasing the first delivery or surfacing decisions", async () => {
  await release(await ready());
  while (await dispatchProposal()) {}
  const prior = await privacy();
  const old = (await d.get("me/introductions")).proposal;
  if (!old) throw Error("Missing offer");
  const path = `proposals/${old.id}/decisions` as const;
  await d.post(path, { decision: "accept" }, "yes");
  const hidden = await toggle();
  expect(hidden.history).toEqual(prior.history);
  expect(await d.post(path, { decision: "accept" }, "yes")).toMatchObject({
    state: "closed",
    card: null,
    own_card: null,
  });
  expect((await privacy()).history).toEqual(prior.history);
  expect((await d.get("me/controls")).inbox).toEqual([]);
  expect(memberReceipts(await privacy())).toHaveLength(1);
});

test("FG-03 hiding an introduction profile preserves existing connections and chat", async () => {
  await release(await ready());
  const p = (await a.get("me/introductions")).proposal;
  if (!p) throw Error("Missing offer");
  const path = `proposals/${p.id}/decisions` as const;
  await d.post(path, { decision: "accept" });
  const { connection_id } = await a.post(path, { decision: "accept" });
  await toggle();
  expect((await d.get("me/introductions")).proposal).toMatchObject({
    state: "connected",
    connection_id,
  });
  await d.get(`connections/${connection_id}/messages`);
  expect((await pool.query("SELECT FROM member_slots")).rowCount).toBe(2);
});

test("FG-03 access is owner-only, duplicate toggles are safe, and account deletion clears visibility, approvals and receipts", async () => {
  for (const staff of ["reviewer", "support", "safety", "organizer"])
    await expect(apiFor(staff).get(mode)).rejects.toMatchObject({
      status: 403,
    });
  await expect(
    a.post(mode, { incognito: true, version: 0, member_id: d.owner }),
  ).rejects.toMatchObject({ status: 422 });
  await ready();
  const hidden = await toggle(a, true, 0, "toggle");
  expect(await toggle(a, true, 0, "toggle")).toEqual(hidden);
  await a.post(approve, choice(hidden));
  await option();
  await a.delete("me", { confirm: true });
  await expect(a.get(mode)).rejects.toMatchObject({ status: 403 });
  for (const table of [
    "privacy_visibility",
    "privacy_approvals",
    "privacy_disclosures",
  ])
    expect(
      (await pool.query(`SELECT FROM ${table} WHERE member_id=$1`, [a.owner]))
        .rowCount,
    ).toBe(0);
});

test("FG-03 hiding a preview preserves the queue, suggestion order and holds", async () => {
  const before = (await reviewer.get("reviews")).pool;
  if (!before) throw Error("Missing pool");
  await toggle();
  const after = (await reviewer.get("reviews")).pool;
  if (!after) throw Error("Missing pool");
  expect({ ...after, options: [] }).toEqual({ ...before, options: [] });
  expect(after.options).toEqual(
    before.options.map((o) =>
      o.members.includes("A") ? { ...o, cards: [] } : o,
    ),
  );
  const { members, expected_revisions } = await option();
  await reviewer.post("reviews", { members, expected_revisions });
  const { review } = await option();
  if (!review) throw Error("Missing review");
  await reviewer.post(`reviews/${review.id}/hold`, {
    review_version: review.review_version,
    expected_revisions,
    reason: "safety",
  });
  expect((await option()).review?.hold_reason).toBe("safety");
  expect((await privacy()).pending).toEqual([]);
  await toggle(a, false, 1);
  expect((await option()).review?.hold_reason).toBe("safety");
});

async function waitForBlocked(count: number) {
  for (let n = 0; n < 250; n++) {
    const {
      rows: [row],
    } = await pool.query(
      "SELECT count(*)::int n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid))>0",
    );
    if (row.n >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw Error("Missing lock contention");
}

test("FG-03 a reviewer snapshot blocked by a pending hide retries without the card or a fresh delivery", async () => {
  await ready();
  const barrier = await pool.connect();
  try {
    await barrier.query("BEGIN");
    // The mode command updates its policy row before fencing release forms.
    await barrier.query(
      "SELECT FROM pair_reviews WHERE state='waiting' FOR UPDATE",
    );
    const switching = toggle();
    await waitForBlocked(1);
    const viewing = option();
    await waitForBlocked(2);
    await barrier.query("COMMIT");
    const [changed, pair] = await Promise.all([switching, viewing]);
    expect(changed.incognito).toBe(true);
    expect(pair.cards).toEqual([]);
    expect((await privacy()).history).toEqual(changed.history);
  } finally {
    await barrier.query("ROLLBACK");
    barrier.release();
  }
});

test("FG-03 a worker racing a hide must suppress both queued deliveries after the member commits", async () => {
  await release(await ready());
  const barrier = await pool.connect();
  try {
    await barrier.query("BEGIN");
    await barrier.query("SELECT FROM members WHERE id=$1 FOR UPDATE", [
      a.owner,
    ]);
    const switching = toggle();
    await waitForBlocked(1);
    const delivery = dispatchProposal();
    await waitForBlocked(2);
    await barrier.query("COMMIT");
    await Promise.all([switching, delivery]);
    while (await dispatchProposal()) {}
    expect(memberReceipts(await privacy())).toHaveLength(0);
    expect(memberReceipts(await privacy(d))).toHaveLength(0);
    expect(
      (
        await pool.query(
          "SELECT FROM job_effects WHERE effect_type='proposal.suppressed'",
        )
      ).rowCount,
    ).toBe(2);
  } finally {
    await barrier.query("ROLLBACK");
    barrier.release();
  }
});

test("FG-03 an omitted audience choice is not approval", async () => {
  await toggle();
  await ask();
  const {
    version,
    pending: [{ id, preview }],
  } = await privacy();
  await expect(a.post(approve, { version, id, preview })).rejects.toMatchObject(
    { status: 422 },
  );
  expect((await privacy()).pending[0].approved).toBe(false);
});

test.each(["sharing", "block", "pause"])(
  "FG-03 queue waits for a member's %s change before returning either card",
  async (reason) => {
    const claim = (await a.get("me/profile")).review.facts.find(
      (f) => f.field === "running_day",
    );
    const barrier = await pool.connect();
    try {
      await barrier.query("BEGIN");
      await barrier.query("SELECT FROM members WHERE id=$1 FOR UPDATE", [
        a.owner,
      ]);
      const edit =
        reason === "sharing"
          ? a.post("me/permissions/revoke", {
              fact_id: claim?.fact_id,
              purpose: "sharing",
            })
          : reason === "block"
            ? a.post("blocks", { actor: "D", blocked: true })
            : a.post("me/pause", {});
      await waitForBlocked(1);
      const queue = reviewer.get("reviews");
      await waitForBlocked(2);
      await barrier.query("COMMIT");
      const [, snapshot] = await Promise.all([edit, queue]);
      const pair = snapshot.pool?.options.find(
        (o) => o.members.join("") === "AD",
      );
      if (reason === "sharing") {
        expect(pair?.cards[1]?.portrait).toEqual([
          "I’m looking for a committed relationship.",
        ]);
        expect(JSON.stringify((await privacy()).history)).not.toContain(
          "Running",
        );
      } else expect(pair).toBeUndefined();
    } finally {
      await barrier.query("ROLLBACK");
      barrier.release();
    }
  },
);

test.each(["queue", "dispatch", "release", "read"])(
  "FG-03 a sharing grant expiring during the last visibility lock cannot authorize %s",
  async (operation) => {
    const draft = await ready();
    if (operation === "dispatch" || operation === "read") await release(draft);
    await pool.query(
      `UPDATE permissions SET valid_until=(SELECT instant + interval '1 second' FROM local_clock) WHERE member_id=$1 AND purpose='sharing' AND allowed`,
      [a.owner],
    );
    const barrier = await pool.connect();
    try {
      await barrier.query("BEGIN");
      await barrier.query(
        "SELECT FROM privacy_visibility WHERE member_id=$1 FOR UPDATE",
        [a.owner],
      );
      const attempt =
        operation === "queue"
          ? reviewer
              .get("reviews")
              .then((q) => q.pool?.options.some((o) => o.members.includes("A")))
          : operation === "dispatch"
            ? dispatchProposal().then(() => false)
            : operation === "release"
              ? release(draft).then(
                  () => true,
                  (err) => err.code !== "STALE_REVIEW",
                )
              : d
                  .get("me/introductions")
                  .then((response) => !!response.proposal?.card);
      await waitForBlocked(1);
      await advance(1);
      await barrier.query("COMMIT");
      expect(await attempt).toBe(false);
      while (await dispatchProposal()) {}
      expect(memberReceipts(await privacy())).toHaveLength(0);
      expect(
        (await pool.query("SELECT FROM proposal_deliveries")).rowCount,
      ).toBe(0);
    } finally {
      await barrier.query("ROLLBACK");
      barrier.release();
    }
  },
);
