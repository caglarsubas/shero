"use client";

import { useState } from "react";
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
import { Confirm, Modal, Next, request, useApp } from "./shared";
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
  const available = fixtures.filter(
    (f) => !state.photos.some((p) => p.fixture === f),
  );
  return (
    <>
      <div className="kicker">Your portrait · Local examples</div>
      <h1 tabIndex={-1}>Choose a lead photo</h1>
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
      {state.verification === "appeal_pending" && (
        <p className="small">
          Adding or removing a photo ends the pending appeal and requires a new
          check.
        </p>
      )}
      {available.length > 0 && (
        <div className="fixture-tray">
          {available.map((fixture) => (
            <button
              type="button"
              key={fixture}
              disabled={busy}
              onClick={() =>
                save(
                  "photos",
                  { action: "add", fixture },
                  "Photo added privately",
                )
              }
            >
              <Portrait fixture={fixture} />
              <span>
                <PlusIcon aria-hidden /> Add {captions[fixture]}
              </span>
            </button>
          ))}
        </div>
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
                detail="This removes the image and its sharing permission. You’ll need a new photo check."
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
    </>
  );
}

function Verification({ state, save }: { state: PhotoSetup; save: Save }) {
  const { busy } = useApp();
  const pending = state.verification === "appeal_pending";
  const retry = pending || state.verification === "failed_capture";
  const labels = {
    account: "Account control",
    adult: "Adult eligibility",
    photo: "Photo consistency",
  };
  return (
    <section>
      <div className="kicker">Simulation only</div>
      <h2 id="check-results" tabIndex={-1}>
        Three separate checks
      </h2>
      <p className="small">
        The simulator uses a fictional account, age and sample selfie. There’s
        no camera, stored selfie or real identity assurance. Withdrawing
        permission clears current approvals. The local record of each check and
        appeal stays until you delete the account.
      </p>
      <dl className="check-list">
        {(["account", "adult", "photo"] as const).map((kind) => (
          <div key={kind}>
            <dt>{labels[kind]}</dt>
            <dd>
              {state.checks[kind] ? (
                <>
                  <CheckIcon aria-hidden /> Simulated pass
                </>
              ) : kind === "photo" && retry ? (
                pending ? (
                  "Appeal pending"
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
      {retry && (
        <p role="status">
          {pending
            ? "Your appeal is pending in this local demo. A successful retry will close it. Nobody will contact you."
            : "The simulated selfie wasn’t clear enough. You can retry or ask for a review. Introductions stay on hold."}
        </p>
      )}
      {state.verification !== "approved" &&
        (state.checks.has_photo ? (
          <>
            <p className="small">
              By continuing, you allow the simulator to compare these portraits
              with a separate sample selfie. This grants no sharing rights.
            </p>
            <Next
              onClick={() =>
                save(
                  "verification",
                  { action: retry ? "retry" : "start", consent: true },
                  "Check results saved",
                )
              }
            >
              {retry ? "Retry capture" : "Start simulated checks"}
            </Next>
            {retry && !pending && (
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
      {(state.checks.account || state.checks.adult || state.checks.photo) && (
        <Confirm
          label="Withdraw verification permission"
          title="Stop these checks?"
          detail="This ends any pending appeal and clears your approvals. You’ll need to complete the checks again to look."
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

export function Photos({ initial }: { initial: PhotoSetup }) {
  const [state, setState] = useState(initial);
  const { run, write } = useApp();
  const save: Save = (route, body, message) =>
    run(async () => {
      const updated = await write<PhotoSetup>(`me/${route}`, {
        ...body,
        expected_revision: state.revision,
      });
      setState(updated);
      // Move focus to a meaningful result when a one-shot button disappears.
      if (route === "verification") {
        requestAnimationFrame(() =>
          document.getElementById("check-results")?.focus(),
        );
      } else if (route === "photos") {
        const target = updated.photos.find(
          (p) => p.id === body.photo_id || p.fixture === body.fixture,
        );
        requestAnimationFrame(() => {
          const el = target
            ? document.getElementById(`share-${target.fixture}`)
            : document.querySelector<HTMLButtonElement>(".fixture-tray button");
          el?.focus();
        });
      }
    }, message);
  return (
    <>
      <Gallery state={state} save={save} />
      <Verification state={state} save={save} />
      <QuickTaps state={state} save={save} />
      <div className="actions">
        <a className={state.checks.complete ? "primary" : "text"} href="/home">
          Return Home
        </a>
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
