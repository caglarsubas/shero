import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import type { Fact } from "../packages/contracts/interview";
import {
  citationSchema,
  sectionTitles,
  sectionsSchema,
  type SectionKey,
} from "../packages/contracts/report";
import {
  labels,
  privateOnly,
  projectMatching,
  projectPortrait,
  spanText,
  suggestedWording,
  supportedClaims,
  uncertain,
} from "../packages/domain/interview";
import {
  permittedObservation,
  projectReportEvidence,
  reflection,
  validateDraft,
} from "../packages/domain/report";
import { richAnswers, richEdit } from "./rich-fixture";

function facts(...turns: string[]): Fact[] {
  return turns.flatMap((turn) =>
    supportedClaims(turn, randomUUID()).map((claim) => ({
      ...claim,
      label: labels[claim.field],
      fact_id: randomUUID(),
      revision: 2,
      source_saved_at: "2027-01-10T15:00:00.000Z",
      source_expires_at: "2027-04-10T15:00:00.000Z",
      matching_until: null,
      sharing_until: null,
      matching_expired: false,
      sharing_expired: false,
      approved_wording: null,
      suggested_wording: suggestedWording(claim),
      uncertain: uncertain(claim.value),
      private_only: privateOnly(claim),
      can_match: !privateOnly(claim) && !uncertain(claim.value),
      confirmed: claim.field === "boundary",
      confirmed_at:
        claim.field === "boundary" ? "2027-01-11T14:00:00.000Z" : null,
      strength:
        claim.field === "boundary"
          ? ("requirement" as const)
          : ("preference" as const),
      share_allowed: false,
      use_for_matching: false,
    })),
  );
}
function passage(input: Fact[], key: SectionKey) {
  return reflection(projectReportEvidence(input)).sections.find(
    (s) => s.key === key,
  );
}

test("P0-02 two independent typed examples support ten ordered, source-bound sections", () => {
  const profile = facts(...richAnswers);
  const input = projectReportEvidence(profile);
  const report = reflection(input);
  expect(report.schema_version).toBe(2);
  expect(report.evidence?.quote).toBe("I run on Saturdays");
  expect(report.sections).toHaveLength(10);
  expect(report.sections.map((s) => s.key)).toEqual(Object.keys(sectionTitles));
  expect(validateDraft(report, input)).toEqual(report);
  for (const section of report.sections) {
    expect(section).toMatchObject({ state: "supported", edited: false });
    expect(section.observation).toBeTruthy();
    for (const ref of section.evidence) {
      const source = profile.find((f) => f.fact_id === ref.fact_id);
      expect(source).toMatchObject({
        source_turn_id: ref.source_turn_id,
        revision: ref.source_revision,
        source_expires_at: ref.source_expires_at,
        field: ref.field,
        quote: ref.quote,
      });
      const answer = richAnswers.find((t) => t.includes(ref.quote)) ?? "";
      expect(
        spanText(answer, ref.evidence_span.start, ref.evidence_span.end),
      ).toBe(ref.quote);
    }
  }
  expect(passage(profile, "blind_spots")?.evidence).toHaveLength(2);
  expect(passage(profile, "blind_spots")?.observation).toMatch(/\?$/);
  expect(passage(profile, "requirements")?.kind).toBe("requirement");
});

test("P0-02 one anecdote, repeated evidence and two spans from a single answer cannot imply a pattern", () => {
  const one = facts("I run on Saturdays.");
  const draft = reflection(projectReportEvidence(one));
  expect(
    draft.sections.filter((s) => s.state === "supported").map((s) => s.key),
  ).toEqual(["story"]);
  const singleTurn = facts(richAnswers.join(" "));
  expect(passage(singleTurn, "blind_spots")?.state).toBe("open");
  const repeated = facts(
    "I booked a table a week ahead.",
    "I booked a table a week ahead.",
  );
  expect(passage(repeated, "blind_spots")?.state).toBe("open");
  expect(reflection([]).sections).toHaveLength(10);
  for (const section of reflection([]).sections) {
    expect(section).toMatchObject({
      state: "open",
      kind: null,
      observation: null,
      question: null,
      evidence: [],
      edited: false,
    });
  }
});

test("P0-02 owner-only examples stay outside matching and sharing, private routes and family choices stay outside reports", () => {
  const examples = facts(richAnswers[1]);
  expect(examples).toHaveLength(3);
  expect(
    examples.every(
      (f) => f.private_only && !f.can_match && f.suggested_wording === null,
    ),
  ).toBe(true);
  expect(projectMatching(examples)).toEqual([]);
  expect(projectPortrait(examples)).toEqual([]);
  const source = facts(
    "I want commitment without marriage. I want children. ROUTE-X. I am unsure about exclusivity.",
  );
  expect(source).toHaveLength(5);
  expect(projectReportEvidence(source).map((e) => e.field)).toEqual([
    "relationship_intent",
  ]);
  expect(
    supportedClaims(
      "I followed up after our walk. My colleague has a diagnosis.",
      randomUUID(),
    ),
  ).toEqual([]);
  expect(
    supportedClaims(
      "I followed up after our walk. My sister has a dog.",
      randomUUID(),
    ),
  ).toEqual([]);
});

test("P0-02 tentative or conflicting requirements and unresolved examples cannot become claims", () => {
  const profile = facts(...richAnswers);
  const pending = profile.map((f) => ({
    ...f,
    confirmed: false,
    confirmed_at: null,
  }));
  expect(passage(pending, "requirements")?.state).toBe("open");
  const preference = profile.map((f) => ({
    ...f,
    strength: "preference" as const,
  }));
  expect(passage(preference, "requirements")?.state).toBe("open");
  const conflict = profile.map((f) => ({ ...f, uncertain: true }));
  expect(projectReportEvidence(conflict)).toEqual([]);
  expect(
    passage(facts("I like planning ahead."), "preferences")?.kind,
  ).not.toBe("requirement");
});

test("P0-02 reject the whole draft for a stale, forged, missing, duplicated or unwarranted section", () => {
  const input = projectReportEvidence(facts(...richAnswers));
  expect(citationSchema.array().parse(input)).toEqual(input);
  const report = reflection(input);
  const [story, ...rest] = report.sections;
  for (const invalid of [
    { ...story, observation: "You always run on Sundays." },
    { ...story, kind: "requirement" },
    { ...story, evidence: [] },
    { ...story, evidence: [{ ...story.evidence[0], source_revision: 1 }] },
    { ...story, evidence: [{ ...story.evidence[0], fact_id: randomUUID() }] },
    {
      ...story,
      evidence: [{ ...story.evidence[0], source_turn_id: randomUUID() }],
    },
    {
      ...story,
      evidence: [{ ...story.evidence[0], quote: "I run on Thursdays" }],
    },
    { ...story, use_for_matching: true },
    { ...story, edited: true, kind: "member" },
    { ...story, state: "open" },
    { ...story, question: "Do you have a diagnosis?" },
  ])
    expect(
      validateDraft({ ...report, sections: [invalid, ...rest] }, input),
    ).toBeNull();
  expect(sectionsSchema.safeParse(rest).success).toBe(false);
  expect(sectionsSchema.safeParse([rest[0], ...rest]).success).toBe(false);
  expect(validateDraft({ ...report, schema_version: 1 }, input)).toBeNull();
  expect(validateDraft({ ...report, sections: [] }, input)).toBeNull();
  expect(permittedObservation(richEdit)).toBe(true);
  expect(permittedObservation("Write to my colleague at me@example.com")).toBe(
    false,
  );
});

test("P0-02 erasing part of an answer cannot turn its retained spans into two occasions", () => {
  const retained = facts(
    "I booked a table a week ahead.",
    "I enjoyed an unplanned walk.",
  );
  const draft = reflection(projectReportEvidence(retained));
  const group = randomUUID();
  const one = retained.map((f) => ({ ...f, occasion_id: group }));
  const projected = projectReportEvidence(one);
  expect(projected).toHaveLength(2);
  expect(projected[0].source_turn_id).not.toBe(projected[1].source_turn_id);
  expect(projected.map((s) => s.occasion_id)).toEqual([group, group]);
  expect(passage(one, "blind_spots")?.state).toBe("open");
  expect(validateDraft(draft, projected)).toBeNull();
  const both = retained.map((f) => ({ ...f, occasion_id: randomUUID() }));
  expect(passage(both, "blind_spots")?.state).toBe("supported");
});

test("P0-02 a limited meeting window stays time-bound and a requirement never becomes a preference", () => {
  const profile = facts("I can meet on weeknights in the next two weeks.");
  const row = passage(profile, "preferences");
  expect(row?.observation).toContain("two weeks after your answer");
  expect(row?.evidence[0].source_expires_at).toBe(profile[0].source_expires_at);
  const required = profile.map((f) => ({
    ...f,
    strength: "requirement" as const,
    confirmed: true,
    confirmed_at: f.source_saved_at,
  }));
  expect(passage(required, "preferences")?.state).toBe("open");
  expect(passage(required, "requirements")?.kind).toBe("requirement");
});

test("P0-02 voluntary examples can be corrected in review without becoming shareable", () => {
  for (const text of [
    "Over tea I asked about the week",
    "I feel understood when someone asks a question",
    "I followed up after dinner",
    "I booked a table two days ahead",
    "I enjoyed an unplanned walk",
    "I want us to share decisions",
    "I am still deciding when to meet",
  ]) {
    const turn = randomUUID();
    const [original] = supportedClaims(text, turn, "Optional depth");
    const [corrected] = supportedClaims(text, turn, "Review");
    expect(corrected).toEqual(original);
    expect(corrected.quote).toBe(text);
    expect(privateOnly(corrected)).toBe(true);
    expect(suggestedWording(corrected)).toBeNull();
    const input = projectReportEvidence(facts(text));
    expect(input).toHaveLength(1);
    expect(
      reflection(input).sections.some((row) => row.state === "supported"),
    ).toBe(true);
  }
});

test("P0-02 all ten supported passages remain editable in the private editor", () => {
  for (const row of reflection(projectReportEvidence(facts(...richAnswers)))
    .sections)
    expect(permittedObservation(row.observation ?? ""), row.key).toBe(true);
});
