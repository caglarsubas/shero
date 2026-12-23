"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { Cross2Icon, ArrowRightIcon } from "@radix-ui/react-icons";
import type { Interview } from "../../../packages/contracts/interview";
import type { Introduction } from "../../../packages/contracts/proposals";
import type { Report } from "../../../packages/contracts/report";

export type Session = {
  actor: string | null;
  csrf: string;
  role: string | null;
};
export type Setup = {
  offline_clips?: boolean;
  mic_rehearsal?: boolean;
  mic_grant?: string;
  has_actions?: boolean;
  safety_hold?: "restrict" | "suspend" | "close" | null;
  service_open?: boolean;
  actor: string;
  admitted: boolean;
  invited: boolean;
  area: "dc" | "outside" | null;
  adult: boolean | null;
  account_control: boolean;
  processing: boolean;
  research: boolean;
  alerts: boolean;
  alerts_decided: boolean;
  voice: boolean;
  from_link: boolean;
  deleted: boolean;
  report: boolean;
  waitlisted: boolean;
  can_waitlist: boolean;
  can_interview: boolean;
  paused: boolean;
};
export type Home = {
  pause_choices: Awaited<
    ReturnType<typeof import("../../../packages/db/account").home>
  >["pause_choices"];
  service_open: boolean;
  setup: Setup;
  introduction: Introduction;
  candidate_settings: boolean;
  gate: Awaited<
    ReturnType<typeof import("../../../packages/db/account").readiness>
  > | null;
  interview: Interview | null;
  report: Report | null;
  search: "setup" | "paused" | "looking" | "reconfirm";
  next_review_at: string | null;
  pending_review_at: string | null;
  wait_reviewed_at: string | null;
  readiness_expires_at: string | null;
  time_zone: string;
  waiting_fixture: boolean;
  escalated: boolean;
};

export class Issue extends Error {
  constructor(
    readonly code: string,
    readonly status = 0,
  ) {
    super(code);
  }
}

// A cookie may change when a different tab switches fictional identities.
// Bind each page to its initial token on reads as well as writes.
let readToken: string | undefined;
export function sameSession(token: string) {
  return !!readToken && token === readToken;
}
export async function request<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    const headers =
      readToken && path !== "session"
        ? { "X-CSRF-Token": readToken }
        : undefined;
    response = await fetch(`/api/v1/${path}`, {
      cache: "no-store",
      headers,
      ...options,
    });
  } catch {
    throw new Issue("OFFLINE");
  }
  const body = await response.json().catch(() => {
    // A successful status can arrive before a truncated body. The write
    // may have committed. Keep a valid JSON null distinct from a lost reply.
    if (response.ok) throw new Issue("OFFLINE");
    return null;
  });
  if (!response.ok) {
    if (response.status === 401 || body?.code === "CSRF_REQUIRED") {
      // A stale tab must stop displaying private data even while the next
      // document is still loading. Do not silently start another sign-in.
      document.body.inert = true;
      document.body.style.display = "none";
      if (location.pathname === "/join") {
        // Merely changing the hash keeps the revoked document alive.
        history.replaceState(null, "", "/join#session-ended");
        location.reload();
      } else location.replace("/join#session-ended");
    }
    throw new Issue(body?.code ?? "UNAVAILABLE", response.status);
  }
  if (path === "session" && !options?.method) readToken = body.csrf;
  return body;
}

export type Services = {
  run: (work: () => Promise<void>, success?: string) => void;
  busy: boolean;
  signOut: () => void;
  write: <T>(path: string, payload: unknown, method?: "DELETE") => Promise<T>;
};
export const ServiceContext = createContext<Services | null>(null);
export function useApp() {
  const app = useContext(ServiceContext);
  if (!app) throw new Error("Missing app context");
  return app;
}

export function Next({
  children,
  onClick,
  disabled = false,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const { busy } = useApp();
  return (
    <button
      type={type}
      className="primary"
      onClick={onClick}
      disabled={disabled || busy}
    >
      {children}
      <ArrowRightIcon aria-hidden />
    </button>
  );
}

export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  // Close before React detaches the dialog, so the browser restores focus.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-labelledby={heading}>
      <div className="row">
        <h2 id={heading}>{title}</h2>
        <button
          type="button"
          className="icon"
          aria-label="Close"
          onClick={close}
        >
          <Cross2Icon aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Confirm({
  label,
  title,
  detail,
  action,
}: {
  label: string;
  title: string;
  detail: string;
  action: () => void;
}) {
  const { busy } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const description = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        type="button"
        className="text danger"
        aria-haspopup="dialog"
        onClick={() => {
          const dialog = ref.current;
          if (!dialog) return;
          dialog.showModal();
          // At large text sizes focusing Cancel may skip the consequences.
          if (dialog.scrollHeight > dialog.clientHeight) {
            heading.current?.focus({ preventScroll: true });
            dialog.scrollTop = 0;
          } else {
            cancel.current?.focus();
          }
        }}
        disabled={busy}
      >
        {label}
      </button>
      <dialog ref={ref} aria-labelledby={id} aria-describedby={description}>
        <h2 id={id} ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <p id={description}>{detail}</p>
        <div className="row confirm-actions">
          <button
            ref={cancel}
            type="button"
            onClick={() => ref.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              ref.current?.close();
              action();
            }}
          >
            {label}
          </button>
        </div>
      </dialog>
    </>
  );
}

// Safari can open its keyboard after focus without resizing the layout
// viewport. Keep the field and submit button together in the visible area.
export function keepSubmitVisible(form: HTMLFormElement | null) {
  if (!form) return;
  const field = form.querySelector("textarea");
  const submit = form.querySelector('button[type="submit"]');
  if (!field || !submit) return;
  const viewport = window.visualViewport;
  let frame = 0;
  let settled = 0;
  const reveal = () => {
    if (document.activeElement !== field || (viewport?.scale ?? 1) > 1) return;
    const height = viewport?.height ?? window.innerHeight;
    const top = field.getBoundingClientRect().top - (viewport?.offsetTop ?? 0);
    const bottom =
      submit.getBoundingClientRect().bottom - (viewport?.offsetTop ?? 0);
    // Reserve room for the floating browser controls when space allows.
    const spare = Math.max(0, height - (bottom - top));
    if (top >= 8 && bottom <= height - Math.min(80, spare / 2)) return;
    // Target the field itself so Safari also moves its visual viewport
    // when the document has already reached its scroll limit.
    field.scrollIntoView({ block: "start", behavior: "instant" });
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(settled);
    frame = requestAnimationFrame(reveal);
    // Safari can finish its own focus scroll after the last resize event.
    // Recheck once after the keyboard animation, even on an empty draft.
    settled = window.setTimeout(reveal, 450);
  };
  // Do not fight deliberate scrolling while editing a long draft.
  field.addEventListener("focus", schedule);
  const target = viewport ?? window;
  target.addEventListener("resize", schedule);
  return () => {
    field.removeEventListener("focus", schedule);
    target.removeEventListener("resize", schedule);
    window.clearTimeout(settled);
    cancelAnimationFrame(frame);
  };
}

export function focusHeading() {
  const previous = document.activeElement;
  requestAnimationFrame(() => {
    // A keyboard user may already have moved on to the next field by the
    // time React has painted the new question. Respect that newer choice.
    if (
      document.activeElement === previous ||
      document.activeElement === document.body
    )
      document.querySelector<HTMLElement>("main h1")?.focus();
  });
}

export function readable(value: string) {
  return value.replaceAll("_", " ");
}
