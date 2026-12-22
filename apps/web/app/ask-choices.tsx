"use client";

import { useState } from "react";
import type { AskResult } from "../../../packages/contracts/ask";
import type { useAsk } from "./use-ask";
import { offerDraft } from "./chat-draft";

type Props = {
  view: AskResult;
  submit: (text: string) => void;
  commit: ReturnType<typeof useAsk>["commit"];
  cancel: () => void;
  close: () => void;
};

export function AskChoices({ view, submit, commit, cancel, close }: Props) {
  const [edited, setEdited] = useState(false);
  const [draft, setDraft] = useState(view.draft ?? "");
  const [note, setNote] = useState("");
  const choice = edited && view.alternative ? view.alternative : view.decision;
  const stop = choice?.path === "me/permissions/revoke";
  const venue = view.venue;
  const [quiet, setQuiet] = useState(venue?.quiet ?? "prefer");
  const [limit, setLimit] = useState(String(view.travel?.minutes ?? ""));
  const [editing, setEditing] = useState(false);
  const lines = view.lines.filter(
    (line) => !view.sharing || line !== "Matching is off.",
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
              aria-label="Edit wording"
              onClick={() => setEdited(!edited)}
            >
              {edited ? "Remove final period" : "Edit wording · Add a period"}
            </button>
          )}
        </>
      )}
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {view.sharing && (
        <div className="ask-use">
          <span>Used for matching</span>
          <strong>{view.sharing.matching ? "Yes" : "No"}</strong>
        </div>
      )}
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
        view.sharing &&
        !view.travel &&
        view.kind !== "unavailable" &&
        view.sharing.label !== "Travel limit" && (
          <button
            className="solid"
            type="button"
            onClick={() =>
              submit(
                view.sharing?.wording
                  ? "Stop sharing this wording"
                  : "Share this wording",
              )
            }
          >
            {view.sharing.wording
              ? "Review withdrawal"
              : "Preview exact wording"}
          </button>
        )
      )}
      {view.travel && (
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
                <button
                  type="button"
                  className="solid"
                  onClick={() => commit({ kind: "travel" })}
                >
                  Save travel limit
                </button>
              </>
            )}
          </div>
        </>
      )}
      {view.draft && (
        <>
          <label className="ask-label">
            Private draft
            <textarea
              rows={3}
              maxLength={500}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setNote("");
              }}
            />
          </label>
          {view.journey === "J07" &&
            view.connection_id &&
            location.pathname === "/connection" && (
              <button
                type="button"
                disabled={!draft.trim()}
                onClick={() => {
                  if (
                    view.connection_id &&
                    offerDraft(view.connection_id, draft)
                  )
                    close();
                  else
                    setNote(
                      "I kept your existing chat draft. Clear it in the conversation first.",
                    );
                }}
              >
                Use as a draft
              </button>
            )}
          {note && <p role="status">{note}</p>}
        </>
      )}
      {view.planning && <DateDraft plan={view.planning} />}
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

function DateDraft({ plan }: { plan: NonNullable<AskResult["planning"]> }) {
  const [date, setDate] = useState(
    plan.windows.length === 1 ? plan.windows[0].id : "",
  );
  const [area, setArea] = useState("");
  const window = plan.windows.find((w) => w.id === date);
  return (
    <div>
      <label className="ask-label">
        When in DC?
        <select value={date} onChange={(e) => setDate(e.target.value)}>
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
        <select value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">Choose an area</option>
          {plan.zones.map((z) => (
            <option key={z} value={z}>
              {{ central: "Central DC", west: "West DC", east: "East DC" }[z]}
            </option>
          ))}
        </select>
      </label>
      {window && area && (
        <p className="ask-saved" role="status">
          {window.label} · {area} area. This draft stays here. Share your
          availability in Plan together.
        </p>
      )}
    </div>
  );
}
