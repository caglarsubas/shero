"use client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  ASK_READ_MS,
  type AskInput,
  type AskResult,
  type AskDecision,
} from "../../../packages/contracts/ask";
import type { Preview } from "../../../packages/contracts/interview";
import { publicAnswer } from "../../../packages/providers/ask";
import { request, useApp } from "./shared";

type Query = Omit<AskInput, "request_id">;
const refreshes = new WeakMap<
  Query,
  Pick<AskResult, "router" | "recheck_text">
>();
type Reply = { query: Query; view: AskResult; message?: string };
type Phase = "idle" | "reading" | "ready" | "lost" | "saving";
type Change =
  | { kind: "sharing"; choice: AskDecision }
  | { kind: "travel" }
  | { kind: "venue"; quiet: "prefer" | "require" | null };

// Anchor the server's remaining lifetime before the request leaves this
// tab. Neither transit nor a delayed render can extend disclosure.
const deadlines = new WeakMap<AskResult, number>();
function remaining(view: AskResult) {
  return (deadlines.get(view) ?? Infinity) - performance.now();
}

// One scope in memory. Resolution uses the session token, never the pending
// retry key of the task underneath. The server does not journal a lookup.
export function useAsk(csrf: string, member: boolean) {
  const { write } = useApp();
  const [reply, setReply] = useState<Reply>();
  const [phase, setPhase] = useState<Phase>("idle");
  const [interrupted, setInterrupted] = useState(false);
  const sequence = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const writing = useRef(false);
  const last = useRef<Query | null>(null);
  const reset = useCallback((next: Phase = "idle") => {
    sequence.current++;
    controller.current?.abort();
    setReply(undefined);
    setPhase(next);
  }, []);
  const read = useCallback(
    async (query: Query) => {
      const prior = refreshes.get(query);
      const input = {
        ...query,
        ...(prior && {
          refresh: true as const,
          text: prior.recheck_text ?? query.text,
        }),
        request_id: crypto.randomUUID(),
      };
      if (!member) return publicAnswer(input);
      // Even a lost first response may have reached the provider. A
      // background resume or retry only checks the local resolver.
      if (!prior) refreshes.set(query, { router: "local" });
      const start = performance.now();
      const ctrl = new AbortController();
      controller.current = ctrl;
      const timer = setTimeout(() => ctrl.abort(), ASK_READ_MS);
      try {
        const view = await request<AskResult>("me/requests/resolve", {
          method: "POST",
          signal: ctrl.signal,
          body: JSON.stringify(input),
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": csrf,
            "Idempotency-Key": input.request_id,
          },
        });
        if (
          view.request_id !== input.request_id ||
          document.hidden ||
          !navigator.onLine
        )
          throw Error("unavailable");
        if (view.expires_at) {
          const ttl =
            Date.parse(view.expires_at) - Date.parse(view.server_time ?? "");
          deadlines.set(view, start + ttl);
          if (!Number.isFinite(ttl) || remaining(view) <= 0)
            throw Error("expired");
        }
        // Re-read permissions using only the validated application route.
        // Repeated reads never replay a prompt to the model.
        if (prior) Object.assign(view, prior);
        else
          refreshes.set(query, {
            router: view.router,
            recheck_text: view.recheck_text,
          });
        return view;
      } finally {
        clearTimeout(timer);
      }
    },
    [member, csrf],
  );
  const resolve = useCallback(
    async (query: Query) => {
      if (writing.current) return;
      reset("reading");
      setInterrupted(false);
      last.current = query;
      const token = sequence.current;
      try {
        // A response stalled in transit may predate a withdrawal. Check
        // once again before showing it, never after the member moved on.
        const started = performance.now();
        let view = await read(query);
        if (token !== sequence.current) return;
        // A failed classification without a local match returns static help.
        // There is no permission to refresh and no reason to resend the input.
        if (view.router === "fallback" && view.journey === null) {
          last.current = null;
        } else if (member && performance.now() - started > 1100) {
          view = await read(query);
          if (token !== sequence.current) return;
        }
        setReply({ view, query });
        setPhase("ready");
      } catch {
        if (token === sequence.current) reset("lost");
      }
    },
    [member, read, reset],
  );
  useLayoutEffect(() => {
    function hide() {
      if (!last.current) return;
      setInterrupted(true);
      reset("lost");
    }
    function resume() {
      if (document.hidden || !navigator.onLine) hide();
      else if (last.current && !writing.current) void resolve(last.current);
    }
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("shero-scope-changed", hide);
    window.addEventListener("pagehide", hide);
    window.addEventListener("offline", hide);
    return () => {
      sequence.current++;
      controller.current?.abort();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("shero-scope-changed", hide);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("offline", hide);
    };
  }, [reset, resolve]);
  // Refresh the permitted projection only. Never replay a member decision.
  useLayoutEffect(() => {
    if (!reply || !member || phase !== "ready" || !last.current) return;
    const { view, query } = reply;
    const token = sequence.current;
    const expire = remaining(view);
    if (expire <= 0) {
      reset("lost");
      return;
    }
    let refreshing = false;
    const deadline =
      Number.isFinite(expire) && expire < 2147483647
        ? setTimeout(
            () => {
              if (token === sequence.current) void resolve(query);
            },
            Math.max(0, expire),
          )
        : undefined;
    const timer = setInterval(async () => {
      if (refreshing || document.hidden || token !== sequence.current) return;
      refreshing = true;
      try {
        const fresh = await read(query);
        if (token !== sequence.current) return;
        const fields = (v: AskResult) =>
          JSON.stringify({
            ...v,
            request_id: undefined,
            server_time: undefined,
          });
        if (fields(fresh) !== fields(view)) {
          if (view.decision || view.travel || view.draft) reset("lost");
          else setReply({ query, view: fresh });
        }
      } catch {
        if (token === sequence.current) reset("lost");
      } finally {
        refreshing = false;
      }
    }, 3500);
    return () => {
      clearInterval(timer);
      clearTimeout(deadline);
    };
  }, [phase, member, reply, read, resolve, reset]);

  // Only a protected control can invoke this path. Never pass a model URL
  // or a raw prompt to a command. A missing response triggers a read only.
  async function commit(change: Change) {
    if (
      !reply ||
      phase !== "ready" ||
      writing.current ||
      document.hidden ||
      !navigator.onLine
    )
      return;
    const { view } = reply;
    if (remaining(view) <= 0) {
      reset("lost");
      return;
    }
    let query: Query = {
      input_mode: "text",
      text: "Could we try quieter places?",
    };
    if (change.kind === "sharing") {
      if (
        !view.sharing ||
        (change.choice !== view.decision && change.choice !== view.alternative)
      )
        return;
      query = {
        input_mode: "text",
        text: `What would someone see about my ${view.sharing.label}?`,
      };
    } else if (change.kind === "travel") {
      if (!view.travel) return;
      query = {
        input_mode: "text",
        text: "What would someone see about my travel limit?",
      };
    } else if (!view.venue?.quiet) return;
    writing.current = true;
    reset("saving");
    query.refresh = true;
    last.current = query;
    const token = sequence.current;
    let saved = false;
    try {
      if (change.kind === "sharing") {
        const { path, body } = change.choice;
        switch (path) {
          case "me/profile/sharing":
          case "me/profile/confirm":
          case "me/permissions/revoke":
            await write(path, body);
            break;
          default:
            throw Error("unsupported");
        }
      } else if (change.kind === "travel" && view.travel) {
        const { expected_profile_revision, text } = view.travel;
        const preview = await write<Preview>("me/edits/preview", {
          text,
          expected_profile_revision,
        });
        const [item] = preview.changes;
        if (
          sequence.current !== token ||
          preview.changes.length !== 1 ||
          item.field !== "travel_limit" ||
          preview.base_profile_revision !== expected_profile_revision ||
          !new RegExp(`\\b${view.travel.minutes}\\b`).test(item.after)
        )
          throw Error("changed");
        await write(`me/edits/${preview.edit_id}/confirm`, {
          expected_profile_revision,
          fact_ids: [item.fact_id],
        });
      } else if (change.kind === "venue" && view.venue) {
        await write("me/venue-preference", {
          quiet: change.quiet,
          expected_revision: view.venue.revision,
        });
      } else throw Error("unsupported");
      saved = true;
    } catch {
      /* Reconcile once below, including a lost or partial receipt. */
    } finally {
      writing.current = false;
    }
    if (sequence.current !== token) return;
    try {
      const current = await read(query);
      if (sequence.current !== token) return;
      let message = saved
        ? "Change saved."
        : "I couldn’t confirm the save. Check the current result below.";
      if (change.kind === "sharing") {
        const revoke =
          change.choice.path === "me/permissions/revoke"
            ? change.choice.body.purpose
            : null;
        const agrees =
          current.sharing &&
          current.sharing.wording ===
            (revoke === "sharing" ? null : change.choice.wording) &&
          current.sharing.matching ===
            (revoke === "matching" ? false : view.sharing?.matching);
        if (!agrees || !saved)
          message = "I checked what’s current. Your request wasn’t sent again.";
        else if (revoke === "matching")
          message = "Matching stopped. Your approved wording is still shared.";
        else
          message =
            (revoke ? "Sharing stopped." : "Wording approved.") +
            " Matching is still " +
            (current.sharing?.matching ? "on." : "off.");
      }
      if (change.kind === "travel" && saved)
        message = "Travel updated. Confirm matching separately.";
      setReply({ query, view: current, message });
      setPhase("ready");
    } catch {
      if (sequence.current === token) reset("lost");
    }
  }
  return {
    phase,
    reply,
    resolve,
    commit,
    interrupted,
    cancel: () => {
      last.current = null;
      reset();
    },
    retry: () => last.current && resolve(last.current),
  };
}
