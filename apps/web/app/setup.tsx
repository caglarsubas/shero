"use client";

import { useEffect, useState } from "react";
import { CheckIcon, LockClosedIcon, PlusIcon } from "@radix-ui/react-icons";
import type { Preview, Profile } from "../../../packages/contracts/interview";
import {
  fixtures,
  type Alignment,
  type Community,
  type Fixture,
  type PhotoSetup,
} from "../../../packages/contracts/setup";
import { approvedWording } from "../../../packages/domain/setup";
import { Confirm, Issue, Modal, Next, request, useApp } from "./shared";
import { useCurrent } from "./use-current";
import "./setup.css";

const captions = { park: "Park", studio: "Studio", coast: "Coast" };

// Three synthetic portraits of the same fictional adult. No camera, upload,
// external image request or verification image enters this component.
export function Portrait({ fixture }: { fixture: Fixture }) {
  return (
    <svg viewBox="0 0 128 146" className="fixture-portrait" aria-hidden="true">
      <rect
        width="128"
        height="146"
        fill={{ park: "#dce5d8", studio: "#f4d9c6", coast: "#d5e7ec" }[fixture]}
      />
      {fixture === "park" ? (
        <>
          <path d="M0 0h28Q16 31 56 55Q19 44 21 104H0Z" fill="#93ac84" />
          <path
            d="M120 121Q101 59 126 11M112 74q-18-18-17-39M114 58l14-16"
            stroke="#566c53"
            fill="none"
            strokeWidth="2"
          />
        </>
      ) : fixture === "coast" ? (
        <>
          <circle cx="97" cy="32" r="14" fill="#f59160" />
          <path d="M0 85h128v61H0z" fill="#87b3bd" />
          <path
            d="M0 93h107m-15 9h36M0 108h35"
            stroke="#fbfbec"
            strokeWidth="2"
          />
        </>
      ) : (
        <circle cx="64" cy="73" r="46" fill="#e99574" />
      )}
      <g
        transform={
          fixture === "coast" ? "translate(128) scale(-1 1)" : undefined
        }
      >
        <path
          d="M30 100Q3 74 32 55C17 28 51 5 71 26Q101 12 105 52Q129 78 97 104L62 122Z"
          fill="#302329"
        />
        <path d="M58 76l-4 24-13 5 17 35 33-32-14-7-2-26Z" fill="#bb7856" />
        <path
          d="M46 47Q64 56 85 36C91 82 73 94 62 91Q48 88 44 74Q33 75 35 63Q36 58 42 61Z"
          fill="#d99a73"
        />
        <path
          d="M51 60l4-1m19-1h3m-10 2 3 10-6 1m-7 6q7 5 14-1"
          stroke="#382728"
          fill="none"
          strokeLinecap="round"
          strokeWidth="2"
        />
        <path
          d="M8 146Q13 111 51 99Q63 120 82 100Q119 107 127 146"
          fill={
            { park: "#bd4431", studio: "#32556b", coast: "#f3d29d" }[fixture]
          }
        />
        <path
          d="M45 103Q61 132 88 103"
          stroke="#fff2de"
          strokeWidth="2"
          fill="none"
        />
      </g>
    </svg>
  );
}

type Save = (
  route: "photos" | "verification" | "values",
  body: Record<string, unknown>,
  message: string,
) => void;

function Gallery({ state, save }: { state: PhotoSetup; save: Save }) {
  const { busy } = useApp();
  const [addition, setAddition] = useState<Fixture>();
  const pending = state.verification === "appeal_pending";
  const approved = state.verification === "approved";
  const resetNotice = pending
    ? "This ends your pending appeal. You’ll need a fresh photo check."
    : "This clears your photo check and stops search. A pending introduction may close. You’ll need a new check before you can choose to look again.";
  function cancelAddition() {
    setAddition(undefined);
    requestAnimationFrame(() =>
      document.getElementById(`add-${addition}`)?.focus(),
    );
  }
  function add(fixture: Fixture) {
    save(
      "photos",
      {
        action: "add",
        fixture,
        acknowledge_reset: addition ? true : undefined,
      },
      "Photo added privately",
    );
    setAddition(undefined);
  }
  const available = fixtures.filter(
    (f) => !state.photos.some((p) => p.fixture === f),
  );
  return (
    <>
      <div className="kicker">Your portrait · Local examples</div>
      <h1 id="photo-gallery" tabIndex={-1}>
        Choose a lead photo
      </h1>
      <p>
        These examples are fictional. Each stays private until you let Shero
        show it in a future introduction.
      </p>
      <aside className="photo-guide" aria-label="Photo example">
        <div
          role="img"
          aria-label="Illustrated solo portrait with a clear face against a plain backdrop"
        >
          <Portrait fixture="studio" />
        </div>
        <div>
          <strong>Just you, clearly in view</strong>
          <p>
            Choose a recent solo photo. Keep faces of others, addresses and work
            badges out of the frame.
          </p>
        </div>
      </aside>
      {state.checks.has_photo && (
        <a href="#check-results" className="text">
          Review photo checks
        </a>
      )}
      {available.length > 0 && (
        <div className="fixture-tray">
          {available.map((fixture) => (
            <button
              type="button"
              id={`add-${fixture}`}
              key={fixture}
              disabled={busy}
              onClick={(event) => {
                if (!pending && !approved) return add(fixture);
                // WebKit doesn't focus buttons on a pointer click. Set the
                // opener explicitly for native dialog focus restoration.
                event.currentTarget.focus({ preventScroll: true });
                setAddition(fixture);
              }}
            >
              <Portrait fixture={fixture} />
              <span>
                <PlusIcon aria-hidden /> Add {captions[fixture]}
              </span>
            </button>
          ))}
        </div>
      )}
      {addition && (
        <Modal
          title={`Add ${captions[addition]} privately?`}
          close={cancelAddition}
        >
          <p>{resetNotice}</p>
          <p>Sharing choices for your other photos stay the same.</p>
          <Next onClick={() => add(addition)}>Add and reset photo check</Next>
          <button className="text" type="button" onClick={cancelAddition}>
            Cancel
          </button>
        </Modal>
      )}
      {state.photos.map(({ id, fixture, lead, share_allowed }, index) => {
        const label = captions[fixture];
        const move = (position: number) =>
          save(
            "photos",
            { action: "move", photo_id: id, position },
            "Photo order saved",
          );
        return (
          <article className="portrait-row" key={id} aria-label={label}>
            <Portrait fixture={fixture} />
            <div>
              <strong>
                {label}
                {lead ? " · Lead" : ""}
              </strong>
              <div className="small">
                <span className="screened">
                  <CheckIcon aria-hidden />
                  Approved
                </span>
                {" · "}
                {share_allowed ? "May appear in an introduction" : "Private"}
              </div>
              <label>
                <input
                  type="checkbox"
                  id={`share-${fixture}`}
                  checked={share_allowed}
                  disabled={busy}
                  onChange={(e) =>
                    save(
                      "photos",
                      {
                        action: "share",
                        photo_id: id,
                        allowed: e.target.checked,
                      },
                      "Photo permission saved",
                    )
                  }
                />
                Share {label}
              </label>
              {!lead && (
                <button
                  type="button"
                  className="text"
                  disabled={busy}
                  aria-label={`Make ${label} lead`}
                  onClick={() => move(0)}
                >
                  Make lead
                </button>
              )}
              {index < state.photos.length - 1 && (
                <button
                  type="button"
                  className="text"
                  disabled={busy}
                  aria-label={`Move ${label} later`}
                  onClick={() => move(index + 1)}
                >
                  Move later
                </button>
              )}
              <Confirm
                label={`Remove ${label}`}
                title={`Remove the ${label} portrait?`}
                detail={`This removes the image and its sharing permission. ${pending || approved ? resetNotice : "You’ll need a new photo check."}`}
                action={() =>
                  save(
                    "photos",
                    { action: "remove", photo_id: id },
                    "Photo removed",
                  )
                }
              />
            </div>
          </article>
        );
      })}
      {state.photos.length > 0 && (
        <p className="small">
          {state.checks.shared_photo
            ? "The shared lead can appear first."
            : "A shared lead is needed before you can choose to look."}{" "}
          Adding or removing photos requires a fresh check.
        </p>
      )}
      {!state.photos.length && (
        <details className="photo-examples">
          <summary>Try a photo check</summary>
          <p className="small">
            Local rehearsal with a fictional photo. No camera or files are used.
          </p>
          {(["pending", "timeout", "unavailable"] as const).map(
            (example, i) => (
              <button
                type="button"
                key={example}
                disabled={busy}
                onClick={() =>
                  save(
                    "photos",
                    { action: "add", fixture: "park", example },
                    "",
                  )
                }
              >
                {["Pending check", "Interrupted check", "Unavailable photo"][i]}
              </button>
            ),
          )}
        </details>
      )}
    </>
  );
}

function PhotoHold({
  notice,
  state,
  save,
  refresh,
}: {
  state: PhotoSetup;
  save: Save;
  refresh: () => void;
  notice: string;
}) {
  const { busy } = useApp();
  const { id, status } = state.held[0];
  const pending = status === "pending";
  return (
    <section className="photo-hold" aria-labelledby="photo-status">
      <div className="kicker">Your portrait · Only you</div>
      <h1 id="photo-status" tabIndex={-1}>
        {pending ? "Checking your photo" : "Photo unavailable"}
      </h1>
      <div className="photo-notice" role="status">
        {notice}
      </div>
      <div className="hold-note">
        <span className="hold-mark" aria-hidden>
          <LockClosedIcon />
        </span>
        <div>
          <strong>This photo is hidden</strong>
          <p>
            {pending
              ? "You can leave while we check it. Come back here to see the result."
              : "We can’t show this photo. Try again or remove it to choose another."}
          </p>
        </div>
      </div>
      <p>Even after approval, sharing is your choice.</p>
      <div className="hold-actions">
        <button
          type="button"
          className="solid"
          disabled={busy}
          onClick={
            pending
              ? refresh
              : () =>
                  save(
                    "photos",
                    { action: "retry", photo_id: id },
                    "Photo approved and private",
                  )
          }
        >
          {pending ? "Check status" : "Try again"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            save("photos", { action: "remove", photo_id: id }, "Photo removed")
          }
        >
          Remove photo
        </button>
      </div>
      <a className="text" href="/help">
        Get help
      </a>
      {state.photos
        .filter((p) => p.share_allowed)
        .map((p) => (
          <button
            key={p.id}
            className="text"
            type="button"
            disabled={busy}
            onClick={() =>
              save(
                "photos",
                { action: "share", photo_id: p.id, allowed: false },
                "Sharing stopped",
              )
            }
          >
            Stop sharing {captions[p.fixture]}
          </button>
        ))}
    </section>
  );
}

function Verification({
  state,
  save,
  refresh,
}: {
  state: PhotoSetup;
  save: Save;
  refresh: () => void;
}) {
  const { busy } = useApp();
  const pending = state.verification === "appeal_pending";
  const retry = pending || state.verification === "failed_capture";
  const newCapture = state.appeal_decision === "retry_required";
  const approved = state.verification === "approved";
  const lead = state.photos.find((photo) => photo.lead);
  const shared = state.photos
    .filter((p) => p.share_allowed)
    .map((p) => captions[p.fixture]);
  const heading = {
    not_started: "Three separate checks",
    failed_capture: newCapture
      ? "A new photo is needed"
      : "Let’s try the photo again",
    appeal_pending: "Your appeal is waiting",
    approved: state.checks.complete
      ? "Photo setup complete"
      : "Your lead is still private",
  };
  const labels = {
    account: "Account control",
    adult: "Adult eligibility",
    photo: "Photo consistency",
  };
  return (
    <section className="verification-results" aria-labelledby="check-results">
      <div className="kicker">Simulation only</div>
      <h2 id="check-results" tabIndex={-1}>
        {heading[state.verification]}
      </h2>
      {retry && (
        <p>
          {pending
            ? "No review date is set. Check back here for the simulated decision. Retrying ends the appeal."
            : newCapture
              ? "The simulated reviewer couldn’t confirm the photo. Try the sample again."
              : "The sample selfie wasn’t clear enough. Retry or ask for a simulated review."}{" "}
          Introductions stay on hold.
        </p>
      )}
      {approved && state.appeal_decision === "approved" && (
        <p>
          Appeal approved in this simulation. Your sharing choices haven’t
          changed.
        </p>
      )}
      <dl className="check-list">
        {(["account", "adult", "photo"] as const).map((kind) => (
          <div key={kind}>
            <dt>{labels[kind]}</dt>
            <dd className={state.checks[kind] ? "check-complete" : undefined}>
              {state.checks[kind] ? (
                <>
                  <CheckIcon aria-hidden /> Simulated pass
                </>
              ) : kind === "photo" && retry ? (
                pending ? (
                  "Appeal pending"
                ) : newCapture ? (
                  "New capture requested"
                ) : (
                  "Capture failed"
                )
              ) : (
                "Incomplete"
              )}
            </dd>
          </div>
        ))}
      </dl>
      {lead && (
        <div className="photo-disclosure">
          <Portrait fixture={lead.fixture} />
          <div>
            <strong>
              {captions[lead.fixture]} ·{" "}
              {lead.share_allowed ? "Shared lead" : "Private lead"}
            </strong>
            <div className="small">
              {shared.length
                ? `Allowed in introductions · ${shared.join(", ")}`
                : "No photos approved for sharing."}
            </div>
          </div>
        </div>
      )}
      {approved &&
        lead &&
        (state.checks.complete ? (
          <>
            <p>
              Sharing a photo won’t start a search. Check what’s next on Home.
            </p>
            <a href="/home" className="primary">
              Return Home
            </a>
          </>
        ) : (
          <>
            <p>
              You can leave your lead private and stay out of search. Only a
              shared lead can appear first in an introduction.
            </p>
            <Next onClick={() => focusPhotoStep(`share-${lead.fixture}`)}>
              Review lead sharing
            </Next>
          </>
        ))}
      {!approved &&
        (state.checks.has_photo ? (
          <>
            {pending && <Next onClick={refresh}>Check appeal status</Next>}
            <p className="small">
              {retry ? "Retrying" : "Continuing"} allows a sample selfie
              comparison. No camera opens or selfie is stored.
            </p>
            <button
              type="button"
              className={pending ? "text" : "primary"}
              disabled={busy}
              onClick={() =>
                save(
                  "verification",
                  { action: retry ? "retry" : "start", consent: true },
                  "Check results saved",
                )
              }
            >
              {retry ? "Retry capture" : "Start simulated checks"}
            </button>
            {retry && !pending && !newCapture && (
              <button
                type="button"
                className="text"
                disabled={busy}
                onClick={() =>
                  save(
                    "verification",
                    { action: "appeal" },
                    "Appeal recorded locally",
                  )
                }
              >
                Request an appeal
              </button>
            )}
          </>
        ) : (
          <p>Add a portrait to try the simulated checks.</p>
        ))}
      <p className="small">
        Account and age are fictional. Check and appeal records stay until
        account deletion. These checks can’t establish identity or safety.
      </p>
      {(state.checks.account || state.checks.adult || state.checks.photo) && (
        <Confirm
          label="Withdraw verification permission"
          title="Stop these checks?"
          detail="This ends any pending appeal, clears all three checks and stops search. A pending introduction may close. Your photo sharing choices stay in place. You can change them separately."
          action={() =>
            save(
              "verification",
              { action: "withdraw" },
              "Verification permission withdrawn",
            )
          }
        />
      )}
    </section>
  );
}

function QuickTaps({ state, save }: { state: PhotoSetup; save: Save }) {
  const { run, write, busy } = useApp();
  const [preview, setPreview] = useState<Preview>();
  const propose = (text: string) =>
    run(async () => {
      const profile = await request<Profile>("me/profile");
      setPreview(
        await write<Preview>("me/edits/preview", {
          text,
          expected_profile_revision: profile.profile_revision,
        }),
      );
    });
  const choices: [Alignment, string][] = [
    ["important", "Important"],
    ["flexible", "Flexible"],
    ["unsure", "Unsure"],
  ];
  return (
    <>
      <details>
        <summary>Quick details · Optional</summary>
        <p>
          Tap to preview one change. You can skip these and keep your interview
          answers.
        </p>
        <fieldset disabled={busy}>
          <legend>When could you meet?</legend>
          <div className="actions">
            {["Weeknights", "Weekends"].map((label) => (
              <button
                type="button"
                key={label}
                onClick={() => propose(`I can meet on ${label.toLowerCase()}.`)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>How far would you travel?</legend>
          <div className="actions">
            {[20, 30, 45].map((minutes) => (
              <button
                type="button"
                key={minutes}
                onClick={() => propose(`I can travel ${minutes} minutes.`)}
              >
                {minutes} minutes
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>
            <LockClosedIcon aria-hidden /> How important are shared values?
          </legend>
          <p className="small">
            Only you can see this choice. It stays out of matching, your
            portrait and your reflection.
          </p>
          {choices.map(([value, label]) => (
            <label key={label}>
              <input
                type="radio"
                name="alignment"
                checked={state.alignment === value}
                onChange={() =>
                  save("values", { alignment: value }, "Private choice saved")
                }
              />
              {label}
            </label>
          ))}
          {state.alignment && (
            <button
              type="button"
              className="text"
              onClick={() =>
                save("values", { alignment: null }, "Choice removed")
              }
            >
              Forget this choice
            </button>
          )}
        </fieldset>
        <a href="/review">Review all your answers</a>
      </details>
      {preview && (
        <Modal title="Change this detail?" close={() => setPreview(undefined)}>
          {preview.changes.map((change) => (
            <div key={change.fact_id}>
              <p>
                <strong>
                  {change.field === "availability"
                    ? "Availability"
                    : "Travel limit"}
                </strong>
              </p>
              <p>Before · {change.before ?? "Not yet answered"}</p>
              <p>After · {change.after}</p>
            </div>
          ))}
          <p>
            Confirming keeps this detail private and turns off matching and
            sharing for it. You can choose permissions in About me.
          </p>
          {preview.affected_outputs.includes("private_report") && (
            <p>Your reflection may be refreshed.</p>
          )}
          <Next
            onClick={() =>
              run(async () => {
                setPreview(undefined);
                await write(`me/edits/${preview.edit_id}/confirm`, {
                  expected_profile_revision: preview.base_profile_revision,
                  fact_ids: preview.changes.map((c) => c.fact_id),
                });
              }, "Detail saved privately")
            }
          >
            Confirm change
          </Next>
          <button
            type="button"
            className="text"
            onClick={() => setPreview(undefined)}
          >
            Cancel
          </button>
        </Modal>
      )}
    </>
  );
}

function focusPhotoStep(id: string) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({
    block: id.startsWith("share-") ? "center" : "start",
    behavior: "instant",
  });
}

export function Photos({ initial }: { initial: PhotoSetup }) {
  const [state, setState] = useState(initial);
  const [blocked, setBlocked] = useState<"stale" | "unknown">();
  const [notice, setNotice] = useState("");
  const { run, write, busy } = useApp();
  const [pendingFocus, setPendingFocus] = useState<string>();
  // On return, keep the previous gallery masked until a fresh owner read.
  // A check can disappear even when the photo order has not changed.
  const live = !blocked && state.photos.length > 0;
  const { value: latest, fallback } = useCurrent(initial, "me/photos", live);
  const retired =
    live &&
    latest.revision >= state.revision &&
    state.photos.some(
      (p) =>
        !latest.photos.some(
          (current) => current.id === p.id && current.fixture === p.fixture,
        ),
    );

  // The response can arrive a frame before React mounts the new checkbox
  // or re-enables it. Wait for the committed result before moving focus.
  useEffect(() => {
    if (busy || !pendingFocus) return;
    setPendingFocus(undefined);
    if (pendingFocus === "tray")
      document
        .querySelector<HTMLButtonElement>(".fixture-tray button")
        ?.focus();
    else focusPhotoStep(pendingFocus);
  }, [busy, pendingFocus]);

  useEffect(() => {
    if (location.hash === "#check-results")
      focusPhotoStep(initial.held.length ? "photo-status" : "check-results");
  }, [initial.held.length]);

  const save: Save = (route, body, message) =>
    run(async () => {
      setNotice("");
      const previous = document.activeElement;
      let updated: PhotoSetup;
      try {
        updated = await write<PhotoSetup>(`me/${route}`, {
          ...body,
          expected_revision: state.revision,
        });
      } catch (error) {
        if (
          error instanceof Issue &&
          error.code === "IMAGE_UNAVAILABLE" &&
          body.action === "retry"
        ) {
          setNotice("Photo still unavailable");
          return;
        }
        // A lost acknowledgement may be a committed disclosure. Hide the old
        // checkboxes until the owner can read the current decisions again.
        if (
          !(error instanceof Issue) ||
          (error.status !== 409 && error.status !== 0 && error.status < 500)
        )
          throw error;
        setBlocked(error.status === 409 ? "stale" : "unknown");
        return;
      }
      setState(updated);
      if (updated.held.length || state.held.length) {
        setNotice(message);
        const released = updated.photos.find((p) => p.id === body.photo_id);
        setPendingFocus(
          updated.held.length
            ? "photo-status"
            : released
              ? `share-${released.fixture}`
              : "photo-gallery",
        );
        return;
      }
      // Closing the reset dialog restores its opener while the save is
      // pending. That button will disappear when the new row is rendered.
      // Respect a deliberate move to any other field.
      const restoredOpener =
        body.acknowledge_reset === true &&
        document.activeElement?.id === `add-${body.fixture}`;
      if (
        route === "values" ||
        (!restoredOpener &&
          document.activeElement !== previous &&
          document.activeElement !== document.body)
      ) {
        setNotice(message);
        return;
      }
      const target = updated.photos.find(
        (p) => p.id === body.photo_id || p.fixture === body.fixture,
      );
      if (
        route === "verification" ||
        (body.action === "share" && target?.lead && updated.checks.complete)
      )
        setPendingFocus("check-results");
      else {
        setNotice(message);
        setPendingFocus(target ? `share-${target.fixture}` : "tray");
      }
    });

  const reloadChecks = () =>
    run(async () => {
      const current = await request<PhotoSetup>("me/photos");
      setState(current);
      setBlocked(undefined);
      setNotice(current.held[0]?.status === "pending" ? "Still checking" : "");
      setPendingFocus(
        current.held.length
          ? "photo-status"
          : state.held.length
            ? "photo-gallery"
            : "check-results",
      );
    });

  if (live && fallback) return fallback;
  if (retired)
    return (
      <>
        <h1>Photo status changed</h1>
        <p>Check your current photos before continuing.</p>
        <Next onClick={reloadChecks}>Reload saved choices</Next>
      </>
    );
  if (blocked)
    return (
      <>
        <h1 tabIndex={-1} ref={(el) => el?.focus()}>
          Check what was saved
        </h1>
        <p>
          {blocked === "stale"
            ? "Your choices changed elsewhere. This change wasn’t applied."
            : "We couldn’t confirm the last change. It may have saved."}
        </p>
        <p>
          Check your current photos, sharing and verification before making
          another change.
        </p>
        <Next onClick={reloadChecks}>Reload saved choices</Next>
      </>
    );
  return (
    <>
      {state.held.length ? (
        <PhotoHold
          notice={notice}
          state={state}
          save={save}
          refresh={reloadChecks}
        />
      ) : (
        <>
          <div className="photo-notice" role="status">
            {notice && (
              <span>
                <CheckIcon aria-hidden />
                {notice}
              </span>
            )}
          </div>
          <Gallery state={state} save={save} />
          <Verification state={state} save={save} refresh={reloadChecks} />
          <QuickTaps state={state} save={save} />
        </>
      )}
      <div className="actions">
        {!state.checks.complete && (
          <a className="text" href="/home">
            Return Home
          </a>
        )}
        <a className="text" href="/review">
          Back to review
        </a>
      </div>
    </>
  );
}

export function Communities({
  initial,
  finished,
}: {
  initial: Community;
  finished: boolean;
}) {
  const [state, setState] = useState(initial);
  const { run, write, busy } = useApp();
  function choose(action: string, message: string, allowed?: boolean) {
    run(async () => {
      setState(
        await write<Community>("me/communities", {
          expected_revision: state.revision,
          action,
          allowed,
        }),
      );
      const selector =
        action === "skip" && !finished
          ? "#continue-interview"
          : action === "join"
            ? "#community-matching"
            : action === "leave"
              ? "main h1"
              : null;
      if (selector)
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>(selector)?.focus(),
        );
    }, message);
  }
  return (
    <>
      <div className="kicker">Optional community</div>
      <h1 tabIndex={-1}>{state.name}</h1>
      <p>
        A fictional group for exploring DC on foot. Joining is a private choice.
        Your invitation gives you no membership or priority.
      </p>
      {state.status === "joined" ? (
        <>
          <div className="note">
            <strong>
              <LockClosedIcon aria-hidden /> Joined · Self-declared
            </strong>
            <p className="small">
              The organizer can’t see who joins, who meets or your choices.
            </p>
          </div>
          <section>
            <h2>What may Shero do?</h2>
            <label>
              <input
                type="checkbox"
                id="community-matching"
                checked={state.matching}
                disabled={busy}
                onChange={(e) =>
                  choose("matching", "Matching choice saved", e.target.checked)
                }
              />
              Use for matching
            </label>
            <p className="small">
              With both people’s permission, shared membership may suggest a
              common interest. It never decides eligibility.
            </p>
            <label>
              <input
                type="checkbox"
                checked={state.sharing}
                disabled={busy}
                onChange={(e) =>
                  choose("sharing", "Disclosure choice saved", e.target.checked)
                }
              />
              Allow disclosure
            </label>
            <p className="small">
              Only if both people agree, an introduction may say “
              {approvedWording}”
            </p>
            <p className="source">
              {state.wording
                ? `Approved wording · ${state.wording}`
                : "Membership stays hidden."}
            </p>
            <Confirm
              label="Leave community"
              title={`Leave ${state.name}?`}
              detail="Leaving stops future use and disclosure. Rejoining starts with both choices off."
              action={() => choose("leave", "Community permissions withdrawn")}
            />
          </section>
        </>
      ) : (
        <>
          {state.status === "skipped" && (
            <p role="status">Skipped. You can change your mind later.</p>
          )}
          {state.status === "left" && (
            <p role="status">You left. Both permissions are off.</p>
          )}
          <p className="small">
            The organizer can’t see your participation. You decide separately
            whether Shero may use or share membership.
          </p>
          <Next onClick={() => choose("join", "Joined privately")}>
            Join privately
          </Next>
          {state.status === "invited" && (
            <button
              type="button"
              className="text"
              disabled={busy}
              onClick={() => choose("skip", "Community skipped")}
            >
              Skip community
            </button>
          )}
        </>
      )}
      <div className="actions">
        {!finished && (
          <a
            id="continue-interview"
            href="/interview"
            className={state.status === "invited" ? "text" : "primary"}
          >
            Continue interview
          </a>
        )}
        <a href="/home">Return Home</a>
      </div>
    </>
  );
}
