"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { ReloadIcon } from "@radix-ui/react-icons";
import type { Card } from "../../../packages/contracts/candidates";
import { Portrait } from "./setup";
import { request, useApp } from "./shared";
import "./introductions.css";

const localDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

export function LocalTime({ instant }: { instant: string }) {
  return <time dateTime={instant}>{localDate.format(new Date(instant))}</time>;
}

// Review and member screens show only current server projections. Never let
// a poll that started before a decision overwrite its result. Hide previews
// on disconnect or background until they can be checked again.
export function useCurrent<T>(
  initial: T,
  path: string,
  live = true,
  recheckAfter?: (snapshot: T) => number | null,
) {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<"current" | "checking" | "unavailable">(
    "current",
  );
  const generation = useRef(0);
  const away = useRef(false);
  const needsRead = useRef(false);
  const { busy } = useApp();
  const refresh = useCallback(async () => {
    if (away.current || document.hidden || !navigator.onLine) return;
    const token = ++generation.current;
    try {
      const next = await request<T>(path, {
        signal: AbortSignal.timeout(10000),
      });
      if (token !== generation.current) return;
      setValue(next);
      setStatus("current");
    } catch {
      if (token === generation.current) setStatus("unavailable");
    } finally {
      if (token === generation.current) needsRead.current = false;
    }
  }, [path]);
  // Keep these listeners attached during writes. A response dispatched
  // before suspension cannot authorize revealing the card on return.
  useLayoutEffect(() => {
    if (!live) return;
    const mask = () => {
      generation.current++;
      needsRead.current = true;
      setStatus(navigator.onLine ? "checking" : "unavailable");
    };
    const resume = () => {
      if (away.current || document.hidden || !navigator.onLine) {
        // A frozen page may get no further animation frame.
        flushSync(mask);
      } else if (!busy) void refresh();
    };
    const hide = () => {
      // The app reloads on a persisted pageshow to verify the session.
      // Keep this old document shielded until that load completes.
      away.current = true;
      flushSync(mask);
    };
    if (document.hidden || !navigator.onLine) mask();
    else if (needsRead.current && !busy) void refresh();
    window.addEventListener("pagehide", hide);
    window.addEventListener("online", resume);
    window.addEventListener("offline", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      generation.current++;
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [live, busy, refresh]);

  useEffect(() => {
    if (!live || busy || status === "checking") return;
    let checking = false;
    const timer = setInterval(async () => {
      if (checking || needsRead.current) return;
      checking = true;
      await refresh();
      checking = false;
    }, 3500);
    return () => clearInterval(timer);
  }, [live, busy, refresh, status]);

  // A sensitive preview may expire between polls. Hide it while the
  // server checks the deadline. Only a fresh projection can reopen it.
  useEffect(() => {
    if (!live || !recheckAfter || busy || status !== "current") return;
    const delay = recheckAfter(value);
    if (delay === null) return;
    if (document.hidden || !navigator.onLine) {
      setStatus(navigator.onLine ? "checking" : "unavailable");
      return;
    }
    const timer = setTimeout(
      () => {
        if (document.hidden || !navigator.onLine) return;
        needsRead.current = true;
        setStatus("checking");
        void refresh();
      },
      Math.max(100, delay),
    );
    return () => clearTimeout(timer);
  }, [busy, live, recheckAfter, refresh, value, status]);

  async function change(work: () => Promise<T>) {
    generation.current++;
    try {
      const result = await work();
      if (needsRead.current) return;
      setValue(result);
      setStatus("current");
    } catch (error) {
      if (!needsRead.current) await refresh();
      throw error;
    }
  }

  const fallback =
    status === "current" ? null : (
      <div role="status" className="note">
        {status === "checking" ? (
          "Checking the latest status…"
        ) : (
          <>
            <p>
              We can’t confirm the latest status. Check your connection and try
              again.
            </p>
            <button type="button" disabled={busy} onClick={refresh}>
              <ReloadIcon aria-hidden /> Try again
            </button>
          </>
        )}
      </div>
    );
  return { value, change, refresh, fallback, status };
}

export function Presentation({ card }: { card: Card }) {
  return (
    <article
      aria-label={`Member ${card.actor}’s card`}
      className="introduction-card"
    >
      <div className="introduction-portrait">
        <div className="introduction-photos">
          {card.photos.map((fixture, index) => (
            <figure key={fixture}>
              <Portrait fixture={fixture} />
              <figcaption>
                {index === 0 && "Lead · "}
                {fixture}
              </figcaption>
            </figure>
          ))}
        </div>
        <div>
          <h2>Member {card.actor}</h2>
          {card.portrait.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </div>
      <div className="introduction-reasons">
        <h3>Why this introduction?</h3>
        <ul>
          {card.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        {card.difference && (
          <>
            <h3>One thing to consider</h3>
            <p>{card.difference}</p>
          </>
        )}
      </div>
    </article>
  );
}
