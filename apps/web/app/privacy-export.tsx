"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  ExportChallenge,
  ExportStatus,
  PersonalExport,
} from "../../../packages/contracts/privacy-export";
import { LocalTime, useCurrent } from "./introductions";
import { Issue, Next, useApp } from "./shared";

const path = "me/privacy/export";

function saveFile(copy: PersonalExport) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }),
  );
  link.href = url;
  link.download = "shero-my-data.json";
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function PersonalCopy() {
  const { value, refresh, change, fallback } = useCurrent<ExportStatus | null>(
    null,
    path,
  );
  const { busy, run, write } = useApp();
  const [actor, pick] = useState("");
  const [error, warn] = useState("");
  useEffect(() => {
    void refresh();
  }, [refresh]);
  // Leaving this screen cancels any pending local save, even if the server
  // already consumed the one-use grant. A return requires a fresh request.
  const generation = useRef(0);
  useLayoutEffect(() => {
    const interrupt = () => {
      generation.current++;
    };
    document.addEventListener("visibilitychange", interrupt);
    window.addEventListener("pagehide", interrupt);
    window.addEventListener("offline", interrupt);
    return () => {
      interrupt();
      document.removeEventListener("visibilitychange", interrupt);
      window.removeEventListener("pagehide", interrupt);
      window.removeEventListener("offline", interrupt);
    };
  }, []);
  const masked = fallback !== null;
  useEffect(() => {
    if (masked || value?.state === "queued") pick("");
  }, [value?.state, masked]);
  if (fallback) return fallback;
  if (!value) return <p role="status">Checking availability…</p>;
  const ready = value.state === "ready";
  const expired = value.state === "expired";
  function check() {
    const token = generation.current;
    const interrupted = () =>
      token !== generation.current || document.hidden || !navigator.onLine;
    const purpose = ready ? "download" : "request";
    run(async () => {
      warn("");
      try {
        const { challenge } = await write<ExportChallenge>(
          `${path}/challenge`,
          { actor, purpose },
        );
        if (interrupted()) throw new Issue("OFFLINE");
        if (ready) {
          const copy = await write<PersonalExport>(`${path}/download`, {
            challenge,
          });
          if (interrupted()) throw new Issue("OFFLINE");
          saveFile(copy);
          await refresh();
        } else await change(() => write<ExportStatus>(path, { challenge }));
      } catch (error) {
        warn(
          error instanceof Issue && error.status === 403
            ? "We couldn’t verify this account. Choose your fictional member again."
            : "Check the current status. If a download was interrupted, request a fresh copy.",
        );
        await refresh();
      } finally {
        pick("");
      }
    });
  }
  return (
    <>
      <div role="status" className="privacy-note">
        <h3>
          {
            {
              ready: "Your copy is ready",
              expired: "Your copy expired",
              downloaded: "Download link used",
              queued: "Preparing your copy",
              idle: "A private copy",
            }[value.state]
          }
        </h3>
        {value.state === "downloaded" ? (
          <p>
            Check your browser’s downloads. If saving wasn’t supported, request
            a new copy in a browser that supports files.
          </p>
        ) : expired ? (
          <p>Request a new copy to continue.</p>
        ) : value.state === "idle" ? (
          <p>
            Get your current choices, approved portrait lines and eligible
            matching details as a JSON file. Other people’s records, reports and
            safety cases stay out.
          </p>
        ) : (
          <p>
            Only this session can collect your copy.{" "}
            {value.expires_at && (
              <>
                Available until <LocalTime instant={value.expires_at} />.
              </>
            )}
          </p>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {value.state === "queued" ? (
        <>
          <p className="small">
            You can come back here. The worker will prepare your copy when
            available.
          </p>
          <button type="button" onClick={refresh}>
            Check progress
          </button>
        </>
      ) : (
        <>
          <strong>
            {ready ? "Verify again to download" : "Verify to request a copy"}
          </strong>
          <p className="small">
            Choose your fictional member.{" "}
            {ready
              ? "Save only on a private device. You can use this download once."
              : "You’ll have ten minutes from your request to verify again and download."}
          </p>
          <fieldset
            className="privacy-letters"
            aria-label="Fictional account verification"
          >
            {Array.from("ABCDEFGHIJ", (letter) => (
              <button
                type="button"
                aria-label={`Verify as ${letter}`}
                aria-pressed={actor === letter}
                key={letter}
                disabled={busy}
                onClick={() => {
                  pick(letter);
                  warn("");
                }}
              >
                {letter}
              </button>
            ))}
          </fieldset>
          <Next onClick={check} disabled={!actor}>
            {ready ? "Download JSON" : "Request my copy"}
          </Next>
        </>
      )}
    </>
  );
}
