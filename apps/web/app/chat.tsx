"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpIcon,
  CalendarIcon,
  LockClosedIcon,
  Pencil1Icon,
} from "@radix-ui/react-icons";
import type { Chat, History } from "../../../packages/contracts/contact";
import { LocalTime, useCurrent } from "./introductions";
import { ReportConnection } from "./evidence";
import { useApp } from "./shared";
import { focusDraft, useDraftDestination } from "./chat-draft";
import "./chat.css";
import "./landing.css";

const opener = "What would a relaxed first meeting look like for you?";

export function ChatPanel({ id, paused }: { id: string; paused: boolean }) {
  const path = `connections/${id}/messages`;
  const { write, run, busy } = useApp();
  const { value, refresh, change, fallback } = useCurrent<Chat | null>(
    null,
    path,
  );
  const [text, setText] = useState("");
  const edit = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLOListElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const { issue, status, clearIssue } = useDraftDestination(
    "chat",
    id,
    !!value && !fallback,
    (draft) => {
      if (
        draft.kind !== "chat" ||
        !edit.current ||
        value?.id !== id ||
        edit.current.closest("[inert]")
      )
        return "I couldn’t verify the current conversation.";
      if (paused) return "Sending is paused. Nothing was added.";
      if (busy) return "Please wait for the current action to finish.";
      if (text || edit.current.value)
        return "I kept your existing chat draft. Finish it before adding a new one.";
      clearIssue();
      setText(draft.text);
      focusDraft(edit.current, edit.current.form ?? edit.current);
    },
  );
  const count = value?.messages.length;
  useEffect(() => {
    const list = bottom.current;
    if (list && follow.current && count) list.scrollTop = list.scrollHeight;
  }, [count]);
  return (
    <section className="member-chat" id="chat" aria-labelledby="chat-heading">
      <h2 id="chat-heading">
        {value && !fallback
          ? `Chat with member ${value.partner}`
          : "Private chat"}
      </h2>
      {fallback ??
        (!value ? (
          <p role="status">Opening the conversation…</p>
        ) : (
          <>
            <p className="small">
              <LockClosedIcon aria-hidden /> Only you two can read this chat.
              You can share selected messages with safety staff in a report. The
              matchmaker can’t read them.{" "}
              <a href="/help/safety#report-start">
                Asked for money or codes? Get help
              </a>
            </p>
            {count === 0 ? (
              !text && (
                <div className="opener">
                  <div className="kicker">Optional opener</div>
                  <p>{opener}</p>
                  <button
                    className="text"
                    type="button"
                    disabled={paused || busy}
                    onClick={() => {
                      clearIssue();
                      setText(opener);
                      if (edit.current)
                        focusDraft(
                          edit.current,
                          edit.current.form ?? edit.current,
                        );
                    }}
                  >
                    <Pencil1Icon aria-hidden />
                    Use as a draft
                  </button>
                </div>
              )
            ) : (
              <ol
                className="thread-log"
                aria-label="Messages"
                aria-live="polite"
                aria-relevant="additions"
                ref={bottom}
                onScroll={({ currentTarget: list }) => {
                  follow.current =
                    list.scrollHeight - list.clientHeight - list.scrollTop < 40;
                }}
              >
                {value.messages.map((m) => (
                  <li key={m.id} className={m.mine ? "mine" : ""}>
                    <div dir="auto">{m.text}</div>
                    <small>
                      {m.mine ? "You" : `Member ${value.partner}`} ·{" "}
                      {m.pending ? (
                        "Sending…"
                      ) : (
                        <LocalTime instant={m.sent_at} />
                      )}
                    </small>
                  </li>
                ))}
              </ol>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (paused || !text.trim() || busy) return;
                run(async () => {
                  follow.current = true;
                  await change(() => write<Chat>(path, { text: text.trim() }));
                  setText("");
                  requestAnimationFrame(() => edit.current?.focus());
                });
              }}
            >
              {issue && (
                <p role="status" className="note" tabIndex={-1} ref={status}>
                  {issue}
                </p>
              )}
              <div className="row composer-heading">
                <label
                  htmlFor="chat-draft"
                  className={text ? "draft-label" : undefined}
                >
                  Message
                </label>
                {text && (
                  <strong id="chat-recipient">To member {value.partner}</strong>
                )}
                <a href="#plan-heading">
                  <CalendarIcon aria-hidden /> Plan together
                </a>
              </div>
              <textarea
                id="chat-draft"
                ref={edit}
                value={text}
                rows={text ? 4 : 2}
                aria-describedby={text ? "chat-recipient" : undefined}
                maxLength={1000}
                onChange={(event) => {
                  clearIssue();
                  if (!text && event.target.value && event.target.form)
                    focusDraft(event.target, event.target.form);
                  setText(event.target.value);
                }}
                placeholder="Write your own message…"
                autoComplete="off"
                disabled={busy}
                readOnly={paused}
                required
              />
              <div className="row">
                <small>
                  {paused ? "Sending paused" : "Fictional details only"}
                </small>
                <button
                  type="submit"
                  className="solid"
                  disabled={paused || busy || !text.trim()}
                >
                  Send <ArrowUpIcon aria-hidden />
                </button>
              </div>
            </form>
          </>
        ))}
    </section>
  );
}

export function ConnectionHistory({ initial }: { initial: History }) {
  const { value, refresh, fallback } = useCurrent(initial, "me/connections");
  if (fallback) return fallback;
  if (!value.connections.length) return null;
  return (
    <section aria-labelledby="past-heading">
      <h2 id="past-heading">Your connections</h2>
      <p className="small">
        You can check in privately or report a concern even after a conversation
        ends.
      </p>
      {value.connections.map((c) => (
        <div key={c.id} className="connection-item">
          <strong>
            Member {c.partner} · {c.closed ? "Closed" : "Open"}
          </strong>
          <div className="small">
            Connected <LocalTime instant={c.opened_at} />
          </div>
          {!c.closed && (
            <a className="text" href="/connection">
              Open connection
            </a>
          )}
          <a className="text" href={`/check-in?id=${c.id}`}>
            Private check-in
          </a>
          <ReportConnection id={c.id} refresh={refresh} />
        </div>
      ))}
    </section>
  );
}
