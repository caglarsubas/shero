"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  LockClosedIcon,
  CalendarIcon,
  CheckIcon,
} from "@radix-ui/react-icons";
import type { ServiceHours } from "../../../packages/contracts/administration";
import type { Interview } from "../../../packages/contracts/interview";
import { Encounter } from "./artwork";
import {
  type Home,
  type Setup,
  Confirm,
  Modal,
  Next,
  useApp,
  focusHeading,
} from "./shared";
import { ReportStatus } from "./reflection";
import { ReadinessReview, ReasonNotice, SearchSetup } from "./search-setup";
import { CurrentStep, recheckOffer } from "./introduction";
import { LocalTime, useCurrent } from "./introductions";
import { AccessButton } from "./account-access";

export function Welcome({ signedIn }: { signedIn: () => void }) {
  const [actor, setActor] = useState("J");
  const [pending, setPending] = useState<{
    actor: string;
    challenge: string;
  }>();
  const { busy, run, write } = useApp();
  const opener = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!busy && restoreFocus.current) {
      restoreFocus.current = false;
      opener.current?.focus();
    }
  }, [busy]);
  function cancel() {
    if (!pending || busy) return;
    setPending(undefined);
    run(async () => {
      await write(
        "session/challenge",
        { challenge: pending.challenge },
        "DELETE",
      );
      restoreFocus.current = true;
    });
  }
  function login(chosen: string) {
    run(async () => {
      const { challenge, staff } = await write<{
        challenge: string;
        staff: boolean;
      }>("session/challenge", { actor: chosen });
      if (staff) {
        setPending({ actor: chosen, challenge });
        return;
      }
      await write("session", { challenge });
      signedIn();
    });
  }
  function approve(challenge: string) {
    setPending(undefined);
    run(async () => {
      const { approval } = await write<{ approval: string }>(
        "session/approval",
        { challenge },
      );
      await write("session", { challenge, approval });
      signedIn();
    });
  }
  return (
    <article className="welcome">
      {location.hash === "#session-ended" && (
        <p className="note" role="status">
          Your session ended. Sign in again to continue.
        </p>
      )}
      {location.hash === "#deleted" && (
        <p className="note" role="status">
          Account deleted. Sign in with that fictional identity to report a
          safety concern.
        </p>
      )}
      {location.pathname === "/join/community" && (
        <p className="small">
          You followed a community link. Joining the group is optional.
        </p>
      )}
      <Encounter />
      <div className="kicker">Washington, DC · By invitation</div>
      <h1>
        One introduction
        <br />
        <em>at a time.</em>
      </h1>
      <p>
        I’m Shero, your AI matchmaker. Type or try voice clips for about eight
        minutes, see what I heard, and choose what to share. A person reviews
        every proposed introduction.
      </p>
      <Next onClick={() => login("A")}>Start as member A</Next>
      <details>
        <summary>Try another local account</summary>
        <label>
          Fictional session
          <select
            disabled={busy}
            value={actor}
            onChange={(e) => setActor(e.target.value)}
          >
            <option value="J">Member J · Waiting for a match</option>
            <option value="I">Member I · Waitlist only</option>
            {Array.from("BCDEFGH").map((name) => (
              <option key={name} value={name}>
                Member {name} · Invited
              </option>
            ))}
            {[
              "reviewer",
              "organizer",
              "support",
              "safety",
              "backup",
              "reviewer2",
            ].map((role) => (
              <option key={role} value={role}>
                Staff · {role}
              </option>
            ))}
          </select>
        </label>
        <button
          ref={opener}
          type="button"
          disabled={busy}
          onClick={() => login(actor)}
        >
          Open session
        </button>
        {location.pathname !== "/join/community" && (
          <a className="text" href="/join/community">
            Try a community invitation
          </a>
        )}
      </details>
      <AccessButton recovery />
      {pending && (
        <Modal title="Staff sign-in" close={cancel}>
          <p>
            Confirm the second step for the <strong>{pending.actor}</strong>{" "}
            account.
          </p>
          <p className="small">
            This rehearsal simulates approval on another device. The request
            expires in two minutes.
          </p>
          <Next onClick={() => approve(pending.challenge)}>
            Confirm staff access
          </Next>
          <button type="button" className="text" onClick={cancel}>
            Cancel
          </button>
        </Modal>
      )}
      <p className="small">
        Use fictional answers only. Local sessions can’t make real introductions
        or verify anyone.
      </p>
    </article>
  );
}

export function IntakeHold() {
  return (
    <>
      <p className="kicker">Washington, DC · Local rehearsal</p>
      <h1>New interviews are paused</h1>
      <p>
        We need two available responders and an open service before you start.
        You can check again later.
      </p>
      <p>
        There are no staffed hours in this demo. You can still report a concern
        or manage your account.
      </p>
      <a className="primary" href="/join">
        Check again
      </a>
      <a className="text" href="/help/safety">
        Safety Center
      </a>
    </>
  );
}

export function Join({
  actor,
  fromLink,
}: {
  actor: string;
  fromLink: boolean;
}) {
  const { run, write } = useApp();
  const [code, setCode] = useState(actor === "I" ? "WAIT-LOCAL" : "DC-LOCAL");
  return (
    <>
      <p className="kicker">Washington, DC · Member {actor}</p>
      <h1 tabIndex={-1}>
        {fromLink ? "Your community invitation" : "Your invitation"}
      </h1>
      <p>
        {actor === "I"
          ? "Local places are full. This invitation lets you request an update only."
          : "You have a place in the DC rehearsal. A match isn’t guaranteed."}{" "}
        Your invitation won’t join a group or give you priority.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await write("invitations/redeem", { code, via_link: fromLink });
            location.assign("/setup");
          });
        }}
      >
        <label>
          Invitation code
          <input
            autoComplete="off"
            value={code}
            required
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
        <Next type="submit">Redeem invitation</Next>
      </form>
      <a className="text" href="/setup">
        No invitation? Request an update
      </a>
    </>
  );
}

export function SetupForm({ setup }: { setup: Setup }) {
  const { write, run, signOut, busy } = useApp();
  const [locked, setLocked] = useState(setup.adult === false);
  const [adult, setAdult] = useState(setup.adult);
  const [area, setArea] = useState(setup.area);
  const [account, setAccount] = useState(setup.account_control);
  const [processing, setProcessing] = useState(setup.processing);
  const [research, setResearch] = useState(setup.research);
  const [waitlisted, setWaitlisted] = useState(setup.waitlisted);
  const [update, setUpdate] = useState(false);
  const available = setup.admitted && area === "dc";
  if (locked)
    return (
      <>
        <h1 tabIndex={-1}>Shero is for adults only</h1>
        <p>You can’t start an interview or join the waitlist.</p>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </>
    );
  if (waitlisted)
    return (
      <>
        <p className="kicker">Local waitlist</p>
        <h1>Request saved</h1>
        <p>
          Your fictional account is on the list for a capacity update. No date
          is scheduled. No real message will be sent.
        </p>
      </>
    );
  return (
    <>
      <p className="kicker">Before we start · Member {setup.actor}</p>
      <h1>Let’s check the basics.</h1>
      <p className="small">
        This rehearsal is for adults in Washington, DC. The checks here are
        simulated.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const choice = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
            "value",
          );
          run(async () => {
            const result = await write<Setup>("me/consents", {
              area,
              adult,
              account_control: account,
              processing: available && processing,
              research: available && research,
            });
            if (result.can_interview) {
              if (result.from_link && !setup.processing) {
                location.assign("/communities");
                return;
              }
              if (choice === "later") {
                location.assign("/home");
                return;
              }
              if (choice === "basics") {
                location.assign("/interview?start=basics");
                return;
              }
              const interview = await write<Interview>("interviews", {});
              location.assign(
                interview.status === "finished"
                  ? "/review"
                  : choice === "talk"
                    ? "/interview#talk"
                    : "/interview",
              );
            } else if (result.can_waitlist && update) {
              await write("waitlist", { opt_in: true });
              setWaitlisted(true);
            } else location.reload();
          });
        }}
      >
        <label>
          <input
            type="checkbox"
            required
            checked={account}
            onChange={(e) => setAccount(e.target.checked)}
          />
          I control this local account
        </label>
        <fieldset>
          <legend>Where do you live?</legend>
          <label>
            <input
              type="radio"
              name="area"
              required
              checked={area === "dc"}
              onChange={() => setArea("dc")}
            />
            Washington, DC
          </label>
          <label>
            <input
              type="radio"
              name="area"
              checked={area === "outside"}
              onChange={() => setArea("outside")}
            />
            Outside DC
          </label>
        </fieldset>
        <fieldset>
          <legend>How old are you?</legend>
          <label>
            <input
              type="radio"
              name="adult"
              required
              checked={adult === true}
              onChange={() => setAdult(true)}
            />
            18 or older
          </label>
          <label>
            <input
              type="radio"
              name="adult"
              checked={adult === false}
              onChange={() => setAdult(false)}
            />
            Under 18
          </label>
        </fieldset>
        {adult === false ? (
          <>
            <p role="status" className="note">
              Shero is for adults only. Confirming this will lock this account
              out of the interview and waitlist.
            </p>
            <Next
              onClick={() =>
                run(async () => {
                  await write("me/consents", { adult: false });
                  setLocked(true);
                  focusHeading();
                })
              }
            >
              Confirm under 18
            </Next>
          </>
        ) : (
          adult &&
          area &&
          (available ? (
            <section>
              <h2>Your choices</h2>
              <p>
                Local software simulates Shero’s AI. It saves accepted answers
                for review for up to 90 days. Human reviewers would see only
                permitted details. Simulated voice, private reflection and
                alerts are optional. Training is off. You can withdraw in Help.
              </p>
              <a
                className="text"
                href="/privacy"
                target="_blank"
                rel="noreferrer"
              >
                Read the privacy policy (new tab)
              </a>
              <label>
                <input
                  type="checkbox"
                  required
                  checked={processing}
                  onChange={(e) => setProcessing(e.target.checked)}
                />
                I agree to service processing
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={research}
                  onChange={(e) => setResearch(e.target.checked)}
                />
                Allow research on fictional responses (optional)
              </label>
              {setup.from_link && !setup.processing ? (
                <Next type="submit">Continue to community choices</Next>
              ) : (
                <>
                  <p className="small">
                    Allow about eight minutes. You can switch between typing and
                    voice clips at any time.
                  </p>
                  <Next type="submit">Start typing</Next>
                  <button
                    type="submit"
                    value="basics"
                    className="text"
                    disabled={busy}
                  >
                    Try the short form
                  </button>
                  <div className="actions">
                    <button type="submit" value="talk" disabled={busy}>
                      Talk
                    </button>
                    <button
                      type="submit"
                      value="later"
                      className="text"
                      disabled={busy}
                    >
                      Come back later
                    </button>
                  </div>
                </>
              )}
            </section>
          ) : (
            <section>
              <h2>
                {area === "outside" ? "We’re only in DC" : "No place reserved"}
              </h2>
              <p>
                We don’t have a date for more places. You can request an update
                using just this local account. No message will be sent.
              </p>
              <label>
                <input
                  type="checkbox"
                  required
                  checked={update}
                  onChange={(e) => setUpdate(e.target.checked)}
                />
                Let me know when a place opens
              </label>
              <Next type="submit">Join waitlist</Next>
            </section>
          ))
        )}
      </form>
    </>
  );
}

function PauseChoices({
  choices,
  save,
}: {
  choices: NonNullable<Home["pause_choices"]>;
  save: (seeingSomeone: boolean, checkIn: boolean) => void;
}) {
  const { busy } = useApp();
  const { seeing_someone, check_in } = choices;
  const [editing, setEditing] = useState(false);
  const saved = seeing_someone || !!check_in;
  const [seeing, setSeeing] = useState(seeing_someone);
  const [check, setCheck] = useState(!!check_in);
  const date =
    check_in &&
    new Intl.DateTimeFormat("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(check_in.day));
  return (
    <section
      className="note"
      aria-label="Pause choices"
      id="pause-choices"
      tabIndex={-1}
    >
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Optional · Only you
      </div>
      {saved && !editing ? (
        <>
          <h2>
            {check_in?.due ? "How’s your break going?" : "While you’re away"}
          </h2>
          {seeing_someone && <p>You’re seeing someone.</p>}
          {check_in?.due ? (
            <>
              <p>
                Stay paused for as long as you like. If you want to return,
                check your details below.
              </p>
              <div className="actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => save(seeing_someone, false)}
                >
                  Dismiss check-in
                </button>
              </div>
            </>
          ) : check_in ? (
            <p>
              Your private check-in will appear here for one week from{" "}
              <time dateTime={check_in.day}>{date}</time> (DC).
            </p>
          ) : (
            <p>No check-in scheduled.</p>
          )}
          <p className="small">
            No messages or alerts about this break. Returning to setup clears
            these choices.
          </p>
          <div className="actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(true)}
            >
              Edit pause choices
            </button>
            <button
              type="button"
              className="text"
              disabled={busy}
              onClick={() => save(false, false)}
            >
              Clear pause choices
            </button>
          </div>
        </>
      ) : (
        <>
          <h2>While you’re away</h2>
          <p className="small">
            No reason needed. These choices stay private and clear when you
            return to setup.
          </p>
          <label>
            <input
              type="checkbox"
              checked={seeing}
              onChange={(e) => setSeeing(e.target.checked)}
            />
            Remember that I’m seeing someone
          </label>
          <label>
            <input
              type="checkbox"
              checked={check}
              onChange={(e) => setCheck(e.target.checked)}
            />
            {check_in
              ? "Keep my check-in"
              : "Show a check-in here in three months"}
          </label>
          <p className="small">
            A check-in appears on Home for one week. No alerts or messages.
          </p>
          <div className="actions">
            <button
              type="button"
              disabled={
                busy || (seeing === seeing_someone && check === !!check_in)
              }
              onClick={() => save(seeing, check)}
            >
              Save pause choices
            </button>
            {editing && (
              <button
                type="button"
                className="text"
                onClick={() => {
                  setSeeing(seeing_someone);
                  setCheck(!!check_in);
                  setEditing(false);
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

// Home shows a private answer and a link to the same expiring card.
function homeDeadline(home: Home) {
  return recheckOffer(home.introduction);
}

export function Dashboard({ initial }: { initial: Home }) {
  const {
    value: home,
    change: commit,
    fallback,
  } = useCurrent(
    initial,
    "me/home",
    initial.interview?.status === "finished" || !!initial.introduction.proposal,
    homeDeadline,
  );
  const { write, run } = useApp();
  const { search, waiting_fixture, interview } = home;
  const paused = search === "paused";
  useEffect(() => {
    if (location.hash === "#pause-choices")
      document.getElementById("pause-choices")?.focus();
  }, []);
  const gate = home.gate;
  const finished = interview?.status === "finished";
  const preferencesMissing =
    finished && !home.candidate_settings && !waiting_fixture;
  const canConfirm =
    gate?.confirmation &&
    !paused &&
    search !== "looking" &&
    !preferencesMissing;
  const introduction = home.introduction;
  const active =
    introduction.proposal?.state === "open" ||
    introduction.proposal?.state === "connected" ||
    introduction.requests.length > 0;
  const closed = introduction.proposal?.state === "closed";
  const previous = useRef(introduction.proposal?.state);
  useEffect(() => {
    if (fallback) return;
    if (
      previous.current === "open" &&
      closed &&
      document.activeElement === document.body
    )
      focusHeading();
    previous.current = introduction.proposal?.state;
  }, [closed, fallback, introduction.proposal?.state]);
  const showingSetup =
    finished &&
    !active &&
    !paused &&
    !(waiting_fixture && !closed) &&
    !canConfirm;
  const askReady = canConfirm && (
    <ReadinessReview
      gate={gate}
      confirm={(expected_revision, reviewed_expired_requirements) =>
        change("me/readiness", {
          expected_revision,
          reviewed_expired_requirements,
          intent_current: true,
          can_meet: true,
        })
      }
    />
  );
  const appointment = home.next_review_at ?? home.pending_review_at;
  const date =
    appointment &&
    new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: home.time_zone,
    }).format(new Date(appointment));
  const update = (
    work: () => Promise<Home>,
    message = "Search status updated",
  ) =>
    run(async () => {
      await commit(work);
      focusHeading();
    }, message);
  const change = (path: string, body = {}) =>
    update(() => write<Home>(path, body));
  if (fallback) return fallback;
  return (
    <>
      <div className="kicker">Home · Washington, DC</div>
      {!home.service_open && (
        <p role="status">
          Introductions and outgoing messages are paused. Earlier chats, safety
          reporting and account controls are still available.
        </p>
      )}
      {active ? (
        <CurrentStep home={home} update={update} />
      ) : (
        <>
          <h1 tabIndex={-1}>
            {closed
              ? "This introduction has closed."
              : paused
                ? "Search paused"
                : search === "looking"
                  ? "Still looking"
                  : canConfirm
                    ? "Ready to meet?"
                    : "Finish setup"}
          </h1>
          {closed && !paused && (
            <p>
              Would you like to keep looking, update what matters to you or take
              a break?
            </p>
          )}
          {closed && (
            <a href="/help/safety" className="text">
              Safety Center
            </a>
          )}
          {paused ? (
            <p>
              {closed && "Search is paused. "}New introductions and routine
              alerts are off. Signing in won’t restart your search.
            </p>
          ) : waiting_fixture && !closed ? (
            <>
              {search === "reconfirm" ? (
                <p>
                  Your readiness needs a fresh confirmation. You’re out of
                  search until you choose to return.
                </p>
              ) : gate?.confirmation?.fit &&
                !gate.confirmation.has_reason_wording ? (
                <ReasonNotice />
              ) : (
                <p>
                  No introduction is ready. You can keep your preferences as
                  they are, update them or take a break.
                </p>
              )}
              <section className="note" aria-label="Search review">
                {home.wait_reviewed_at && (
                  <>
                    <div className="kicker">
                      <CheckIcon aria-hidden /> Your wait was reviewed
                    </div>
                    <p className="small">
                      A reviewer checked your search on{" "}
                      <LocalTime instant={home.wait_reviewed_at} />.
                    </p>
                  </>
                )}
                <p>
                  <CalendarIcon aria-hidden />{" "}
                  {home.pending_review_at ? (
                    <strong>DC review for {date} still pending</strong>
                  ) : date ? (
                    <strong>Next DC review on {date}</strong>
                  ) : home.escalated && home.service_open ? (
                    "Your wait is due for review. There’s no confirmed date yet."
                  ) : (
                    "There’s no review date yet."
                  )}
                </p>
                <p className="small">
                  {home.pending_review_at
                    ? "Your last check is shown above. We’ll update this screen when a reviewer checks again."
                    : date
                      ? "A reviewer will check your search again. An introduction isn’t guaranteed."
                      : search === "reconfirm"
                        ? "Once you confirm, a reviewer can check your search when there’s capacity."
                        : "A reviewer checks for a suitable introduction when there’s capacity. Any new date will appear here."}
                </p>
              </section>
              {home.readiness_expires_at && (
                <p>
                  <strong>Ready until </strong>
                  <LocalTime instant={home.readiness_expires_at} />
                </p>
              )}
              <p className="small">
                {home.readiness_expires_at &&
                  "After seven days we’ll ask if you’re still ready. "}
                Account, age and photo checks are simulated.
              </p>
              {askReady}
            </>
          ) : canConfirm ? (
            <>
              <p>
                Simulated checks passed. Confirm below to start a seven-day
                search. No review date is scheduled.
              </p>
              {askReady}
            </>
          ) : gate ? (
            <SearchSetup gate={gate} />
          ) : (
            <p>
              Tell Shero what matters to you. You’re outside the search until
              you complete setup and verification. No review date is scheduled.
            </p>
          )}
        </>
      )}
      {paused && (
        <>
          {home.pause_choices && (
            <PauseChoices
              key={home.pause_choices.revision}
              choices={home.pause_choices}
              save={(seeing_someone, check_in) =>
                update(
                  () =>
                    write<Home>("me/pause/choices", {
                      expected_revision: home.pause_choices?.revision,
                      seeing_someone,
                      check_in,
                    }),
                  seeing_someone || check_in
                    ? "Pause choices saved"
                    : "Pause choices cleared. Search stays paused.",
                )
              }
            />
          )}
          <section
            aria-label="Before you return"
            id={home.pause_choices ? undefined : "pause-choices"}
            tabIndex={-1}
          >
            <h2>Before you return</h2>
            {gate?.intent && <p>Last confirmed goal · {gate.intent}</p>}
            {gate?.availability && <p>Time to meet · {gate.availability}</p>}
            {gate?.missing.length ? (
              <p className="small">
                Missing, expired or private for matching ·{" "}
                {gate.missing.map((f) => f.replaceAll("_", " ")).join(", ")}
              </p>
            ) : null}
            <p className="small">
              You can change or forget details now. Returning to setup won’t
              restart search. You’ll need to confirm readiness again.
            </p>
            {finished && (
              <a className="text" href="/permissions">
                Review approved uses
              </a>
            )}
            <Next
              onClick={() =>
                change("me/resume", {
                  expected_revision: home.pause_choices?.revision,
                })
              }
            >
              Return to setup
            </Next>
          </section>
        </>
      )}
      {!showingSetup && (
        <>
          {finished && (
            <a
              className={
                !active &&
                !paused &&
                preferencesMissing &&
                gate?.checks.complete
                  ? "primary"
                  : "text"
              }
              href="/preferences"
            >
              Meeting preferences <ArrowRightIcon aria-hidden />
            </a>
          )}
          <a
            className={
              paused ||
              active ||
              canConfirm ||
              preferencesMissing ||
              (finished && !gate?.checks.complete)
                ? "text"
                : "primary"
            }
            href={finished ? "/review" : "/interview"}
          >
            {finished
              ? "Review my details"
              : interview
                ? "Resume interview"
                : "Start interview"}{" "}
            <ArrowRightIcon aria-hidden />
          </a>
          {interview && !finished && (
            <p className="small">
              Return to your saved progress. Unsent text stays on the original
              page.
            </p>
          )}
        </>
      )}
      {!paused && (
        <div>
          <p className="small">
            Pause to stop new introductions and routine alerts. Pending offers
            close. An open chat stays available.
          </p>
          <button
            type="button"
            className="text"
            id="pause-choices"
            onClick={() => change("me/pause")}
          >
            Pause search
          </button>
        </div>
      )}
      <ReportStatus initial={home.report} />
    </>
  );
}

export function Privacy({
  microphone = false,
  available = false,
}: {
  microphone?: boolean;
  available?: boolean;
}) {
  return (
    <>
      <p className="kicker">
        <LockClosedIcon aria-hidden /> Local privacy policy
      </p>
      <h1>Who sees what?</h1>
      <p>
        Use fictional answers. Anyone at this computer can switch demo accounts.{" "}
        {microphone
          ? "This test uses offline transcription and a local database."
          : "This rehearsal uses a local database and simulated AI."}{" "}
        It sends nothing to real members or external providers.
      </p>
      <section>
        <h2>Interview and review</h2>
        <p>
          We keep accepted text and corrections for up to 90 days for review.
          The local worker clears expired evidence when running. Training and
          external verification are off.
          {microphone
            ? " In this test, Ask Shero can use your microphone only when you choose it. Stop & review sends up to 15 seconds over USB to this Mac. It transcribes offline and compares the first result with the fictional script before review. We keep test counts and masked screens. Audio and transcripts are discarded. Cancel while recording to discard it. Only Ask requests an answer."
            : " Voice examples use local synthetic clips or text. They don’t capture microphone audio."}{" "}
          Use Forget to remove a detail. You can withdraw processing in Help.
        </p>
        {microphone && (
          <p>
            {available
              ? "The microphone option is available. Tap Use microphone for each recording."
              : "The microphone option is off. You can still type."}{" "}
            Withdrawing voice permission in Help stops microphone access in
            Shero and removes any open transcript.
          </p>
        )}
        <h2>Matching and sharing</h2>
        <p>
          You choose each separately. Reviewers see authorized previews only.
          Private meeting preferences and your reflection stay off cards. A
          material change can close an introduction awaiting a decision.
          Withdrawing permission stops future sharing. It can’t undo an earlier
          view.
        </p>
        <h2>Privacy controls</h2>
        <p>
          In About me, turn on incognito to hold new cards for your approval.
          Disclosure history shows delivered categories without identifying a
          reader. Only your current session can collect a requested data file,
          for ten minutes. Check your account again before saving. A saved file
          stays on your device even after you delete a detail here.
        </p>
        <h2>Photos and communities</h2>
        <p>
          The local check uses illustrations and simulated receipts. Sharing a
          photo is a separate choice. A referral never joins a group. A shared
          group can be named only with both members’ permission.
        </p>
        <h2>Conversations and plans</h2>
        <p>
          Chat opens after two yeses. Only participants can use the
          conversation. The matchmaker and report writer never receive it. There
          is no automated chat screening here. You can select messages for an
          assigned safety responder, including after closure. Case access is
          recorded.
        </p>
        <p>
          Planning shows only times and areas you both offered. Your private
          check-in never sends a message or books a meeting. A venue preference
          changes your suggestions only after you approve it. You can change or
          forget it in About me.
        </p>
        <h2>Taking a break</h2>
        <p>
          Pausing leaves your current chat open. If you choose, Shero can
          remember that you’re seeing someone during this break, or show a
          private check-in on Home. Neither choice goes into matching or
          messages. You can clear them while staying paused. Returning to setup
          or withdrawing processing clears both.
        </p>
        <h2>Local records</h2>
        <p>
          Changes to consent are recorded. The local database persists between
          sessions. Signing out ends your session only. Account deletion removes
          saved answers, photos, verification receipts, private reports,
          conversations, plans and their check-ins. Each person keeps their own
          approved venue choices. The fictional sign-in, deletion record,
          restricted safety reports, selected evidence and access history
          remain. A worker checks removal with five simulated processors. This
          rehearsal uses no external processors or managed backups.
        </p>
      </section>
      <a href="/join">Return to Shero</a>
    </>
  );
}

export function Help({ setup }: { setup: Setup }) {
  const { run, write } = useApp();
  const [ticket, setTicket] = useState("");
  const { value, refresh, fallback } = useCurrent<ServiceHours | null>(
    null,
    "operations/hours",
  );
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const hours = fallback ? null : value;
  const hour = (n: number) => `${String(n).padStart(2, "0")}:00`;
  const withdraw = (purpose: "processing" | "report" | "research" | "voice") =>
    run(async () => {
      await write("me/consents", { [purpose]: false });
      location.replace(purpose === "processing" ? "/setup" : "/help");
    });
  return (
    <>
      <p className="kicker">Member {setup?.actor}</p>
      <h1>Help and privacy</h1>
      {(hours?.service_open ?? setup.service_open) === false && (
        <p className="note" role="status">
          Admissions, introductions and outgoing messages are paused. Reporting,
          blocking and account controls remain available.
        </p>
      )}
      <div className="settings-list">
        <a href="/help/safety">
          Safety Center <ArrowRightIcon aria-hidden />
        </a>
        <a href="/me">
          Account settings <ArrowRightIcon aria-hidden />
        </a>
      </div>
      <section>
        <h2>Your permissions</h2>
        <p>
          Service processing {setup?.processing ? "on" : "off"}. Research{" "}
          {setup?.research ? "on" : "off"}. Training off.{" "}
          {setup.mic_rehearsal ? "Voice permission" : "Simulated voice"}{" "}
          {setup.voice ? "on" : "off"}. Local alerts{" "}
          {setup.alerts ? "on" : "off"}.
        </p>
        {setup.mic_rehearsal && (
          <p>
            {setup.mic_grant
              ? "The microphone option is available in Ask Shero. Choose Use microphone for each recording. Withdraw voice permission to end recording, discard any open transcript and turn off voice examples."
              : "The microphone option is off. You can still type."}
          </p>
        )}
        <a className="text" href="/privacy">
          Privacy policy
        </a>
        {setup.voice && (
          <button
            className="text"
            type="button"
            onClick={() => withdraw("voice")}
          >
            Withdraw voice permission
          </button>
        )}
        {setup?.research && (
          <button
            type="button"
            className="text"
            onClick={() => withdraw("research")}
          >
            Withdraw research permission
          </button>
        )}
        {setup?.report && (
          <Confirm
            label="Withdraw reflection permission"
            title="Stop the private report?"
            detail="Any current report will be hidden. Your matching choices stay the same."
            action={() => withdraw("report")}
          />
        )}
        {setup?.processing && (
          <Confirm
            label="Withdraw service processing"
            title="Stop processing?"
            detail="Interview and review access will stop. Your report will be withdrawn. Matching, sharing, community, verification and optional permissions will end. Saved answers and private photos remain on this local server."
            action={() => withdraw("processing")}
          />
        )}
      </section>
      <section>
        <h2>Ask for help</h2>
        {fallback ??
          (hours && (
            <p className="small">
              Simulated hours ·{" "}
              {hours.opens === 0 && hours.closes === 24
                ? "All day"
                : `${hour(hours.opens)}–${hour(hours.closes)} DC time`}
            </p>
          ))}
        <p>
          There are no staffed hours. Choosing “Contact support” saves only the
          topic in this demo. Nobody reads or responds to these requests. For
          immediate danger, contact local emergency services.
        </p>
        <div className="actions">
          {(["support", "bug"] as const).map((category) => (
            <button
              key={category}
              type="button"
              onClick={() =>
                run(async () => {
                  const result = await write<{ ticket_id: string }>("help", {
                    category,
                  });
                  setTicket(result.ticket_id);
                })
              }
            >
              {category === "support"
                ? "Contact support"
                : category === "bug"
                  ? "Report a bug"
                  : "Safety concern"}
            </button>
          ))}
        </div>
        {ticket && (
          <p className="note" role="status">
            <CheckIcon aria-hidden /> Ticket saved locally ·{" "}
            {ticket.slice(0, 8)}
          </p>
        )}
      </section>
    </>
  );
}

export function Staff({ role }: { role: string | null }) {
  return (
    <>
      <p className="kicker">Local {role}</p>
      <h1>Restricted session</h1>
      <p>
        Member data and review queues are unavailable for this role. Sign out to
        try a member session.
      </p>
    </>
  );
}
