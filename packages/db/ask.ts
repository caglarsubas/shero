import type { Routing } from "../providers/ask-engine";
import { askInput, type AskInput, type AskResult } from "../contracts/ask";
import { explainApprovedCard } from "../domain/candidates";
import {
  answer,
  type Intent,
  publicAnswer,
  resolveIntent,
} from "../providers/ask";
import { digest } from "../providers/local";
import { type getSetup, readiness, searchProjection } from "./account";
import { reviewAnswer } from "./ask-review";
import { type Ctx, clock, fail } from "./core";
import { getInterview } from "./interview";
import { planning } from "./meetings";
import { dcDay } from "../domain/meetings";
import { serviceOpen } from "./operations";
import { occupied } from "./pair-locks";
import { visibilityRoute } from "./privacy-visibility";
import { inspectProposal, recheckHint } from "./proposals";
import { setupChecks } from "./setup";
import { venueRoute } from "./venue";

type Setup = Awaited<ReturnType<typeof getSetup>>;
const timeZone = "America/New_York";
const hour = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  hourCycle: "h23",
  timeZone,
});
const day = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone });
const date = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone });

// Called under the same member and occupied-pair locks as the direct flows.
// Never run a command or create a receipt while resolving a request.
export async function resolveRequest(
  ctx: Ctx,
  setup: Setup,
  body: unknown,
  routing?: Routing,
): Promise<AskResult> {
  const input = askInput.parse(body);
  if (input.input_mode === "voice" && (!setup.can_interview || !setup.voice))
    fail("VOICE_PERMISSION", 403);
  const routed = setup.can_interview ? routing : undefined;
  const goal = routed?.goal ?? resolveIntent(input.text);
  if (input.context_ref && goal.journey !== "J04") fail("STALE", 409);
  const view = await project(ctx, setup, input, goal);
  const now = await clock(ctx.db);
  if (view.expires_at && Date.parse(view.expires_at) <= +now)
    fail("STALE", 409);
  return {
    ...view,
    server_time: now.toISOString(),
    router: routed?.router ?? "local",
    recheck_text: routed?.recheck_text,
  };
}

async function project(
  ctx: Ctx,
  setup: Setup,
  input: AskInput,
  goal: Intent,
): Promise<AskResult> {
  const j = goal.journey;
  if (j === "J02") {
    if (!setup.can_interview)
      return answer(
        input,
        j,
        "answer",
        [
          "Complete the protected account and consent steps first. Enter verification details only in Setup.",
        ],
        "/setup",
      );
    const finished = await reviewed(ctx);
    if (!finished)
      return answer(
        input,
        j,
        "answer",
        [
          "Finish your interview first. You can type without turning on voice. Photo checks come after review.",
        ],
        "/interview",
      );
    const c = await setupChecks(ctx);
    const next = !c.has_photo
      ? "Review your lead photo."
      : !c.account || !c.adult || !c.photo
        ? "Complete the protected account, age and photo checks."
        : !c.shared_photo
          ? "Choose whether to share your lead photo."
          : "Your setup checks are complete. Search still needs your separate decision.";
    return answer(input, j, "answer", [next], "/setup/photos#check-results");
  }
  if (!setup.can_interview) return publicAnswer(input);
  switch (j) {
    case "J03": {
      const i = await getInterview(ctx);
      if (!i || i.status === "finished")
        return answer(
          input,
          j,
          "answer",
          [
            i
              ? "Your interview is finished. You can review your choices."
              : "You haven’t started an interview.",
          ],
          i ? "/review" : "/interview",
        );
      return {
        ...answer(
          input,
          j,
          "answer",
          [
            i.status === "paused" ? "You paused here." : "Your saved question",
            i.prompt,
            "Continue by typing or choose voice yourself.",
          ],
          "/interview",
        ),
        expected_revision: i.revision,
      };
    }
    case "J04":
      return (await reviewed(ctx))
        ? reviewAnswer(ctx, input, goal)
        : answer(
            input,
            j,
            "unavailable",
            ["Finish the interview before checking your sharing choices."],
            "/interview",
          );
    case "J05": {
      const gate = (await reviewed(ctx)) ? await readiness(ctx) : null;
      const active = await occupied(ctx.db, ctx.owner);
      const current = await searchProjection(ctx, setup, gate, !!active);
      const status: Record<string, string> = {
        setup: "There are steps left before search.",
        paused: "Your search is paused.",
        looking: "Your search is active.",
        reconfirm: "Review your readiness before returning to search.",
      };
      const review = current.next_review_at;
      const view = answer(
        input,
        j,
        "answer",
        [
          active
            ? "You have a current introduction or connection."
            : status[current.search],
          review
            ? `Next review on ${date.format(Date.parse(review))} in DC. A review is not a promised introduction.`
            : "No next review date is confirmed.",
        ],
        "/home",
      );
      const deadlines = [review, current.readiness_expires_at].filter(
        (s): s is string => !!s,
      );
      if (deadlines.length) view.expires_at = deadlines.sort()[0];
      return view;
    }
    case "J06":
    case "J07":
    case "J08":
      return pairView(ctx, input, goal);
    case "J10": {
      const venue = await venueRoute(ctx, "GET", {});
      const lines = [
        venue.quiet
          ? venue.quiet === "require"
            ? "You currently require quieter places."
            : "You currently prefer quieter places."
          : "You haven’t saved a quieter venue preference. Review a suggestion in a private check-in first.",
        "This choice applies to venues only. It won’t change who you meet.",
      ];
      return {
        ...answer(
          input,
          j,
          venue.quiet ? "decision" : "answer",
          lines,
          venue.quiet ? "/me" : "/check-in",
        ),
        venue,
      };
    }
    case "J11": {
      const open = await serviceOpen(ctx.db);
      return answer(
        input,
        j,
        "answer",
        [
          setup.paused
            ? "Search is already paused. Returning takes a fresh readiness check."
            : "Pausing stops search and can close a pending introduction. It also silences alerts.",
          open
            ? "Your existing chat stays open. Agreed plans aren’t canceled."
            : "Your existing chat stays available to read. The service has paused sending and plan changes.",
          "Use Home to manage your pause choices.",
        ],
        "/home",
      );
    }
    case "J14": {
      const { history } = await visibilityRoute(
        ctx,
        "GET",
        "me/privacy/visibility",
        {},
      );
      // Group the current member’s authorized deliveries in DC time. Two
      // reviews can have identical content. Keep each row, never expose IDs.
      const deliveries: NonNullable<AskResult["deliveries"]> = [];
      for (const delivery of history) {
        const label = date.format(Date.parse(delivery.delivered_at));
        let group = deliveries.at(-1);
        if (group?.date !== label) {
          group = { date: label, entries: [] };
          deliveries.push(group);
        }
        group.entries.push({
          ordinal: group.entries.length + 1,
          audience:
            delivery.audience === "member" ? "Member introduction" : "Reviewer",
          contents: [
            ...delivery.items,
            `${delivery.photos} photo${delivery.photos === 1 ? "" : "s"}`,
          ].join(", "),
        });
      }
      return {
        ...answer(
          input,
          j,
          "answer",
          [
            deliveries.length
              ? "Delivery doesn’t mean someone read it. Current permissions are separate."
              : "There are no recorded deliveries. You can still check current permissions.",
          ],
          "/me",
        ),
        deliveries,
      };
    }
    default:
      return publicAnswer(input);
  }
}

async function reviewed({ db, owner }: Ctx) {
  return !!(
    await db.query(
      "SELECT FROM interviews WHERE member_id=$1 AND status='finished'",
      [owner],
    )
  ).rowCount;
}

async function pairView(
  ctx: Ctx,
  input: AskInput,
  goal: Extract<Intent, { journey: "J06" | "J07" | "J08" }>,
): Promise<AskResult> {
  const { db, owner } = ctx;
  const j = goal.journey;
  const unavailable = () =>
    answer(
      input,
      j,
      "unavailable",
      [
        j === "J06"
          ? "I can’t check a current introduction."
          : "I can’t confirm an active mutual connection right now.",
      ],
      "/home",
    );
  const pair = await occupied(db, owner);
  if (!pair) return unavailable();
  const check = await inspectProposal(db, pair.id, owner, "inspect");
  if (!check) return unavailable();
  const { offer, projection } = check;
  ctx.now = check.now;
  const other = offer.a === owner ? offer.b : offer.a;
  if (j === "J06") {
    // A read-only assistant must never be the first delivery. Only discuss
    // material the member could already see in an authorized card.
    if (offer.state !== "open" || !projection) return unavailable();
    const delivered = await db.query(
      "SELECT FROM privacy_disclosures WHERE member_id=$1 AND audience='member' AND receipt=$2",
      [other, digest(JSON.stringify([other, "member", offer.id]))],
    );
    if (
      !delivered.rowCount ||
      recheckHint(await clock(db), projection).recheck_soon
    )
      return unavailable();
    const card = projection.cards[offer.a === owner ? 0 : 1];
    const lines = explainApprovedCard(card).map((s) => s.detail);
    return {
      ...answer(input, j, "answer", lines, "/proposal"),
      expires_at: offer.expires_at.toISOString(),
    };
  }
  const connection_id = offer.connection_id;
  if (offer.state !== "connected" || !connection_id || !(await serviceOpen(db)))
    return unavailable();
  if (j === "J07") {
    // Connected cards no longer expose interests. Never fetch chat bodies.
    return {
      ...answer(
        input,
        j,
        "draft",
        [
          "The original card is no longer open, so here’s a neutral opener. I can’t read your chat or send this for you.",
        ],
        "/connection",
      ),
      connection_id,
      draft: "What’s something you’re looking forward to this week?",
    };
  }
  const { revision, windows, state, zones, offered } = await planning(ctx, {
    id: connection_id,
    other,
  });
  const choices = windows.filter((w) => {
    const instant = Date.parse(w.id);
    return (
      (!goal.day || day.format(instant).toLowerCase() === goal.day) &&
      (!goal.date || dcDay(new Date(instant)).endsWith(goal.date)) &&
      (!goal.hour || Number(hour.format(instant)) === goal.hour)
    );
  });
  const requested = [
    goal.day && goal.day[0].toUpperCase() + goal.day.slice(1),
    goal.date,
    goal.hour === 18 ? "from 6 pm" : goal.hour === 14 && "from 2 pm",
  ]
    .filter(Boolean)
    .join(" ");
  if (!choices.length || (goal.area && !zones.includes(goal.area)))
    return answer(
      input,
      j,
      "unavailable",
      [
        `No available window for ${requested} DC. Review the current options together.`,
      ],
      "/connection",
    );
  const missing =
    choices.length === 1
      ? goal.area
        ? "Review your selections."
        : "Choose an area."
      : goal.area
        ? "Choose a date."
        : "Choose a date and area.";
  const lines = [
    `${choices.length === 1 ? choices[0].label : requested ? `${requested} DC` : "Private draft only"}. ${missing}`,
    "Both of you still need to confirm.",
  ];
  if (state === "waiting") lines.push("Your earlier offer is unchanged.");
  if (state === "agreed") lines.push("Your existing agreement hasn’t changed.");
  return {
    ...answer(input, j, "draft", lines, "/connection"),
    connection_id,
    planning: {
      revision,
      windows: choices,
      state,
      zones,
      offered,
      selected_zone: goal.area,
    },
    expires_at: choices[0]?.id,
  };
}
