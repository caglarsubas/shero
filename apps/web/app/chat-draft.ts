import { useLayoutEffect, useState, useRef } from "react";
import { flushSync } from "react-dom";
import type { Zone } from "../../../packages/contracts/candidates";
import type { History } from "../../../packages/contracts/contact";
import type { Planning } from "../../../packages/contracts/meetings";
import { request, sameSession, type Setup } from "./shared";

export type AvailabilityDraft = {
  kind: "plan";
  date: string;
  area: Zone;
  revision: number;
};
export type ConnectionDraft =
  { kind: "chat"; text: string } | AvailabilityDraft;
type Target = { id: string; csrf: string; draft: ConnectionDraft };
type Recipient = (draft: ConnectionDraft) => string | undefined;
const destinations = new Map<
  ConnectionDraft["kind"],
  { id: string; accept: Recipient }
>();
const unavailable =
  "I couldn’t verify this conversation. Check the connection and try again.";
const changed =
  "Your plans changed. Check the current options before trying again.";

// Only this tab, in memory, for the next soft navigation. No text, member
// id or plan options in URLs, navigation state or browser storage.
let pending: Target | undefined;
let discard: (() => void) | undefined;
function queue(target: Target) {
  discard?.();
  pending = target;
  const timer = window.setTimeout(clear, 10000);
  const resetEvents = [
    "pagehide",
    "popstate",
    "offline",
    "shero-scope-changed",
    "visibilitychange",
  ];
  function clear() {
    clearTimeout(timer);
    pending = undefined;
    discard = undefined;
    for (const event of resetEvents) window.removeEventListener(event, clear);
  }
  for (const event of resetEvents) window.addEventListener(event, clear);
  discard = clear;
}

// The keyboard and late-loading panels above the destination can move the
// visible area after focus. Follow the destination only while it has focus.
// Stop on deliberate scrolling so the rest of the page remains reachable.
export function focusDraft(field: HTMLElement, group: HTMLElement = field) {
  // Typing the first character expands the composer. If the member has
  // already tabbed away before the next paint, respect their new focus.
  const wasFocused = field === document.activeElement;
  requestAnimationFrame(() => {
    if (!field.isConnected || field.closest("[inert]") || document.hidden)
      return;
    const viewport = window.visualViewport;
    if (!wasFocused) field.focus({ preventScroll: true });
    if (document.activeElement !== field) return;
    const controller = new AbortController();
    const options = { signal: controller.signal, passive: true };
    let frame = 0;
    let settle = 0;
    const reveal = () => {
      if (!group.isConnected || field !== document.activeElement) {
        clear();
        return;
      }
      if ((viewport?.scale ?? 1) > 1) return;
      const bounds = group.getBoundingClientRect();
      const height = viewport?.height ?? window.innerHeight;
      const margin = Math.min(48, Math.max(12, (height - bounds.height) / 2));
      const distance = bounds.top - (viewport?.offsetTop ?? 0) - margin;
      if (Math.abs(distance) > 1)
        window.scrollBy({ top: distance, behavior: "instant" });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      frame = requestAnimationFrame(reveal);
      settle = window.setTimeout(reveal, 450);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    const clear = () => {
      observer.disconnect();
      removal.disconnect();
      controller.abort();
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
    field.addEventListener("blur", clear, options);
    // Some WebViews skip blur when a focused node is unmounted.
    const removal = new MutationObserver(() => {
      if (!field.isConnected) clear();
    });
    removal.observe(document.body, { subtree: true, childList: true });
    window.addEventListener("pagehide", clear, options);
    window.addEventListener("resize", schedule, options);
    viewport?.addEventListener("resize", schedule, options);
    window.addEventListener("pointerdown", clear, options);
    window.addEventListener("wheel", clear, options);
    reveal();
    schedule();
  });
}

// The assistant can offer a one-way draft. It has no read access to
// the live chat, the current message or edits in the planning form.
export function useDraftDestination(
  kind: ConnectionDraft["kind"],
  id: string,
  ready: boolean,
  accept: Recipient,
) {
  const [issue, setIssue] = useState<string>();
  const status = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (issue && status.current) focusDraft(status.current);
  }, [issue]);
  useLayoutEffect(() => {
    if (!ready) return;
    destinations.set(kind, { id, accept });
    if (pending?.draft.kind === kind) {
      const target = pending;
      discard?.();
      if (
        target.id === id &&
        sameSession(target.csrf) &&
        !document.hidden &&
        navigator.onLine
      ) {
        const rejection = accept(target.draft);
        if (rejection)
          setIssue(
            (kind === "plan"
              ? "No availability was added. "
              : "No message was added. ") + rejection,
          );
      }
    }
    return () => {
      destinations.delete(kind);
    };
  }, [id, kind, ready, accept]);
  return { issue, status, clearIssue: () => setIssue(undefined) };
}

export async function offerDraft(
  target: Target,
  button: HTMLButtonElement,
  navigate: () => void,
  close: () => void,
  invalidate: () => void,
) {
  const { id, draft, csrf } = target;
  const current = () =>
    button.isConnected &&
    sameSession(csrf) &&
    !document.hidden &&
    navigator.onLine;
  if (!current()) return unavailable;
  const signal = AbortSignal.timeout(7000);
  try {
    const setup = await request<Setup>("me/setup", { signal });
    if (!setup.can_interview || setup.service_open !== true)
      return "Messages and plan changes aren’t available right now.";
    if (draft.kind === "chat") {
      const { connections } = await request<History>("me/connections", {
        signal,
      });
      if (!connections.some((c) => c.id === id && !c.closed)) {
        invalidate();
        return unavailable;
      }
    } else {
      const plan = await request<Planning>(`connections/${id}/plans`, {
        signal,
      });
      if (
        plan.revision !== draft.revision ||
        !plan.windows.some((w) => w.id === draft.date) ||
        !plan.zones.includes(draft.area)
      ) {
        invalidate();
        return changed;
      }
    }
  } catch {
    return unavailable;
  }
  if (!current()) return unavailable;
  if (location.pathname === "/connection") {
    const destination = destinations.get(draft.kind);
    if (destination?.id !== id) return unavailable;
    // Dismiss the modal and let its focus restoration finish before the
    // destination focuses the editor on the next frame, including WebKit.
    return flushSync(() => {
      const reason = destination.accept(draft);
      if (!reason) close();
      return reason;
    });
  } else {
    queue(target);
    navigate();
  }
}
