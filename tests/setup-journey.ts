import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { apiFor } from "./helpers";

// The two mobile runners exercise the same invented member from a fresh
// invitation. Verify persisted choices independently of on-screen copy.
const steps = [
  "photo-failed",
  "photo-appeal",
  "photo-private",
  "photo-shared",
  "preferences-conflict",
  "preferences-preview",
  "ready-review",
  "looking",
  "search-paused",
  "reconfirm",
] as const;
export type SetupStep = (typeof steps)[number];

export async function checkSetupStep(step: SetupStep) {
  const owner = apiFor("A");
  const at = (name: SetupStep) => steps.indexOf(step) >= steps.indexOf(name);
  const approved = at("photo-private");
  const shared = at("photo-shared");
  const saved = at("ready-review");
  const verification = approved
    ? "approved"
    : step === "photo-appeal"
      ? "appeal_pending"
      : "failed_capture";
  const search = at("looking")
    ? step === "search-paused"
      ? "paused"
      : step
    : "setup";

  const setup = await owner.get("me/photos");
  expect(setup).toMatchObject({
    verification,
    photos: [{ fixture: "park", lead: true, share_allowed: shared }],
    checks: {
      account: true,
      adult: true,
      photo: approved,
      has_photo: true,
      shared_photo: shared,
      complete: shared,
    },
  });
  expect(await owner.get("me/profile/portrait")).toEqual({
    photos: shared ? ["park"] : [],
    wording: [],
  });
  const audience = await owner.get("me/profile/audience");
  expect(audience.matching.map((f) => f.value).sort()).toEqual([
    "30 minutes",
    "A committed relationship",
    "Weeknights",
  ]);
  const home = await owner.get("me/home");
  expect(home).toMatchObject({
    search,
    candidate_settings: saved,
    next_review_at: null,
    gate: { verification, conflicts: [], missing: [] },
    introduction: { proposal: null },
  });
  if (saved && step !== "search-paused")
    expect(home.gate?.confirmation?.has_reason_wording).toBe(false);
  expect(!!home.readiness_expires_at).toBe(step === "looking");
  expect((await owner.get("me/candidates")).settings).toEqual(
    saved
      ? {
          gender: "woman",
          age: 30,
          smokes: "unknown",
          partners: ["man"],
          min_age: 28,
          max_age: 38,
          home_zone: "east",
          zones: ["central"],
          windows: ["mon_evening"],
          time_zone: "America/New_York",
        }
      : null,
  );
  if (step === "photo-private") {
    const { rows } = await pool.query(
      `SELECT state,appealed_at IS NOT NULL AS appealed,superseded_at IS NULL AS current
       FROM verification_attempts WHERE member_id=$1 ORDER BY attempt`,
      [owner.owner],
    );
    expect(rows).toEqual([
      { state: "failed_capture", appealed: true, current: false },
      { state: "pass", appealed: false, current: true },
    ]);
  }
  if (step === "reconfirm") {
    expect(home.pause_choices).toBeNull();
    const { rows } = await pool.query(
      "SELECT reconfirmed_at FROM readiness WHERE member_id=$1",
      [owner.owner],
    );
    expect(rows).toEqual([{ reconfirmed_at: null }]);
  }
}

// The normal deletion worker verifies erasure. Also record counts for the
// tables used in this particular journey, without exporting identifiers.
export async function deletionCounts() {
  const tables = [
    "sessions",
    "profiles",
    "permissions",
    "interviews",
    "turns",
    "facts",
    "report_runs",
    "report_sections",
    "member_photos",
    "verification_checks",
    "verification_attempts",
    "candidate_settings",
    "readiness",
    "private_pauses",
    "first_ready",
    "simulated_processor_handles",
  ];
  const {
    rows: [counts],
  } = await pool.query<Record<string, number>>(
    `SELECT
      (SELECT count(*)::int FROM members WHERE id=$1 AND suspended AND deleted_at IS NOT NULL) AS suspended_tombstones,
      (SELECT count(*)::int FROM safety_reports WHERE reporter_id=$1 AND category='scam') AS retained_scam_reports,
      (SELECT count(*)::int FROM deletion_receipts WHERE member_id=$1 AND reconciled_at IS NOT NULL) AS reconciled_receipts,
      (SELECT count(*)::int FROM processor_deletions p JOIN deletion_receipts d ON d.id=p.receipt_id
       WHERE d.member_id=$1 AND acknowledged_at IS NOT NULL) AS acknowledged_processors,
      ${tables.map((t) => `(SELECT count(*)::int FROM ${t} WHERE member_id=$1) AS ${t}`).join(",")}`,
    [apiFor("A").owner],
  );
  expect(counts).toEqual({
    suspended_tombstones: 1,
    retained_scam_reports: 1,
    reconciled_receipts: 1,
    acknowledged_processors: 5,
    ...Object.fromEntries(tables.map((t) => [t, 0])),
  });
  return counts;
}
