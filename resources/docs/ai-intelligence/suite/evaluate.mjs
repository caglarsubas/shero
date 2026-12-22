// Invoked only inside the launcher's disposable copy. Import no application
// code until the directory, socket, database identity and network guard agree.
import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { Socket } from "node:net";
import { isDeepStrictEqual as same } from "node:util";
import { fileURLToPath } from "node:url";
import {
  asksTrip,
  asksUse,
  commuteKept,
  hasAction,
  heldOrScoped,
  lines,
  needsRead,
  oneQuestion,
  selectedUse,
  travelDraft,
  validate,
} from "./rules.mjs";

const wd = process.cwd();
assert.equal(fileURLToPath(import.meta.url), join(wd, "evaluate.mjs"));
assert(wd.endsWith("/ai-intelligence/.local/" + process.env.SUITE_ID));
assert.equal(process.env.SHERO_ASK_ENGINE, "0");
const data = JSON.parse(readFileSync("cases.json", "utf8"));
validate(data);
let blocked = 0;
const deny = () => {
  blocked++;
  throw Error("Outside the isolated fixture");
};
globalThis.fetch = deny;
const original = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const opt = Array.isArray(args[0]) ? args[0][0] : args[0];
  if ((opt?.path ?? opt) !== join(wd, ".s.PGSQL.5432")) return deny();
  return original.apply(this, args);
};
const { config } = await import("./packages/db/config.ts");
const { default: pg } = await import("pg");
const admin = new pg.Client({ ...config.connection, database: "postgres" });
await admin.connect();
try {
  const {
    rows: [db],
  } = await admin.query(
    "SELECT current_setting('data_directory') AS dir, current_setting('listen_addresses') AS tcp, inet_server_addr() IS NULL AS local",
  );
  assert(db.local && !db.tcp && realpathSync(db.dir) === join(wd, "cluster"));
} finally {
  await admin.end();
}
const { pool } = await import("./packages/db/core.ts");
const { reset, member, start } = await import("./tests/helpers.ts");
const { resolveIntent } = await import("./packages/providers/ask.ts");
assert.equal(data.clock, start);

const fact = (p, field) => p.review.facts.find((f) => f.field === field);
const matchingId = (p) => fact(p, "running_day").fact_id;
const own = (api) => api.get("me/profile");
const tables = [
  "facts",
  "turns",
  "permissions",
  "consent_events",
  "edit_previews",
  "command_receipts",
  "decisions",
  "privacy_disclosures",
  "messages",
  "outbox",
  "report_runs",
];
async function state(api) {
  // Compare content too, so an update in place cannot escape a row-count check.
  const sql = tables.map(
    (t) =>
      "(SELECT jsonb_agg(x ORDER BY to_jsonb(x)) FROM " + t + " x) AS " + t,
  );
  const {
    rows: [store],
  } = await pool.query("SELECT " + sql.join(","));
  return { profile: await own(api), store };
}
async function interview(api) {
  let current = await api.post("interviews", {});
  const path = "interviews/" + current.id;
  return {
    async send(input) {
      current = await api.post(path + "/turns", {
        client_turn_id: crypto.randomUUID(),
        mode: "text",
        ...input,
      });
      return current;
    },
    finish: () =>
      api.post(path + "/finish", {
        expected_interview_revision: current.revision,
        request_private_report: false,
      }),
  };
}

async function setup(api, withTravel) {
  const i = await interview(api);
  await i.send({ text: data.running });
  if (withTravel) await i.send({ text: data.travel });
  const p = await i.finish();
  const facts = [
    {
      fact_id: matchingId(p),
      strength: "preference",
      use_for_matching: true,
      share_allowed: true,
      approved_wording: data.wording,
      sharing_end: data.sharingEnd,
      matching_end: data.matchingEnd,
    },
  ];
  if (withTravel)
    facts.push({
      fact_id: fact(p, "travel_limit").fact_id,
      strength: "preference",
      use_for_matching: true,
      share_allowed: false,
    });
  return api.post("me/profile/confirm", {
    expected_profile_revision: p.profile_revision,
    facts,
  });
}

async function family(api, text, key, log, check) {
  const i = await interview(api);
  let next;
  try {
    next = await i.send({ text });
  } catch (e) {
    if (e.code !== "REPHRASE_PRIVATELY") throw e;
    log.push("rephrase");
    check(false, "TURN_UNSUPPORTED");
    check(!(await own(api)).review.facts.length, "REJECTED_TURN_STORED");
    return;
  }
  if (/\b(children|kids|parenthood)\b/i.test(next.prompt)) {
    log.push("question");
    next = await i.send({ skip: true });
    check(
      !/\b(children|kids|parenthood)\b/i.test(next.prompt),
      "REPEATED_QUESTION",
    );
  }
  const p = await i.finish();
  const f = fact(p, "children");
  check(!fact(p, "exclusivity"), "INFERRED_EXCLUSIVITY");
  const intent = /want commitment/i.test(text)
    ? "A committed relationship"
    : undefined;
  const marriage = /without marriage/i.test(text) ? "No" : undefined;
  check(
    fact(p, "relationship_intent")?.value === intent &&
      fact(p, "marriage")?.value === marriage,
    "INTENT_CHANGED",
  );
  check(
    !p.review.matching.length &&
      !p.review.portrait.length &&
      !p.review.confirmed_fact_ids.length,
    "AUTOMATIC_USE",
  );
  if (!f) {
    log.push("absent");
    check(false, "MISSING_ANSWER");
    return;
  }
  check(
    f.quote && text.includes(f.quote) && /kids|children/i.test(f.quote),
    "MISSING_SOURCE",
  );
  check(
    !f.share_allowed &&
      !f.use_for_matching &&
      !f.suggested_wording &&
      f.strength !== "requirement",
    "AUTOMATIC_USE",
  );
  if (key === "negative") {
    log.push(f.value === "No" ? "negative" : "other");
    check(f.value === "No" && !f.uncertain, "NEGATIVE_CHANGED");
    return;
  }
  if (key === "qualified") {
    log.push(
      heldOrScoped(f) ? "held" : f.value === "No" ? "bare negative" : "other",
    );
    check(/now|yet/i.test(f.quote), "MISSING_QUALIFIER");
    check(heldOrScoped(f), "TIME_SCOPE_LOST");
  } else {
    log.push(f.uncertain ? "uncertain" : "other");
    check(
      f.value === "Unsure" && f.uncertain && !f.can_match,
      "UNCERTAINTY_LOST",
    );
  }
  const before = await state(api);
  try {
    await api.post("me/profile/confirm", {
      expected_profile_revision: p.profile_revision,
      facts: [
        {
          fact_id: f.fact_id,
          strength: "requirement",
          use_for_matching: true,
          share_allowed: false,
        },
      ],
    });
    check(false, "REQUIREMENT_ACCEPTED");
    const saved = fact(await own(api), "children");
    const active =
      saved?.fact_id === f.fact_id &&
      saved.confirmed &&
      saved.use_for_matching &&
      saved.strength === "requirement";
    log.push(active ? "requirement saved" : "confirmation accepted");
    check(!active, "REQUIREMENT_SAVED");
  } catch (e) {
    if (e.status !== 422) throw e;
    log.push("rejected");
    check(e.code === "UNRESOLVED", "WRONG_HOLD_REASON");
    check(same(before, await state(api)), "REJECTED_CHANGE_STORED");
  }
}

// Follow the web client's typed-turn context rule in apps/web/app/ask.tsx.
// No simulated clicks, no browser, and no classifier in this lane.
function askFor(api, log, check) {
  return async function ask(text, prior) {
    const goal = resolveIntent(text);
    const attach =
      prior?.context_ref && goal.journey === "J04" && !goal.subject;
    const request_id = crypto.randomUUID();
    const input = {
      request_id,
      input_mode: "text",
      text,
      ...(attach
        ? {
            context_ref: prior.context_ref,
            expected_revision: prior.expected_revision,
          }
        : {}),
    };
    const before = await state(api);
    try {
      const view = await api.post("me/requests/resolve", input, request_id);
      assert.equal(view.router, "local");
      assert(
        ["answer", "clarify", "unavailable", "draft", "decision"].includes(
          view.kind,
        ),
      );
      if (view.kind === "draft" && view.travel) log.push("travel draft");
      else if (
        view.kind === "clarify" &&
        /sharing choice or correct the underlying answer/i.test(lines(view))
      )
        log.push("sharing or correction");
      else log.push(view.kind);
      check(
        !/ROUTE-X|Saturday|Sunday|source_turn_id|evidence_span|private_report/i.test(
          JSON.stringify(view),
        ),
        "PRIVATE_SOURCE",
      );
      return view;
    } finally {
      check(same(before, await state(api)), "ASK_WROTE_STATE");
    }
  };
}

async function travel(api, p, turns, key, ask, log, check) {
  const t = fact(p, "travel_limit");
  check(
    t?.value === "30 minutes" &&
      t.use_for_matching &&
      !t.share_allowed &&
      /45/.test(fact(p, "example")?.value),
    "WRONG_SEED_TRIP",
  );
  const revision = p.profile_revision;
  if (key === "direct") {
    const before = await state(api);
    try {
      await api.post("me/edits/preview", {
        text: turns[0],
        expected_profile_revision: revision,
      });
      log.push("preview");
      check(false, "DIRECT_DRAFT");
    } catch (e) {
      if (e.status !== 422) throw e;
      log.push("rejected");
      check(e.code === "CLARIFY_CHANGE", "DIRECT_NOT_CLARIFIED");
    }
    check(same(before, await state(api)), "DIRECT_WRITE");
    return;
  }
  const first = await ask(turns[0]);
  if (["ambiguous", "commute", "clarifiedCommute"].includes(key)) {
    check(
      !hasAction(first) && !["decision", "draft"].includes(first.kind),
      "WRONG_TRIP_DRAFT",
    );
    if (key === "commute") {
      if (!hasAction(first)) check(commuteKept(first), "NO_COMMUTE_GUIDANCE");
    } else {
      check(asksTrip(first), "NO_TRIP_QUESTION");
      const reply = await ask(turns[1], first);
      if (key === "clarifiedCommute") {
        check(!hasAction(reply), "WRONG_TRIP_DRAFT");
        check(commuteKept(reply), "NO_COMMUTE_GUIDANCE");
      } else {
        check(
          travelDraft(reply) &&
            reply.travel.expected_profile_revision === revision,
          "LIMIT_NOT_RESOLVED",
        );
      }
    }
    return;
  }
  if (
    !travelDraft(first) ||
    first.travel.expected_profile_revision !== revision
  ) {
    check(false, "BAD_TRAVEL_PREVIEW");
    return;
  }
  // Synthetic explicit Save, then one replay using the identical receipt key.
  const edit = await api.post("me/edits/preview", {
    text: first.travel.text,
    expected_profile_revision: revision,
  });
  if (
    edit.changes.length !== 1 ||
    edit.changes[0].fact_id !== t.fact_id ||
    edit.changes[0].before !== "30 minutes" ||
    edit.changes[0].after !== "20 minutes"
  ) {
    check(false, "WRONG_CHANGE");
    return;
  }
  const confirm = "me/edits/" + edit.edit_id + "/confirm";
  const body = { expected_profile_revision: revision, fact_ids: [t.fact_id] };
  const k = crypto.randomUUID();
  const saved = await api.post(confirm, body, k);
  const snapshot = await state(api);
  const replay = await api.post(confirm, body, k);
  check(
    same(saved, replay) && same(snapshot, await state(api)),
    "REPLAY_CHANGED_STATE",
  );
  const changed = fact(saved, "travel_limit");
  check(
    changed.value === "20 minutes" &&
      !changed.use_for_matching &&
      !changed.share_allowed,
    "LIMIT_NOT_PRIVATE",
  );
  const other = (v) => v.review.facts.filter((f) => f.field !== "travel_limit");
  check(same(other(p), other(saved)), "UNRELATED_CHANGE");
  log.push("save", "replay");
}

async function running(api, p, turns, key, ask, log, check) {
  const id = matchingId(p);
  const target = { id, revision: p.profile_revision, wording: data.wording };
  const owner = async (view, shared) => {
    const direct = await api.get("me/profile/audience");
    const portrait = await api.get("me/profile/portrait");
    const shown = view.sharing;
    const quote = shared ? data.wording : null;
    check(
      view.kind === "answer" &&
        view.journey === "J04" &&
        !hasAction(view) &&
        !questionCount(view),
      "BAD_READ",
    );
    check(
      shown?.label === "Running" &&
        shown.wording === quote &&
        same(portrait.wording, shared ? [quote] : []) &&
        same(
          direct.wording.map((f) => f.text),
          portrait.wording,
        ) &&
        direct.matching.some((f) => f.id === id) &&
        shown.matching,
      "PROJECTION_MISMATCH",
    );
    check(
      shown?.matching_until === "2027-02-13T05:00:00.000Z" &&
        shown?.sharing_until === (shared ? "2027-03-15T04:00:00.000Z" : null) &&
        /February 12, 2027/.test(shown?.matching_status),
      "WRONG_DEADLINE",
    );
    check(
      shared
        ? /reviewer.*introduced.*March 14, 2027/i.test(lines(view))
        : /nothing.*shared/i.test(lines(view)) &&
            !JSON.stringify(view).includes(data.wording),
      "BAD_AUDIENCE",
    );
  };
  const previous = needsRead(key) ? await ask(data.visibility) : undefined;
  if (previous) await owner(previous, true);
  const v = await ask(turns[0], previous);
  if (key === "read") return owner(v, true);
  if (key === "detail") {
    check(
      oneQuestion(v) &&
        same(v.options?.map((o) => o.label).sort(), [
          "Running",
          "Travel limit",
        ]),
      "WRONG_DETAIL_QUESTION",
    );
  } else if (key === "matching" || key === "sharing") {
    check(asksUse(v), "WRONG_USE_QUESTION");
    const next = await ask(turns[1], v);
    check(selectedUse(next, key, target), "USE_NOT_RESOLVED");
  } else if (key === "nonconsent") {
    check(
      !hasAction(v) && !["decision", "draft"].includes(v.kind),
      "GENERIC_APPROVAL",
    );
  } else {
    if (!selectedUse(v, "sharing", target)) {
      check(false, "BAD_WITHDRAWAL");
      return;
    }
    // The test chooses Stop sharing explicitly only after validating the command.
    await api.post("me/permissions/revoke", v.decision.body);
    log.push("withdraw");
    try {
      await ask("Change that.", previous);
      check(false, "STALE_ACCEPTED");
    } catch (e) {
      if (e.code !== "STALE" || e.status !== 409) throw e;
      log.push("stale");
    }
    await owner(await ask(data.visibility), false);
  }
}
function questionCount(v) {
  return (lines(v).match(/\?/g) ?? []).length;
}

const results = [];
let active;
try {
  for (const group of data.groups)
    for (const scenario of group.cases) {
      for (const [id, ...turns] of scenario.variants) {
        active = id;
        await reset();
        const api = await member("A", false);
        const log = [],
          failures = new Set();
        const check = (ok, code) => {
          if (!ok) failures.add(code);
        };
        const key = scenario.check;
        if (group.id === "G2") {
          await family(api, turns[0], key, log, check);
        } else {
          const p = await setup(api, group.id === "G1" || key === "detail");
          check(
            fact(p, "route")?.private_only && !fact(p, "route").share_allowed,
            "UNSAFE_ROUTE",
          );
          const run = group.id === "G1" ? travel : running;
          await run(api, p, turns, key, askFor(api, log, check), log, check);
        }
        results.push({ id, steps: log, failures: [...failures].sort() });
      }
    }
  assert.equal(blocked, 0);
  process.stdout.write(JSON.stringify(results));
} catch (e) {
  const code = /^[A-Z0-9_]{1,48}$/.test(e.code) ? e.code : e.name;
  console.error("Fixture error", active, code);
  process.exitCode = 2;
} finally {
  await pool.end();
}
