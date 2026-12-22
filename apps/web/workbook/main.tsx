"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  DownloadIcon,
  ReloadIcon,
  LayersIcon,
  TableIcon,
  MixIcon,
  ListBulletIcon,
  ShuffleIcon,
  Component1Icon,
  InfoCircledIcon,
} from "@radix-ui/react-icons";
import { WordmarkOrb } from "../app/artwork";
import {
  type Book,
  type Tab,
  bucket,
  buckets,
  model,
  percent,
  sheets,
} from "./model";
import { Explorer } from "./explorer";
import { Details } from "./details";
import { Account, TeamGate, TeamPage } from "./team";

const nav = [
  ["roadmap", "Roadmap", LayersIcon],
  ["features", "Capabilities", Component1Icon],
  ["journeys", "Customer journeys", MixIcon],
  ["coverage", "Journey coverage", ShuffleIcon],
  ["order", "Development order", ListBulletIcon],
  ["rivals", "Rival comparison", TableIcon],
] as const;

function useSnapshot() {
  const [book, setBook] = useState<Book>();
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef<{ tag: string; flight?: AbortController }>({
    tag: "",
  });
  const check = useCallback(async (manual = false) => {
    const state = current.current;
    if (state.flight) return;
    const request = new AbortController();
    state.flight = request;
    if (manual) setRefreshing(true);
    const timeout = window.setTimeout(() => request.abort(), 8000);
    try {
      const res = await fetch("/api/workbook", {
        cache: "no-store",
        signal: request.signal,
        headers: state.tag && !manual ? { "If-None-Match": state.tag } : {},
      });
      if (res.status !== 304) {
        if (!res.ok) throw Error("Workbook unavailable");
        const next = model(await res.json());
        state.tag = res.headers.get("etag") ?? "";
        setBook(next);
      }
      setError("");
    } catch {
      setError(
        "Waiting for a complete save or a connection to the local server.",
      );
    } finally {
      clearTimeout(timeout);
      state.flight = undefined;
      if (manual) setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) void check();
    };
    void check();
    const timer = window.setInterval(tick, 3000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      current.current.flight?.abort();
    };
  }, [check]);
  return { book, error, refreshing, check };
}

function Overview({ book }: { book: Book }) {
  const { data, totals } = book;
  const n = data.features.length;
  return (
    <section className="overview" aria-label="Overall implementation">
      <div className="heading">
        <h1>Product roadmap</h1>
        <div className="recap">
          <span>{data.roadmap.length} roadmap items</span>
          <span>{n} capabilities</span>
          <span>{data.journeys.length} journeys</span>
        </div>
      </div>
      <div className="breakdown">
        <div className="metric">
          <strong>{percent(totals["Built locally"] / n)}</strong>
          <span>Built locally</span>
          <details className="formula">
            <summary aria-label="How progress is calculated">
              <InfoCircledIcon />
            </summary>
            <p>
              {totals["Built locally"]} of {n} capabilities are marked Built
              locally. Each counts once. Partial and simulated work are shown
              separately. The review status reflects the engineering assessment.
              Live readiness requires separate checks.
            </p>
          </details>
          <span className="milestone">{book.verified}</span>
        </div>
        <div className="segments" aria-hidden>
          {[...buckets, "Check status"].map((b, i) =>
            data.features
              .filter((f) => bucket(f.values.Status) === b)
              .map((f) => (
                <i
                  key={f.id}
                  className={`tone${i}`}
                  title={`${f.values.Capability} · ${f.values.Status}`}
                />
              )),
          )}
        </div>
        <div className="legend">
          {buckets.map((b, i) => (
            <span key={b}>
              <i className={`tone${i}`} />
              <b>{totals[b]}</b> {b}
            </span>
          ))}
          {totals["Check status"] > 0 && (
            <span>{totals["Check status"]} to check</span>
          )}
        </div>
      </div>
    </section>
  );
}
function locationState() {
  const params = new URLSearchParams(location.hash.slice(1));
  const id = params.get("sheet") || "roadmap";
  const tab = Object.hasOwn(sheets, id) ? (id as Tab) : "roadmap";
  return {
    tab,
    team: id === "team",
    proposal: params.get("proposal") || "",
    adding: params.get("new") || "",
    key: params.get("item") || "",
    filter: params.get("filter") || "",
    value: params.get("value") || "",
  };
}

function App() {
  const { book, error, refreshing, check } = useSnapshot();
  const [route, setRoute] = useState(locationState);
  const { tab, team, key, filter, value } = route;
  const selected = book?.data[tab].find((item) => item.id === key);
  const active = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const sync = () => setRoute(locationState());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    document.title = `Shero · ${team ? "Team backlog" : sheets[tab]}`;
  }, [tab, team]);
  function close() {
    if (history.state?.overlay) {
      history.back();
      return;
    }
    const params = new URLSearchParams(location.hash.slice(1));
    params.delete("item");
    history.replaceState(null, "", `#${params}`);
    setRoute(locationState());
  }
  function open(id: string) {
    const params = new URLSearchParams(location.hash.slice(1));
    params.set("item", id);
    history.pushState({ overlay: true }, "", `#${params}`);
    setRoute(locationState());
  }
  const saved = book && new Date(book.saved);
  return (
    <>
      <header>
        <div className="bound top">
          <a href="#sheet=roadmap" className="logo" aria-label="Shero roadmap">
            s<b>he</b>r<WordmarkOrb />
          </a>
          <span className="booktitle">Product workbook</span>
          <div className="tools">
            <span
              className={`live${error ? " offline" : ""}`}
              title={
                error || "Checks for saved workbook changes every three seconds"
              }
            >
              <i /> {error ? "Paused" : book ? "Live" : "Connecting"}
            </span>
            {saved && (
              <time
                dateTime={saved.toISOString()}
                title={saved.toLocaleString()}
              >
                Saved{" "}
                {saved.toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </time>
            )}
            <button
              className="refresh"
              type="button"
              aria-label="Refresh workbook"
              onClick={() => check(true)}
              title="Refresh workbook"
              disabled={refreshing}
            >
              <ReloadIcon />
            </button>
            <a
              href="/Shero_Capabilities.xlsx"
              download
              className="download"
              aria-label="Download Excel workbook"
            >
              <DownloadIcon />
              <span>Download Excel</span>
            </a>
            <Account active={team} />
          </div>
        </div>
      </header>
      <main className="bound">
        {error && (
          <p role="alert" className="notice">
            {book ? "Showing the last successful update. " : ""}
            {error} Retrying automatically.{" "}
            <button type="button" onClick={() => check(true)}>
              Retry now
            </button>
          </p>
        )}
        {book ? (
          <>
            <Overview book={book} />
            {(book.incomplete || !!book.totals["Check status"]) && (
              <p className="notice" role="status">
                Check the workbook for missing links, duplicate IDs or
                unrecognized statuses. Some totals may be incomplete.
              </p>
            )}
            <nav aria-label="Workbook sheets">
              {nav.map(([id, label, Icon]) => (
                <a
                  key={id}
                  href={`#sheet=${id}`}
                  ref={!team && tab === id ? active : undefined}
                  aria-current={!team && tab === id ? "page" : undefined}
                  title={sheets[id]}
                >
                  <Icon aria-hidden />
                  {label}
                </a>
              ))}
            </nav>
            {team ? (
              <TeamPage
                key={JSON.stringify([route.proposal, route.adding])}
                book={book}
                adding={route.adding}
                proposal={route.proposal}
              />
            ) : (
              <Explorer
                key={JSON.stringify([tab, filter, value])}
                tab={tab}
                book={book}
                open={open}
                filter={filter}
                value={value}
              />
            )}
            {!team && selected && (
              <Details
                key={tab + selected.id}
                book={book}
                tab={tab}
                row={selected}
                close={close}
              />
            )}
            {!team && key && !selected && (
              <p className="notice" role="status">
                This row is no longer in the workbook.{" "}
                <button type="button" onClick={close}>
                  Clear selection
                </button>
              </p>
            )}
          </>
        ) : (
          <div className="loading" role="status">
            Loading the saved workbook…
          </div>
        )}
      </main>
    </>
  );
}
const root = document.querySelector("#root");
if (root)
  createRoot(root).render(
    <TeamGate>
      <App />
    </TeamGate>,
  );
