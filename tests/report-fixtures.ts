import { tick } from "../apps/worker/jobs";
import { member } from "./helpers";
import { richAnswers } from "./rich-fixture";

export async function finishReport(
  answers: readonly string[],
  requested = true,
  actor = "A",
) {
  const a = await member(actor, requested);
  let interview = await a.post("interviews", {});
  for (const text of answers)
    interview = await a.post(`interviews/${interview.id}/turns`, {
      text,
      mode: "text",
      client_turn_id: crypto.randomUUID(),
    });
  const started = performance.now();
  const review = await a.post(`interviews/${interview.id}/finish`, {
    request_private_report: requested,
    expected_interview_revision: interview.revision,
  });
  return { a, review, started };
}
export async function fullReport() {
  const { a, review } = await finishReport(richAnswers);
  const boundary = review.review.facts.find((f) => f.field === "boundary");
  if (!boundary) throw new Error("NO_BOUNDARY");
  await a.post("me/profile/confirm", {
    expected_profile_revision: review.profile_revision,
    facts: [
      {
        fact_id: boundary.fact_id,
        strength: "requirement",
        use_for_matching: false,
        share_allowed: false,
      },
    ],
  });
  await tick();
  const report = await a.get("me/report");
  if (
    report?.content?.sections.filter((section) => section.state === "supported")
      .length !== 10
  )
    throw new Error("INCOMPLETE_REPORT");
  return { a, report: { ...report, content: report.content } };
}
