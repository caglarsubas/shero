import { beforeEach, expect, test } from "vitest";
import { pool } from "../packages/db/core";
import { dispatchProposal } from "../packages/db/proposals";
import { offered } from "./connect";
import { seedPool } from "../packages/db/pairing";
import { advance, apiFor, reset } from "./helpers";

beforeEach(async () => {
  await reset();
});

test("P0-05 a checked correction has private dated evidence independent of the two approved cards", async () => {
  const { a, d, proposal } = await offered();
  const other = await d.get(`proposals/${proposal.id}`);
  const limit = (await a.get("me/profile")).review.facts.find(
    (f) => f.field === "travel_limit",
  );
  expect(proposal.explanation?.map((item) => item.title)).toEqual([
    "Shared direction",
    "Something to explore",
    "Practicality",
    "Why now",
  ]);
  expect(other.explanation).toEqual(proposal.explanation);
  expect(
    proposal.matching_checks?.find((check) => check.label === "Travel limit"),
  ).toMatchObject({
    fact_id: limit?.fact_id,
    revision: limit?.revision,
    value: "30 minutes",
    source_saved_at: limit?.source_saved_at,
    confirmed_at: limit?.confirmed_at,
    expires_at: limit?.source_expires_at,
  });
  expect(
    other.matching_checks?.find((check) => check.label === "Travel limit")
      ?.value,
  ).toBe("20 minutes");
  for (const visible of [
    proposal.card,
    proposal.own_card,
    proposal.explanation,
    other,
  ]) {
    const json = JSON.stringify(visible);
    expect(json).not.toContain(limit?.fact_id ?? "");
    expect(json).not.toMatch(
      /ROUTE-X|30 minutes|Thursday|central|compatible|%/i,
    );
  }
  const { rows } = await pool.query(
    `SELECT member_id,purpose,wording_digest FROM proposal_fact_refs r JOIN proposal_cards c ON c.id=r.card_id WHERE r.fact_id=$1`,
    [limit?.fact_id],
  );
  expect(rows).toEqual([
    { member_id: a.owner, purpose: "matching", wording_digest: null },
  ]);
  const { rowCount } = await pool.query(
    `SELECT FROM proposal_fact_refs r JOIN proposal_cards c ON c.id=r.card_id JOIN facts f ON f.id=r.fact_id WHERE c.member_id=$1 AND f.member_id=$2 AND r.purpose='sharing' AND r.wording_digest IS NOT NULL`,
    [d.owner, a.owner],
  );
  expect(rowCount).toBe(2);
});

test("P0-05 a missing approval reference suppresses both notices and denies old evidence even if the visible words still match", async () => {
  const { a, d, proposal } = await offered();
  await pool.query("DELETE FROM proposal_fact_refs WHERE purpose='matching'");
  while (await dispatchProposal()) {}
  for (const member of [a, d]) {
    const result = await member.get(`proposals/${proposal.id}`);
    expect(result).toMatchObject({
      state: "closed",
      card: null,
      own_card: null,
      change_checks: [],
    });
    expect(result.matching_checks).toBeUndefined();
    expect(result.explanation).toBeUndefined();
  }
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
});

test("P0-05 a temporary portrait sentence expiring during review invalidates both opaque requests", async () => {
  await seedPool();
  const a = apiFor("A"),
    d = apiFor("D"),
    staff = apiFor("reviewer");
  const profile = await a.get("me/profile");
  const fact = profile.review.facts.find((f) => f.field === "running_day");
  if (!fact) throw Error("No activity");
  await a.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: [
      {
        fact_id: fact.fact_id,
        strength: "preference",
        use_for_matching: false,
        share_allowed: true,
        approved_wording: fact.approved_wording,
        sharing_end: "2027-02-08",
      },
    ],
  });
  const pair = (await staff.get("reviews")).pool?.options.find(
    (r) => r.members.join("") === "AD",
  );
  if (!pair) throw Error("No pair");
  await staff.post("reviews", {
    members: pair.members,
    expected_revisions: pair.expected_revisions,
  });
  const [check] = (await d.get("me/introductions")).requests;
  expect(check).toBeDefined();
  await advance(14 * 3600);
  for (const member of [a, d])
    expect((await member.get("me/introductions")).requests).toEqual([]);
  await expect(
    d.post(`reviews/${check.id}/intent`, { current: true }),
  ).rejects.toMatchObject({ code: "STALE_REVIEW" });
});
