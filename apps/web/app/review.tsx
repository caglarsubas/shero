"use client";

import { useEffect, useState, useRef } from "react";
import {
  LockClosedIcon,
  CheckCircledIcon,
  Pencil2Icon,
  ArrowRightIcon,
} from "@radix-ui/react-icons";
import type {
  Profile,
  Fact,
  Preview,
} from "../../../packages/contracts/interview";
import type { Report } from "../../../packages/contracts/report";
import { Essentials } from "./essentials";
import { essentialFields } from "../../../packages/contracts/interview";
import { reasonChoice, sharedReason } from "../../../packages/domain/reasons";
import {
  timeScoped,
  unnamedDuration,
  hasAnotherDuration,
  isCommute,
} from "../../../packages/domain/interview";
import { ExactWording, expectedUses } from "./exact-wording";
import "./private-review.css";
import {
  effectiveDeadline,
  MemoryDates,
  MemoryStatus,
  deadlineControls,
} from "./memory";
import { ReasonReview } from "./reason-review";
import { useCurrent } from "./introductions";
import "./source-dates.css";
import { Recap, PortraitButton } from "./review-summary";
import { ReportStatus } from "./reflection";
import { SpokenCorrection } from "./voice";
import {
  Issue,
  keepSubmitVisible,
  Next,
  Confirm,
  readable,
  request,
  useApp,
} from "./shared";

type Update = (profile: Profile, sourceChanged?: boolean) => void;
type Row = {
  fact: Fact;
  revision: number;
  today?: string;
  update: Update;
  edit: () => void;
};

const dcDay = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  dateStyle: "medium",
});
const dcTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  timeStyle: "short",
});

function SourceDates({ fact }: { fact: Fact }) {
  const expiry = new Date(fact.source_expires_at);
  return (
    <div className="source-dates small">
      <dl>
        <div>
          <dt>Source saved</dt>
          <dd>
            <time dateTime={fact.source_saved_at}>
              {dcDay.format(new Date(fact.source_saved_at))}
            </time>
          </dd>
        </div>
        <div>
          <dt>Last confirmed</dt>
          <dd>
            {fact.confirmed_at ? (
              <time dateTime={fact.confirmed_at}>
                {dcDay.format(new Date(fact.confirmed_at))}
              </time>
            ) : (
              "Pending"
            )}
          </dd>
        </div>
        <div>
          <dt>Expires</dt>
          <dd>
            <time dateTime={fact.source_expires_at}>
              {dcDay.format(expiry)}, {dcTime.format(expiry)} DC
            </time>
          </dd>
        </div>
      </dl>
      <p>
        Confirming won’t extend this date. Choose Correct to replace your answer
        or Forget to remove it now.
      </p>
    </div>
  );
}

function UseEnd({
  fact,
  purpose,
}: {
  fact: Fact;
  purpose: "matching" | "sharing";
}) {
  return (
    <p className="use-end">
      {purpose === "matching" ? "Matching" : "Sharing"}{" "}
      {effectiveDeadline(fact, purpose)}
    </p>
  );
}

// Local to this review. A fact can move between the lead and the index
// without discarding its draft or adding it to another fact's payload.
type ReviewDraft = {
  matching?: boolean;
  firm?: boolean;
  match?: string;
  share?: string;
};
type Drafts = Record<string, ReviewDraft>;

// Grant changes and expiry can occur without a new source revision.
function retainDrafts(drafts: Drafts, before: Fact[], after: Fact[]): Drafts {
  const next: Drafts = {};
  for (const fact of after) {
    const id = fact.fact_id;
    if (!drafts[id]) continue;
    const previous = before.find((row) => row.fact_id === id);
    if (
      previous?.revision === fact.revision &&
      previous.source_turn_id === fact.source_turn_id &&
      previous.confirmed === fact.confirmed &&
      previous.can_match === fact.can_match &&
      previous.strength === fact.strength &&
      previous.use_for_matching === fact.use_for_matching &&
      previous.share_allowed === fact.share_allowed &&
      previous.matching_until === fact.matching_until &&
      previous.sharing_until === fact.sharing_until &&
      previous.matching_expired === fact.matching_expired &&
      previous.sharing_expired === fact.sharing_expired
    )
      next[id] = drafts[id];
  }
  return next;
}
type Save = (
  id: string,
  work: () => Promise<Profile>,
  message: (saved: Fact) => string,
  affectsReport?: boolean,
  draft?: ReviewDraft,
) => void;
function Detail({
  fact,
  revision,
  today,
  update,
  edit,
  save,
  masked,
  draft,
  change,
}: Row & {
  save: Save;
  masked: boolean;
  draft?: ReviewDraft;
  change: (patch: ReviewDraft) => void;
}) {
  const { run, write, busy } = useApp();
  const matching = draft?.matching ?? fact.use_for_matching;
  const firm = draft?.firm ?? fact.strength === "requirement";
  const [options, setOptions] = useState(false);
  const [preview, setPreview] = useState<"sharing" | "matching">();
  const wording = fact.share_allowed
    ? fact.approved_wording
    : fact.suggested_wording;
  const dates = deadlineControls(
    fact,
    today,
    matching,
    !!wording,
    draft,
    change,
  );
  const { fact_id, share_allowed: shared, use_for_matching: matched } = fact;
  const expected_profile_revision = revision;
  const snapshot = { fact_id, expected_uses: expectedUses(fact) };
  const strength = firm ? "requirement" : "preference";
  const changed =
    matching !== matched ||
    strength !== fact.strength ||
    (matching && dates.matchChanged);
  const matchingDraft =
    changed || dates.matchChanged
      ? { matching, firm, match: dates.match }
      : undefined;
  const sharingDraft = dates.shareChanged ? { share: dates.share } : undefined;
  const conflict = /clarification/i.test(fact.value);
  const joint =
    matching &&
    !matched &&
    shared &&
    wording &&
    sharedReason(fact.field, wording);
  const deadline =
    preview === "matching"
      ? `If you confirm, matching ${effectiveDeadline(fact, "matching", dates.match, "sentence")}.`
      : `If you approve, sharing ${effectiveDeadline(fact, "sharing", dates.share, "sentence")}.`;
  const trigger = useRef<HTMLButtonElement>(null);
  const matchTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (masked) setPreview(undefined);
  }, [masked]);
  function dismiss() {
    setPreview(undefined);
    const control = preview === "matching" ? matchTrigger : trigger;
    requestAnimationFrame(() => control.current?.focus());
  }
  function submit(disclose: boolean) {
    setPreview(undefined);
    save(
      fact_id,
      () => {
        // A portrait decision uses the saved matching choice, even if the
        // member has unsaved changes in the private matching controls.
        if (disclose && !shared && reasonChoice(fact))
          return write<Profile>("me/profile/sharing", {
            expected_profile_revision,
            ...snapshot,
            approved_wording: wording,
            sharing_end: dates.edits.sharing_end,
          });
        return write<Profile>("me/profile/confirm", {
          expected_profile_revision,
          facts: [
            {
              ...snapshot,
              strength: disclose ? fact.strength : strength,
              use_for_matching: disclose ? matched : matching,
              share_allowed: disclose || shared,
              approved_wording: disclose ? wording : fact.approved_wording,
              matching_end: disclose ? undefined : dates.edits.matching_end,
              sharing_end: disclose ? dates.edits.sharing_end : undefined,
            },
          ],
        });
      },
      (saved) => {
        if (disclose && shared)
          return "Sharing date saved. Matching hasn’t changed.";
        if (
          disclose &&
          saved.share_allowed &&
          saved.approved_wording === wording
        )
          return (
            "Wording approved. Matching is still " +
            (saved.use_for_matching ? "on." : "off.")
          );
        if (!disclose && saved.use_for_matching !== matched)
          return (
            fact.label +
            " for matching " +
            (saved.use_for_matching ? "on." : "off.") +
            " Your portrait wording hasn’t changed."
          );
        return "Saved. Review your current choices below.";
      },
      !disclose && (firm || fact.strength === "requirement"),
      disclose ? matchingDraft : sharingDraft,
    );
  }
  function revoke(purpose: "matching" | "sharing") {
    save(
      fact_id,
      () =>
        write<Profile>("me/permissions/revoke", {
          ...snapshot,
          expected_profile_revision,
          purpose,
        }),
      (saved) =>
        purpose === "matching"
          ? "Matching stopped. Portrait wording is " +
            (saved.share_allowed ? "still approved." : "off.")
          : "Sharing stopped. Matching is still " +
            (saved.use_for_matching ? "on." : "off."),
      false,
      purpose === "matching" ? sharingDraft : matchingDraft,
    );
  }
  return (
    <section
      className="fact"
      id={`fact-${fact_id}`}
      tabIndex={-1}
      aria-label={fact.label}
    >
      <div className="source-paper">
        <div className="row">
          <strong>Your words</strong>
          <svg viewBox="0 0 91 25" width="90" height="25" aria-hidden="true">
            <circle cx="71" cy="11" r="8" fill="#ed553b" />
            <path
              d="M1 22 Q16 24 29 12 C53 -9 58 11 39 20 C23 27 31 11 56 11 C82 10 84 3 80 5 M65 16 Q81 13 90 15"
              stroke="currentColor"
              strokeWidth="1.2"
              fill="none"
            />
          </svg>
        </div>
        <p>“{fact.quote}”</p>
      </div>
      <div className="row fact-meta">
        <div>
          <span>{fact.label} · </span>
          <h2 tabIndex={-1}>{fact.value}</h2>
        </div>
        <button type="button" className="text" onClick={edit}>
          <Pencil2Icon aria-hidden />
          Correct
        </button>
      </div>
      {!fact.can_match && (
        <div className="review-use">
          <div className="row">
            <strong>Matching</strong>
            <span>Off</span>
          </div>
          <p>
            {timeScoped(fact.value)
              ? fact.strength === "requirement"
                ? "Your earlier requirement is on hold. Correct or forget this answer before resuming your search."
                : "Your longer-term plans are open. Shero won’t use this as a requirement."
              : fact.uncertain
                ? "Correct this answer before matching."
                : "Shero doesn’t use private details to look."}
          </p>
        </div>
      )}
      {fact.can_match && (
        <section
          className="review-use"
          id={`matching-${fact_id}`}
          aria-label={`Matching · ${fact.label}`}
          tabIndex={-1}
        >
          <div className="row">
            <strong>Matching</strong>
            <span>
              {changed
                ? matched
                  ? "Currently on"
                  : "Currently off"
                : matched
                  ? "On"
                  : "Off"}{" "}
              · {fact.strength === "requirement" ? "Requirement" : "Preference"}
            </span>
          </div>
          {matched ? (
            <>
              <UseEnd fact={fact} purpose="matching" />
              <button
                type="button"
                className="text"
                disabled={busy}
                onClick={() => revoke("matching")}
              >
                Stop using for matching
              </button>
            </>
          ) : (
            <>
              {!changed && <p>Shero won’t use this to find someone.</p>}
              <div className="matching-options row">
                <label>
                  <input
                    type="checkbox"
                    checked={matching}
                    onChange={(e) => change({ matching: e.target.checked })}
                  />{" "}
                  Use for matching
                </label>
                {!matching && !firm && wording && !changed && (
                  <button
                    type="button"
                    className="text"
                    aria-expanded={options}
                    onClick={() => setOptions(!options)}
                  >
                    Matching options
                  </button>
                )}
              </div>
            </>
          )}
          {(matching || options || !wording || firm || changed) && (
            <label>
              <input
                type="checkbox"
                checked={firm}
                onChange={(e) => change({ firm: e.target.checked })}
              />
              Make this a requirement
            </label>
          )}
          {firm && !matching && (
            <p>
              Search pauses while this requirement is off. Review it before
              continuing.
            </p>
          )}
          {changed && (
            <p className="draft-use">
              <strong>Unsaved</strong>
              {" · "}
              {!matching
                ? "Matching will stay off."
                : dates.invalidMatch
                  ? "Check the matching date."
                  : matched && strength === fact.strength
                    ? "Save to update the matching date."
                    : firm
                      ? "Save to make this a requirement."
                      : "Save to use this as a preference."}
              {matching && dates.matchChanged && !dates.invalidMatch && (
                <>
                  {" "}
                  Matching{" "}
                  {effectiveDeadline(fact, "matching", dates.match, "sentence")}
                  .
                </>
              )}
            </p>
          )}
          {!conflict && changed && (
            <button
              type="button"
              data-testid="confirm-fact"
              ref={matchTrigger}
              className="solid"
              aria-haspopup={joint ? "dialog" : undefined}
              disabled={busy || dates.invalidMatch}
              onClick={() => (joint ? setPreview("matching") : submit(false))}
            >
              {joint
                ? "Preview matching"
                : fact.confirmed
                  ? "Save matching"
                  : matching
                    ? "Confirm for matching"
                    : "Confirm privately"}
            </button>
          )}
        </section>
      )}
      <div className="review-use">
        <div className="row">
          <strong>In my portrait</strong>
          <span>{shared ? "Approved" : "Off"}</span>
        </div>
        {wording && !conflict ? (
          <>
            {shared ? (
              <UseEnd fact={fact} purpose="sharing" />
            ) : (
              <p>Suggested wording · Not shared</p>
            )}
            {dates.shareChanged && (
              <p className="draft-use">
                <strong>Unsaved sharing date</strong>
                {dates.invalidShare
                  ? " · Check date"
                  : ` · Sharing ${effectiveDeadline(fact, "sharing", dates.share, "sentence")}.`}
              </p>
            )}
            {shared && dates.shareChanged && (
              <button
                type="button"
                className={changed ? "secondary" : "solid"}
                disabled={busy || dates.invalidShare}
                onClick={() => submit(true)}
              >
                Save sharing date
              </button>
            )}
            <p className="wording-line">“{wording}”</p>
            {shared ? (
              <button
                type="button"
                className="text"
                disabled={busy}
                onClick={() => revoke("sharing")}
              >
                Stop sharing
              </button>
            ) : (
              <button
                type="button"
                className={changed ? "secondary" : "solid"}
                ref={trigger}
                aria-haspopup="dialog"
                disabled={busy || dates.invalidShare}
                onClick={() => setPreview("sharing")}
              >
                Preview exact wording <ArrowRightIcon aria-hidden />
              </button>
            )}
            {preview && !masked && (
              <ExactWording
                fact={fact}
                wording={wording}
                deadline={deadline}
                enableMatching={preview === "matching"}
                close={dismiss}
                approve={() => submit(preview === "sharing")}
              />
            )}
          </>
        ) : (
          <p>
            <LockClosedIcon aria-hidden />{" "}
            {fact.private_only
              ? "Private only. This detail stays in your review."
              : timeScoped(fact.value)
                ? "Only you can see this answer."
                : fact.uncertain
                  ? "Clarify this answer before Shero can use it."
                  : "Never in your portrait. Only you can see this detail."}
          </p>
        )}
      </div>
      <MemoryStatus fact={fact} />
      <MemoryDates
        fact={fact}
        today={today}
        matching={matching}
        sharing={!!wording}
        firm={firm}
        dates={dates}
      />
      <div className="actions">
        {!conflict && !fact.confirmed && !changed && (
          <button
            type="button"
            data-testid="confirm-fact"
            ref={matchTrigger}
            disabled={busy}
            onClick={() => submit(false)}
          >
            Confirm privately
          </button>
        )}
        <Confirm
          label="Forget"
          title="Forget this detail?"
          detail="This removes the fact and its evidence from your profile, withdraws its uses and refreshes any dependent draft."
          action={() =>
            run(async () => {
              update(
                await write<Profile>("me/profile/forget", {
                  expected_profile_revision,
                  fact_id,
                }),
                true,
              );
            }, "Detail removed")
          }
        />
      </div>
      <p className="small">
        {fact.confirmed
          ? "Confirmed"
          : fact.uncertain
            ? "Uncertain"
            : "Suggestion"}{" "}
        ·{" "}
        {conflict
          ? "Correct this detail before approving it."
          : "Only you can see the source."}
      </p>
      <SourceDates fact={fact} />
    </section>
  );
}
function Correct({
  profile,
  update,
  close,
  selectedFact,
  voice,
  grant,
}: {
  profile: Profile;
  update: Update;
  close: () => void;
  selectedFact?: Fact;
  voice: boolean;
  grant: () => void;
}) {
  const { write, run } = useApp();
  const [text, setText] = useState("");
  const [trip, setTrip] = useState<"ask" | "commute">();
  const [clarifyCommute, setClarifyCommute] = useState(false);
  const [unchanged, setUnchanged] = useState<string>();
  const commuteSelected = selectedFact && isCommute(selectedFact);
  const commuteEditor = commuteSelected || clarifyCommute || trip === "commute";
  const duration = unnamedDuration(text, commuteSelected);
  const currentTravel = profile.review.facts.find(
    (f) => f.field === "travel_limit",
  );
  const [route, setRoute] = useState<"hide" | "forget">();
  const routeQuestion = /remove (?:my )?(?:running )?route/i.test(text);
  function revise(value: string) {
    setText(value);
    setClarifyCommute(false);
    setTrip(undefined);
    setRoute(undefined);
  }
  const [preview, setPreview] = useState<Preview>();
  const [selected, setSelected] = useState<string[]>([]);
  const travelOnly =
    preview?.changes.length === 1 &&
    preview.changes[0].field === "travel_limit";
  const commuteOnly =
    preview?.changes.length === 1 &&
    isCommute({
      field: preview.changes[0].field,
      value: preview.changes[0].after,
    });
  const focus = useRef<HTMLTextAreaElement>(null);
  const tripMessage = useRef<HTMLParagraphElement>(null);
  const changes = useRef<HTMLHeadingElement>(null);
  const expected_profile_revision = profile.profile_revision;
  useEffect(() => {
    if (preview || unchanged) {
      // Bring the new content above Safari's floating controls. Start at
      // the heading so long previews still show the first change.
      changes.current?.focus({ preventScroll: true });
      changes.current?.scrollIntoView({ block: "start", behavior: "instant" });
    } else if (trip) {
      // The submit button has just left the DOM. Focus the question
      // before its two choices and bring the whole group into view.
      tripMessage.current?.focus({ preventScroll: true });
      tripMessage.current?.parentElement?.scrollIntoView({
        block: "center",
        behavior: "instant",
      });
    } else {
      const field = focus.current;
      field?.focus();
      // Keep the current trip beside the input when the whole form fits.
      // On short keyboards keepSubmitVisible takes care of the field instead.
      const form = field?.form;
      if (
        commuteSelected &&
        form &&
        form.offsetHeight < (window.visualViewport?.height ?? innerHeight)
      ) {
        form.scrollIntoView({ block: "center", behavior: "instant" });
      }
    }
  }, [preview, trip, commuteSelected, unchanged]);

  function previewText(dateLimit?: number) {
    if (
      !dateLimit &&
      duration &&
      (commuteSelected ||
        (currentTravel && hasAnotherDuration(profile.review.facts)))
    ) {
      setTrip("ask");
      return;
    }
    run(async () => {
      let draft: Preview;
      try {
        draft = await write<Preview>("me/edits/preview", {
          expected_profile_revision,
          // Only fill in a missing subject. Keep a complete statement, any
          // other requested edits and the server's prior-value checks intact.
          text:
            dateLimit && unnamedDuration(text)
              ? `I can travel ${dateLimit} minutes.`
              : text,
          ...(routeQuestion && { route_action: route }),
        });
      } catch (error) {
        if (error instanceof Issue) {
          if (error.code === "TRAVEL_UNCHANGED" && currentTravel) {
            setTrip(undefined);
            setUnchanged(
              `Your date travel limit is already ${currentTravel.value.replace(/^1 minutes$/, "1 minute")}. Nothing changed.`,
            );
            return;
          }
          if (error.code === "COMMUTE_UNCHANGED") {
            setTrip(undefined);
            setUnchanged("That’s already your commute. Nothing changed.");
            return;
          }
        }
        if (
          error instanceof Issue &&
          error.code === "CLARIFY_CHANGE" &&
          (commuteSelected ||
            (/\bcommute\b/i.test(text) && profile.review.facts.some(isCommute)))
        ) {
          setClarifyCommute(true);
          focus.current?.focus();
          return;
        }
        throw error;
      }
      setSelected(draft.changes.map((change) => change.fact_id));
      setPreview(draft);
    });
  }

  return (
    <section className="note">
      {unchanged ? (
        <h2 tabIndex={-1} data-orb ref={changes} className="changes-heading">
          {unchanged}
        </h2>
      ) : !preview ? (
        <form
          ref={keepSubmitVisible}
          className="correction-form"
          onSubmit={(e) => {
            e.preventDefault();
            previewText();
          }}
        >
          {selectedFact && !commuteSelected && (
            <p>
              {selectedFact.label} · {selectedFact.value}
            </p>
          )}
          <SpokenCorrection
            key={commuteEditor ? "commute" : "other"}
            chooseSample={commuteEditor}
            voice={voice}
            draft={text}
            grant={grant}
            apply={(value) => {
              revise(value);
              focus.current?.focus();
            }}
          />
          <label>
            What should I change?
            <textarea
              data-orb
              ref={focus}
              value={text}
              maxLength={500}
              required
              rows={3}
              placeholder={
                commuteSelected
                  ? "My commute is 20 minutes."
                  : selectedFact?.field === "travel_limit"
                    ? "I can travel 30 minutes for a date."
                    : "Enter the change in one sentence."
              }
              aria-invalid={clarifyCommute || undefined}
              aria-describedby={
                [
                  commuteSelected && "commute-source",
                  clarifyCommute && "commute-help",
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              onChange={(e) => revise(e.target.value)}
            />
          </label>
          {commuteSelected && (
            <p id="commute-source">Private commute · {selectedFact.value}</p>
          )}
          {clarifyCommute ? (
            <p id="commute-help" role="alert">
              How long is your commute? Try “My commute is 20 minutes.” Nothing
              changed.
            </p>
          ) : commuteSelected ? (
            <p className="small">
              Name your commute and give the new time in minutes. Nothing
              changes until you confirm.
            </p>
          ) : (
            <p className="small">
              Try “I can meet on weeknights” or “I no longer want a committed
              relationship.” Changing your goal closes a pending offer. Nothing
              changes until you confirm.
            </p>
          )}
          {routeQuestion && (
            <fieldset>
              <legend>What should happen to your route?</legend>
              <label>
                <input
                  required
                  type="radio"
                  name="route"
                  checked={route === "hide"}
                  onChange={() => setRoute("hide")}
                />
                Keep the route private
              </label>
              <label>
                <input
                  type="radio"
                  name="route"
                  checked={route === "forget"}
                  onChange={() => setRoute("forget")}
                />
                Forget the route
              </label>
              <p className="small">
                Forgetting permanently removes the route and its evidence. The
                weekend activity stays.
              </p>
            </fieldset>
          )}
          {trip && duration ? (
            <div className="note">
              {currentTravel && (
                <p>Your date travel limit is still {currentTravel.value}.</p>
              )}
              {trip === "ask" ? (
                <>
                  <p ref={tripMessage} tabIndex={-1}>
                    Is {duration} minutes for your commute or travel to a date?
                  </p>
                  <div className="row">
                    <button type="button" onClick={() => setTrip("commute")}>
                      My commute
                    </button>
                    <button type="button" onClick={() => previewText(duration)}>
                      Travel for dates
                    </button>
                  </div>
                </>
              ) : (
                <p ref={tripMessage} tabIndex={-1}>
                  I can’t edit your commute from a number alone. Try “My commute
                  is {duration} minutes.” Nothing changed.
                </p>
              )}
              <button
                type="button"
                className="text"
                onClick={() => {
                  setTrip(undefined);
                }}
              >
                Edit my answer
              </button>
            </div>
          ) : (
            <Next
              type="submit"
              disabled={!text.trim() || (routeQuestion && !route)}
            >
              Preview changes
            </Next>
          )}
        </form>
      ) : (
        <>
          <h2 tabIndex={-1} data-orb ref={changes} className="changes-heading">
            Check your changes
          </h2>
          {preview.changes.map((change) => {
            const source = profile.review.facts.find(
              (f) => f.fact_id === change.fact_id,
            );
            return (
              <div key={change.fact_id}>
                <label>
                  <input
                    type="checkbox"
                    checked={selected.includes(change.fact_id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, change.fact_id]
                          : selected.filter((id) => id !== change.fact_id),
                      )
                    }
                  />
                  {commuteOnly
                    ? "Private commute"
                    : (source?.label ?? readable(change.field))}
                </label>
                <p>
                  Before · {change.before ?? "Unknown"}
                  <br />
                  After · <strong>{change.after}</strong>
                </p>
                {source && <p className="small">From “{source.quote}”</p>}
                {source?.strength === "requirement" && (
                  <p className="small">
                    Search stays paused until you review whether this new answer
                    is still a requirement.
                  </p>
                )}
                {commuteOnly ? (
                  <p className="small">
                    Your commute stays private. Your date travel limit stays
                    unchanged.
                    {change.affected_outputs.includes("pending_proposal") &&
                      " Saving will close your pending introduction."}
                    {change.affected_outputs.includes("private_report") &&
                      " Your private report may change."}
                  </p>
                ) : change.field === "travel_limit" ? (
                  <p className="small">
                    {change.before && /^\d+ minutes$/.test(change.before)
                      ? `Saving will replace your ${change.before.replace(" minutes", "-minute")} limit.`
                      : "Saving will set your travel limit."}{" "}
                    Confirm{" "}
                    {change.after === "1 minutes" ? "1 minute" : change.after}{" "}
                    separately to use it for matching.
                    {change.affected_outputs.includes("pending_proposal") &&
                      " Saving will close your pending introduction."}
                    {change.affected_outputs.includes("private_report") &&
                      " Your private report may change."}
                    {travelOnly && " Other details stay as they were."}
                  </p>
                ) : (
                  <p className="small">
                    Affects{" "}
                    {change.affected_outputs.map(readable).join(", ") ||
                      "your private review"}
                    .
                  </p>
                )}
              </div>
            );
          })}
          {!travelOnly && !commuteOnly && (
            <p>
              Changed details need fresh approval before matching or sharing.
              Other details stay as they were.
            </p>
          )}
          <Next
            disabled={selected.length === 0}
            onClick={() =>
              run(async () => {
                update(
                  await write<Profile>(`me/edits/${preview.edit_id}/confirm`, {
                    expected_profile_revision,
                    fact_ids: selected,
                  }),
                  true,
                );
              }, "Selected changes saved")
            }
          >
            Confirm selected changes
          </Next>
        </>
      )}
      <div className="row correction-actions">
        {unchanged && (
          <button type="button" onClick={() => setUnchanged(undefined)}>
            Edit
          </button>
        )}
        {preview && (
          <button type="button" onClick={() => setPreview(undefined)}>
            Revise
          </button>
        )}
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </section>
  );
}

type ReviewProps = {
  initial: Profile;
  report: Report | null;
  voice: boolean;
};

export function Review(props: ReviewProps) {
  const [sharing] = useState(() => location.hash === "#sharing");
  useEffect(() => {
    function followHash() {
      if (sharing !== (location.hash === "#sharing")) location.reload();
    }
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, [sharing]);
  return sharing ? (
    <ReasonReview initial={props.initial} />
  ) : (
    <Details {...props} />
  );
}

function focusSource(id: string, saved = false) {
  const row = document.getElementById(id);
  if (!row) return;
  if (saved) {
    const heading = row.querySelector<HTMLElement>(".fact-meta h2");
    const review = row.closest(".private-review");
    const receipt = review?.querySelector(".review-receipt");
    if (heading && receipt && review) {
      heading.focus({ preventScroll: true });
      // Skip a long index, but keep the page heading for a single answer.
      const anchor = review.querySelector(".recap") ? receipt : review;
      anchor.scrollIntoView({ block: "start" });
      return;
    }
  }
  row.focus({ preventScroll: true });
  row.scrollIntoView({
    block: id.startsWith("matching-") ? "center" : "start",
  });
}
function detailId(hash: string) {
  return /^#(?:fact|matching)-(.+)$/.exec(hash)?.[1] ?? "";
}
function Details({ initial, report, voice }: ReviewProps) {
  const { run } = useApp();
  const [allowed, setAllowed] = useState(voice);
  const [invalid, setInvalid] = useState(false);
  const [selected, setSelected] = useState(() => detailId(location.hash));
  const [destination, setDestination] = useState(location.hash);
  const [result, setResult] = useState<{
    id: string;
    text: string;
    uncertain: boolean;
  }>();
  const [drafts, setDrafts] = useState<Drafts>({});

  const [profile, setProfile] = useState(initial);
  // The server's clock governs expiry. A turn can expire without a
  // revision change before the worker sweeps it. Never replace a newer
  // local save or apply an open draft against another snapshot.
  const { value: checked, fallback } = useCurrent(initial, "me/profile");
  const stale =
    invalid ||
    checked.profile_revision > profile.profile_revision ||
    (checked.profile_revision === profile.profile_revision &&
      (checked.review.facts.length < profile.review.facts.length ||
        checked.review.facts.some((fresh) => {
          const saved = profile.review.facts.find(
            (f) => f.fact_id === fresh.fact_id,
          );
          return (
            !saved ||
            fresh.matching_expired !== saved.matching_expired ||
            fresh.sharing_expired !== saved.sharing_expired
          );
        })));
  const staleHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (stale) staleHeading.current?.focus();
  }, [stale]);
  const [status, setStatus] = useState(report);
  const [editing, setEditing] = useState<Fact | true>();
  const correctButton = useRef<HTMLButtonElement>(null);
  const correctionReturn = useRef<string | null>(null);
  useEffect(() => {
    function follow(event?: HashChangeEvent) {
      // Read the destination from the event. A router may restore the
      // preceding history entry while a native dialog is closing.
      const hash = event ? new URL(event.newURL).hash : location.hash;
      const id = detailId(hash);
      if (event && location.hash !== hash && id)
        history.replaceState(history.state, "", hash);
      if (hash === "#correct") setEditing(true);
      if (id || hash === "#memory") {
        setResult(undefined);
        setEditing(undefined);
        setSelected(id);
        setDestination(hash);
        if (hash === "#memory") focusSource("memory");
      }
      if (hash === "#permissions") location.replace("/permissions");
    }
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  // A selected row moves from the memory list into the lead position.
  // Restore focus after React has mounted the new node.
  useEffect(() => {
    if (
      selected &&
      location.hash === destination &&
      detailId(destination) === selected
    )
      focusSource(destination.slice(1));
  }, [selected, destination]);
  useEffect(() => {
    if (selected && result?.id === selected)
      focusSource(`fact-${selected}`, true);
  }, [selected, result]);
  // The editor replaces the detail. A frame scheduled by the save handler
  // can run before React has mounted the corrected row.
  useEffect(() => {
    const target = correctionReturn.current;
    if (editing || fallback || target === null) return;
    correctionReturn.current = null;
    if (target && document.getElementById(target)) focusSource(target);
    else correctButton.current?.focus();
  }, [editing, fallback]);
  const close = () => {
    const id = editing && editing !== true ? editing.fact_id : undefined;
    correctionReturn.current = id ? `fact-${id}` : "";
    setEditing(undefined);
    if (id) setSelected(id);
  };
  const update: Update = (result, sourceChanged) => {
    setResult(undefined);
    setDrafts((current) =>
      retainDrafts(current, profile.review.facts, result.review.facts),
    );
    setProfile(result);
    if (editing) close();
    if (sourceChanged) {
      setStatus(null);
      request<Report | null>("me/report/status")
        .then(setStatus)
        .catch(() => setStatus(null));
    }
  };
  const save: Save = (id, work, message, affectsReport, draft) =>
    run(async () => {
      setResult(undefined);
      let next: Profile;
      let uncertain = false;
      try {
        next = await work();
      } catch (error) {
        if (!(error instanceof Issue)) throw error;
        if (error.code === "STALE" || error.status === 404) {
          setInvalid(true);
          return;
        }
        if (error.code !== "OFFLINE" && error.status < 500) throw error;
        // Lost acknowledgements must never trigger a second disclosure.
        uncertain = true;
        try {
          next = await request<Profile>("me/profile", {
            signal: AbortSignal.timeout(10000),
          });
        } catch {
          setInvalid(true);
          return;
        }
      }
      const saved = next.review.facts.find((f) => f.fact_id === id);
      if (!saved || next.profile_revision < profile.profile_revision) {
        setInvalid(true);
        return;
      }
      update(next, affectsReport);
      // Only the other purpose can remain a draft on this saved detail.
      setDrafts((current) => {
        const retained = { ...current };
        if (draft && !uncertain) retained[id] = draft;
        else delete retained[id];
        return retained;
      });
      setSelected(id);
      setResult({
        id,
        uncertain,
        text: uncertain
          ? "We couldn’t confirm that save. Sharing is " +
            (saved.share_allowed ? "on" : "off") +
            " and matching is " +
            (saved.use_for_matching ? "on." : "off.")
          : message(saved),
      });
    });
  const { review } = profile;
  // Ask links to memory without disclosing whether the member has a
  // commute. Resolve the shortcut only from the current owner's review.
  const commute = destination === "#memory" && review.facts.find(isCommute);
  const lead =
    review.facts.find((f) => f.fact_id === selected) ??
    review.facts.find(
      (f) =>
        essentialFields.some((field) => f.field === field) &&
        (!f.confirmed || !f.use_for_matching || f.uncertain),
    ) ??
    review.facts.find((f) => !f.confirmed) ??
    review.facts[0];
  function detail(fact: Fact) {
    return (
      <Detail
        key={`${fact.fact_id}-${profile.profile_revision}`}
        draft={drafts[fact.fact_id]}
        change={(patch) => {
          setResult(undefined);
          setDrafts((current) => ({
            ...current,
            [fact.fact_id]: { ...current[fact.fact_id], ...patch },
          }));
        }}
        fact={fact}
        masked={!!fallback}
        save={save}
        today={
          checked.profile_revision >= profile.profile_revision
            ? checked.today_dc
            : profile.today_dc
        }
        revision={profile.profile_revision}
        update={update}
        edit={() => setEditing(fact)}
      />
    );
  }
  if (stale)
    return (
      <div className="private-review">
        <div className="kicker">About me · Your review</div>
        <h1 tabIndex={-1} ref={staleHeading}>
          Your review has changed
        </h1>
        <p role="status">
          An answer or permission expired or changed elsewhere. We’ve hidden the
          old review. Check your current details before making changes.
        </p>
        <a
          className="primary"
          href="/review"
          onClick={(event) => {
            // Dropping a fragment alone can leave WebKit on the stale page.
            event.preventDefault();
            history.replaceState(history.state, "", "/review");
            location.reload();
          }}
        >
          Refresh review
        </a>
      </div>
    );
  const showResult = !editing && result && result.id === lead?.fact_id;
  const content = (
    <>
      <div className="private-review">
        <div className="row review-heading">
          <span>
            <LockClosedIcon aria-hidden /> Only you
          </span>
          {!showResult && !editing && !fallback && <PortraitButton editorial />}
        </div>
        <h1 tabIndex={-1}>What I heard</h1>
        {!editing && <Recap facts={review.facts} />}
        <div className="review-receipt">
          <div className="review-result" role="status">
            {showResult && (
              <>
                {!result.uncertain && <CheckCircledIcon aria-hidden />}
                {result.text}
              </>
            )}
          </div>
          {showResult && !fallback && <PortraitButton editorial />}
        </div>
        {!editing && lead && detail(lead)}
      </div>
      {!editing && <Essentials profile={profile} saved={update} />}
      {(review.uncertain.length > 0 || review.skipped.length > 0) && (
        <div className="summary">
          {review.uncertain.length > 0 && (
            <p>
              <strong>Uncertain</strong> ·{" "}
              {review.uncertain.map(readable).join(", ")}
            </p>
          )}
          {review.skipped.length > 0 && (
            <p>
              <strong>Skipped</strong> · {review.skipped.join(", ")}
            </p>
          )}
        </div>
      )}
      {!editing && (
        <div className="actions">
          <button
            type="button"
            data-orb
            ref={correctButton}
            onClick={() => setEditing(true)}
          >
            <Pencil2Icon aria-hidden /> Change a detail
          </button>
        </div>
      )}
      {editing && (
        <Correct
          voice={allowed}
          grant={() => setAllowed(true)}
          profile={profile}
          update={update}
          selectedFact={editing === true ? undefined : editing}
          close={close}
        />
      )}
      <div className="next-setup">
        <a className="text" href="/permissions">
          See approved uses
        </a>
        <a className="text" href="/setup/photos">
          Photos and verification
        </a>
        <a className="text" href="/communities">
          Communities
        </a>
      </div>
      <ReportStatus initial={status} key={status?.report_revision ?? "empty"} />
      <div className="row">
        <h2 id="memory" tabIndex={-1}>
          What Shero remembers
        </h2>
        <span className="small">{review.pending_fact_ids.length} to check</span>
      </div>
      {commute && !editing && (
        <div className="actions">
          <button
            type="button"
            className="text"
            onClick={() => setEditing(commute)}
          >
            <Pencil2Icon aria-hidden /> Correct my commute
          </button>
        </div>
      )}
      <p className="small">
        These are your answers and corrections. Feedback after a date stays
        separate. Keep a detail private by leaving both matching and sharing
        off.
      </p>
      {lead && !editing && (
        <a className="text" href={`#fact-${lead.fact_id}`}>
          Back to {lead.label.toLowerCase()}
        </a>
      )}
      {!review.facts.length && (
        <p>Use Change a detail to add your first answer.</p>
      )}
      {!editing && (
        <div className="private-review memory-list">
          {review.facts.filter((f) => f !== lead).map(detail)}
        </div>
      )}
      <section id="permissions" tabIndex={-1}>
        <h2>What I’ll use to look</h2>
        {review.matching.length ? (
          review.facts
            .filter((fact) => fact.use_for_matching && fact.confirmed)
            .map((fact) => (
              <p key={fact.fact_id}>
                {fact.label} · {fact.value} ({fact.strength})
              </p>
            ))
        ) : (
          <p>No matching permissions yet.</p>
        )}
      </section>
      <section>
        <h2>What another person may see</h2>
        {review.portrait.length ? (
          <blockquote>
            {review.portrait.map((phrase) => (
              <span key={phrase} style={{ display: "block" }}>
                {phrase}
              </span>
            ))}
          </blockquote>
        ) : (
          <p>No portrait wording approved.</p>
        )}
        {!editing && !fallback && (
          <PortraitButton label="Check wording and photos" />
        )}
      </section>
      <section>
        <h2>What stays private</h2>
        <p>
          Original answers and any reflection are private. Only the exact
          wording above could appear in a portrait.
        </p>
        {review.facts
          .filter((f) => !f.share_allowed)
          .map((fact) => (
            <p key={fact.fact_id}>
              <LockClosedIcon aria-hidden /> {fact.label} ·{" "}
              {fact.use_for_matching ? "Matching only" : "Private only"}
            </p>
          ))}
      </section>
      <a href="/home" className="primary">
        Return Home
      </a>
    </>
  );
  // Keep unfinished inputs mounted while a foreground check is in progress.
  return (
    <>
      {fallback}
      <div hidden={!!fallback}>{content}</div>
    </>
  );
}
