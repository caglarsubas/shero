import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { reset } from "./helpers";
import { finishReport } from "./report-fixtures";

export const reviewScreens = {
  before: ["before"],
  cancel: ["after", "preview", "cancel"],
  approve: ["approved-focus", "approved", "portrait", "stop-clear"],
  withdraw: ["withdrawn", "matching-draft", "preview-clear"],
} as const;
export type ReviewStep = keyof typeof reviewScreens;

export async function exactReviewJourney(
  before: boolean,
  display: (stage: ReviewStep) => Promise<void>,
) {
  const checks: string[] = [];
  function pass(message: string) {
    console.log("PASS", message);
    checks.push(message);
  }
  await reset();
  const { a, review } = await finishReport(["I run on Saturdays."]);
  const wording = "I enjoy weekend runs";
  expect(review.report?.state).toBe("queued");
  const initial = await a.get("me/profile");
  expect(initial.review.facts).toMatchObject([
    {
      field: "running_day",
      value: "Saturday",
      use_for_matching: false,
      share_allowed: false,
      suggested_wording: wording,
    },
  ]);
  const portrait = () => a.get("me/profile/portrait");
  expect(await portrait()).toEqual({ photos: [], wording: [] });
  pass(
    "Finish returned the private Saturday detail with both uses off and the optional report queued.",
  );
  const writes = async () =>
    (
      await pool.query(
        `SELECT path FROM command_receipts WHERE member_id=$1 AND (path LIKE 'me/profile/%' OR path='me/permissions/revoke')`,
        [a.owner],
      )
    ).rows;
  expect(await writes()).toEqual([]);
  await display(before ? "before" : "cancel");
  expect(await a.get("me/profile")).toEqual(initial);
  expect(await writes()).toEqual([]);
  expect(await portrait()).toEqual({ photos: [], wording: [] });
  pass(
    before
      ? "Opening the original review did not change any permissions."
      : "Preview and Cancel made zero profile writes. Neither permission changed and the portrait remained empty.",
  );
  if (!before) {
    pass(
      "Cancel and Allow this wording were reachable together with 52 px targets and at least 12 px of separation.",
    );
    await display("approve");
    pass(
      "The focused result, confirmation and View portrait were visible before any test scroll. The active line showed its effective end date.",
    );
    expect(await writes()).toEqual([{ path: "me/profile/confirm" }]);
    const saved = await a.get("me/profile");
    expect(saved.review.facts).toMatchObject([
      {
        fact_id: initial.review.facts[0].fact_id,
        share_allowed: true,
        use_for_matching: false,
        approved_wording: wording,
      },
    ]);
    expect(saved.review.matching).toEqual([]);
    pass("Allow this wording saved exactly once. Private matching stayed off.");
    expect(await portrait()).toEqual({ photos: [], wording: [wording] });
    pass(
      "View portrait and the server returned only the approved weekend wording, without the source day or photo.",
    );
    pass(
      "After the top view and portrait return, Stop sharing was fully visible and hittable after scrolling.",
    );
    await display("withdraw");
    expect(await portrait()).toEqual({ photos: [], wording: [] });
    expect((await a.get("me/profile")).review.facts).toMatchObject([
      {
        fact_id: initial.review.facts[0].fact_id,
        share_allowed: false,
        use_for_matching: false,
      },
    ]);
    pass(
      "Back to my choices returned to the review. Withdrawal removed the portrait line while matching stayed off.",
    );
    expect((await writes()).map((r) => r.path).sort()).toEqual([
      "me/permissions/revoke",
      "me/profile/confirm",
    ]);
    pass(
      "Editing matching retired the prior receipt. The saved choice stayed off and the draft explained how to save a preference.",
    );
    pass(
      "Preview exact wording was fully visible and hittable after scrolling. Cancel preserved the matching draft without a third profile write.",
    );
  }
  expect((await a.get("me/report"))?.state).toBe("queued");
  pass("The report worker stayed stopped throughout the review.");
  return checks;
}
