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
  stop: false | "matching" | "sharing",
): AskDecision {
  const snapshot = {
    fact_id: f.fact_id,
    expected_uses: { matching: f.use_for_matching, sharing: f.share_allowed },
  };
  if (stop)
    return {
      label: stop === "matching" ? "Stop matching" : "Stop sharing",
      path: "me/permissions/revoke",
      body: { expected_profile_revision, ...snapshot, purpose: stop },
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
  let minutes = goal.minutes;
  const travel = facts.find((f) => f.field === "travel_limit");
  const purposeRef = (f: Fact) => token("edit", `purpose:${f.fact_id}`);
  if (goal.purpose && !input.context_ref)
    return answer(
      input,
      "J04",
      "unavailable",
      ["Choose a detail in Review to check its sharing and matching settings."],
      "/review#sharing",
    );
  // A short-lived, stateless continuation. Bind the proposed number to
  // the same member, limit and permissions without saving a draft.
  function tripRef(n: number) {
    const prefix = n.toString(16).padStart(2, "0");
    return prefix + token("edit", `trip:${travel?.fact_id}:${n}`).slice(2);
  }
  if (input.context_ref) {
    if (input.expected_revision !== revision) fail("STALE", 409);
    const chosen = facts.find(
      (f) => token("read", f.fact_id) === input.context_ref,
    );
    const proposed = parseInt(input.context_ref.slice(0, 2), 16);
    if (goal.purpose) {
      const selected = facts.find((f) => purposeRef(f) === input.context_ref);
      if (!selected) fail("STALE", 409);
      subject = selected.field;
    } else if (
      travel &&
      proposed > 0 &&
      proposed <= 240 &&
      tripRef(proposed) === input.context_ref
    ) {
      if (goal.trip !== "date" && goal.trip !== "commute") fail("STALE", 409);
      if (goal.trip === "date") {
        subject = "travel_limit";
        minutes = proposed;
      }
    } else if (chosen) {
      // An explicitly named detail replaces the previous task. A vague
      // follow-up can only use the current, owner-bound selection.
      if (goal.trip !== "commute") subject ??= chosen.field;
    } else {
      const prior = actions.find((a) => token(a) === input.context_ref);
      if (!prior) fail("STALE", 409);
      if (action === "read") action = prior;
    }
  }

  // A commute policy answer carries no fact, permission or continuation.
  // A subsequent bare number must ask which trip the member means.
  if (goal.trip === "commute")
    return answer(
      input,
      "J04",
      "answer",
      [
        "Your commute stays private. It isn’t shown in your portrait or used for matching.",
        goal.action === "edit"
          ? "I can’t edit your commute here. Your date travel limit stays unchanged."
          : "Your date travel limit stays unchanged.",
      ],
      "/review#memory",
    );
  if (goal.trip === "date" && !minutes) subject = "travel_limit";
  if (goal.trip === "unspecified" && minutes && subject !== "travel_limit") {
    if (!travel || subject)
      return answer(
        input,
        "J04",
        "unavailable",
        ["Review your date travel limit before changing it."],
        "/review#correct",
      );
    const view = answer(
      input,
      "J04",
      "clarify",
      [`Is ${minutes} minutes for your commute or travel to a date?`],
      "/review#correct",
    );
    const ref = { context_ref: tripRef(minutes), expected_revision: revision };
    return {
      ...view,
      ...ref,
      expires_at: new Date(expiry(travel)).toISOString(),
      options: [
        { ...ref, label: "My commute", text: "My commute" },
        { ...ref, label: "Travel for dates", text: "For a date" },
      ],
    };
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

  if (goal.purpose) {
    if (!matching || !wording) fail("STALE", 409);
    if (goal.purpose === "matching")
      view.direct = `/review#matching-${f.fact_id}`;
    view.kind = "decision";
    view.decision = command(f, revision, wording, goal.purpose);
    lines.push(
      goal.purpose === "matching"
        ? `Stop using ${label.toLowerCase()} for matching? The approved line stays in your portrait.`
        : "Stop sharing this wording? Matching stays on.",
    );
    if (goal.purpose === "matching" && f.strength === "requirement")
      lines.push("Your search will pause until you review this requirement.");
    lines.push("A pending introduction may close for review.");
    return view;
  }

  if (action === "edit") {
    if (f.field === "travel_limit") {
      if (goal.previous !== undefined && f.value !== `${goal.previous} minutes`)
        fail("STALE", 409);
      if (!minutes) {
        view.kind = "clarify";
        lines.push("What travel limit would you like, in minutes?");
      } else if (f.value === `${minutes} minutes`) {
        view.unchanged_travel_minutes = minutes;
        lines.unshift(
          `Your date travel limit is already ${minutes} ${minutes === 1 ? "minute" : "minutes"}. Nothing changed.`,
        );
      } else {
        view.kind = "draft";
        view.travel = {
          minutes,
          expected_profile_revision: revision,
          text: `I can travel ${minutes} minutes.`,
        };
        const consequence = matching
          ? "Saving will withdraw matching for this limit until you confirm again."
          : "Matching will stay off unless you confirm this limit for matching.";
        lines.push(
          `Change your private travel limit from ${f.value} to ${minutes} minutes? ${consequence} Your portrait won’t include it.`,
        );
      }
    } else if (matching && wording) {
      const ref = { context_ref: purposeRef(f), expected_revision: revision };
      view.kind = "clarify";
      view.context_ref = ref.context_ref;
      lines.unshift("Do you want to change sharing or matching?");
      view.options = [
        { ...ref, label: "Sharing", text: "Sharing" },
        { ...ref, label: "Matching", text: "Matching" },
      ];
      return view;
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
    view.decision = command(f, revision, wording, "sharing");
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
