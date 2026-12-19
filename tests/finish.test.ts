import { expect, test } from "vitest";
import { member, reset } from "./helpers";

test("M1-03 Finish returns editable review with the worker offline, queuing only the requested report", async () => {
  await reset();
  for (const enabled of [false, true]) {
    const api = await member(enabled ? "A" : "B", enabled);
    const interview = await api.post("interviews", {});
    const route = `interviews/${interview.id}`;
    const answer = await api.post(`${route}/turns`, {
      client_turn_id: crypto.randomUUID(),
      mode: "text",
      text: "I run on Saturdays. On Sundays I work. I can travel 20 minutes.",
    });
    const body = {
      expected_interview_revision: answer.revision,
      request_private_report: enabled,
    };
    const result = await api.post(`${route}/finish`, body);
    expect(result.review.pending_fact_ids.length).toBeGreaterThanOrEqual(2);
    expect(result.review.portrait).toEqual([]);
    expect(result.report?.state ?? null).toBe(enabled ? "queued" : null);
    await api.post(`${route}/finish`, body);
    expect(await api.countRuns()).toBe(Number(enabled));
    const confirmed = await api.post("me/profile/confirm", {
      expected_profile_revision: result.profile_revision,
      facts: [
        {
          fact_id: result.review.pending_fact_ids[0],
          strength: "preference",
          use_for_matching: false,
          share_allowed: false,
        },
      ],
    });
    expect(confirmed.review.confirmed_fact_ids).toHaveLength(1);
  }
});
