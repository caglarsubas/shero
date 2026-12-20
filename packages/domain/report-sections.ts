import type { Fact } from "../contracts/interview";
import {
  reportSource,
  independent,
  sectionKey,
  type ReportSource,
  type ReportSection,
  type SectionKey,
} from "../contracts/report";
import { isReportExample, privateOnly } from "./interview";

// Input is the owner's live, span-validated projection, after checking the
// report grant. An anecdote can contain several independently editable facts.
// Every span keeps its turn ID so these never count as multiple occasions.
export function projectReportEvidence(facts: Fact[]): ReportSource[] {
  const input: ReportSource[] = [];
  for (const fact of facts) {
    if (fact.uncertain) continue;
    if (
      !isReportExample(fact.field) &&
      (fact.private_only || privateOnly(fact))
    )
      continue;
    const requirement =
      fact.confirmed && fact.strength === "requirement" && fact.can_match;
    if (fact.field === "boundary" && !requirement) continue;
    const citation = reportSource.safeParse({
      field: fact.field,
      quote: fact.quote,
      source_turn_id: fact.source_turn_id,
      evidence_span: fact.evidence_span,
      fact_id: fact.fact_id,
      ...(fact.occasion_id ? { occasion_id: fact.occasion_id } : {}),
      source_revision: fact.revision,
      source_expires_at: fact.source_expires_at,
      ...(requirement ? { requirement: true } : {}),
    });
    if (citation.success) input.push(citation.data);
  }
  return input;
}

type Passage = Pick<
  ReportSection,
  "evidence" | "observation" | "kind" | "question"
>;

function write(key: SectionKey, sources: ReportSource[]): Passage | undefined {
  const find = (field: ReportSource["field"]) =>
    sources.find((s) => s.field === field);
  function example(
    field: ReportSource["field"],
    observation: string,
    question: string,
    kind: "paraphrase" | "tentative" = "paraphrase",
  ): Passage | undefined {
    const source = find(field);
    if (source) return { evidence: [source], observation, kind, question };
  }
  switch (key) {
    case "story":
      return (
        example(
          "running_day",
          "You made room for running in your week.",
          "What part of a run would you like to keep for yourself?",
        ) ??
        example(
          "planned_example",
          "You chose a place to eat ahead of time.",
          "What made you want to book in advance?",
        ) ??
        example(
          "spontaneous_example",
          "You enjoyed an outing you hadn’t planned.",
          "What would you like to repeat about that day?",
        )
      );
    case "vision":
      // An intention to commit says nothing about family plans or exclusivity.
      return example(
        "relationship_intent",
        "You’re looking for a committed relationship.",
        "What would commitment look like in an ordinary week?",
      );
    case "communication":
      return example(
        "conversation_example",
        "You described opening a conversation by asking a question over a drink.",
        "What made that question feel easy to ask?",
      );
    case "needs":
      return example(
        "listening_need",
        /asks/i.test(find("listening_need")?.quote ?? "")
          ? "A question can help you feel understood."
          : "You feel understood when someone listens.",
        "What would you like someone to do when you have more to say?",
      );
    case "strengths":
      return example(
        "follow_up",
        "You got back in touch after spending time together.",
        "What prompted you to reach out?",
      );
    case "requirements": {
      const requirements = sources.filter((s) => s.requirement);
      if (!requirements.length) return;
      const names: Partial<Record<ReportSource["field"], string>> = {
        boundary: "a non-smoking partner",
        running_day: "your running schedule",
        planning: "the way you make plans",
        travel_limit: "your travel limit",
        availability: "your availability",
        relationship_intent: "commitment",
      };
      const list: string[] = [];
      for (const source of requirements) {
        const subject = names[source.field];
        if (!subject) return;
        list.push(subject);
      }
      return {
        kind: "requirement",
        evidence: requirements,
        observation:
          "You marked " +
          new Intl.ListFormat("en").format(list) +
          " as essential.",
        question: "Does this still reflect what you need?",
      };
    }
    case "preferences": {
      const when = find("availability");
      if (
        when &&
        !when.requirement &&
        /(?:two weeks|14 days)/i.test(when.quote)
      ) {
        return example(
          "availability",
          "You described when you could meet in the two weeks after your answer.",
          "Has that window changed?",
        );
      }
      const plan = find("planning");
      if (plan && !plan.requirement) {
        const settleDay =
          /^the day|^we can decide where later|actually meeting/i.test(
            plan.quote,
          );
        return example(
          "planning",
          settleDay
            ? "It may help to settle when you’ll meet before choosing a place."
            : "You may feel more at ease when some of the plan is clear in advance.",
          "Which part of a date would you leave open?",
          "tentative",
        );
      }
      const travel = find("travel_limit");
      if (travel && !travel.requirement)
        return example(
          "travel_limit",
          "The length of the trip may help you decide where to meet.",
          "Would a halfway point work for you?",
          "tentative",
        );
      if (when && !when.requirement)
        return example(
          "availability",
          "You picked a time you could meet.",
          "Does that time still work for you?",
        );
      return;
    }
    case "blind_spots": {
      const planned = find("planned_example"),
        spontaneous = find("spontaneous_example");
      if (!planned || !spontaneous || !independent(planned, spontaneous))
        return;
      return {
        kind: "question",
        observation:
          "You booked a table ahead and enjoyed a spontaneous outing. When might you want to leave more of a date unplanned?",
        evidence: [planned, spontaneous],
        question: null,
      };
    }
    case "dynamics":
      return example(
        "shared_decisions",
        /take turns/i.test(find("shared_decisions")?.quote ?? "")
          ? "You’d like to take turns planning dates."
          : "You’d like to make decisions together.",
        "Which decision would you enjoy making together first?",
      );
    case "learning":
      return example(
        "open_question",
        /how often/i.test(find("open_question")?.quote ?? "")
          ? "You’re still deciding how often you’d like to meet."
          : "You’re still deciding when you’d like to meet.",
        "What would a comfortable pace feel like this month?",
      );
  }
}

export function writeSections(sources: ReportSource[]): ReportSection[] {
  return sectionKey.options.map((key) => {
    const passage = write(key, sources);
    return passage
      ? { key, state: "supported", edited: false, ...passage }
      : {
          key,
          state: "open",
          evidence: [],
          observation: null,
          kind: null,
          question: null,
          edited: false,
        };
  });
}
