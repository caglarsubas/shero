import { seedPool } from "../packages/db/pairing";
import { apiFor } from "./helpers";

// Call reset() first. Exercise the actual service commands for both sides.
export async function offered() {
  await seedPool();
  return reviewedOffer();
}

// Preserves the member's choices made after seeding and before review.
export async function reviewedOffer() {
  const reviewer = apiFor("reviewer"),
    a = apiFor("A"),
    d = apiFor("D");
  const pair = async () =>
    (await reviewer.get("reviews")).pool?.options.find(
      (row) => row.members.join("") === "AD",
    );
  const option = await pair();
  if (!option) throw new Error("NO_DEMO_PAIR");
  const { members, expected_revisions } = option;
  await reviewer.post("reviews", { members, expected_revisions });
  for (const member of [a, d]) {
    const [request] = (await member.get("me/introductions")).requests;
    await member.post(`reviews/${request.id}/intent`, { current: true });
  }
  const review = (await pair())?.review;
  if (!review) throw new Error("NO_DEMO_REVIEW");
  await reviewer.post(`reviews/${review.id}/approve`, {
    expected_revisions,
    review_version: review.review_version,
  });
  const proposal = (await a.get("me/introductions")).proposal;
  if (!proposal) throw new Error("NO_DEMO_PROPOSAL");
  return { a, d, proposal };
}

export async function connect() {
  const { a, d, proposal } = await offered();
  const decide = `proposals/${proposal.id}/decisions` as const;
  await a.post(decide, { decision: "accept" });
  const { connection_id: id } = await d.post(decide, { decision: "accept" });
  if (!id) throw new Error("NO_DEMO_CONNECTION");
  return { a, d, id };
}
