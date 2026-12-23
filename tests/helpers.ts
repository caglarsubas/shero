import type {
  Interview,
  Profile,
  Preview,
} from "../packages/contracts/interview";
import type { PhotoSetup, Community } from "../packages/contracts/setup";
import type { Report, ReportPreview } from "../packages/contracts/report";
import type { home, getSetup } from "../packages/db/account";
import {
  actorId,
  assertTest,
  prepareTest,
  seed,
} from "../packages/db/bootstrap";
import { execute } from "../packages/db/commands";
import { pool, transaction } from "../packages/db/core";

export const start = "2027-02-08T15:00:00Z";
export async function reset(realTime = false) {
  await prepareTest();
  await transaction(async (db) => {
    await assertTest(db);
    await db.query(
      "TRUNCATE members,local_clock,outbox,cost_entries,cost_holds,cost_alerts,cost_authorizations CASCADE",
    );
    if (!realTime)
      await db.query("INSERT INTO local_clock(instant) VALUES($1)", [start]);
  });
  await seed();
}
export async function advance(seconds: number) {
  await transaction(async (db) => {
    await assertTest(db);
    await db.query(
      "UPDATE local_clock SET instant=instant+$1*interval '1 second'",
      [seconds],
    );
  });
}

type StaffReply<P extends string> = P extends "operations/admin"
  ? import("../packages/contracts/administration").Administration
  : P extends "operations/hours"
    ? import("../packages/contracts/administration").ServiceHours
    : P extends "operations/costs"
      ? import("../packages/contracts/costs").Costs
      : P extends "operations/metrics"
        ? import("../packages/contracts/metrics").Metrics
        : P extends "operations/deletions"
          ? import("../packages/contracts/deletion").Deletions
          : P extends `operations/appeals${string}`
            ? import("../packages/contracts/operations").Appeals
            : import("../packages/contracts/operations").Operations;

type Reply<P extends string> = P extends "me/safety"
  ? import("../packages/contracts/fraud").SafetyRecord
  : P extends `safety/findings/${string}`
    ? import("../packages/contracts/fraud").Finding
    : P extends "safety/verification"
      ? import("../packages/contracts/setup").VerificationAppeals
      : P extends "me/profile/audience"
        ? import("../packages/db/portrait").Audience
        : P extends "me/profile/portrait"
          ? Awaited<
              ReturnType<
                typeof import("../packages/db/portrait").portraitPreview
              >
            >
          : P extends `operations${string}`
            ? StaffReply<P>
            : MemberReply<P>;
type MemberReply<P extends string> = P extends "me/venue-preference"
  ? import("../packages/contracts/venue").VenuePreference
  : P extends "me/connections"
    ? import("../packages/contracts/contact").History
    : P extends `connections/${string}/messages`
      ? import("../packages/contracts/contact").Chat
      : P extends `connections/${string}/plans`
        ? import("../packages/contracts/meetings").Planning
        : P extends `connections/${string}/outcomes`
          ? import("../packages/contracts/meetings").CheckIn
          : P extends `connections/${string}/evidence`
            ? import("../packages/contracts/evidence").Evidence
            : P extends "safety/cases"
              ? import("../packages/contracts/evidence").Cases
              : P extends `safety/cases/${string}`
                ? import("../packages/contracts/evidence").CaseDetail
                : P extends "me/candidates"
                  ? import("../packages/contracts/candidates").CandidateSettings
                  : P extends
                        | "me/introductions"
                        | `reviews/${string}/intent`
                        | `connections/${string}/close`
                    ? import("../packages/contracts/proposals").Introduction
                    : P extends `proposals/${string}`
                      ? import("../packages/contracts/proposals").ProposalView
                      : P extends "reviews" | `reviews/${string}`
                        ? import("../packages/contracts/proposals").ReviewQueue
                        : P extends "me/edits/voice"
                          ? { text: string }
                          : P extends
                                "me/photos" | "me/verification" | "me/values"
                            ? PhotoSetup
                            : P extends "me/communities"
                              ? Community
                              : P extends "me/controls" | "blocks"
                                ? import("../packages/db/controls").Controls
                                : P extends "safety/reports"
                                  ? { id: string }
                                  : P extends
                                        | "me/home"
                                        | "me/pause"
                                        | "me/pause/choices"
                                        | "me/resume"
                                        | "me/readiness"
                                    ? Awaited<ReturnType<typeof home>>
                                    : P extends
                                          | "me/consents"
                                          | "me/setup"
                                          | "invitations/redeem"
                                          | "waitlist"
                                      ? Awaited<ReturnType<typeof getSetup>>
                                      : P extends "me/edits/preview"
                                        ? Preview
                                        : P extends "me/report/edits/preview"
                                          ? ReportPreview
                                          : P extends
                                                | "me/report"
                                                | `me/report/${string}`
                                            ? Report | null
                                            : P extends
                                                  | "me/profile"
                                                  | `me/profile/${string}`
                                                  | "me/permissions/revoke"
                                                  | `me/edits/${string}/confirm`
                                              ? Profile
                                              : P extends `${string}/finish`
                                                ? Profile & {
                                                    report: Report | null;
                                                  }
                                                : P extends "help"
                                                  ? { ticket_id: string }
                                                  : Interview;

export function apiFor(actor: string) {
  const owner = actorId(actor);
  // Integration tests deliberately exercise transport inputs including malformed bodies.
  async function call<P extends string>(
    method: string,
    path: P,
    body: unknown,
    key?: string,
  ): Promise<Reply<P>> {
    return (
      await execute(owner, method, path, body, key ?? crypto.randomUUID())
    ).data as Reply<P>;
  }
  return {
    owner,
    get: <P extends string>(path: P) => call("GET", path, {}),
    post: <P extends string>(path: P, body: unknown, key?: string) =>
      call("POST", path, body, key),
    delete: async (path: string, body: unknown, key?: string) =>
      execute(owner, "DELETE", path, body, key ?? crypto.randomUUID()).then(
        (r) => r.data,
      ),
    async confirmReadiness() {
      const home = await call("GET", "me/home", {});
      return call("POST", "me/readiness", {
        expected_revision: home.gate?.confirmation?.revision,
        intent_current: true,
        can_meet: true,
      });
    },
    async countRuns() {
      return (
        await pool.query(
          "SELECT count(*)::int AS n FROM report_runs WHERE member_id=$1",
          [owner],
        )
      ).rows[0].n as number;
    },
  };
}
export type Api = ReturnType<typeof apiFor>;
export async function member(actor: string, report: boolean) {
  const api = apiFor(actor);
  if (!(await api.get("me/setup")).invited)
    await api.post("invitations/redeem", { code: "DC-LOCAL" });
  await api.post("me/consents", {
    adult: true,
    area: "dc",
    account_control: true,
    processing: true,
    research: false,
    report,
  });
  return api;
}

export async function setMeetingPreferences(api: Api) {
  const { profile_revision } = await api.get("me/candidates");
  return api.post("me/candidates", {
    expected_profile_revision: profile_revision,
    settings: {
      gender: "woman",
      partners: ["man", "woman"],
      age: 31,
      min_age: 28,
      max_age: 40,
      smokes: "unknown",
      home_zone: "central",
      zones: ["central"],
      windows: ["mon_evening"],
      time_zone: "America/New_York",
    },
  });
}
