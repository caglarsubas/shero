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
  IntakeHold,
  Privacy,
  Help,
  Staff,
  Dashboard,
} from "./account";
import { AudiencePage, audiencePath } from "./audience";
import { AskShero, AskTrigger } from "./ask";
import { WordmarkOrb } from "./artwork";
import type { Audience } from "../../../packages/db/portrait";
import { Basics } from "./basics";
import { Conversation } from "./conversation";
import { Review } from "./review";
import { Reflection } from "./reflection";
import { Settings, SafetyCenter } from "./controls";
import { Photos, Communities } from "./setup";
import { Preferences } from "./preferences";
import { IntroductionScreen } from "./introduction";
import type { VenuePreference } from "../../../packages/contracts/venue";
import type { History } from "../../../packages/contracts/contact";
import { CheckInPage } from "./meetings";
import { ConnectionHistory } from "./chat";
import { OperationsPanel } from "./operations";
import { CostPanel } from "./costs";
import { MetricsPanel } from "./metrics";
import { DeletionPanel } from "./deletion";
import { SafetyCases } from "./evidence";
import { Queue } from "./queue";
import type { ReviewQueue } from "../../../packages/contracts/proposals";
import type { CandidateSettings } from "../../../packages/contracts/candidates";
import type { Community, PhotoSetup } from "../../../packages/contracts/setup";
import type { Controls } from "../../../packages/db/controls";

type Snapshot = {
  session: Session;
  setup?: Setup;
  home?: Home;
  profile?: Profile;
  audience?: Audience;
  path: string;
  controls?: Controls;
  photos?: PhotoSetup;
  community?: Community;
  preferences?: CandidateSettings;
  queue?: ReviewQueue;
  history?: History;
  venue?: VenuePreference;
};
const explanations: Record<string, string> = {
  COVERAGE_REQUIRED:
    "Check both responders are available and resolve any urgent cases before restarting.",
  SERVICE_PAUSED:
    "We’ve paused admissions, introductions and messages. You can still access account controls and report safety concerns.",
  BUDGET_LIMIT:
    "There isn’t enough rehearsal allowance for this step. If you’ve already started, you can type instead, return later or open your saved review. Safety tools stay available.",
  CONNECTION_CLOSED:
    "This connection has closed. You can still check in or report a concern in the Safety Center.",
  STALE_REVIEW:
    "The pair changed. Check both previews again before continuing.",
  BATCH_FULL: "This batch is full. No further introductions can be released.",
  INTENT_REQUIRED: "Both private confirmations must be current before release.",
  UNAVAILABLE_PAIR:
    "This pair is no longer available. Check the updated queue.",
  ALREADY_DECIDED:
    "Your response has already been recorded. Check Home for the latest status.",
  UNKNOWN_FIXTURE: "Choose a different active fictional account from A to J.",
  ACCOUNT_CLOSED:
    "This rehearsal account has been deleted. Sign back in to access safety reporting.",
  VOICE_PERMISSION_REQUIRED:
    "Choose whether to allow simulated voice or continue by text.",
  STALE_CAPTURE:
    "That voice turn ended. Check the last saved answer before trying again.",
  READINESS_REQUIRED:
    "Check your photos, verification and matching details before confirming readiness.",
  OFFLINE:
    "We lost the connection. Your last action may still have saved. Reconnect and try the same action again.",
  REPHRASE_PRIVATELY:
    "I couldn’t use that answer. Try a short example such as “I can meet on weekends.” Leave out sensitive personal details or skip. This answer wasn’t saved.",
  REFORMULATE:
    "Use a short example about timing or plans. This local editor accepts a limited vocabulary. Your draft wasn’t saved.",
  INVITE_UNAVAILABLE:
    "This invitation is invalid or has already been used. Check the code or request an update.",
  AGE_REVIEW_REQUIRED:
    "This account is ineligible. An age decision can’t be changed here.",
  SETUP_REQUIRED: "Review your processing choices in Setup before continuing.",
  CSRF_REQUIRED:
    "Your session changed. Reload to check which account is active.",
  SIGN_IN_EXPIRED:
    "That sign-in expired. Choose the local account again to start a new check.",
  SECOND_FACTOR_REQUIRED:
    "Staff access needs a fresh approval. Open the local session again.",
  TRAVEL_UNCHANGED: "That’s already your date travel limit. Nothing changed.",
  COMMUTE_UNCHANGED: "That’s already your commute. Nothing changed.",
  CLARIFY_CHANGE:
    "Which detail would you like to change? Name it and give the new answer in one sentence.",
  CLARIFY_ROUTE:
    "Would you like to keep your route private or forget it entirely? Choose Forget on the route to remove it.",
  UNRESOLVED: "Please clarify this answer before confirming it.",
  SAFETY_LIMIT:
    "Your access has changed. Open Safety for your decision and appeal options.",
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
  if (session.role === "reviewer" && page.path !== "/privacy")
    return { ...page, queue: await request<ReviewQueue>("reviews") };
  if (session.role !== "member") return page;
  const setup = await request<Setup>("me/setup");
  if (setup.deleted) return { ...page, setup };
  const controls = ["/me", "/help/safety"].includes(page.path)
    ? await request<Controls>("me/controls")
    : undefined;
  if (!setup.can_interview) return { ...page, setup, controls };
  if (
    setup.safety_hold &&
    (setup.safety_hold !== "restrict" ||
      ![
        "/me",
        "/review",
        "/permissions",
        "/help",
        "/help/safety",
        "/preferences",
        "/interview",
        "/setup/photos",
        "/communities",
        "/report",
      ].includes(page.path))
  ) {
    return {
      ...page,
      setup,
      controls,
      history: await request<History>("me/connections"),
    };
  }
  const home = await request<Home>("me/home");
  if (page.path === "/report" && home.report?.state === "ready")
    home.report = await request<Home["report"]>("me/report");
  const history = ["/help", "/help/safety", "/check-in"].includes(page.path)
    ? await request<History>("me/connections")
    : undefined;
  const profile =
    home.interview?.status === "finished" &&
    ["/review", "/interview"].includes(page.path)
      ? await request<Profile>("me/profile")
      : undefined;
  const photos =
    page.path === "/setup/photos" && home.interview?.status === "finished"
      ? await request<PhotoSetup>("me/photos")
      : undefined;
  const community =
    page.path === "/communities"
      ? await request<Community>("me/communities")
      : undefined;
  const preferences =
    page.path === "/preferences" && home.interview?.status === "finished"
      ? await request<CandidateSettings>("me/candidates")
      : undefined;
  return {
    ...page,
    setup,
    home,
    history,
    venue:
      page.path === "/me"
        ? await request<VenuePreference>("me/venue-preference")
        : undefined,
    profile,
    audience:
      page.path === "/permissions" && home.interview?.status === "finished"
        ? await request<Audience>(audiencePath)
        : undefined,
    controls,
    photos,
    community,
    preferences,
  };
}

export function Shero() {
  const [page, setPage] = useState<Snapshot>();
  const [error, setError] = useState<Issue | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"account" | "orb" | "ask" | null>(null);
  const [assistantOff, setAssistantOff] = useState(false);
  useEffect(() => {
    try {
      setAssistantOff(sessionStorage.getItem("shero-ask-off") === "1");
    } catch {
      /* Memory only when storage is disabled. */
    }
  }, []);
  function toggleAsk() {
    try {
      if (assistantOff) sessionStorage.removeItem("shero-ask-off");
      else sessionStorage.setItem("shero-ask-off", "1");
    } catch {
      /* The rest of the page remains usable. */
    }
    setAssistantOff(!assistantOff);
  }
  const inFlight = useRef(false);
  const retry = useRef<{ action: string; key: string } | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const errorRegion = useRef<HTMLDivElement>(null);
  const errorOrigin = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLElement>(null);
  const opening = useRef<Promise<Snapshot> | null>(null);

  useEffect(() => {
    let ignore = false;
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel("shero-session");
      channel.current.onmessage = ({ data }) => {
        if (data === "scope-changed") {
          window.dispatchEvent(new Event("shero-scope-changed"));
          return;
        }
        // A mounted interview can stop voice in place and preserve an
        // unsent draft. Identity and processing changes still clear the page.
        if (
          data === "voice-withdrawn" &&
          !window.dispatchEvent(
            new Event("shero-voice-withdrawn", { cancelable: true }),
          )
        )
          return;
        location.replace("/join");
      };
    }
    // React can replay this effect on a fresh development mount. A first
    // session read also sets a cookie, so two concurrent reads could pair
    // one session's cookie with the other session's CSRF token.
    opening.current ??= load();
    opening.current.then(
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
    errorOrigin.current =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    setError(null);
    setBusy(true);
    setNotice("");
    work()
      .then(() => setNotice(success))
      .catch((issue: unknown) => {
        setError(issue instanceof Issue ? issue : new Issue("UNAVAILABLE"));
      })
      .finally(() => {
        inFlight.current = false;
        setBusy(false);
      });
  }

  function dismissError() {
    setError(null);
    const origin = errorOrigin.current;
    errorOrigin.current = null;
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      origin?.focus();
      // The failed operation may have replaced or disabled its trigger.
      if (document.activeElement === document.body) content.current?.focus();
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
      const result = await request<T>(path, {
        method,
        body,
        keepalive: path.endsWith("/pause"),
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": page?.session.csrf ?? "",
          "Idempotency-Key": key,
        },
      });
      if (
        path === "me/consents" &&
        payload &&
        typeof payload === "object" &&
        "voice" in payload &&
        payload.voice === false &&
        Object.keys(payload).length === 1
      )
        channel.current?.postMessage("voice-withdrawn");
      else if (
        (path === "me" && method === "DELETE") ||
        (path === "me/consents" &&
          payload &&
          typeof payload === "object" &&
          (("voice" in payload && payload.voice === false) ||
            ("processing" in payload && payload.processing === false)))
      )
        channel.current?.postMessage("changed");
      else if (
        /^(me\/(profile|permissions|edits|pause|privacy|venue-preference)|blocks|connections|proposals)(\/|$)/.test(
          path,
        )
      )
        channel.current?.postMessage("scope-changed");
      return result;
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
  const about = "/me";
  const close = () => setDialog(null);
  const signedIn = () => {
    channel.current?.postMessage("changed");
    location.assign(path === "/join/community" ? path : "/join");
  };

  function screen() {
    if (!page)
      return error ? null : (
        <div className="loading" role="status">
          Opening Shero…
        </div>
      );
    if (path === "/privacy")
      return (
        <Privacy
          microphone={!!setup?.mic_rehearsal}
          available={!!setup?.mic_grant}
        />
      );
    if (!actor) return <Welcome signedIn={signedIn} />;
    if (page.queue) return <Queue initial={page.queue} />;
    if (page.session.role === "safety") return <SafetyCases />;
    if (page.session.role === "support")
      return (
        <>
          <p className="kicker">Local support · Washington, DC</p>
          <h1>Service operations</h1>
          <OperationsPanel staff="support" />
          <CostPanel />
          <DeletionPanel />
          <MetricsPanel />
        </>
      );
    if (!member) return <Staff role={page.session.role} />;
    if (!setup) return null;
    if (setup.deleted || path === "/help/safety")
      return (
        <SafetyCenter
          setup={setup}
          initial={page.controls}
          history={page.history}
        />
      );
    if (path === "/help")
      return (
        <>
          <Help setup={setup} />
          {page.history && <ConnectionHistory initial={page.history} />}
        </>
      );
    if (setup.safety_hold && !home && path !== "/me")
      return (
        <SafetyCenter
          setup={setup}
          initial={page.controls}
          history={page.history}
        />
      );
    if (path === "/check-in" && page.history) {
      const requested = new URLSearchParams(location.search).get("id");
      const connection = page.history.connections.find((c) =>
        requested ? c.id === requested : !c.closed,
      );
      return connection ? (
        <CheckInPage id={connection.id} voice={setup.voice} />
      ) : (
        <>
          <h1>Private check-in</h1>
          <p>Choose one of your connections to check in.</p>
          <ConnectionHistory initial={page.history} />
          <a href="/home">Return home</a>
        </>
      );
    }
    if (page.controls && path === "/me")
      return (
        <Settings
          setup={setup}
          home={home}
          initial={page.controls}
          venue={page.venue}
        />
      );
    if (
      setup.service_open === false &&
      setup.adult !== false &&
      !setup.waitlisted &&
      ((!home && !setup.can_waitlist) ||
        (home && !home.interview && path === "/interview"))
    )
      return <IntakeHold />;
    if (
      path === "/setup" ||
      (!home && (setup.invited || setup.waitlisted || setup.adult === false))
    )
      return <SetupForm setup={setup} />;
    if (!home)
      return <Join actor={actor} fromLink={path === "/join/community"} />;
    if (page.community)
      return <Communities initial={page.community} finished={finished} />;
    if (page.photos) return <Photos initial={page.photos} />;
    if (page.preferences) return <Preferences initial={page.preferences} />;
    if (path === "/proposal" || path === "/connection")
      return <IntroductionScreen initial={home.introduction} />;
    if (path === "/report")
      return <Reflection initial={home.report} voice={setup.voice} />;
    if (page.audience) return <AudiencePage initial={page.audience} />;
    if (page.profile)
      return (
        <Review
          initial={page.profile}
          report={home.report}
          voice={setup.voice}
        />
      );
    if (
      path === "/interview" &&
      setup.can_interview &&
      !home.interview &&
      new URLSearchParams(location.search).get("start") === "basics"
    )
      return <Basics />;
    if (path === "/interview" && !finished && setup.can_interview)
      return (
        <Conversation
          voice={setup.voice}
          initial={home.interview}
          onFinish={(result, voice) => {
            history.replaceState(null, "", "/review");
            setPage({
              ...page,
              path: "/review",
              setup: { ...setup, voice },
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
    return <Dashboard initial={home} />;
  }

  return (
    <ServiceContext.Provider value={services}>
      <header>
        {/* biome-ignore lint/a11y/useValidAnchor: Keep a real skip link with a fragment fallback for navigation before hydration. */}
        <a
          href="#main-content"
          className="skip-to-main"
          onClick={(event) => {
            // Preserve links to a specific answer, setup step or editor.
            event.preventDefault();
            content.current?.focus({ preventScroll: true });
            content.current?.scrollIntoView({ block: "start" });
          }}
        >
          Skip to main content
        </a>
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
                aria-haspopup="dialog"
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
            <span>
              s<b>he</b>r<WordmarkOrb />
            </span>
          </a>
          {page &&
            !setup?.deleted &&
            !setup?.safety_hold &&
            (!actor || member) &&
            !assistantOff && <AskTrigger open={(kind) => setDialog(kind)} />}
          {!home && (
            <a className="plain" href={actor && member ? "/help" : "/privacy"}>
              <QuestionMarkCircledIcon aria-hidden />
              {actor && member ? "Help" : "Privacy"}
            </a>
          )}
        </div>
        {home && (
          <nav className="bound" aria-label="Member">
            <a
              href="/home"
              aria-current={
                path === "/home"
                  ? "page"
                  : ["/proposal", "/connection", "/check-in"].includes(
                        path ?? "",
                      )
                    ? "location"
                    : undefined
              }
            >
              Home
            </a>
            <a
              href={about}
              aria-current={
                path === about
                  ? "page"
                  : [
                        "/review",
                        "/report",
                        "/communities",
                        "/setup/photos",
                        "/preferences",
                        "/permissions",
                      ].includes(path ?? "")
                    ? "location"
                    : undefined
              }
            >
              About me
            </a>
            <a
              href="/help"
              aria-current={
                path === "/help"
                  ? "page"
                  : path === "/help/safety"
                    ? "location"
                    : undefined
              }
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
            <button type="button" className="text" onClick={dismissError}>
              Dismiss
            </button>
          )}
        </div>
      )}
      <main
        ref={content}
        id="main-content"
        tabIndex={-1}
        className={
          path === "/review" ||
          path === "/report" ||
          page?.session.role === "support" ||
          page?.session.role === "reviewer"
            ? "reading"
            : ""
        }
      >
        {setup?.has_actions &&
          (path === "/home" ||
            path === "/join" ||
            path === "/" ||
            path === "/me") &&
          !setup.safety_hold && (
            <p className="note">
              <a href="/help/safety">View your safety decisions</a>
            </p>
          )}
        {screen()}
      </main>
      {dialog === "account" && (
        <Modal title="Local session" close={close}>
          <p>
            Signed in as {member ? "fictional member " : ""}
            {actor}. Sign out to try another account. Only submitted answers are
            saved.
          </p>
          {member && !setup?.deleted && (
            <a href="/me" className="text">
              Account settings
            </a>
          )}
          {member && !setup?.deleted && (
            <button
              type="button"
              aria-pressed={!assistantOff}
              onClick={toggleAsk}
            >
              {assistantOff ? "Turn on Ask Shero" : "Turn off Ask Shero"}
            </button>
          )}
          <button type="button" className="primary" onClick={signOut}>
            Sign out
          </button>
        </Modal>
      )}
      {(dialog === "ask" || dialog === "orb") && page && (
        <AskShero
          close={close}
          focusInput={dialog === "ask"}
          csrf={page.session.csrf}
          setup={setup}
        >
          {home && (
            <>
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
                  {finished ? "Change a detail" : "Continue interview"}
                </a>
              )}
              {finished && (
                <a className="text" href="/permissions">
                  Who can see what?
                </a>
              )}
            </>
          )}
        </AskShero>
      )}
    </ServiceContext.Provider>
  );
}
