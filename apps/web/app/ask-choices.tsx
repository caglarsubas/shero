"use client";

import { useState } from "react";
import type { AskResult } from "../../../packages/contracts/ask";
import type { useAsk } from "./use-ask";
import { useRouter } from "next/navigation";
import { type ConnectionDraft, offerDraft } from "./chat-draft";

type Props = {
  csrf: string;
  view: AskResult;
  submit: (text: string) => void;
  commit: ReturnType<typeof useAsk>["commit"];
  cancel: () => void;
  close: () => void;
};

export function AskChoices({
  csrf,
  view,
  submit,
  commit,
  cancel,
  close,
}: Props) {
  const [edited, setEdited] = useState(false);
  const [draft, setDraft] = useState(view.draft ?? "");
  const [note, setNote] = useState("");
  const [checking, setChecking] = useState(false);
  const [stale, setStale] = useState(false);
  const router = useRouter();
  async function transfer(
    button: HTMLButtonElement,
    selection: ConnectionDraft,
  ) {
    if (!view.connection_id || checking) return;
    setChecking(true);
    setNote("");
    const issue = await offerDraft(
      { id: view.connection_id, csrf, draft: selection },
      button,
      () => router.replace("/connection"),
      close,
      () => {
        setDraft("");
        setStale(true);
      },
    );
    if (issue) {
      setChecking(false);
      setNote(issue);
    }
  }
  const choice = edited && view.alternative ? view.alternative : view.decision;
  const stop = choice?.path === "me/permissions/revoke";
  const venue = view.venue;
  const [quiet, setQuiet] = useState(venue?.quiet ?? "prefer");
  const [limit, setLimit] = useState(
    String(view.travel?.minutes ?? view.unchanged_travel_minutes ?? ""),
  );
  const [editing, setEditing] = useState(false);
  const lines = view.lines.filter(
    (line) => line !== view.sharing?.matching_status,
  );
  return (
    <>
      {view.sharing?.wording && (
        <blockquote>“{view.sharing.wording}”</blockquote>
      )}
      {choice && !stop && (
        <>
          <p className="ask-tag">Suggested wording · Not shared</p>
          <blockquote>“{choice.wording}”</blockquote>
          {view.alternative && (
            <button
              type="button"
              className="text"
              onClick={() => setEdited(!edited)}
            >
              {edited ? "Remove final period" : "Add a final period"}
            </button>
          )}
        </>
      )}
      {view.deliveries?.map(({ date, entries }) => (
        <div key={date} className="ask-deliveries">
          <h4>{date}</h4>
          <ol aria-label={`Deliveries on ${date}`}>
            {entries.map(({ ordinal, audience, contents }) => (
              <li key={ordinal}>
                <strong>{audience}</strong> · {contents}
              </li>
            ))}
          </ol>
        </div>
      ))}
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {view.sharing && (
        <fieldset
          className={choice ? "ask-permission ask-decision" : "ask-permission"}
          aria-label={choice ? "Sharing decision" : undefined}
        >
          <div className="ask-use">
            <strong>{view.sharing.matching_status}</strong>
          </div>
          {choice ? (
            <div className="ask-actions">
              <button type="button" onClick={cancel}>
                Cancel
              </button>
              <button
                type="button"
                className="solid"
                onClick={() => commit({ kind: "sharing", choice })}
              >
                {choice.label}
              </button>
            </div>
          ) : (
            !view.travel &&
            !view.options &&
            view.kind !== "unavailable" &&
            view.sharing.label !== "Travel limit" && (
              <button
                className="solid"
                type="button"
                onClick={() =>
                  submit(
                    view.sharing?.wording
                      ? view.sharing.matching
                        ? "Change that"
                        : "Stop sharing this wording"
                      : "Share this wording",
                  )
                }
              >
                {view.sharing.wording
                  ? view.sharing.matching
                    ? "Review my uses"
                    : "Review withdrawal"
                  : "Preview exact wording"}
              </button>
            )
          )}
        </fieldset>
      )}
      {(view.travel || view.unchanged_travel_minutes !== undefined) && (
        <>
          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit(`Make my travel limit ${limit} minutes.`);
              }}
            >
              <label>
                Travel limit in minutes
                <input
                  type="number"
                  min="1"
                  max="240"
                  value={limit}
                  required
                  onChange={(e) => setLimit(e.target.value)}
                />
              </label>
              <button type="submit">Review change</button>
            </form>
          )}
          <div className="ask-actions">
            <button type="button" onClick={cancel}>
              Cancel
            </button>
            {!editing && (
              <>
                <button type="button" onClick={() => setEditing(true)}>
                  Edit
                </button>
                {view.travel && (
                  <button
                    type="button"
                    className="solid"
                    onClick={() => commit({ kind: "travel" })}
                  >
                    Save travel limit
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
      {view.draft && !stale && (
        <>
          <label className="ask-label">
            Private draft
            <textarea
              rows={3}
              disabled={checking}
              maxLength={500}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setNote("");
              }}
            />
          </label>
          {view.journey === "J07" && view.connection_id && (
            <button
              type="button"
              className="solid"
              disabled={!draft.trim() || checking}
              onClick={(e) =>
                transfer(e.currentTarget, { kind: "chat", text: draft })
              }
            >
              Use as a draft
            </button>
          )}
        </>
      )}
      {view.planning && view.connection_id && !stale && (
        <DateDraft
          plan={view.planning}
          transfer={transfer}
          checking={checking}
        />
      )}
      {checking && <p role="status">Checking your connection…</p>}
      {note && <p role="status">{note}</p>}
      {venue?.quiet && (
        <>
          <label className="ask-label">
            For venue suggestions only
            <select
              value={quiet}
              onChange={(event) =>
                setQuiet(
                  event.target.value === "require" ? "require" : "prefer",
                )
              }
            >
              <option value="prefer">Show quieter places first</option>
              <option value="require">Suggest quiet places only</option>
            </select>
          </label>
          <button
            type="button"
            disabled={quiet === venue.quiet}
            onClick={() => commit({ kind: "venue", quiet })}
          >
            Save venue preference
          </button>
        </>
      )}
    </>
  );
}

function DateDraft({
  plan,
  transfer,
  checking,
}: {
  plan: NonNullable<AskResult["planning"]>;
  transfer: (button: HTMLButtonElement, draft: ConnectionDraft) => void;
  checking: boolean;
}) {
  const [date, setDate] = useState(
    plan.windows.length === 1 ? plan.windows[0].id : "",
  );
  const [area, setArea] = useState<string>(plan.selected_zone ?? "");
  const window = plan.windows.find((w) => w.id === date);
  const zone = plan.zones.find((z) => z === area);
  return (
    <div>
      <label className="ask-label">
        When in DC?
        <select
          disabled={checking}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        >
          <option value="">Choose a day</option>
          {plan.windows.map((w) => (
            <option key={w.id} value={w.id}>
              {w.label}
            </option>
          ))}
        </select>
      </label>
      <label className="ask-label">
        Where?
        <select
          disabled={checking}
          value={area}
          onChange={(e) => setArea(e.target.value)}
        >
          <option value="">Choose an area</option>
          {plan.zones.map((z) => (
            <option key={z} value={z}>
              {{ central: "Central DC", west: "West DC", east: "East DC" }[z]}
            </option>
          ))}
        </select>
      </label>
      {window && zone && (
        <>
          <p className="small" role="status">
            {window.label} ·{" "}
            {{ central: "Central DC", west: "West DC", east: "East DC" }[zone]}.
            Review before saving.
          </p>
          <button
            type="button"
            className="solid"
            disabled={checking}
            onClick={(e) =>
              transfer(e.currentTarget, {
                kind: "plan",
                date: window.id,
                area: zone,
                revision: plan.revision,
              })
            }
          >
            Review availability
          </button>
        </>
      )}
    </div>
  );
}
