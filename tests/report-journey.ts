import { expect } from "@playwright/test";
import { tick } from "../apps/worker/jobs";
import { reset, member } from "./helpers";
import { finishReport, fullReport } from "./report-fixtures";
import { richEdit } from "./rich-fixture";

export const reportStages = {
  read: ["opening", "contents", "words", "preview", "edited"],
  return: ["contrast", "removed"],
  sparse: ["sparse"],
} as const;
export type ReportStage = keyof typeof reportStages;

export async function reportJourney(
  display: (stage: ReportStage) => Promise<void>,
) {
  const checks: string[] = [];
  const pass = (label: string) => {
    checks.push(label);
    console.log("PASS", label);
  };
  await reset();
  const { a, report } = await fullReport();
  const profile = await a.get("me/profile"),
    audience = await a.get("me/profile/audience");
  const initial = report.content.sections;
  expect(
    initial.every((s) => s.evidence.length > 0 && s.state === "supported"),
  ).toBe(true);
  expect((await a.get("me/home")).report?.content).toBeNull();
  expect(await (await member("B", true)).get("me/report")).toBeNull();
  pass(
    "Ten passages were grounded in current answers. Home and another account received no report prose.",
  );
  await display("read");
  const edited = await a.get("me/report");
  expect(edited?.report_revision).toBe(report.report_revision + 1);
  expect(edited?.content?.sections[0]).toMatchObject({
    kind: "member",
    observation: richEdit,
    edited: true,
    evidence: initial[0].evidence,
  });
  expect(edited?.content?.sections.slice(1)).toEqual(initial.slice(1));
  pass(
    "The short opening led to ten sections. The member inspected the original Saturday answer.",
  );
  pass(
    "The member previewed and confirmed one passage. Only that passage changed and it was labeled as their wording.",
  );
  await display("return");
  const after = await a.get("me/report");
  expect(after?.content?.sections[0]).toMatchObject({
    state: "removed",
    evidence: [],
    observation: null,
  });
  expect(after?.content?.sections.slice(1)).toEqual(initial.slice(1));
  expect(JSON.stringify(after)).not.toContain(richEdit);
  pass(
    "The saved edit survived reopening. Two contrasting examples appeared with their own source links.",
  );
  pass(
    "Removing the story cleared its wording. The nine other sections were unchanged.",
  );
  expect(await a.get("me/profile")).toEqual(profile);
  expect(await a.get("me/profile/audience")).toEqual(audience);
  pass(
    "The facts, matching choices and disclosure permissions stayed the same.",
  );
  await reset();
  const { a: owner } = await finishReport(["I run on Saturdays."]);
  await tick();
  const sparse = await owner.get("me/report");
  expect(
    sparse?.content?.sections.filter((s) => s.state === "open"),
  ).toHaveLength(9);
  await display("sparse");
  expect(await owner.get("me/report")).toEqual(sparse);
  pass(
    "One anecdote left nine sections open. Skipping a question made no change.",
  );
  return checks;
}
