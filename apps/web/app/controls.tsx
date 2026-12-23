"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  BellIcon,
  CameraIcon,
  CheckCircledIcon,
  MixerHorizontalIcon,
  LockClosedIcon,
  PersonIcon,
  ReaderIcon,
} from "@radix-ui/react-icons";
import type { VenuePreference } from "../../../packages/contracts/venue";
import type { History } from "../../../packages/contracts/contact";
import { ConnectionHistory } from "./chat";
import { useCurrent } from "./introductions";
import type { Controls } from "../../../packages/db/controls";
import { MemberDecisions } from "./fraud";
import { MyAppeals } from "./operations";
import { PrivacyButton } from "./privacy";
import { AccessButton } from "./account-access";
import { Confirm, Next, type Home, type Setup, useApp } from "./shared";
import "./safety-followup.css";

function ClosedAccountNotice() {
  return (
    <p className="note">
      This local account was deleted. Only safety reporting and sign out remain
      available.
    </p>
  );
}

// Follow the same shortcut as the Safety Center after authorized history loads.
export function focusSafety(hash: string) {
  if (hash !== "#report-start" && hash !== "#block-accounts") return;
  const target =
    hash === "#report-start"
      ? (document.querySelector<HTMLAnchorElement>("#report-start")?.hash ??
        "#report-concern")
      : hash;
  const field = document.getElementById(target.slice(1));
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "start" });
}

export function SafetyCenter({
  setup,
  initial,
  history,
}: {
  setup: Setup;
  history?: History;
  initial?: Controls;
}) {
  const { run, write, busy } = useApp();
  useEffect(() => {
    focusSafety(location.hash);
  }, []);
  const { value, refresh, fallback, change } = useCurrent(
    initial,
    "me/controls",
    setup.can_interview,
  );
  // A connection report can add a block in its own transaction. Recheck
  // when the dialog finishes, and keep the form usable if the list fails.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (setup.can_interview && wasBusy.current && !busy) void refresh();
    wasBusy.current = busy;
  }, [busy, setup.can_interview, refresh]);
  const blocked = value?.blocked ?? [];
  const [actor, setActor] = useState("");
  const [receipt, setReceipt] = useState("");
  const saved = useRef<HTMLHeadingElement>(null);
  const blocks = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!receipt) return;
    saved.current?.focus({ preventScroll: true });
    saved.current?.scrollIntoView({ block: "center" });
  }, [receipt]);
  const [category, setCategory] = useState("");
  const block = (target: string, value: boolean) =>
    run(
      async () => {
        await change(() =>
          write<Controls>("blocks", { actor: target, blocked: value }),
        );
        setActor("");
        requestAnimationFrame(() => blocks.current?.focus());
      },
      value ? "Fictional member blocked." : "Block removed.",
    );
  return (
    <>
      <div className="kicker">Private · Local rehearsal</div>
      <h1>Safety Center</h1>
      {setup.deleted && <ClosedAccountNotice />}
      {!setup.deleted && <MemberDecisions />}
      {setup.safety_hold && (
        <div className="safety-shortcuts">
          <a href="/me">Account and privacy</a>
          {setup.safety_hold === "restrict" && (
            <a href="/review">Review my details</a>
          )}
        </div>
      )}
      {!setup.deleted && setup.service_open === false && (
        <p className="note" role="status">
          Admissions, introductions and outgoing messages are paused. You can
          still report a concern or manage your account.
        </p>
      )}
      <p>
        No one monitors this rehearsal. For immediate danger, contact local
        emergency services. Use only fictional examples here.
      </p>
      {!setup.deleted && (
        <div className="safety-shortcuts">
          <a
            id="report-start"
            href={
              history?.connections.length
                ? "#connection-reports"
                : "#report-concern"
            }
          >
            Report a concern
          </a>
          {setup.can_interview && <a href="#block-accounts">Block a member</a>}
          <a href="#my-reports">Check my reports</a>
        </div>
      )}
      <p className="small safety-tip">
        <strong>Asked for money or a sign-in code?</strong>
        Pause before replying. Keep codes and financial details private. You can
        report suspected scams or impersonation. Reporting and blocking are
        separate choices.
      </p>
      {history && (
        <div className="safety-focus" id="connection-reports" tabIndex={-1}>
          <ConnectionHistory initial={history} />
        </div>
      )}
      <section>
        <h2 className="safety-focus" id="report-concern" tabIndex={-1}>
          Report a safety concern
        </h2>
        <p className="small">
          This form saves only the category and your local account in a
          restricted record. It stays separate from support, bug reports and
          your profile. It remains after account deletion.
          {history?.connections.length
            ? " To include messages, use Report under Your connections."
            : ""}
        </p>
        <form
          className="safety-concern"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const result = await write<{ id: string }>("safety/reports", {
                category,
              });
              setReceipt(result.id);
              setCategory("");
            });
          }}
        >
          <label>
            Concern
            <select
              required
              value={category}
              onChange={(e) => {
                setReceipt("");
                setCategory(e.target.value);
              }}
            >
              <option value="">Choose a category</option>
              <option value="impersonation">Impersonation</option>
              <option value="harassment">Harassment</option>
              <option value="scam">Scam</option>
              <option value="other">Other safety concern</option>
            </select>
          </label>
          <Next type="submit">Save safety report</Next>
        </form>
        {receipt && (
          <div className="safety-receipt">
            <h3 className="safety-focus" ref={saved} tabIndex={-1}>
              <CheckCircledIcon aria-hidden /> Safety report saved locally
              <span>Receipt {receipt.slice(0, 8)}</span>
            </h3>
            <p className="small">
              No message was sent. This form doesn’t block anyone.
            </p>
            {!setup.deleted && <a href="#my-reports">See report status</a>}
          </div>
        )}
      </section>
      {!setup.deleted && <MyAppeals />}
      {setup.can_interview && (
        <section>
          <h2
            ref={blocks}
            className="safety-focus"
            id="block-accounts"
            tabIndex={-1}
          >
            Blocked accounts
          </h2>
          <p className="small">
            A block closes any introduction between you and stops future contact
            in both directions. It doesn’t send a report or a message.
          </p>
          {fallback ??
            (blocked.length === 0 ? (
              <p>No blocked accounts.</p>
            ) : (
              blocked.map((name) => (
                <div className="row" key={name}>
                  <strong>Member {name}</strong>
                  <Confirm
                    label={`Unblock ${name}`}
                    title="Remove this block?"
                    detail="This removes your block. A closed conversation stays closed. Any report stays on file."
                    action={() => block(name, false)}
                  />
                </div>
              ))
            ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              block(actor, true);
            }}
          >
            <label>
              Fictional member letter
              <input
                maxLength={1}
                autoComplete="off"
                pattern="[A-J]"
                value={actor}
                required
                onChange={(e) => setActor(e.target.value.toUpperCase())}
                placeholder="A–J"
              />
            </label>
            <button
              disabled={
                busy ||
                actor === setup.actor ||
                (!fallback && blocked.includes(actor))
              }
              type="submit"
            >
              Block account
            </button>
          </form>
        </section>
      )}
      {!setup.deleted && (
        <a href="/help" className="text">
          Help and privacy
        </a>
      )}
    </>
  );
}

// A member can still inspect, change and forget an approved venue choice
// if the former partner or the original check-in no longer exists.
function MyVenue({ initial }: { initial: VenuePreference }) {
  const [saved, setSaved] = useState(initial);
  const { run, write } = useApp();
  if (!saved.quiet) return null;
  const prefer = saved.quiet === "prefer";
  const next = prefer ? "require" : "prefer";
  const save = (quiet: VenuePreference["quiet"]) =>
    run(
      async () => {
        setSaved(
          await write<VenuePreference>("me/venue-preference", {
            expected_revision: saved.revision,
            quiet,
          }),
        );
      },
      quiet ? "Venue preference updated" : "Venue preference removed",
    );
  return (
    <section>
      <div className="kicker">Private · Date plans</div>
      <h2>Your venue preference</h2>
      <p>
        {prefer ? "Show quieter places first" : "Suggest quiet places only"}
      </p>
      <p className="small">
        This choice affects your planning suggestions only. It stays separate
        from matching.
      </p>
      <Confirm
        label="Change venue preference"
        title={
          prefer ? "Suggest quiet places only?" : "Show quieter places first?"
        }
        detail={
          prefer
            ? "Your venue suggestions will be limited to quiet places. You can still respond to a partner’s suggestion."
            : "You’ll see quieter places first. Other public places can appear too."
        }
        action={() => save(next)}
      />
      <Confirm
        label="Forget venue preference"
        title="Forget your venue preference?"
        detail="This removes the preference and the sentence that led to it, if still saved. Your other answers stay the same."
        action={() => save(null)}
      />
    </section>
  );
}

export function Settings({
  setup,
  home,
  venue,
  initial,
}: {
  setup: Setup;
  home?: Home;
  venue?: VenuePreference;
  initial: Controls;
}) {
  const { run, write, signOut } = useApp();
  const [alerts, setAlerts] = useState(setup.alerts);
  const [chosen, setChosen] = useState(setup.alerts_decided);
  const [inbox, setInbox] = useState(initial.inbox);
  const finished = home?.interview?.status === "finished";
  useEffect(() => {
    if (location.hash === "#alerts") document.getElementById("alerts")?.focus();
  }, []);
  const choose = (value: boolean) =>
    run(
      async () => {
        const result = await write<Setup>("me/consents", { alerts: value });
        setAlerts(result.alerts);
        setChosen(true);
        if (!result.alerts) setInbox([]);
      },
      value
        ? "Local alerts enabled."
        : "Alerts off. Updates stay available in Shero.",
    );
  const links = finished
    ? ([
        ["/review", "Review my details", ReaderIcon],
        ["/review#memory", "What Shero remembers", LockClosedIcon],
        ["/preferences", "Meeting preferences", MixerHorizontalIcon],
        ["/setup/photos", "Photos and verification", CameraIcon],
      ] as const)
    : ([["/interview", "Continue interview", ReaderIcon]] as const);
  return (
    <>
      <div className="kicker">Member {setup.actor} · Local rehearsal</div>
      <h1>About me</h1>
      <p>Choose what to keep private, check your details or take a break.</p>
      <div className="settings-list">
        <AccessButton />
        <PrivacyButton />
        {home &&
          links.map(([href, label, Icon]) => (
            <a key={href} href={href}>
              <Icon aria-hidden />
              {label}
              <ArrowRightIcon aria-hidden />
            </a>
          ))}
        {home && (
          <a href="/communities">
            <PersonIcon aria-hidden />
            Communities
            <ArrowRightIcon aria-hidden />
          </a>
        )}
        <a href="/help">
          <LockClosedIcon aria-hidden />
          Help and privacy
          <ArrowRightIcon aria-hidden />
        </a>
        <a href="/help/safety">
          <LockClosedIcon aria-hidden />
          Safety Center
          <ArrowRightIcon aria-hidden />
        </a>
      </div>
      {venue && <MyVenue initial={venue} />}
      {home && (
        <section id="alerts" tabIndex={-1}>
          <div className="kicker">
            <BellIcon aria-hidden /> Discreet alerts
          </div>
          <h2>
            {alerts
              ? "Alerts are on"
              : chosen
                ? "Alerts are off"
                : "Want a quiet reminder?"}
          </h2>
          <p>
            For reflections, introductions, messages and requested plan
            reminders, the local inbox can show “You have an update from Shero.”
            Home always shows the latest status.
          </p>
          <p className="small">
            This simulates a device alert. Nothing is sent to your phone or
            outside this app.
          </p>
          <div className="actions">
            <button type="button" onClick={() => choose(!alerts)}>
              {alerts ? "Turn off alerts" : "Allow local alerts"}
            </button>
            {!chosen && (
              <button
                className="text"
                type="button"
                onClick={() => choose(false)}
              >
                No thanks
              </button>
            )}
          </div>
          {inbox.length > 0 && (
            <div className="note">
              <div className="kicker">Local inbox</div>
              <p>{inbox[0]}</p>
              <a href="/home">Open Home</a>
            </div>
          )}
        </section>
      )}
      <section>
        <h2>Account</h2>
        {home && (
          <>
            <p className="small">
              {setup.paused
                ? "Your search is paused. Return to setup before confirming readiness again."
                : "Pause to withdraw pending introductions, stop new offers and silence routine alerts. Mutual connections stay open."}
            </p>
            {setup.paused ? (
              <a href="/home" className="text">
                Review my pause
              </a>
            ) : (
              <button
                type="button"
                onClick={() =>
                  run(async () => {
                    await write("me/pause", {});
                    location.assign("/home");
                  })
                }
              >
                Pause search
              </button>
            )}
          </>
        )}
        <div className="actions">
          <button type="button" className="text" onClick={signOut}>
            Sign out
          </button>
          <Confirm
            label="Delete account"
            title="Delete this local account?"
            detail="This immediately removes your profile, answers, receipts for checks, photos, reflection, chat, plans, feedback, permissions and sessions. The fictional sign-in is retained for safety reporting only. Restricted safety reports and selected evidence stay separate. A receipt stays on file while a worker checks removal with five simulated processors. There are no external copies or managed backups in this rehearsal. This can’t be undone."
            action={() =>
              run(async () => {
                await write("me", { confirm: true }, "DELETE");
                location.replace("/join#deleted");
              })
            }
          />
        </div>
      </section>
    </>
  );
}
