"use client";

import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChatBubbleIcon,
  ChevronDownIcon,
  CopyIcon,
  Cross2Icon,
  ExitIcon,
  Link2Icon,
  PersonIcon,
  PlusIcon,
} from "@radix-ui/react-icons";
import {
  createContext,
  type FormEvent,
  Fragment,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { WordmarkOrb } from "../app/artwork";
import { AuditTime, titleColumn } from "./cells";
import {
  DeveloperLink,
  type DeveloperProgress,
  DeveloperTimeline,
} from "./developer";
import { type Book, sheets, type Tab } from "./model";

type Author = "Caglar" | "Sirin" | "Melis" | "Astra";
const statuses = {
  pending: "Awaiting GPT-Astra",
  approved: "Approved",
  needs_changes: "Changes requested",
  rejected: "Rejected",
};
type Proposal = DeveloperProgress & {
  id: number;
  author: Author;
  kind: string;
  title: string;
  description: string;
  target: string;
  roadmapId: string | null;
  journeyId: string | null;
  publishedTarget: string | null;
  publishedAt: number | null;
  publishError: string | null;
  created: number;
  status: keyof typeof statuses;
  reviewer: string | null;
  reason: string | null;
  reviewed: number | null;
};
type Comment = {
  id: number;
  target: string;
  author: Author;
  body: string;
  created: number;
};
type Session = {
  user: Author | null;
  required: boolean;
  proposals: Proposal[];
  comments: Comment[];
  shareUrl?: string;
};
type Write = (path: string, data?: Record<string, string>) => Promise<void>;
const Team = createContext<{
  session: Session;
  post: Write;
  signIn: () => void;
} | null>(null);
function useTeam() {
  const state = useContext(Team);
  if (!state) throw new Error("Missing team session");
  return state;
}

const teamHref = "#sheet=team";
const proposalHref = (id: number) => `${teamHref}&proposal=${id}`;
const rowTypes = {
  roadmap: "Roadmap item",
  features: "Capability",
  journeys: "Customer journey",
};
const rowLabels = {
  roadmap: "Roadmap",
  features: "Capabilities",
  journeys: "Customer journeys",
};
type RowTab = keyof typeof rowTypes;
export function canAddRow(tab: string): tab is RowTab {
  return Object.hasOwn(rowTypes, tab);
}

// Development order and Roadmap display the same approved roadmap decision.
// A workbook save can precede its publication receipt by one refresh.
export function useDeveloperLookup(tab: string) {
  const { session } = useTeam();
  const sheet = tab === "order" ? "roadmap" : tab;
  const byTarget = new Map<string, Proposal>();
  const byId = new Map<number, Proposal>();
  if (canAddRow(sheet)) {
    for (const item of session.proposals) {
      if (item.status !== "approved" || item.kind !== rowTypes[sheet]) continue;
      byId.set(item.id, item);
      if (item.publishedTarget) byTarget.set(item.publishedTarget, item);
    }
  }
  return (id: string, proposalId: string | undefined) => {
    const target = `${sheet}:${id}`;
    if (!proposalId) return byTarget.get(target);
    const item = byId.get(Number(proposalId));
    if (!item?.publishedTarget || item.publishedTarget === target) return item;
  };
}

export function DeveloperCell({
  item,
  proposalId,
}: {
  item?: Proposal;
  proposalId?: string;
}) {
  const { session, signIn } = useTeam();
  if (item?.developerStatus)
    return <DeveloperLink item={item} href={proposalHref(item.id)} />;
  if (!session.user && Number(proposalId) > 0)
    return (
      <button className="team-link" type="button" onClick={signIn}>
        Sign in to view
      </button>
    );
  return <span className="muted developer-empty">—</span>;
}

export function AddRow({ tab }: { tab: RowTab }) {
  const { session, signIn } = useTeam();
  return (
    <button
      className="download add-row"
      type="button"
      onClick={() => {
        location.hash = `${teamHref}&new=${tab}`;
        if (!session.user) signIn();
      }}
    >
      <PlusIcon aria-hidden />
      Add row
    </button>
  );
}

function consumeInvite() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.has("activate")) return;
  const invite = {
    code: params.get("activate") || "",
    name: params.get("name") || "",
  };
  history.replaceState(null, "", location.pathname + location.search);
  return invite;
}
// Invitation fragments are intentionally never persisted or sent to the server on GET.
let initialInvite = consumeInvite();
const message = (err: unknown) =>
  err instanceof Error ? err.message : "Unable to save. Please try again.";
function field(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export function TeamGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>();
  const [unavailable, setUnavailable] = useState(false);
  const [invite, setInvite] = useState(initialInvite);
  const [prompt, setPrompt] = useState(Boolean(initialInvite));
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch("/api/team", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw Error();
      const state: Session = await response.json();
      if (request.current !== controller) return;
      setSession(state);
      setUnavailable(false);
      if (state.user) {
        setInvite(undefined);
        setPrompt(false);
      }
    } catch {
      if (request.current === controller) setUnavailable(true);
    } finally {
      clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }, []);
  useEffect(() => {
    initialInvite = undefined;
    const tick = () => {
      if (!document.hidden && !request.current) void refresh();
    };
    const readInvite = () => {
      const next = consumeInvite();
      if (next) {
        setInvite(next);
        setPrompt(true);
      }
    };
    tick();
    const timer = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("hashchange", readInvite);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("hashchange", readInvite);
      request.current?.abort();
      request.current = null;
    };
  }, [refresh]);
  const post: Write = async (path, data = {}) => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Shero": "1",
    };
    if (session?.user && (path === "comments" || path === "proposals"))
      headers["X-Shero-Actor"] = session.user;
    const response = await fetch(`/api/${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      if ([401, 403, 409].includes(response.status)) await refresh();
      const result = await response.json().catch(() => null);
      throw Error(
        result?.error || "Please check your connection and try again.",
      );
    }
    if (path === "logout")
      setSession((prev) =>
        prev
          ? { user: null, required: prev.required, proposals: [], comments: [] }
          : undefined,
      );
    await refresh();
  };
  if (!session)
    return (
      <main className="bound">
        {unavailable ? (
          <p role="alert" className="notice">
            Unable to connect.{" "}
            <button type="button" onClick={refresh}>
              Try again
            </button>
          </p>
        ) : (
          <p className="loading" role="status">
            Connecting to Shero…
          </p>
        )}
      </main>
    );
  const close = () => {
    setPrompt(false);
    setInvite(undefined);
  };
  return (
    <Team.Provider value={{ session, post, signIn: () => setPrompt(true) }}>
      {unavailable && (
        <p role="alert" className="bound notice">
          Team updates are paused. Reconnecting…
        </p>
      )}
      {session.required && !session.user ? (
        <main className="team-login">
          <Login key={invite?.name || "manual"} invite={invite} />
        </main>
      ) : (
        <Fragment key={session.user || "guest"}>
          {children}
          {prompt && !session.user && (
            <SignInDialog close={close}>
              <Login key={invite?.name || "manual"} invite={invite} />
            </SignInDialog>
          )}
        </Fragment>
      )}
    </Team.Provider>
  );
}

function SignInDialog({
  close,
  children,
}: {
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="team-signin"
      className="team-dialog"
      onCancel={close}
    >
      <button
        className="team-close"
        type="button"
        aria-label="Close sign in"
        onClick={close}
      >
        <Cross2Icon />
      </button>
      {children}
    </dialog>
  );
}
function Login({ invite }: { invite?: { code: string; name: string } }) {
  const { session, post } = useTeam();
  const [activate, setActivate] = useState(Boolean(invite));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const names = session.required ? ["Sirin", "Melis"] : ["Caglar"];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    if (activate && password !== form.get("confirm")) {
      setError("The two passwords must match.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const data = { name: field(form, "name"), password };
      if (activate)
        await post("activate", { ...data, code: field(form, "code") });
      else await post("login", data);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="team-auth">
      <span className="logo">
        s<b>he</b>r<WordmarkOrb />
      </span>
      <h1 id="team-signin">
        {activate ? "Activate your account" : "Team sign in"}
      </h1>
      <p>
        {activate
          ? "Use your personal invitation code and choose a password."
          : "Sign in to view the team backlog, add items and leave comments."}
      </p>
      <form className="team-form" onSubmit={submit}>
        {names.length === 1 ? (
          <>
            <input type="hidden" name="name" value={names[0]} />
            <b>Local account · {names[0]}</b>
          </>
        ) : (
          <label>
            Account
            <select
              name="name"
              autoComplete="username"
              required
              defaultValue={invite?.name || ""}
            >
              <option disabled value="">
                Choose your name
              </option>
              {names.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
        {activate && (
          <label>
            Invitation code
            <input
              name="code"
              type="password"
              autoComplete="off"
              defaultValue={invite?.code}
              required
            />
          </label>
        )}
        <label>
          {activate ? "New password" : "Password"}
          <input
            key={String(activate)}
            name="password"
            type="password"
            autoComplete={activate ? "new-password" : "current-password"}
            minLength={12}
            maxLength={128}
            required
          />
          {activate && <small>Use 12 to 128 characters.</small>}
        </label>
        {activate && (
          <label>
            Confirm password
            <input
              name="confirm"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
          </label>
        )}
        {error && (
          <p className="team-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="download" disabled={busy}>
          {busy ? "Please wait…" : activate ? "Activate account" : "Sign in"}
        </button>
        <button
          className="team-link"
          type="button"
          disabled={busy}
          onClick={() => {
            setActivate(!activate);
            setError("");
          }}
        >
          {activate ? "Back to sign in" : "Activate with an invitation code"}
        </button>
      </form>
    </section>
  );
}

export function Account({ active }: { active: boolean }) {
  const { session, signIn, post } = useTeam();
  const [error, setError] = useState("");
  const username = session.user;
  return (
    <>
      <a
        className="team-nav"
        href={teamHref}
        aria-label="Team backlog"
        aria-current={active ? "page" : undefined}
      >
        <ChatBubbleIcon aria-hidden />
        Team<span> backlog</span>
      </a>
      {username ? (
        <details className="team-account">
          <summary aria-label={`Account for ${username}`}>
            <span>{username.slice(0, 1)}</span>
            <b>{username}</b>
            <ChevronDownIcon />
          </summary>
          <div>
            <strong>{username}</strong>
            <button
              type="button"
              onClick={() =>
                post("logout").catch((err) => setError(message(err)))
              }
            >
              <ExitIcon />
              Sign out
            </button>
            {error && (
              <p role="alert" className="team-error">
                {error}
              </p>
            )}
          </div>
        </details>
      ) : (
        <button className="team-signin" type="button" onClick={signIn}>
          <PersonIcon aria-hidden />
          Sign in
        </button>
      )}
    </>
  );
}
function Stamp({ author, when }: { author: string; when: number }) {
  const date = new Date(when);
  return (
    <span className="team-stamp">
      <b>{author}</b>
      {" · "}
      <time title={date.toLocaleString()} dateTime={date.toISOString()}>
        {date.toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        })}
      </time>
    </span>
  );
}
function CommentLine({ entry }: { entry: Comment }) {
  return (
    <div className="team-comment">
      <Stamp author={entry.author} when={entry.created} />
      <p>{entry.body}</p>
    </div>
  );
}
function Comments({ target }: { target: string }) {
  const { post, session } = useTeam();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const entries = session.comments
    .filter((c) => c.target === target)
    .sort((a, b) => b.created - a.created);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await post("comments", { target, body: text.trim() });
      setText("");
      setNotice("Comment posted.");
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="team-comments">
      <form className="team-form" onSubmit={submit}>
        <label>
          Comment as {session.user}
          <textarea
            rows={2}
            disabled={busy}
            maxLength={2000}
            required
            placeholder="Share feedback with the team…"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setNotice("");
            }}
          />
        </label>
        <div className="team-line">
          <span role="status">{notice}</span>
          <button
            type="submit"
            className="download"
            disabled={busy || !text.trim()}
          >
            {busy ? "Posting…" : "Post comment"}
          </button>
        </div>
        {error && (
          <p className="team-error" role="alert">
            {error}
          </p>
        )}
      </form>
      {entries.map((c) => (
        <CommentLine key={c.id} entry={c} />
      ))}
    </section>
  );
}
export function RowTeam({
  target,
  values,
}: {
  target: string;
  values: Record<string, string>;
}) {
  const { session, signIn } = useTeam();
  const [expanded, setExpanded] = useState(false);
  const count = session.comments.filter((c) => c.target === target).length;
  const items = session.proposals.filter((p) => p.target === target);
  const proposal = Number(values["Proposal ID"]);
  const [sheet, rowId] = target.split(":");
  const developerItem = useDeveloperLookup(sheet)(rowId, values["Proposal ID"]);
  const added = values["Added at (UTC)"];
  return (
    <section className="team-row">
      {values["Added by"] && (
        <div className="team-attribution">
          <span>
            Added by <b>{values["Added by"]}</b>
          </span>
          {added && <AuditTime value={added} />}
          {proposal > 0 && (
            <a className="team-related" href={proposalHref(proposal)}>
              Proposal #{proposal}
            </a>
          )}
        </div>
      )}
      {developerItem && <DeveloperTimeline item={developerItem} />}
      {session.user ? (
        <>
          <div className="team-line">
            <button
              type="button"
              className="team-link"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <ChatBubbleIcon aria-hidden />
              Comments · {count}
              <ChevronDownIcon />
            </button>
          </div>
          {expanded && <Comments target={target} />}
          {items.map((p) => (
            <a key={p.id} className="team-related" href={proposalHref(p.id)}>
              #{p.id} · {p.title} · {statuses[p.status]}
            </a>
          ))}
        </>
      ) : (
        <button type="button" onClick={signIn} className="team-link">
          <ChatBubbleIcon aria-hidden />
          Sign in to comment
        </button>
      )}
    </section>
  );
}

function Reference({ target, book }: { target: string; book: Book }) {
  const { session } = useTeam();
  if (!target) return null;
  const [sheet, id] = target.split(":");
  if (sheet === "proposal") {
    const proposal = session.proposals.find((p) => p.id === Number(id));
    return proposal ? (
      <a className="team-related" href={proposalHref(proposal.id)}>
        #{proposal.id} · {proposal.title}
      </a>
    ) : (
      <span>Proposal #{id}</span>
    );
  }
  if (!Object.hasOwn(sheets, sheet)) return null;
  const tab = sheet as Tab;
  const entry = book.data[tab].find((r) => r.id === id);
  return entry ? (
    <a
      className="team-related"
      href={`#${new URLSearchParams({ sheet, item: id })}`}
    >
      {sheets[tab]} · {id} · {entry.values[titleColumn[tab]]}
    </a>
  ) : (
    <span className="muted">
      {sheets[tab]} · {id} · No longer in the workbook
    </span>
  );
}
function ProposalForm({ adding, book }: { adding: string; book: Book }) {
  const { post, session } = useTeam();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tab = canAddRow(adding) ? adding : null;
  const [kind, setKind] = useState(tab ? rowTypes[tab] : rowTypes.roadmap);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const title = field(form, "title"),
      description = field(form, "description");
    if (title.length < 4 || description.length < 10) {
      setError(
        "Use at least 4 characters in the title and 10 in the description.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      await post("proposals", {
        title,
        description,
        kind,
        target: "",
        ...(kind === rowTypes.features
          ? {
              roadmapId: field(form, "roadmapId"),
              journeyId: field(form, "journeyId"),
            }
          : {}),
      });
      location.replace(teamHref);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="team-compose">
      <a className="team-link" href={tab ? `#sheet=${tab}` : teamHref}>
        <ArrowLeftIcon />
        {tab ? rowLabels[tab] : "Team backlog"}
      </a>
      <h2>{tab ? "Add a row" : "Add an item"}</h2>
      <p>
        Once GPT-Astra approves your proposal, the new row appears automatically
        in Excel and on the dashboard with your name.
      </p>
      <form className="team-form" onSubmit={submit}>
        <label>
          Item type
          <select
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {Object.values(rowTypes).map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </label>
        {kind === rowTypes.features && (
          <>
            <label>
              Roadmap item
              <select name="roadmapId" defaultValue="" required>
                <option value="" disabled>
                  Choose a roadmap item
                </option>
                {book.data.roadmap.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.id} · {row.values["Roadmap item"]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Primary journey
              <select name="journeyId" defaultValue="" required>
                <option value="" disabled>
                  Choose a customer journey
                </option>
                {book.data.journeys.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.id} · {row.values["Member goal"]}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          Title
          <input
            type="text"
            name="title"
            required
            minLength={4}
            maxLength={140}
            placeholder="What should the team add?"
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            rows={5}
            required
            minLength={10}
            maxLength={3000}
            placeholder="Describe who needs it, what should happen and how to tell if it works."
          />
          <small>
            Use fictional examples. Leave out member data, private messages and
            credentials.
          </small>
        </label>
        {error && (
          <p role="alert" className="team-error">
            {error}
          </p>
        )}
        <div className="team-line">
          <span>Submitting as {session.user}</span>
          <button className="download" type="submit" disabled={busy}>
            {busy ? "Submitting…" : "Submit for review"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Publication({ item }: { item: Proposal }) {
  if (item.status !== "approved") return null;
  const [sheet, id] = (item.publishedTarget || "").split(":");
  if (!id || !canAddRow(sheet)) {
    return (
      <div role="status" className="team-publication">
        {item.publishError || "Updating Excel and the dashboard…"}
      </div>
    );
  }
  return (
    <div role="status" className="team-publication">
      {item.publishedAt && (
        <Stamp author="Added to Excel" when={item.publishedAt} />
      )}
      <a
        className="team-link"
        href={`#${new URLSearchParams({ sheet, item: id })}`}
      >
        View row {id} in {rowLabels[sheet]} <ArrowRightIcon aria-hidden />
      </a>
    </div>
  );
}

function Discussion({
  item,
  book,
  detail,
}: {
  item: Proposal;
  book: Book;
  detail: boolean;
}) {
  const { session } = useTeam();
  const [expanded, setExpanded] = useState(detail);
  const target = `proposal:${item.id}`;
  const count = session.comments.filter((c) => c.target === target).length;
  return (
    <article className="team-item">
      <div className="team-item-columns">
        <div className="team-item-description">
          <div className="team-line">
            <span>
              #{item.id} · {item.kind}
            </span>
            <span className={`badge team-${item.status}`}>
              {statuses[item.status]}
            </span>
          </div>
          <h3>
            <a href={proposalHref(item.id)}>{item.title}</a>
          </h3>
          <Stamp author={item.author} when={item.created} />
          <p className="team-body">{item.description}</p>
          <Reference target={item.target} book={book} />
          {item.roadmapId && (
            <Reference target={`roadmap:${item.roadmapId}`} book={book} />
          )}
          {item.journeyId && (
            <Reference target={`journeys:${item.journeyId}`} book={book} />
          )}
          {item.status !== "pending" && (
            <div className="team-review">
              {item.reviewed ? (
                <Stamp
                  author={item.reviewer || "GPT-Astra"}
                  when={item.reviewed}
                />
              ) : (
                <b>GPT-Astra</b>
              )}
              <p>{item.reason}</p>
              <Publication item={item} />
            </div>
          )}
        </div>
        {item.status === "approved" && <DeveloperTimeline item={item} />}
      </div>
      <button
        type="button"
        className="team-link"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <ChatBubbleIcon />
        Comments · {count}
        <ChevronDownIcon />
      </button>
      {expanded && <Comments target={target} />}
    </article>
  );
}

function TeamShare({ url }: { url: string }) {
  const [result, setResult] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setResult("Team link copied.");
    } catch {
      ref.current?.select();
      setResult("Copy the selected link.");
    }
  }
  return (
    <aside className="team-share">
      <h3>
        <Link2Icon />
        Team link
      </h3>
      <p>
        Sirin and Melis each need their own account. Send their invitation codes
        privately.
      </p>
      <input
        readOnly
        ref={ref}
        aria-label="Shared team URL"
        value={url}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button className="team-link" type="button" onClick={copy}>
        <CopyIcon />
        Copy team link
      </button>
      <span role="status">{result}</span>
    </aside>
  );
}
export function TeamPage({
  book,
  adding,
  proposal,
}: {
  book: Book;
  adding: string;
  proposal: string;
}) {
  const { session, signIn } = useTeam();
  const [filter, setFilter] = useState("");
  const [author, setAuthor] = useState("");
  const [limit, setLimit] = useState(6);
  const title = useRef<HTMLElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const byAuthor = session.proposals.filter(
    (p) => !author || p.author === author,
  );
  const entries = byAuthor
    .filter(
      (p) =>
        (!filter || p.status === filter) &&
        (!proposal || p.id === Number(proposal)),
    )
    .sort((a, b) => b.created - a.created);
  const newest = [...session.comments].sort((a, b) => b.created - a.created);
  return (
    <section
      className="team-page"
      aria-label="Team backlog"
      tabIndex={-1}
      ref={title}
    >
      {!session.user ? (
        <div className="team-intro">
          <h2>Team backlog</h2>
          <p>
            Sign in to propose roadmap items, capabilities and customer
            journeys. Follow GPT-Astra’s decisions and discuss any workbook row
            with the team.
          </p>
          <button type="button" className="download" onClick={signIn}>
            Sign in to collaborate
          </button>
        </div>
      ) : adding ? (
        <ProposalForm book={book} adding={adding} />
      ) : (
        <div className="team-grid">
          <div>
            {proposal ? (
              <a className="team-link" href={teamHref}>
                <ArrowLeftIcon />
                All items
              </a>
            ) : (
              <>
                <div className="team-line">
                  <h2>Team backlog</h2>
                  <a className="download" href={`${teamHref}&new=1`}>
                    <PlusIcon />
                    Add item
                  </a>
                </div>
                <p>
                  GPT-Astra reviews each proposal. Approved rows appear
                  automatically in Excel and on the dashboard.
                </p>
                <div className="team-filters">
                  <label className="team-filter">
                    Review status
                    <select
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="">All items · {byAuthor.length}</option>
                      {Object.entries(statuses).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label} ·{" "}
                          {byAuthor.filter((p) => p.status === key).length}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="team-filter">
                    Added by
                    <select
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                    >
                      <option value="">Everyone</option>
                      {["Astra", "Sirin", "Melis", "Caglar"].map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </>
            )}
            {entries.map((item) => (
              <Discussion
                key={item.id}
                book={book}
                item={item}
                detail={!!proposal}
              />
            ))}
            {!entries.length && (
              <p className="team-blank">
                {proposal
                  ? "This item is unavailable."
                  : filter || author
                    ? "No items match these filters."
                    : "No proposals yet. Use Add item to submit your first idea for review."}
              </p>
            )}
          </div>
          <div>
            {session.user === "Caglar" && session.shareUrl && (
              <TeamShare url={session.shareUrl} key={session.shareUrl} />
            )}
            <aside className="team-recent">
              <h3>
                <ChatBubbleIcon />
                Recent comments
              </h3>
              {!newest.length && (
                <p>Open a workbook row or a proposal to start a discussion.</p>
              )}
              {newest.slice(0, limit).map((c) => (
                <div key={c.id}>
                  <Reference target={c.target} book={book} />
                  <CommentLine entry={c} />
                </div>
              ))}
              {limit < newest.length && (
                <button
                  type="button"
                  className="team-link"
                  onClick={() => setLimit(limit + 10)}
                >
                  Show more comments
                </button>
              )}
            </aside>
          </div>
        </div>
      )}
    </section>
  );
}
