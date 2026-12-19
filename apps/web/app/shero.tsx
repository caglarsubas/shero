"use client";

import { useEffect, useRef, useState } from "react";
import {
  ExclamationTriangleIcon,
  ChevronDownIcon,
  QuestionMarkCircledIcon,
  CheckIcon,
} from "@radix-ui/react-icons";
import type { Profile } from "../../../packages/contracts/interview";
import {
  type Session,
  type Home,
  type Setup,
  ServiceContext,
  request,
  Issue,
  Modal,
  focusHeading,
  type Services,
} from "./shared";
import {
  Welcome,
  Join,
  SetupForm,
  Privacy,
  Help,
  Staff,
  Dashboard,
} from "./account";
import { Conversation } from "./conversation";
import { Review } from "./review";
import { Reflection } from "./reflection";

type Snapshot = {
  session: Session;
  setup?: Setup;
  home?: Home;
  profile?: Profile;
  path: string;
};
const explanations: Record<string, string> = {
  OFFLINE:
    "We lost the connection. Your last action may still have saved. Reconnect and try the same action again.",
  REPHRASE_PRIVATELY:
    "I couldn’t use that answer. Try a short example such as “I can meet on weekends.” Leave out sensitive personal details or skip. This answer wasn’t saved.",
  REFORMULATE: "Please leave out sensitive details and try again.",
  INVITE_UNAVAILABLE:
    "This invitation is invalid or has already been used. Check the code or request an update.",
  AGE_REVIEW_REQUIRED:
    "This account is ineligible. An age decision can’t be changed here.",
  SETUP_REQUIRED: "Review your processing choices in Setup before continuing.",
  CSRF_REQUIRED:
    "Your session changed. Reload to check which account is active.",
  CLARIFY_CHANGE:
    "Which detail would you like to change? Try one sentence, such as “I can travel 30 minutes.”",
  CLARIFY_ROUTE:
    "Would you like to keep your route private or forget it entirely? Choose Forget on the route to remove it.",
  UNRESOLVED: "Please clarify this answer before confirming it.",
  STALE:
    "This changed elsewhere. Reload to check the latest version and preview your changes again.",
  REPORT_PERMISSION:
    "Choose whether to prepare a private reflection before finishing.",
  REVIEW_FIRST: "Finish the interview to open your review.",
  INVITE_INVALID: "Check the invitation code and try again.",
  INVALID_INVITATION: "Check the invitation code and try again.",
};

async function load(): Promise<Snapshot> {
  const session = await request<Session>("session");
  const page = { session, path: window.location.pathname };
  if (session.role !== "member") return page;
  const setup = await request<Setup>("me/setup");
  if (!setup.can_interview) return { ...page, setup };
  const home = await request<Home>("me/home");
  const profile =
    home.interview?.status === "finished" &&
    ["/review", "/me", "/interview"].includes(page.path)
      ? await request<Profile>("me/profile")
      : undefined;
  return { ...page, setup, home, profile };
}

export function Shero() {
  const [page, setPage] = useState<Snapshot>();
  const [error, setError] = useState<Issue | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"account" | "orb" | null>(null);
  const inFlight = useRef(false);
  const retry = useRef<{ action: string; key: string } | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const errorRegion = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ignore = false;
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel("shero-session");
      channel.current.onmessage = () => location.replace("/join");
    }
    load().then(
      (snapshot) => {
        if (!ignore) setPage(snapshot);
      },
      (issue) => {
        if (!ignore) setError(issue);
      },
    );
    // A restored history entry might refer to a previous local identity.
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      ignore = true;
      channel.current?.close();
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  useEffect(() => {
    if (error) errorRegion.current?.focus();
  }, [error]);

  function run(work: () => Promise<void>, success = "") {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setBusy(true);
    setNotice("");
    work()
      .then(() => setNotice(success))
      .catch((issue: unknown) => {
        if (issue instanceof Issue && issue.status === 401) {
          location.replace("/join");
          return;
        }
        setError(issue instanceof Issue ? issue : new Issue("UNAVAILABLE"));
      })
      .finally(() => {
        inFlight.current = false;
        setBusy(false);
      });
  }

  async function write<T>(
    path: string,
    payload: unknown,
    method: "DELETE" | "POST" = "POST",
  ): Promise<T> {
    const body = JSON.stringify(payload);
    const action = method + path + body;
    const key =
      retry.current?.action === action
        ? retry.current.key
        : crypto.randomUUID();
    retry.current = null;
    try {
      return await request<T>(path, {
        method,
        body,
        keepalive: path.endsWith("/pause"),
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": page?.session.csrf ?? "",
          "Idempotency-Key": key,
        },
      });
    } catch (issue) {
      if (issue instanceof Issue && issue.code === "OFFLINE")
        retry.current = { action, key };
      throw issue;
    }
  }

  function signOut() {
    setDialog(null);
    run(async () => {
      await write("session", {}, "DELETE");
      channel.current?.postMessage("changed");
      location.replace("/join");
    });
  }
  const services: Services = { run, busy, write, signOut };
  const actor = page?.session.actor;
  const member = page?.session.role === "member";
  const { path, setup, home } = page ?? {};
  const finished =
    Boolean(page?.profile) || home?.interview?.status === "finished";
  const returnPath = home ? "/home" : setup?.invited ? "/setup" : "/join";
  const about = finished ? "/review" : "/me";
  const close = () => setDialog(null);
  const login = (chosen: string) =>
    run(async () => {
      await write("session", { actor: chosen });
      channel.current?.postMessage("changed");
      location.assign("/join");
    });

  function screen() {
    if (!page)
      return error ? null : (
        <div className="loading" role="status">
          Opening Shero…
        </div>
      );
    if (path === "/privacy") return <Privacy />;
    if (!actor) return <Welcome login={login} />;
    if (!member) return <Staff role={page.session.role} />;
    if (path === "/help") return <Help setup={setup} />;
    if (!setup) return null;
    if (
      path === "/setup" ||
      (!home && (setup.invited || setup.waitlisted || setup.adult === false))
    )
      return <SetupForm setup={setup} />;
    if (!home) return <Join actor={actor} />;
    if (path === "/report") return <Reflection initial={home.report} />;
    if (page.profile)
      return <Review initial={page.profile} report={home.report} />;
    if (path === "/interview" && !finished && setup.can_interview)
      return (
        <Conversation
          initial={home.interview}
          onFinish={(result) => {
            history.replaceState(null, "", "/review");
            setPage({
              ...page,
              path: "/review",
              profile: result,
              home: {
                ...home,
                report: result.report,
                interview: home.interview
                  ? { ...home.interview, status: "finished" }
                  : null,
              },
            });
            focusHeading();
          }}
        />
      );
    if (path === "/me") return <Help setup={setup} about />;
    return <Dashboard initial={home} />;
  }

  return (
    <ServiceContext.Provider value={services}>
      <header>
        <div className="rehearsal">
          <div className="row bound">
            <span>
              Local rehearsal{" "}
              <span className="wide">· Fictional data only</span>
            </span>
            {actor ? (
              <button
                type="button"
                className="plain"
                onClick={() => setDialog("account")}
              >
                {member ? "Member " : ""}
                {actor}
                <ChevronDownIcon aria-hidden />
              </button>
            ) : (
              <span>Demo only</span>
            )}
          </div>
        </div>
        <div className="masthead row bound">
          <a className="logo" href={returnPath} aria-label="Shero home">
            Shero
          </a>
          {home ? (
            <button
              type="button"
              className="plain"
              onClick={() => setDialog("orb")}
              aria-label="Talk to Shero by text"
            >
              <span className="orb" />
            </button>
          ) : (
            <a className="plain" href={actor && member ? "/help" : "/privacy"}>
              <QuestionMarkCircledIcon aria-hidden />
              {actor && member ? "Help" : "Privacy"}
            </a>
          )}
        </div>
        {home && (
          <nav className="bound">
            <a
              href="/home"
              aria-current={path === "/home" ? "page" : undefined}
            >
              Home
            </a>
            <a href={about} aria-current={path === about ? "page" : undefined}>
              About me
            </a>
            <a
              href="/help"
              aria-current={path === "/help" ? "page" : undefined}
            >
              Help
            </a>
          </nav>
        )}
      </header>
      <div className="message" role="status">
        {notice && (
          <span>
            <CheckIcon aria-hidden />
            {notice}
          </span>
        )}
      </div>
      {error && (
        <div
          ref={errorRegion}
          className="error bound"
          tabIndex={-1}
          role="alert"
        >
          <ExclamationTriangleIcon aria-hidden />{" "}
          {explanations[error.code] ??
            (error.status === 409
              ? explanations.STALE
              : "We couldn’t complete this step. Check your choices and try again.")}{" "}
          <small>({error.code})</small>
          <button
            type="button"
            className="text"
            onClick={() => location.reload()}
          >
            Reload
          </button>
          {page && (
            <button
              type="button"
              className="text"
              onClick={() => setError(null)}
            >
              Dismiss
            </button>
          )}
        </div>
      )}
      <main
        className={path === "/review" || path === "/report" ? "reading" : ""}
      >
        {screen()}
      </main>
      {dialog === "account" && (
        <Modal title="Local session" close={close}>
          <p>
            Signed in as {member ? "fictional member " : ""}
            {actor}. Sign out to try another account. Only submitted answers are
            saved.
          </p>
          <button type="button" className="primary" onClick={signOut}>
            Sign out
          </button>
        </Modal>
      )}
      {dialog === "orb" && (
        <Modal title="Talk to Shero" close={close}>
          <p>
            Use the keyboard to{" "}
            {finished
              ? "correct a detail and review the change"
              : "answer at your own pace"}
            . No microphone or recording.
          </p>
          {page?.profile || path === "/interview" ? (
            <button
              type="button"
              className="primary"
              onClick={() => {
                close();
                requestAnimationFrame(() => {
                  const target =
                    document.querySelector<HTMLElement>("[data-orb]");
                  if (target instanceof HTMLButtonElement) target.click();
                  else target?.focus();
                });
              }}
            >
              {finished ? "Change a detail" : "Return to interview"}
            </button>
          ) : (
            <a
              className="primary"
              href={finished ? "/review#correct" : "/interview"}
              onClick={close}
            >
              {finished ? "Change a detail" : "Type an answer"}
            </a>
          )}
        </Modal>
      )}
    </ServiceContext.Provider>
  );
}
