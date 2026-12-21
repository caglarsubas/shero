"use client";
import { useEffect, useState } from "react";
import type {
  PrivacyQueue,
  PrivacyRequest,
  PrivacyTopic,
} from "../../../packages/contracts/privacy-requests";
import { Next, useApp } from "./shared";
import { LocalTime, useCurrent } from "./introductions";

const topicNames: Record<PrivacyTopic, string> = {
  profile: "Correct a profile detail",
  contact: "Correct a contact",
  records: "Access my records",
};
const answers = {
  review_details:
    "Review your details and use Correct on the entry you want to change. Confirm the updated version before allowing any use.",
  verify_contact:
    "Open Sign-in and devices to verify your current and replacement contacts. Support can’t change them for you.",
  download_copy:
    "You can get a private copy through Download my data. Verify your account when you request the copy and again to collect it.",
};
const statusNames = {
  received: "Received",
  reviewing: "Under review",
  resolved: "Response ready",
};

function useRequests(path: string) {
  const { run, write } = useApp();
  const { value, refresh, change, fallback } = useCurrent<PrivacyQueue | null>(
    null,
    path,
  );
  const [error, setError] = useState(false);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  function send(action: object, done: () => void) {
    run(async () => {
      setError(false);
      try {
        await change(() => write<PrivacyQueue>(path, action));
        done();
      } catch {
        setError(true);
      }
    });
  }
  return {
    value,
    send,
    fallback,
    problem: error && (
      <p role="alert">
        We couldn’t confirm this action. Check the current request before trying
        again.
      </p>
    ),
  };
}
function Receipt({ item }: { item: PrivacyRequest }) {
  return (
    <>
      <strong>{topicNames[item.topic]}</strong>
      <span className="small">
        {statusNames[item.status]} · {item.id.slice(0, 8)}
      </span>
      {item.resolved_at ? (
        <span className="small">
          Answered <LocalTime instant={item.resolved_at} />
        </span>
      ) : (
        <span className="small">
          {item.overdue ? "Overdue since" : "Response due"}{" "}
          <LocalTime instant={item.due_at} />
        </span>
      )}
    </>
  );
}

export function MyRequests({ download }: { download: () => void }) {
  const { value, send, fallback, problem } = useRequests("me/privacy/requests");
  const [topic, choose] = useState<PrivacyTopic>();
  const [sent, confirm] = useState(false);
  const { busy } = useApp();
  if (fallback) return fallback;
  if (!value) return <p role="status">Checking requests…</p>;
  const active = value.requests.some((x) => x.topic === topic && !x.resolution);
  return (
    <>
      {problem}
      {sent && (
        <p className="privacy-saved" role="status">
          Request received. Your data hasn’t changed.
        </p>
      )}
      <label>
        What do you need?
        <select
          value={topic ?? ""}
          disabled={busy}
          onChange={(e) => {
            choose(e.target.value as PrivacyTopic);
            confirm(false);
          }}
        >
          <option value="">Choose a request</option>
          {(Object.keys(topicNames) as PrivacyTopic[]).map((t) => (
            <option key={t} value={t}>
              {topicNames[t]}
            </option>
          ))}
        </select>
      </label>
      <p className="small">
        Only the category and timing go to support. This demo simulates a
        seven-day response target. No one monitors it.
      </p>
      {active ? (
        <p role="status">This request is already open.</p>
      ) : (
        <Next
          disabled={!topic}
          onClick={() =>
            send(
              { topic, kind: topic === "records" ? "access" : "correction" },
              () => {
                confirm(true);
                choose(undefined);
              },
            )
          }
        >
          Send request
        </Next>
      )}
      <h3>My requests</h3>
      {!value.requests.length && <p className="small">No requests yet.</p>}
      <ul className="privacy-list">
        {value.requests.map((item) => (
          <li key={item.id}>
            <Receipt item={item} />
            {item.resolution && (
              <>
                <p>{answers[item.resolution]}</p>
                {item.resolution === "download_copy" ? (
                  <button type="button" onClick={download}>
                    Get a copy
                  </button>
                ) : item.resolution === "review_details" ? (
                  <a href="/review">Review my details</a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      location.hash = "access";
                      location.reload();
                    }}
                  >
                    Sign-in and devices
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function PrivacyInbox() {
  const { value, send, fallback, problem } = useRequests("operations/privacy");
  const { busy } = useApp();
  const [sent, saved] = useState(false);
  if (fallback) return fallback;
  if (!value || (!value.requests.length && !problem && !sent)) return null;
  return (
    <section aria-labelledby="privacy-requests">
      <h2 id="privacy-requests">Privacy requests</h2>
      <p className="small">
        Review and return a private next step. This won’t grant access or edit a
        member’s account.
      </p>
      {problem}
      {sent && <p role="status">Private response recorded.</p>}
      <ul className="privacy-list">
        {value.requests.map((item) => {
          const reviewing = item.status === "reviewing";
          return (
            <li key={item.id}>
              <Receipt item={item} />
              {reviewing && (
                <p>
                  {
                    answers[
                      item.topic === "records"
                        ? "download_copy"
                        : item.topic === "profile"
                          ? "review_details"
                          : "verify_contact"
                    ]
                  }
                </p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  send(
                    {
                      id: item.id,
                      expected_revision: item.revision,
                      action: reviewing ? "resolve" : "review",
                    },
                    () => saved(reviewing),
                  )
                }
              >
                {reviewing ? "Send private response" : "Start review"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
