"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  ClockIcon,
  LockClosedIcon,
} from "@radix-ui/react-icons";
import type {
  Introduction,
  ProposalView,
} from "../../../packages/contracts/proposals";
import { ChatPanel } from "./chat";
import { ReportConnection } from "./evidence";
import { PlanningPanel } from "./meetings";
import { LocalTime, Presentation, useCurrent } from "./introductions";
import {
  Issue,
  Modal,
  Next,
  focusHeading,
  request,
  useApp,
  type Home,
} from "./shared";

export function CurrentStep({
  home,
  update,
}: {
  home: Home;
  update: (work: () => Promise<Home>) => void;
}) {
  const { write, busy } = useApp();
  const { requests, proposal } = home.introduction;
  if (proposal?.state === "open")
    return (
      <>
        <h1 tabIndex={-1}>
          {proposal.accepted
            ? "Your answer is private"
            : "One introduction to consider"}
        </h1>
        <p>
          {proposal.accepted
            ? "You can withdraw until a connection opens."
            : "A reviewer checked both cards. Take a look before you decide."}
        </p>
        <Deadline proposal={proposal} />
        <a className="primary" href="/proposal">
          View introduction <ArrowRightIcon aria-hidden />
        </a>
        <p className="small">Pausing closes this introduction.</p>
      </>
    );
  if (proposal?.state === "connected")
    return (
      <>
        <h1 tabIndex={-1}>You’re connected</h1>
        <p>
          You both said yes. No new introductions will open while this
          connection is active.
        </p>
        <a className="primary" href="/connection">
          Open connection <ArrowRightIcon aria-hidden />
        </a>
        {home.setup.paused && (
          <p className="small">Search is paused. This connection stays open.</p>
        )}
      </>
    );
  const check = requests.find((item) => !item.confirmed);
  if (!check)
    return (
      <>
        <h1 tabIndex={-1}>Intent confirmed</h1>
        <p>
          Your answer is private. A reviewer will check whether an introduction
          can go ahead. You can still update your details or take a break.
        </p>
      </>
    );
  const answer = (current: boolean) =>
    update(async () => ({
      ...home,
      introduction: await write<Introduction>(`reviews/${check.id}/intent`, {
        current,
      }),
    }));
  return (
    <>
      <h1 tabIndex={-1}>Still open to meeting?</h1>
      <p>
        Before considering an introduction, we need to check your plans. Your
        answer stays private. It doesn’t commit you to meeting anyone.
      </p>
      <div className="note">
        <div className="kicker">Your confirmed details</div>
        {home.gate?.intent && <p>{home.gate.intent}</p>}
        {home.gate?.availability && <p>{home.gate.availability}</p>}
      </div>
      <p className="small">
        Answer by <LocalTime instant={check.expires_at} />. Choosing “Not now”
        stops this review.
      </p>
      <Next onClick={() => answer(true)}>
        My goal is current and I can meet within 14 days
      </Next>
      <button
        type="button"
        className="text"
        disabled={busy}
        onClick={() => answer(false)}
      >
        Not now
      </button>
    </>
  );
}

// Derive a recheck interval from one server snapshot, never the device
// clock. Test runs can pause or advance the service clock independently.
export function recheckOffer({ proposal }: Introduction) {
  if (proposal?.state !== "open") return null;
  // The 48-hour response deadline stays unchanged. Hide the preview to
  // recheck an earlier private permission deadline, even between polls.
  return (
    Math.min(
      Date.parse(proposal.expires_at),
      Date.parse(proposal.server_time) +
        (proposal.recheck_soon ? 250 : Infinity),
      ...(proposal.matching_checks ?? []).map((c) => Date.parse(c.expires_at)),
    ) - Date.parse(proposal.server_time)
  );
}

const dcDeadline = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  timeZoneName: "short",
});

const dcDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
});

function PrivateChecks({ proposal }: { proposal: ProposalView }) {
  const checks = proposal.matching_checks;
  if (!checks?.length) return null;
  return (
    <details>
      <summary>My matching checks</summary>
      <section className="note applied-changes" aria-label="My matching checks">
        <div className="kicker">
          <LockClosedIcon aria-hidden /> Only you · Matching
        </div>
        {checks.map((check) => (
          <div key={check.fact_id}>
            <h3>{check.label}</h3>
            <p>{check.value}</p>
            <p className="small">
              Saved {dcDate.format(new Date(check.source_saved_at))} · Confirmed{" "}
              {dcDate.format(new Date(check.confirmed_at))}
            </p>
            <p className="small">
              Matching allowed from{" "}
              {dcDate.format(new Date(check.permitted_at))} until{" "}
              {dcDeadline.format(new Date(check.expires_at))}.
            </p>
            <a className="text" href={`/review#fact-${check.fact_id}`}>
              View {check.label.toLowerCase()} source{" "}
              <ArrowRightIcon aria-hidden />
            </a>
          </div>
        ))}
      </section>
    </details>
  );
}

function Deadline({ proposal }: { proposal: ProposalView }) {
  return (
    <p className="introduction-deadline">
      <ClockIcon aria-hidden />{" "}
      <span>
        {proposal.accepted ? "Decision window ends" : "Answer by"}{" "}
        <time dateTime={proposal.expires_at}>
          {dcDeadline.format(new Date(proposal.expires_at))}
        </time>
      </span>
    </p>
  );
}

function DecisionSummary({
  proposal,
  checked,
  interrupted,
}: {
  proposal: ProposalView;
  checked: boolean;
  interrupted?: string;
}) {
  return (
    <div className="decision-summary">
      <div id="decision-info">
        <Deadline proposal={proposal} />
        {interrupted && <p>{interrupted}</p>}
        <p>
          {proposal.accepted
            ? "Your yes is private. You can withdraw until you both say yes and chat opens."
            : "Only two yeses open chat. You can withdraw before then."}
        </p>
        {checked && (
          <p className="small">
            We checked your latest decision after the connection was
            interrupted.{" "}
            {proposal.accepted
              ? "Your answer is saved."
              : "No answer is saved yet."}
          </p>
        )}
      </div>
      <a className="text" href="#your-decision">
        Review my decision <ArrowRightIcon aria-hidden />
      </a>
    </div>
  );
}

type Choice =
  "accept" | "withdraw" | "pass" | "flag" | "block" | "report" | "close";
const actions = {
  pass: [
    "Pass",
    "Pass on this introduction?",
    "This closes the introduction. We won’t pair you again. A reason is optional and always private.",
  ],
  withdraw: [
    "Withdraw",
    "Withdraw your answer?",
    "This closes the introduction. Your answer stays private.",
  ],
  flag: [
    "Something is wrong",
    "Flag inaccurate details?",
    "This closes the introduction and holds the pair for review. It doesn’t count as a pass. Use Report for a safety concern.",
  ],
  block: [
    "Block",
    "Block this member?",
    "This closes the introduction and stops future contact in both directions. You can manage blocks in the Safety Center.",
  ],
  report: [
    "Report",
    "Report a safety concern?",
    "This closes the introduction and saves a restricted safety report. Nobody monitors this rehearsal. Use fictional details only.",
  ],
  close: [
    "Close connection",
    "Close this connection?",
    "This ends the connection for both people. Neither of you will be placed back in search automatically.",
  ],
} as const;

// The picker remains native. On small screens show the full selection too,
// because a closed picker can clip its value at enlarged text sizes.
function DecisionDetail({ report }: { report: boolean }) {
  const [choice, setChoice] = useState("");
  return (
    <label>
      {report ? "Concern" : "Private reason (optional)"}
      <select
        name="detail"
        required={report}
        onChange={({ currentTarget }) =>
          setChoice(
            currentTarget.value && currentTarget.selectedOptions[0].text,
          )
        }
      >
        {report ? (
          <>
            <option value="">Choose a category</option>
            <option value="impersonation">Impersonation</option>
            <option value="harassment">Harassment</option>
            <option value="scam">Scam</option>
            <option value="other">Other safety concern</option>
          </>
        ) : (
          <>
            <option value="">No reason</option>
            <option value="timing">Timing</option>
            <option value="fit">Fit</option>
            <option value="other">Something else</option>
          </>
        )}
      </select>
      {choice && <small aria-hidden="true">You chose “{choice}”</small>}
    </label>
  );
}

function Decisions({
  proposal,
  decide,
  refresh,
  action,
  setAction,
}: {
  refresh: () => Promise<void>;
  proposal: ProposalView;
  decide: (choice: Choice, detail?: string) => void;
  action?: keyof typeof actions;
  setAction: (choice?: keyof typeof actions) => void;
}) {
  const { busy } = useApp();
  const open = proposal.state === "open";
  useEffect(() => {
    // Browsers keep focus through a resize but can strand it outside the
    // viewport or the dialog's scroll area. Only reveal the current target.
    let reading = false;
    const scrolled = () => {
      reading = true;
    };
    const moved = () => {
      reading = false;
    };
    const reveal = () => {
      const target = document.activeElement;
      if (
        reading ||
        document.hidden ||
        (window.visualViewport?.scale ?? 1) > 1 ||
        !target?.closest(
          'section[aria-labelledby="your-decision"], .connection-controls, dialog:has(.decision-form)',
        )
      )
        return;
      const box = target.getBoundingClientRect();
      const dialog = target.closest("dialog")?.getBoundingClientRect();
      if (
        box.top < (dialog?.top ?? 0) ||
        box.bottom > (dialog?.bottom ?? innerHeight)
      )
        target.scrollIntoView({
          behavior: "instant",
          block: target.id === "your-decision" ? "start" : "center",
        });
    };
    // Native dialog.close() restores focus without scrolling after Cancel.
    if (!action && document.activeElement?.matches('[aria-haspopup="dialog"]'))
      reveal();
    // Scrolling the page can resize the browser bars. Never pull a reader
    // back to an old target after they have moved away to read the card.
    window.addEventListener("touchmove", scrolled, { passive: true });
    window.addEventListener("wheel", scrolled, { passive: true });
    window.addEventListener("focusin", moved);
    window.addEventListener("resize", reveal);
    return () => {
      window.removeEventListener("resize", reveal);
      window.removeEventListener("touchmove", scrolled);
      window.removeEventListener("wheel", scrolled);
      window.removeEventListener("focusin", moved);
    };
  }, [action]);
  const ask = (choice: keyof typeof actions) => (
    <button
      type="button"
      className={choice === "pass" ? "" : "text"}
      aria-haspopup="dialog"
      disabled={busy}
      onClick={(event) => {
        // WebKit does not focus buttons on tap. Set a return target
        // before the native dialog captures focus.
        event.currentTarget.focus({ preventScroll: true });
        setAction(choice);
      }}
    >
      {actions[choice][0]}
    </button>
  );
  return (
    <>
      {open && (
        <section aria-labelledby="your-decision">
          <h2 id="your-decision" tabIndex={-1} aria-describedby="decision-info">
            Your decision
          </h2>
          {proposal.accepted ? (
            <p>
              <LockClosedIcon aria-hidden /> If time runs out or either of you
              changes your mind, this introduction closes privately.
            </p>
          ) : (
            <>
              <p>
                A pass or an unanswered offer closes privately. You never need
                to give a reason.
              </p>
              <button
                type="button"
                className="primary"
                disabled={busy}
                aria-describedby="decision-info"
                onClick={() => decide("accept")}
              >
                I’d like to meet <ArrowRightIcon aria-hidden />
              </button>
            </>
          )}
          <div className="actions">
            {ask(proposal.accepted ? "withdraw" : "pass")}
            {ask("flag")}
          </div>
        </section>
      )}
      <section className="connection-controls">
        {!open && ask("close")}
        {ask("block")}
        {open || !proposal.connection_id ? (
          ask("report")
        ) : (
          <ReportConnection id={proposal.connection_id} refresh={refresh} />
        )}
      </section>
      {action && (
        <Modal title={actions[action][1]} close={() => setAction(undefined)}>
          <p>{actions[action][2]}</p>
          <form
            className="decision-form"
            onSubmit={(event) => {
              event.preventDefault();
              const detail = String(
                new FormData(event.currentTarget).get("detail") ?? "",
              );
              setAction(undefined);
              decide(action, detail);
            }}
          >
            {(action === "pass" || action === "report") && (
              <DecisionDetail report={action === "report"} />
            )}
            <Next type="submit">
              {action === "flag" ? "Flag for review" : actions[action][0]}
            </Next>
            <button
              type="button"
              className="text"
              onClick={() => setAction(undefined)}
            >
              Cancel
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}

// After an app switch Safari may finish restoring the old viewport after
// the first frame. Recheck once unless the member has started navigating.
function frameDecision() {
  const heading = document.querySelector<HTMLElement>("main .decision-heading");
  if (!heading) return;
  const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
  function reveal() {
    if (document.hidden || !heading?.isConnected) return;
    if (document.activeElement === document.body)
      heading.focus({ preventScroll: true });
    if (
      document.activeElement === heading &&
      heading.getBoundingClientRect().top < 64
    )
      window.scrollTo({ top: 0, behavior: "instant" });
  }
  const frame = requestAnimationFrame(reveal);
  const settled = window.setTimeout(() => {
    reveal();
    cancel();
  }, 500);
  function cancel() {
    cancelAnimationFrame(frame);
    clearTimeout(settled);
    for (const event of events) window.removeEventListener(event, cancel);
  }
  for (const event of events)
    window.addEventListener(event, cancel, { passive: true });
  return cancel;
}

export function IntroductionScreen({ initial }: { initial: Introduction }) {
  const { run, write, busy } = useApp();
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [checked, setChecked] = useState<string>();
  const [review, setReview] = useState<{
    screen: string;
    choice: keyof typeof actions;
    interrupted: boolean;
  }>();
  const recovery = useRef<HTMLDivElement>(null);
  const safety = useRef<HTMLAnchorElement>(null);
  const { value, change, fallback, refresh, status } = useCurrent(
    initial,
    "me/introductions",
    true,
    recheckOffer,
  );
  const proposal = value.proposal;
  const state = proposal?.state;
  const paused = proposal?.contact_paused !== false;
  useEffect(() => {
    if (state === "connected" && window.location.pathname !== "/connection")
      window.history.replaceState(null, "", "/connection");
    if (state === "open") window.history.replaceState(null, "", "/proposal");
  }, [state]);

  // A decision or an expiry can remove the control that had focus, even
  // inside a dialog. Ordinary background polls must leave focus alone.
  const screen =
    pending || fallback
      ? null
      : `${proposal?.id}-${state}-${proposal?.accepted}`;
  // Keep only which review was interrupted. Discard the form and its
  // private inputs. Never carry a dialog into another offer or decision.
  if (review && !screen && !review.interrupted)
    setReview({ ...review, interrupted: true });
  if (review && screen && screen !== review.screen) setReview(undefined);
  const previous = useRef(screen);
  useEffect(() => {
    if (
      status === "unavailable" &&
      !busy &&
      document.activeElement === document.body
    )
      recovery.current?.querySelector("button")?.focus();
    if (previous.current === screen) return;
    previous.current = screen;
    const returning = state === "open" && review?.interrupted;
    // Safari can restore the old decision fragment after the dialog closes,
    // obscuring the deadline and the explanation under the browser bars.
    if (screen && returning && window.location.hash === "#your-decision")
      window.history.replaceState(window.history.state, "", "/proposal");
    // The member may have tabbed from Try again to Safety Center while
    // offline. Keep that choice visible when the card changes height.
    if (safety.current && document.activeElement === safety.current) {
      if (!document.hidden)
        safety.current.scrollIntoView({
          block: "nearest",
          behavior: "instant",
        });
      return;
    }
    if (!screen) return;
    if (
      document.activeElement === document.body ||
      document.querySelector("main")?.contains(document.activeElement)
    ) {
      focusHeading();
      if (returning) return frameDecision();
    }
  }, [screen, status, busy, state, review]);

  // Keep one keyed link mounted across checks, writes and closure.
  const hasActions = screen && proposal && state !== "closed";
  const safetyLink = (
    <span
      key="safety"
      className={hasActions ? "connection-controls small" : undefined}
    >
      {hasActions && "You can also report after closure in the "}
      <a
        ref={safety}
        href="/help/safety"
        className={hasActions ? undefined : "text"}
      >
        Safety Center
      </a>
      {hasActions && "."}
    </span>
  );
  const shield = fallback && (
    <div ref={recovery}>
      <h1>Checking your introduction</h1>
      <p>
        Your introduction stays hidden until we can confirm its status. Checking
        again won’t send a decision.
      </p>
      {fallback}
    </div>
  );
  if ((shield && state !== "connected") || pending)
    return (
      <>
        {shield || <p role="status">Checking your introduction…</p>}
        {safetyLink}
      </>
    );
  if (!proposal || state === "closed")
    return (
      <>
        <div className="kicker">Introductions</div>
        <h1 tabIndex={-1}>
          {proposal
            ? "This introduction has closed."
            : "No current introduction"}
        </h1>
        {notice && <p role="status">{notice}</p>}
        <p>
          Would you like to keep looking, update what matters to you or take a
          break?
        </p>
        <a className="primary" href="/home">
          Check my readiness <ArrowRightIcon aria-hidden />
        </a>
        <a className="text" href="/review">
          Review my details
        </a>
        {safetyLink}
      </>
    );
  const decide = (choice: Choice, detail?: string) => {
    run(async () => {
      setNotice("");
      setChecked(undefined);
      // Hide both cards during a decision. Leave an established chat
      // mounted so a failed management action cannot erase a draft.
      setPending(state === "open");
      try {
        await change(async () => {
          const path = `proposals/${proposal.id}`;
          // Recheck any presentation and the member's own state before a
          // decision. The locked server command is the final authority.
          const latest = await request<ProposalView>(path);
          if (
            latest.state !== state ||
            latest.accepted !== proposal.accepted ||
            latest.connection_id !== proposal.connection_id ||
            JSON.stringify(latest.matching_checks) !==
              JSON.stringify(proposal.matching_checks) ||
            JSON.stringify(latest.explanation) !==
              JSON.stringify(proposal.explanation) ||
            JSON.stringify(latest.change_checks) !==
              JSON.stringify(proposal.change_checks) ||
            JSON.stringify(latest.card) !== JSON.stringify(proposal.card) ||
            JSON.stringify(latest.own_card) !==
              JSON.stringify(proposal.own_card)
          ) {
            setNotice(
              "The introduction changed before you responded. No new action was saved.",
            );
            return request<Introduction>("me/introductions");
          }
          if (choice === "close")
            return write<Introduction>(
              `connections/${latest.connection_id}/close`,
              {},
            );
          const updated = await write<ProposalView>(`${path}/decisions`, {
            decision: choice,
            ...(choice === "pass" && detail ? { reason: detail } : {}),
            ...(choice === "report" ? { category: detail } : {}),
          });
          if (!updated || updated.id !== proposal.id || !updated.state)
            throw new Issue("OFFLINE");
          if (choice === "report")
            setNotice("Your safety report was saved locally.");
          if (choice === "block") setNotice("This member is now blocked.");
          if (choice === "flag")
            setNotice("The introduction was flagged for review.");
          return { requests: [], proposal: updated };
        });
      } catch (error) {
        // change() has already read the current projection. Do not
        // automatically resubmit or claim a pass, report or block succeeded.
        if (
          ["accept", "pass", "withdraw"].includes(choice) &&
          error instanceof Issue &&
          (error.code === "OFFLINE" || error.status >= 500)
        ) {
          setChecked(proposal.id);
          return;
        }
        throw error;
      } finally {
        setPending(false);
      }
    });
  };
  return (
    <>
      {state === "connected" ? (
        <>
          {shield}
          {!shield && (
            <>
              <div className="kicker">Mutual introduction · DC</div>
              <h1 tabIndex={-1}>You’re connected</h1>
              {paused && (
                <p role="status">
                  Messages and plan changes are paused. You can still read
                  earlier messages, check in, close a connection or report a
                  concern.
                </p>
              )}
              <div className="connection-links">
                <a href="#chat">Chat</a>
                <a href="#plan">Plan</a>
                <a href={`/check-in?id=${proposal.connection_id}`}>
                  Private check-in
                </a>
                <a href="#connection-actions">Safety</a>
              </div>
            </>
          )}
          {proposal.connection_id && (
            <>
              {/* Keep the local draft only for this same connection. */}
              <div hidden={!!shield} inert={!!shield}>
                <ChatPanel
                  paused={paused}
                  key={proposal.connection_id}
                  id={proposal.connection_id}
                />
              </div>
              {!shield && (
                <>
                  <div id="plan">
                    <PlanningPanel
                      paused={paused}
                      key={proposal.connection_id}
                      id={proposal.connection_id}
                    />
                  </div>
                  <div id="connection-actions">
                    <h2>Manage this connection</h2>
                    <p className="small">
                      You can close at any time. Both people see the same
                      closing message. Pausing search keeps this chat open.
                    </p>
                  </div>
                </>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <div className="kicker">Private introduction · DC</div>
          <h1
            tabIndex={-1}
            className="decision-heading"
            aria-describedby="decision-info"
          >
            {proposal.accepted
              ? "Your answer is saved"
              : "Would you like to meet?"}
          </h1>
          <DecisionSummary
            proposal={proposal}
            checked={checked === proposal.id}
            interrupted={
              review?.interrupted && review.screen === screen
                ? review.choice === "pass"
                  ? "Your review closed when you left. No answer was sent."
                  : "Your review closed before you confirmed. Choose the action again to continue."
                : undefined
            }
          />
          {proposal.card && <Presentation card={proposal.card} />}
          {proposal.explanation && (
            <details key={`why-${proposal.id}`}>
              <summary>Why this introduction?</summary>
              <section
                className="note introduction-fit"
                aria-label="Why this introduction"
              >
                {proposal.explanation.map(({ title, detail }) => (
                  <div key={title}>
                    <h3>{title}</h3>
                    <p>{detail}</p>
                  </div>
                ))}
              </section>
            </details>
          )}
          {proposal.own_card && (
            <details>
              <summary>What they can see about me</summary>
              <Presentation card={proposal.own_card} />
              <a href="/review" className="text">
                Review my permissions
              </a>
            </details>
          )}
          <PrivateChecks key={`checks-${proposal.id}`} proposal={proposal} />
          {proposal.change_checks.length > 0 && (
            <details key={proposal.id}>
              <summary>Which of my changes did Shero check?</summary>
              <section
                className="note applied-changes"
                aria-label="How your changes applied"
              >
                <div className="kicker">
                  <LockClosedIcon aria-hidden /> Only you · Matching
                </div>
                {proposal.change_checks.map((check) => (
                  <div key={check.fact_id}>
                    <p>
                      <strong>{check.summary}</strong>
                    </p>
                    <p>{check.result}</p>
                    <a className="text" href={`/review#fact-${check.fact_id}`}>
                      Review {check.label.toLowerCase()}{" "}
                      <ArrowRightIcon aria-hidden />
                    </a>
                  </div>
                ))}
                <p className="small">
                  Changing a detail or its permissions can close this
                  introduction.
                </p>
              </section>
            </details>
          )}
        </>
      )}
      {!shield && notice && <p role="status">{notice}</p>}
      {screen && (
        <Decisions
          key={`${proposal.id}-${state}-${proposal.accepted}`}
          proposal={proposal}
          refresh={refresh}
          decide={decide}
          action={
            review?.screen === screen && !review.interrupted
              ? review.choice
              : undefined
          }
          setAction={(choice) =>
            setReview(
              choice ? { screen, choice, interrupted: false } : undefined,
            )
          }
        />
      )}
      {safetyLink}
    </>
  );
}
