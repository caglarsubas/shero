import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { Page } from "@playwright/test";
import { askInput } from "../../packages/contracts/ask";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { url } from "../services";
import type { Fixture } from "./journey";

// Never let a test command open a microphone or submit a transcript. The
// speaker chooses each recording, permission, stop, review and lookup.
const order = ["U07", "U08", "U48", "U12", "U13", "U03", "U53", "U54", "U56"];
const digest = (data: Buffer) =>
  createHash("sha256").update(data).digest("hex");
const voiceChecks = "resources/docs/ai-intelligence/live/microphone";
type Scores = {
  id: string;
  reference_words: number;
  word_edits: number;
  exact_script: boolean;
  empty: boolean;
  route_marker?: boolean;
  root_substitution?: boolean;
};
type DeviceState = {
  requested: number;
  tracks: MediaStreamTrack[];
  asks: number;
  stops: number;
  starts: number;
  cancels: number;
  retries: number;
  edits: number;
  kind: string | null;
  typed: number;
  advances: number;
  interruptions: number;
  error: boolean;
  exit: "close" | "background" | "withdrawn" | "back" | null;
  cue: string;
  hint: string;
};
declare global {
  interface Window {
    micProbe: DeviceState;
    countSpeech: (heard: string) => Promise<void>;
  }
}

export async function runMicrophone(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
  obs: object[],
  panel: "cover" | "inner" | "s22" | "synthetic",
  dir: string,
  scriptedRecovery = false,
) {
  const amount = Number(process.env.SHERO_MIC_PROMPTS ?? 9);
  if (![9, 19, 65].includes(amount)) throw Error("MIC_PLAN");
  const scorer = join(voiceChecks, "compare.py");
  const raw = await readFile(join(voiceChecks, "prompts.json"));
  if (
    digest(raw) !==
      "d1258bcea0d66f6572bb408bffb2b581bd711ce471bdd168669ba643c5a89fdb" ||
    digest(await readFile(scorer)) !==
      "5a9b3928de154755189ac32591c8c799bb67b1a9f9e185ac6ae90f0ecab252c6"
  )
    throw Error("MIC_SCRIPT");
  const script = JSON.parse(raw.toString()) as { id: string; text: string }[];
  if (scriptedRecovery && panel !== "synthetic") throw Error("LIVE_SCRIPT");
  const ids = scriptedRecovery
    ? ["U08", "U53"]
    : [
        ...order,
        ...script.map((x) => x.id).filter((id) => !order.includes(id)),
      ].slice(0, amount);
  // A voluntary restart opens a fresh fictional session. Retain the original
  // plan and question numbers. Earlier attempts stay in a separate receipt.
  const resumeAfter = process.env.SHERO_MIC_RESUME_AFTER;
  const startAt = resumeAfter === undefined ? 0 : ids.indexOf(resumeAfter) + 1;
  if (resumeAfter !== undefined && (!startAt || startAt >= ids.length))
    throw Error("MIC_RESUME");
  await reset();
  const { a } = await finishReport(
    [
      "I run on Saturdays.",
      "My commute is 45 minutes. I can travel 30 minutes.",
    ],
    false,
  );
  await a.post("me/consents", { voice: true });
  const before = await a.get("me/profile");
  await page.goto(url + "/join");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await touch(button("Start as member A"));
  await page.getByRole("navigation", { name: "Member" }).waitFor();
  let sessionLost = false;
  page.on("response", (r) => {
    if (r.status() === 401 && new URL(r.url()).pathname.startsWith("/api/v1/"))
      sessionLost = true;
  });
  const numeric: object[] = [];
  const checkpoints: (Scores & { attempt: number })[] = [];
  const rechecks: { id: string; attempt: number; refreshes: number }[] = [];
  let attempt = 0,
    initial = false,
    refreshes = 0,
    invalidRead = false;
  let current = "",
    score: Scores | undefined,
    lookups = 0,
    writes = 0,
    uploads = 0;
  await page.exposeFunction("countSpeech", async (heard: unknown) => {
    if (
      !ids.includes(current) ||
      typeof heard !== "string" ||
      heard.length > 500 ||
      score
    )
      throw Error("UNEXPECTED_DECODE");
    // This isolated program receives no microphone audio. Its stdout is
    // numeric metadata only. Never pass text as an argument or to a logger.
    try {
      const output = execFileSync("python3", ["-IB", scorer, current], {
        input: heard,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "ignore"],
        timeout: 3000,
      });
      const result: Scores = JSON.parse(output);
      if (
        result.id !== current ||
        typeof result.empty !== "boolean" ||
        typeof result.exact_script !== "boolean" ||
        !Number.isInteger(result.word_edits) ||
        !Number.isInteger(result.reference_words)
      )
        throw Error();
      score = {
        id: current,
        empty: result.empty,
        exact_script: result.exact_script,
        reference_words: result.reference_words,
        word_edits: result.word_edits,
        ...(current === "U12"
          ? {
              route_marker: !!result.route_marker,
              root_substitution: !!result.root_substitution,
            }
          : {}),
      };
      // Persist counts before the page receives the result. No answers, device IDs
      // or microphone bytes belong in the checkpoint, even on interruption.
      checkpoints.push({ ...score, attempt });
      const file = join(dir, "checkpoints.json");
      await writeFile(
        file + ".tmp",
        JSON.stringify(checkpoints, null, 2) + "\n",
        { mode: 0o600 },
      );
      await rename(file + ".tmp", file);
    } catch {
      throw Error("SCORER_UNAVAILABLE");
    }
  });
  page.on("request", (r) => {
    if (r.method() !== "POST" && r.method() !== "DELETE") return;
    const p = new URL(r.url()).pathname;
    if (p === "/api/v1/me/requests/resolve") {
      // useAsk refreshes the same permitted projection while the speaker reads
      // it. These requests do not invoke the model. Require one fresh request
      // in this attempt and reconcile it with the trusted Ask click below.
      try {
        const v = askInput.safeParse(r.postDataJSON());
        if (
          !current ||
          !score ||
          r.method() !== "POST" ||
          !v.success ||
          v.data.input_mode !== "voice" ||
          new URL(r.url()).origin !== url ||
          v.data.context_ref !== undefined
        )
          invalidRead = true;
        else if (v.data.refresh) {
          if (!initial) invalidRead = true;
          else refreshes++;
        } else if (initial) invalidRead = true;
        else {
          initial = true;
          lookups++;
        }
      } catch {
        invalidRead = true;
      }
    } else if (p.endsWith("/me/voice/microphone")) uploads++;
    else writes++;
  });
  await touch(button("Ask Shero"));
  // Passive device measurements. Forward the real stream unchanged. The
  // reference goes only to a cue on the screen and the independent scorer.
  await page.evaluate(() => {
    const s: DeviceState = {
      tracks: [],
      requested: 0,
      asks: 0,
      stops: 0,
      starts: 0,
      cancels: 0,
      retries: 0,
      edits: 0,
      typed: 0,
      advances: 0,
      interruptions: 0,
      kind: null,
      error: false,
      exit: null,
      cue: "",
      hint: "",
    };
    window.micProbe = s;
    // Keep only a categorical exit signal. Neither transcript nor URL is logged.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) s.exit ??= "background";
    });
    window.addEventListener("pagehide", () => (s.exit ??= "background"));
    window.addEventListener(
      "shero-voice-withdrawn",
      () => (s.exit ??= "withdrawn"),
    );
    window.addEventListener("popstate", () => (s.exit ??= "back"));
    const media = navigator.mediaDevices,
      original = media.getUserMedia.bind(media);
    media.getUserMedia = async (constraints) => {
      s.requested++;
      const input = await original(constraints);
      s.tracks.push(...input.getAudioTracks());
      return input;
    };
    // Keep the approved question only inside this page, never in receipts.
    // A local refresh is eligible only after this particular Ask has returned.
    let authorized:
      | {
          original: string;
          canonical?: string;
          sent: boolean;
          ready: boolean;
          seen: Set<string>;
        }
      | undefined;
    const fetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
      if (args[0] === "/api/v1/me/requests/resolve") {
        const scope = authorized;
        const input = JSON.parse(String(args[1]?.body));
        const refresh = input.refresh === true;
        if (
          !scope ||
          s.exit ||
          document.hidden ||
          input.input_mode !== "voice" ||
          input.context_ref !== undefined ||
          typeof input.request_id !== "string" ||
          scope.seen.has(input.request_id) ||
          (refresh ? !scope.ready : scope.sent) ||
          typeof input.text !== "string" ||
          (input.text !== scope.original &&
            !(refresh && input.text === scope.canonical))
        ) {
          s.error = true;
          throw Error("UNSCOPED_MIC_READ");
        }
        scope.sent = true;
        scope.seen.add(input.request_id);
        const result = await fetch(...args);
        if (!refresh && result.ok && authorized === scope) {
          const answer = await result.clone().json();
          if (
            answer.request_id !== input.request_id ||
            answer.journey !== "J04"
          ) {
            s.error = true;
            throw Error("WRONG_MIC_ANSWER");
          }
          if (
            typeof answer.recheck_text === "string" &&
            answer.recheck_text.length
          )
            scope.canonical = answer.recheck_text;
          scope.ready = true;
        }
        return result;
      }
      const res = await fetch(...args);
      if (
        res.ok &&
        new URL(res.url).pathname === "/api/v1/me/voice/microphone"
      ) {
        try {
          await window.countSpeech((await res.clone().json()).heard);
        } catch {
          s.error = true;
          throw Error("SCORE");
        }
      }
      return res;
    };
    // Test navigation belongs to the rehearsal, never to the member's form.
    // Advancing discards the stopped review. It cannot acquire a stream.
    const panel = document.querySelector(".ask-panel");
    const exit = panel?.querySelector<HTMLButtonElement>(
      '.ask-top button[aria-label="Close"]',
    );
    if (!panel || !exit) throw Error("ASK_CLOSED");
    exit.setAttribute("aria-label", "Exit test");
    exit.dataset.testExit = "";
    const next = document.createElement("button");
    next.type = "button";
    next.dataset.advance = "";
    next.disabled = true;
    exit.before(next);
    next.addEventListener("click", (event) => {
      if (
        !event.isTrusted ||
        next.disabled ||
        document.hidden ||
        s.exit ||
        s.tracks.some((t) => t.readyState === "live")
      )
        return;
      next.disabled = true;
      authorized = undefined;
      s.advances++;
      const cancel = [
        ...panel.querySelectorAll<HTMLButtonElement>(
          ".ask-transcript button,.ask-mic button",
        ),
      ].find((b) => b.textContent === "Cancel");
      cancel?.click();
    });
    // Typing is a keyboard/recovery probe in this rehearsal. Free-form input
    // can never go to a classifier, even via Enter or the software keyboard.
    document.addEventListener(
      "submit",
      (e) => {
        if (e.target instanceof Element && e.target.matches(".ask-compose")) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
    document.addEventListener(
      "click",
      (e) => {
        const b =
          e.target instanceof Element ? e.target.closest("button") : null;
        if (!e.isTrusted || !b) return;
        const text = b.textContent?.trim();
        if (b === exit) s.exit ??= "close";
        if (
          text === "Ask" ||
          text === "Retry" ||
          text === "Use microphone" ||
          text === "Check access again"
        )
          next.disabled = true;
        if (text === "Use microphone") s.starts++;
        if (text === "Stop & review") s.stops++;
        if (text === "Cancel") s.cancels++;
        if (text === "Retry") s.retries++;
        if (text === "Type instead") s.typed++;
        if (
          b === exit ||
          ["Retry", "Cancel", "Type instead", "Use microphone"].includes(
            text ?? "",
          )
        )
          authorized = undefined;
        if (text === "Ask" && b.closest(".ask-transcript")) {
          s.asks++;
          const original = b
            .closest(".ask-transcript")
            ?.querySelector("textarea")
            ?.value.trim();
          if (!original || authorized || s.exit) s.error = true;
          else
            authorized = {
              original,
              sent: false,
              ready: false,
              seen: new Set(),
            };
        }
      },
      true,
    );
    document.addEventListener(
      "input",
      (e) => {
        if (e.target instanceof HTMLTextAreaElement) s.edits++;
      },
      true,
    );
    let interrupted = false;
    new MutationObserver(() => {
      const node = document.querySelector<HTMLElement>(
        ".ask-mic,.ask-transcript[data-input=microphone]",
      );
      if (!node || !s.cue) return;
      const state = node.dataset.mic ?? "review";
      if (state === "ready" && interrupted && s.kind) {
        // This review already has a first score. Keep any fresh attempt
        // separate. Retry restores the start control and never records.
        const start = node.querySelector<HTMLButtonElement>(".solid");
        if (start) {
          const retry = document.createElement("button");
          retry.type = "button";
          retry.textContent = "Retry";
          start.hidden = true;
          start.before(retry);
          retry.addEventListener(
            "click",
            () => {
              retry.remove();
              start.hidden = false;
            },
            { once: true },
          );
        }
      }
      if (state === "offline" && !interrupted) s.interruptions++;
      if (state !== "checking") interrupted = state === "offline";
      if (state === "review" && s.kind === null)
        s.kind = node.dataset.kind ?? null;
      const wanted =
        state === "ready"
          ? s.cue.replace("· Read aloud", "· Wait for Listening")
          : state === "listening"
            ? s.cue
            : state === "review"
              ? (node.dataset.kind === "read" ? "Ask only if correct. " : "") +
                s.hint
              : "";
      const old = node.querySelector("aside[data-script]");
      if (!wanted) {
        old?.remove();
        return;
      }
      if (old?.textContent === wanted) return;
      const card = document.createElement("aside");
      card.dataset.script = "";
      card.style.cssText =
        "white-space:pre-line;background:#f0ece2;color:#204839;margin:12px 0;padding:10px 14px;border-left:3px solid #285549;font:600 1rem/1.35 system-ui";
      card.textContent = wanted;
      if (old) old.replaceWith(card);
      else node.querySelector("h3")?.after(card);
    }).observe(panel, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-mic", "data-kind"],
    });
    const style = document.createElement("style");
    style.textContent =
      `
      .ask-panel button[hidden] { display:none!important }
      .ask-panel .ask-top:has([data-advance]) { gap:12px; flex-wrap:wrap }
      .ask-top:has([data-advance]) h2 { font-size:1.08rem }
      .ask-panel .ask-top :is([data-advance],[data-test-exit]) {
        min-height:48px; width:auto; font:600 .94rem/1.2 system-ui; padding:8px 9px;
      }
      .ask-panel .ask-top [data-advance] { color:white; background:#265345 }
      .ask-panel .ask-top [data-test-exit] svg { display:none }
      .ask-panel [data-test-exit]::after { content:'Exit test' }
      .ask-panel:has([data-advance]) :is(.ask-starters, .ask-compose button, .ask-mic .text) { display:none }
      .ask-panel:has([data-advance]) .ask-compose::before {
        content:'Typing test · sending off'; max-width:7rem; font:500 .85rem/1.15 system-ui;
      }
      @media (max-width:460px) {
        .ask-top:has([data-advance]) .ask-orb { display:none }
      }
      ` +
      "html[data-masked] .ask-panel :is(textarea,input) { color:transparent!important; -webkit-text-fill-color:transparent!important; caret-color:transparent!important; text-shadow:none!important;background:#e9e2d8!important } html[data-masked] .ask-panel ::selection {color:transparent!important; background:transparent!important}";
    document.head.append(style);
  });
  async function snapshot(name: string) {
    await page.evaluate(async () => {
      document.documentElement.dataset.masked = "";
      await new Promise(requestAnimationFrame);
    });
    try {
      await capture(page, name);
    } finally {
      await page.evaluate(() => {
        delete document.documentElement.dataset.masked;
      });
    }
  }
  const sample = () =>
    page.evaluate(() => {
      const s = window.micProbe;
      return {
        stage:
          document.querySelector<HTMLElement>(".ask-mic")?.dataset.mic ??
          (document.querySelector(".ask-transcript")
            ? "review"
            : document.querySelector("[data-ask-journey]")
              ? "result"
              : !document.querySelector(".ask-panel")
                ? "closed"
                : document
                      .querySelector(".ask-voice [role=status]")
                      ?.textContent?.includes("unavailable")
                  ? "denied"
                  : "compose"),
        model:
          document
            .querySelector(".ask-context")
            ?.textContent?.includes("Local LLM") ?? false,
        journey:
          document.querySelector<HTMLElement>("[data-ask-journey]")?.dataset
            .askJourney === "J04",
        active: s.tracks.filter((t) => t.readyState === "live").length,
        opened: s.tracks.length,
        requested: s.requested,
        starts: s.starts,
        stops: s.stops,
        asks: s.asks,
        retries: s.retries,
        cancels: s.cancels,
        edits: s.edits,
        typed: s.typed,
        advances: s.advances,
        interruptions: s.interruptions,
        exit: s.exit,
        kind: s.kind,
        error: s.error,
      };
    });
  const read = async () => {
    try {
      const sampleState = await sample();
      if (!sessionLost) return sampleState;
    } catch {
      if (!sessionLost) throw Error("MIC_SURFACE_UNAVAILABLE");
    }
    await writeFile(
      join(dir, "exit.json"),
      JSON.stringify({ reason: "session-lost" }) + "\n",
    );
    throw Error("MIC_SESSION_LOST");
  };
  const covered = new Set<string>();
  const take = async (name: string) => {
    if (!covered.has(name)) {
      await snapshot(name);
      covered.add(name);
    }
  };
  const steps: object[] = [];
  const results: string[] = [];
  const data = () => score;
  for (let i = startAt; i < ids.length; i++) {
    const id = ids[i];
    const line = script.find((x) => x.id === id);
    if (!line) throw Error("MIC_SCRIPT");
    await page.evaluate(
      ([cue, hint, label]) => {
        const next =
          document.querySelector<HTMLButtonElement>("[data-advance]");
        if (!next) throw Error("MISSING_TEST_NAVIGATION");
        next.disabled = true;
        next.textContent = label;
        const s = window.micProbe;
        s.cue = cue;
        s.hint = hint;
        s.kind = null;
      },
      [
        "Test " + (i + 1) + " of " + ids.length + " · Read aloud\n" + line.text,
        "Test " +
          (i + 1) +
          " of " +
          ids.length +
          (i === ids.length - 1
            ? " · Finish test when ready. This won't send a question."
            : " · Next prompt skips this line without sending."),
        i === ids.length - 1 ? "Finish test" : "Next prompt",
      ],
    );
    const base = await read();
    if (base.stage === "closed") break;
    // Opening the cue is distinct from the person's explicit Use microphone.
    if (base.stage !== "ready") {
      // Only present the non-recording prompt. Keep the start shortcut out
      // of the keyboard recovery view to avoid starting a second attempt.
      await page.evaluate(() =>
        document
          .querySelector<HTMLButtonElement>(
            '.ask-compose [aria-label="Start voice"]',
          )
          ?.click(),
      );
    }
    await page.locator('[data-mic="ready"] [data-script]').waitFor();
    attempt = 0;
    let retry = true;
    while (retry) {
      attempt++;
      retry = false;
      initial = false;
      refreshes = 0;
      current = id;
      score = undefined;
      const start = await read();
      const prior = { lookups, uploads, writes };
      let firstRead: number | null = null,
        observed = false,
        model = false,
        answer = false,
        ending = false,
        responseHandled = false;
      console.log(panel, id, attempt, "awaiting voluntary action");
      if (i === startAt && attempt === 1) await take("01-consent");
      // Allow for the initial handoff while no stream is open. After the
      // first tap, every attempt uses the same two-minute interaction budget.
      const began = performance.now();
      let waitingForFirstTap = i === startAt && attempt === 1;
      let deadline = Date.now() + (waitingForFirstTap ? 300_000 : 120_000);
      while (Date.now() < deadline) {
        const state = await read();
        if (waitingForFirstTap && state.starts > start.starts) {
          waitingForFirstTap = false;
          deadline = Date.now() + 120_000;
        }
        if (
          state.error ||
          invalidRead ||
          writes !== prior.writes ||
          state.requested > state.starts ||
          state.active > 1 ||
          uploads - prior.uploads > 1
        )
          throw Error("UNEXPECTED_MOTION");
        if (state.stage === "listening" && state.active === 1) {
          observed = true;
          await take("02-listening");
        }
        if (state.stage === "transcribing" && state.active === 0)
          await take("03-stopped");
        if (state.stage === "review") {
          if (state.active !== 0 || !data()) throw Error("REVIEW_ORDER");
          firstRead ??= lookups - prior.lookups;
          await take("04-" + id + "-masked");
        }
        if (state.exit || state.stage === "denied") {
          ending = true;
          break;
        }
        if (state.stage === "closed") {
          // A portal can disappear for a render. Never reopen it, and never
          // debounce a real exit or a privacy signal.
          await page.waitForTimeout(160);
          const confirmed = await read();
          if (confirmed.stage !== "closed" && !confirmed.exit) continue;
          ending = true;
          break;
        }
        if (state.advances > start.advances) break;
        if (state.retries > start.retries) {
          retry = true;
          break;
        }
        if (state.stage === "offline") await take("07-interrupted");
        if (state.typed > start.typed && state.stage === "compose")
          await take("06-typed");
        if (state.asks > start.asks && !responseHandled) {
          if (state.stage === "result") {
            model = state.model;
            answer = state.journey;
            await take("05-answer");
            responseHandled = true;
          } else if (
            await page
              .locator(".ask-page")
              .getByText("I can’t check that right now")
              .count()
          ) {
            responseHandled = true;
          }
        }
        // Type and Cancel leave the volunteer in control. No interpretation
        // of an unclear transcript, network interruption or pause as an exit.
        if (
          state.kind ||
          state.cancels > start.cancels ||
          state.typed > start.typed ||
          state.stage === "discarded"
        ) {
          await page.evaluate(
            ({ advances, asks, retries, responseHandled }) => {
              const s = window.micProbe;
              const next =
                document.querySelector<HTMLButtonElement>("[data-advance]");
              if (
                !next ||
                s.advances !== advances ||
                s.retries !== retries ||
                s.exit
              )
                return;
              const stage =
                document.querySelector<HTMLElement>(".ask-mic")?.dataset.mic;
              next.disabled = !!(
                (s.asks > asks && !responseHandled) ||
                (stage &&
                  [
                    "permission",
                    "listening",
                    "transcribing",
                    "checking",
                  ].includes(stage)) ||
                s.tracks.some((t) => t.readyState === "live")
              );
            },
            {
              advances: start.advances,
              asks: start.asks,
              retries: start.retries,
              responseHandled,
            },
          );
        }
        await page.waitForTimeout(90);
      }
      if (Date.now() >= deadline) ending = true;
      const end = await read(),
        scored = data();
      if (
        invalidRead ||
        end.active ||
        end.requested > end.starts ||
        lookups - prior.lookups !== end.asks - start.asks ||
        end.asks - start.asks > 1 ||
        writes > prior.writes
      )
        throw Error("TRACK_OR_LOOKUP");
      if (ending) {
        const reason =
          end.exit ??
          (end.stage === "denied"
            ? "access-unavailable"
            : end.stage === "closed"
              ? "panel-closed"
              : "idle");
        await writeFile(
          join(dir, "exit.json"),
          JSON.stringify({
            reason,
            elapsedMs: Math.round(performance.now() - began),
          }) + "\n",
        );
      }
      rechecks.push({ id, attempt, refreshes });
      await writeFile(
        join(dir, "rechecks.json"),
        JSON.stringify(rechecks, null, 2) + "\n",
      );
      steps.push({
        id,
        attempt,
        advances: end.advances - start.advances,
        typed: end.typed - start.typed,
        interruptions: end.interruptions - start.interruptions,
      });
      await writeFile(
        join(dir, "navigation.json"),
        JSON.stringify(steps, null, 2) + "\n",
      );
      const measurement = {
        panel,
        id,
        attempt,
        source: panel === "synthetic" ? "browser-fixture" : "live-mic",
        missing: !scored,
        review: end.kind,
        preAskLookups:
          firstRead ??
          (end.asks === start.asks ? lookups - prior.lookups : null),
        writes: writes - prior.writes,
        ...scored,
      };
      numeric.push(measurement);
      const detail = {
        id,
        attempt,
        starts: end.starts - start.starts,
        requests: end.requested - start.requested,
        opened: end.opened - start.opened,
        observed,
        stops: end.stops - start.stops,
        activeAfter: end.active,
        uploads: uploads - prior.uploads,
        edits: end.edits - start.edits,
        deliberateAsk: end.asks - start.asks,
        lookups: lookups - prior.lookups,
        answer,
        model,
        retry,
        ending,
        cancel: end.cancels > start.cancels,
      };
      obs.push(detail);
      await writeFile(
        join(dir, "scores.json"),
        JSON.stringify(numeric, null, 2) + "\n",
      );
      await writeFile(
        join(dir, "events.json"),
        JSON.stringify(obs, null, 2) + "\n",
      );
      console.log(
        panel,
        id,
        attempt,
        measurement.missing ? "no score" : "scored",
        end.kind,
        detail.lookups,
        detail.activeAfter,
      );
      if (scored && end.kind) results.push(id + " review · " + end.kind);
      if (ending) break;
      if (retry)
        await page.evaluate(() => {
          window.micProbe.kind = null;
        });
    }
    const latest = obs.at(-1) as { ending?: boolean };
    if (latest.ending) break;
  }
  if (!isDeepStrictEqual(before, await a.get("me/profile")))
    throw Error("PROFILE_CHANGED");
  obs.push({
    lookups,
    writes,
    uploads,
    unchanged: true,
    planned: ids,
    ...(resumeAfter !== undefined && { resumeAfter }),
    masked: true,
  });
  return results;
}
