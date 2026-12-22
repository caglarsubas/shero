import type { AskDecision, AskInput, AskResult } from "../contracts/ask";
import type { Fact } from "../contracts/interview";
import {
  permittedWording,
  projectMatching,
  projectPortrait,
} from "../domain/interview";
import { reasonChoice, runningDifference } from "../domain/reasons";
import {
  answer,
  labels,
  type ReviewGoal,
  type Subject,
} from "../providers/ask";
import { digest } from "../providers/local";
import { type Ctx, fail } from "./core";
import { getProfile } from "./interview";

const zone = "America/New_York";
const date = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: zone,
});
const time = new Intl.DateTimeFormat("en-US", {
  timeStyle: "short",
  timeZone: zone,
});

// As on S04, an inclusive DC date ends at the following local midnight.
// A shorter source lifetime always wins, including exact daytime cutoffs.
function deadline(purpose: string, source: string, grant: string | null) {
  const end = Math.min(
    Date.parse(source),
    grant ? Date.parse(grant) : Infinity,
  );
  const sourceLimit = end === Date.parse(source);
  if (date.format(end) !== date.format(end - 1))
    return `${purpose} through ${date.format(end - 1)}.${
      sourceLimit ? " This detail expires at midnight DC time." : ""
    }`;
  return `${purpose} ends ${date.format(end)} at ${time.format(end)} DC${
    sourceLimit ? " when this detail expires" : ""
  }.`;
}

function command(
  f: Fact,
  expected_profile_revision: number,
  wording: string,
  stop: boolean,
): AskDecision {
  const snapshot = {
    fact_id: f.fact_id,
    expected_uses: { matching: f.use_for_matching, sharing: f.share_allowed },
  };
  if (stop)
    return {
      label: "Stop sharing",
      path: "me/permissions/revoke",
      body: { expected_profile_revision, ...snapshot, purpose: "sharing" },
      wording,
    };
  const label = "Share this wording";
  if (reasonChoice(f))
    return {
      label,
      path: "me/profile/sharing",
      body: {
        expected_profile_revision,
        ...snapshot,
        approved_wording: wording,
        sharing_end: null,
      },
      wording,
    };
  return {
    label,
    path: "me/profile/confirm",
    body: {
      expected_profile_revision,
      facts: [
        {
          ...snapshot,
          strength: f.strength,
          use_for_matching: f.use_for_matching,
          share_allowed: true,
          approved_wording: wording,
          sharing_end: null,
        },
      ],
    },
    wording,
  };
}

const actions = ["read", "share", "withdraw", "edit"] as const;
const questions = {
  read: "What would someone see about my",
  share: "Share my",
  withdraw: "Stop sharing my",
  edit: "Change my",
};

export async function reviewAnswer(
  ctx: Ctx,
  input: AskInput,
  goal: ReviewGoal,
): Promise<AskResult> {
  const profile = await getProfile(ctx);
  const revision = profile.profile_revision;
  const facts = profile.review.facts.filter(
    (f): f is Fact & { field: Subject } => Object.hasOwn(labels, f.field),
  );
  // Bind a clarification to one owner, task and current choices, even if
  // permission expiry did not trigger a profile revision. No stored session.
  const token = (action: ReviewGoal["action"], id?: string) =>
    digest(
      JSON.stringify([
        ctx.owner,
        revision,
        action,
        id,
        facts.map((f) => [
          f.fact_id,
          f.revision,
          f.source_expires_at,
          f.share_allowed,
          f.sharing_until,
          f.use_for_matching,
          f.matching_until,
        ]),
      ]),
    );
  let subject = goal.subject;
  let action = goal.action;
  if (input.context_ref) {
    if (input.expected_revision !== revision) fail("STALE", 409);
    const chosen = facts.find(
      (f) => token("read", f.fact_id) === input.context_ref,
    );
    if (chosen) {
      // An explicitly named detail replaces the previous task. A vague
      // follow-up can only use the current, owner-bound selection.
      subject ??= chosen.field;
    } else {
      const prior = actions.find((a) => token(a) === input.context_ref);
      if (!prior) fail("STALE", 409);
      if (action === "read") action = prior;
    }
  }

  const current = facts.filter((f) =>
    subject
      ? f.field === subject
      : action === "withdraw"
        ? f.share_allowed
        : action === "share"
          ? !!f.suggested_wording
          : true,
  );
  if (current.length > 1) {
    const view = answer(
      input,
      "J04",
      "clarify",
      ["Which detail do you mean?"],
      "/review",
    );
    view.expected_revision = revision;
    view.context_ref = token(action);
    view.options = current.map((f) => ({
      label: labels[f.field],
      text: `${questions[action]} ${labels[f.field].toLowerCase()}`,
      context_ref: token("read", f.fact_id),
      expected_revision: revision,
    }));
    view.expires_at = new Date(
      Math.min(...current.map((f) => expiry(f))),
    ).toISOString();
    return view;
  }
  const f = current[0];
  if (!f)
    return answer(
      input,
      "J04",
      "unavailable",
      ["I can’t check that detail. Review your current choices directly."],
      "/review",
    );
  const label = labels[f.field];
  const matching = projectMatching([f]).length > 0;
  const wording = projectPortrait([f])[0] ?? null;
  const end = f.source_expires_at;
  const recipient =
    "A reviewer and the person you’re introduced to may see the approved line in your portrait.";
  const lines = wording
    ? [recipient, deadline("Sharing", end, f.sharing_until)]
    : [`Nothing about ${label.toLowerCase()} is shared.`];
  const matchingStatus = matching
    ? deadline("Matching", end, f.matching_until)
    : "Matching is off.";
  lines.push(matchingStatus);
  const view = answer(input, "J04", "answer", lines, "/review#sharing");
  view.sharing = {
    label,
    matching,
    matching_status: matchingStatus,
    wording,
    matching_until: matching ? f.matching_until : null,
    sharing_until: wording ? f.sharing_until : null,
    source_expires_at: end,
  };
  view.context_ref = token("read", f.fact_id);
  view.expected_revision = revision;
  view.expires_at = new Date(expiry(f)).toISOString();

  if (action === "edit") {
    if (f.field === "travel_limit") {
      if (goal.previous !== undefined && f.value !== `${goal.previous} minutes`)
        fail("STALE", 409);
      if (!goal.minutes) {
        view.kind = "clarify";
        lines.push("What travel limit would you like, in minutes?");
      } else {
        view.kind = "draft";
        view.travel = {
          minutes: goal.minutes,
          expected_profile_revision: revision,
          text: `I can travel ${goal.minutes} minutes.`,
        };
        const consequence = matching
          ? "Saving will withdraw matching for this limit until you confirm again."
          : "Matching will stay off unless you confirm this limit for matching.";
        lines.push(
          `Change your private travel limit from ${f.value} to ${goal.minutes} minutes? ${consequence} Your portrait won’t include it.`,
        );
      }
    } else {
      view.kind = "clarify";
      lines.push(
        "Would you like to change the sharing choice or correct the underlying answer? Use Review for a correction.",
      );
    }
    view.direct = "/review#correct";
    return view;
  }
  if (action === "withdraw" && wording) {
    view.kind = "decision";
    view.decision = command(f, revision, wording, true);
    lines.push(
      "Stop sharing this wording? Matching stays unchanged. A pending introduction may close for review.",
    );
  }
  if (action === "share" && !wording) {
    const suggested = f.suggested_wording;
    if (!suggested || !permittedWording(f, suggested)) {
      view.kind = "unavailable";
      lines.push("This detail has no eligible portrait wording.");
      return view;
    }
    view.kind = "decision";
    view.decision = command(f, revision, suggested, false);
    const reason = reasonChoice(f);
    if (!reason && permittedWording(f, `${suggested}.`))
      view.alternative = command(f, revision, `${suggested}.`, false);
    // The preview labels the suggestion as unshared. Put the audience,
    // deadline and consequences together before the decision.
    lines.splice(0, 1, recipient, deadline("If approved, sharing", end, null));
    if (reason) {
      lines.push(
        "If both of you qualify and approve the wording, a shared reason may appear.",
        reason.reason,
      );
      if (f.field === "running_day")
        lines.push("Or you might see this difference.", runningDifference);
    }
    lines.push(
      "Your original answer stays private. Matching stays unchanged. A pending introduction may close for review.",
    );
  }
  return view;
}

function expiry(f: Fact) {
  return Math.min(
    Date.parse(f.source_expires_at),
    f.use_for_matching && f.matching_until
      ? Date.parse(f.matching_until)
      : Infinity,
    f.share_allowed && f.sharing_until ? Date.parse(f.sharing_until) : Infinity,
  );
}
