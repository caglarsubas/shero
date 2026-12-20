"use client";

import { useEffect, useState, useRef } from "react";
import {
  LockClosedIcon,
  CheckCircledIcon,
  Pencil2Icon,
} from "@radix-ui/react-icons";
import type {
  Profile,
  Fact,
  Preview,
} from "../../../packages/contracts/interview";
import type { Report } from "../../../packages/contracts/report";
import { Essentials } from "./essentials";
import { MemoryDates, MemoryStatus, useDeadlines } from "./memory";
import { ReasonReview } from "./reason-review";
import { useCurrent } from "./introductions";
import "./source-dates.css";
import { Recap, PortraitButton } from "./review-summary";
import { ReportStatus } from "./reflection";
import { SpokenCorrection } from "./voice";
import {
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

function Detail({ fact, revision, today, update, edit }: Row) {
  const { run, write, busy } = useApp();
  const [matching, setMatching] = useState(fact.use_for_matching);
  const [share, setShare] = useState(fact.share_allowed);
  const [firm, setFirm] = useState(fact.strength === "requirement");
  const dates = useDeadlines(fact, today, matching, share);
  const fact_id = fact.fact_id;
  const expected_profile_revision = revision;
  const strength = firm ? "requirement" : "preference";
  const changed =
    matching !== fact.use_for_matching ||
    share !== fact.share_allowed ||
    strength !== fact.strength ||
    Object.keys(dates.edits).length > 0;
  const confirmed = fact.confirmed;
  const conflict = /clarification/i.test(fact.value);
  const submit = () =>
    run(async () => {
      const result = await write<Profile>("me/profile/confirm", {
        expected_profile_revision,
        facts: [
          {
            fact_id,
            strength,
            use_for_matching: matching,
            share_allowed: share,
            approved_wording: share ? fact.suggested_wording : null,
            ...dates.edits,
          },
        ],
      });
      update(result, firm || fact.strength === "requirement");
      requestAnimationFrame(() => {
        const row = document.getElementById(`fact-${fact_id}`);
        row?.focus({ preventScroll: true });
        row?.scrollIntoView({ block: "start" });
      });
    }, `${fact.label} confirmed`);
  const revoke = (purpose: "matching" | "sharing") =>
    run(async () => {
      update(
        await write<Profile>("me/permissions/revoke", { fact_id, purpose }),
      );
    }, "Permission withdrawn");
  return (
    <section
      className="fact"
      id={`fact-${fact_id}`}
      tabIndex={-1}
      aria-label={fact.label}
    >
      <div className="row">
        <div className="kicker">{fact.label}</div>
        <span className="small">
          {confirmed ? (
            <>
              <CheckCircledIcon aria-hidden /> Confirmed
            </>
          ) : fact.uncertain ? (
            "Uncertain"
          ) : (
            "Suggestion"
          )}
        </span>
      </div>
      <h2>{fact.value}</h2>
      <p className="source">Your words · “{fact.quote}”</p>
      <SourceDates fact={fact} />
      <MemoryStatus fact={fact} />
      {fact.private_only && (
        <p className="small">
          <LockClosedIcon aria-hidden /> Private only
        </p>
      )}
      {fact.can_match && (
        <>
          <label>
            <input
              type="checkbox"
              checked={matching}
              onChange={(e) => setMatching(e.target.checked)}
            />
            Use for matching
          </label>
          <label>
            <input
              type="checkbox"
              checked={firm}
              onChange={(e) => setFirm(e.target.checked)}
            />
            Make this a requirement
          </label>
          {firm && !matching && (
            <p className="small">
              Search pauses while this requirement is off. Review it before
              continuing.
            </p>
          )}
        </>
      )}
      {fact.suggested_wording && (
        <label>
          <input
            type="checkbox"
            checked={share}
            onChange={(e) => setShare(e.target.checked)}
          />
          May share “{fact.suggested_wording}”
        </label>
      )}
      <MemoryDates
        fact={fact}
        today={today}
        matching={matching}
        sharing={share}
        firm={firm}
        dates={dates}
      />
      <div className="actions">
        {!conflict && (!confirmed || changed) && (
          <button
            type="button"
            data-testid="confirm-fact"
            disabled={busy || dates.invalidMatch || dates.invalidShare}
            className="solid"
            onClick={submit}
          >
            {confirmed ? "Save permissions" : "Confirm"}
          </button>
        )}
        <button type="button" onClick={edit}>
          Correct
        </button>
        <Confirm
          label="Forget"
          title={"Forget this detail?"}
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
      {fact.use_for_matching && (
        <button
          type="button"
          className="text"
          onClick={() => revoke("matching")}
        >
          Stop using for matching
        </button>
      )}
      {fact.share_allowed && (
        <button
          type="button"
          className="text"
          onClick={() => revoke("sharing")}
        >
          Stop sharing
        </button>
      )}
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
  const [route, setRoute] = useState<"hide" | "forget">();
  const routeQuestion = /remove (?:my )?(?:running )?route/i.test(text);
  function revise(value: string) {
    setText(value);
    setRoute(undefined);
  }
  const [preview, setPreview] = useState<Preview>();
  const [selected, setSelected] = useState<string[]>([]);
  const focus = useRef<HTMLTextAreaElement>(null);
  const changes = useRef<HTMLHeadingElement>(null);
  const expected_profile_revision = profile.profile_revision;
  useEffect(() => {
    if (preview) {
      // Bring the new content above Safari's floating controls. Start at
      // the heading so long previews still show the first change.
      changes.current?.focus({ preventScroll: true });
      changes.current?.scrollIntoView({ block: "start", behavior: "instant" });
    } else focus.current?.focus();
  }, [preview]);

  function previewText() {
    run(async () => {
      const draft = await write<Preview>("me/edits/preview", {
        expected_profile_revision,
        text,
        ...(routeQuestion && { route_action: route }),
      });
      setSelected(draft.changes.map((change) => change.fact_id));
      setPreview(draft);
    });
  }

  return (
    <section className="note">
      {!preview ? (
        <form
          ref={keepSubmitVisible}
          className="correction-form"
          onSubmit={(e) => {
            e.preventDefault();
            previewText();
          }}
        >
          {selectedFact && (
            <p>
              {selectedFact.label} · {selectedFact.value}
            </p>
          )}
          <SpokenCorrection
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
              placeholder="I can travel 30 minutes."
              onChange={(e) => revise(e.target.value)}
            />
          </label>
          <p className="small">
            Try “I can meet on weeknights” or “I no longer want a committed
            relationship.” Changing your goal closes a pending offer. Nothing
            changes until you confirm.
          </p>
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
          <Next
            type="submit"
            disabled={!text.trim() || (routeQuestion && !route)}
          >
            Preview changes
          </Next>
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
                  {source?.label ?? readable(change.field)}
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
                <p className="small">
                  Affects{" "}
                  {change.affected_outputs.map(readable).join(", ") ||
                    "your private review"}
                  .
                </p>
              </div>
            );
          })}
          <p>
            Changed details need fresh approval before matching or sharing.
            Other details stay as they were.
          </p>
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
  const [sharing, setSharing] = useState(() => location.hash === "#sharing");
  useEffect(() => {
    function followHash() {
      if (sharing && location.hash !== "#sharing") location.reload();
      else setSharing(location.hash === "#sharing");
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

function Details({ initial, report, voice }: ReviewProps) {
  const [allowed, setAllowed] = useState(voice);
  const [profile, setProfile] = useState(initial);
  // The server's clock governs expiry. A turn can expire without a
  // revision change before the worker sweeps it. Never replace a newer
  // local save or apply an open draft against another snapshot.
  const { value: checked, fallback } = useCurrent(initial, "me/profile");
  const stale =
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
  useEffect(() => {
    if (location.hash === "#correct") setEditing(true);
    if (location.hash.startsWith("#fact-") || location.hash === "#memory") {
      const row = document.getElementById(location.hash.slice(1));
      row?.focus();
      row?.scrollIntoView({ block: "start" });
    }
    if (location.hash === "#permissions") location.replace("/permissions");
  }, []);
  const close = () => {
    setEditing(undefined);
    requestAnimationFrame(() => correctButton.current?.focus());
  };
  const update: Update = (result, sourceChanged) => {
    setProfile(result);
    if (editing) close();
    if (sourceChanged) {
      setStatus(null);
      request<Report | null>("me/report/status")
        .then(setStatus)
        .catch(() => setStatus(null));
    }
  };
  const { review } = profile;
  if (stale)
    return (
      <>
        <div className="kicker">About me · Your review</div>
        <h1 tabIndex={-1} ref={staleHeading}>
          Your review has changed
        </h1>
        <p role="status">
          An answer or permission expired or changed elsewhere. We’ve hidden the
          old review. Check your current details before making changes.
        </p>
        <a className="primary" href="/review">
          Refresh review
        </a>
      </>
    );
  const content = (
    <>
      <div className="kicker">About me · Your review</div>
      <h1 tabIndex={-1}>What I heard</h1>
      {!editing && <Recap facts={review.facts} />}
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
          <PortraitButton />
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
      <p className="small">
        These are your answers and corrections. Feedback after a date stays
        separate. Keep a detail private by leaving both matching and sharing
        off.
      </p>
      {!review.facts.length && (
        <p>Use Change a detail to add your first answer.</p>
      )}
      {review.facts.map((fact) => (
        <Detail
          key={[
            fact.fact_id,
            fact.revision,
            fact.confirmed_at,
            fact.use_for_matching,
            fact.share_allowed,
            fact.matching_until,
            fact.sharing_until,
            fact.strength,
          ].join("-")}
          fact={fact}
          today={
            checked.profile_revision >= profile.profile_revision
              ? checked.today_dc
              : profile.today_dc
          }
          revision={profile.profile_revision}
          update={update}
          edit={() => setEditing(fact)}
        />
      ))}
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
          <p>Your introduction portrait is empty.</p>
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
