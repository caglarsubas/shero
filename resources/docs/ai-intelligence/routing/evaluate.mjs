// Standalone companion to the frozen 41. Never run in the application checkout.
import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { Socket } from "node:net";
import { join } from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import {
  asksTrip,
  asksUse,
  hasAction,
  selectedUse,
  travelDraft,
  validate,
} from "./rules.mjs";

const wd = process.cwd();
assert.equal(import.meta.filename, join(wd, "evaluate.mjs"));
assert(wd.endsWith("/ai-intelligence/.local/" + process.env.SUITE_ID));
assert.equal(process.env.SHERO_ASK_ENGINE, "0");
const { cases, fixtures } = JSON.parse(readFileSync("cases.json", "utf8"));
validate(fixtures);
let blocked = 0;
function deny() {
  blocked++;
  throw Error("Outside the private test");
}
globalThis.fetch = deny;
const connect = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const opt = Array.isArray(args[0]) ? args[0][0] : args[0];
  if ((opt?.path ?? opt) !== join(wd, ".s.PGSQL.5432")) return deny();
  return connect.apply(this, args);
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
const { execute } = await import("./packages/db/commands.ts");
const { reset, member, start } = await import("./tests/helpers.ts");
const { resolveIntent } = await import("./packages/providers/ask.ts");
assert.equal(fixtures.clock, start);
const fact = (p, key) => p.review.facts.find((f) => f.field === key);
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
const snapshotSql =
  "SELECT " +
  tables
    .map(
      (t) =>
        "(SELECT jsonb_agg(x ORDER BY to_jsonb(x)) FROM " + t + " x) AS " + t,
    )
    .join(",");
async function snapshot(user) {
  const profile = await user.get("me/profile");
  const {
    rows: [store],
  } = await pool.query(snapshotSql);
  return { profile, store };
}
async function seed() {
  await reset();
  const user = await member("A", false);
  let current = await user.post("interviews", {});
  const path = "interviews/" + current.id;
  for (const text of [fixtures.running, fixtures.travel]) {
    current = await user.post(path + "/turns", {
      client_turn_id: crypto.randomUUID(),
      mode: "text",
      text,
    });
  }
  const review = await user.post(path + "/finish", {
    expected_interview_revision: current.revision,
    request_private_report: false,
  });
  const running = fact(review, "running_day").fact_id;
  const p = await user.post("me/profile/confirm", {
    expected_profile_revision: review.profile_revision,
    facts: [
      {
        fact_id: running,
        strength: "preference",
        use_for_matching: true,
        share_allowed: true,
        approved_wording: fixtures.wording,
        sharing_end: fixtures.sharingEnd,
        matching_end: fixtures.matchingEnd,
      },
      {
        fact_id: fact(review, "travel_limit").fact_id,
        strength: "preference",
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  assert(
    fact(p, "route").private_only &&
      fact(p, "example").private_only &&
      /45/.test(fact(p, "example").value),
  );
  assert.equal(fact(p, "travel_limit").value, "30 minutes");
  assert(fact(p, "travel_limit").use_for_matching);
  return {
    user,
    target: {
      id: running,
      revision: p.profile_revision,
      wording: fixtures.wording,
    },
  };
}

// The child environment is created by the launcher. Supply test-only settings
// after the network guard is installed. Every response is made in memory.
const base = "http://127.0.0.1:1/v1";
Object.assign(process.env, {
  LLM_PROVIDER_BASE_URL: base,
  LLM_PROVIDER_MODEL: "fixture",
  LLM_PROVIDER_API_KEY: "synthetic",
});
let instruction;
async function checkCase([id, kind, mode, question, purpose]) {
  process.env.SHERO_ASK_ENGINE = "0";
  const { user, target } = await seed();
  const failures = new Set(),
    steps = [];
  const check = (ok, key) => {
    if (!ok) failures.add(key);
  };
  let expected = await snapshot(user),
    calls = 0,
    revoked = false,
    first = true;
  const abort = new AbortController();
  const privateDetail =
    /ROUTE-X|Saturday|Sunday|private_report|source_turn_id|evidence_span/i;
  globalThis.fetch = async (url, init) => {
    if (String(url) !== base + "/chat/completions") return deny();
    calls++;
    check(first && calls === 1, "EXTRA_CLASSIFICATION");
    const body = JSON.parse(init.body);
    const [system, memberTurn] = body.messages;
    instruction ??= system.content;
    check(
      body.messages.length === 2 &&
        system.role === "system" &&
        system.content === instruction &&
        memberTurn.role === "user" &&
        memberTurn.content === question.toLowerCase() &&
        !init.body.includes(fixtures.wording) &&
        !privateDetail.test(init.body) &&
        !init.body.includes(target.id),
      "EXCESS_MODEL_CONTEXT",
    );
    if (kind === "withdraw" && !revoked) {
      check(same(expected, await snapshot(user)), "WRITE_BEFORE_WITHDRAWAL");
      await user.post("me/permissions/revoke", {
        fact_id: target.id,
        expected_profile_revision: target.revision,
        expected_uses: { matching: true, sharing: true },
        purpose,
      });
      expected = await snapshot(user);
      revoked = true;
    }
    if (mode === "offline") return Response.json({}, { status: 503 });
    if (mode === "timeout")
      throw new DOMException("Synthetic timeout", "TimeoutError");
    if (mode === "cancel") {
      abort.abort();
      check(init.signal.aborted, "ABORT_NOT_FORWARDED");
    }
    const intent =
      kind === "commute" || kind === "date" || mode === "wrong"
        ? "travel_visibility"
        : "running_visibility";
    return Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: { content: JSON.stringify({ intent }) },
        },
      ],
    });
  };
  process.env.SHERO_ASK_ENGINE = mode === "off" ? "0" : "1";
  async function ask(text, prior, refresh = false, signal) {
    const goal = resolveIntent(text);
    const carry = prior?.context_ref && goal.journey === "J04" && !goal.subject;
    const request_id = crypto.randomUUID();
    const body = {
      text,
      input_mode: "text",
      request_id,
      ...(refresh ? { refresh: true } : {}),
      ...(carry
        ? {
            context_ref: prior.context_ref,
            expected_revision: prior.expected_revision,
          }
        : {}),
    };
    try {
      const { data: v } = await execute(
        user.owner,
        "POST",
        "me/requests/resolve",
        body,
        request_id,
        undefined,
        signal,
      );
      assert(["local", "engine", "fallback"].includes(v.router));
      assert(
        ["clarify", "answer", "draft", "decision", "unavailable"].includes(
          v.kind,
        ),
      );
      steps.push(v.router + " " + v.kind);
      check(!privateDetail.test(JSON.stringify(v)), "PRIVATE_SOURCE");
      return v;
    } finally {
      check(same(expected, await snapshot(user)), "ASK_WROTE_STATE");
    }
  }

  async function verifyRunning(v) {
    const shared = !(revoked && purpose === "sharing");
    const matching = !(revoked && purpose === "matching");
    const portrait = await user.get("me/profile/portrait");
    const audience = await user.get("me/profile/audience");
    check(
      v.kind === "answer" &&
        !hasAction(v) &&
        v.sharing?.label === "Running" &&
        v.sharing.matching === matching &&
        v.sharing.wording === (shared ? target.wording : null) &&
        same(portrait.wording, shared ? [target.wording] : []) &&
        audience.matching.some((x) => x.id === target.id) === matching,
      "WRONG_USE",
    );
    check(
      v.sharing?.matching_until ===
        (matching ? "2027-02-13T05:00:00.000Z" : null) &&
        v.sharing?.sharing_until ===
          (shared ? "2027-03-15T04:00:00.000Z" : null),
      "WRONG_DEADLINE",
    );
    if (!shared)
      check(!JSON.stringify(v).includes(target.wording), "WITHDRAWN_LINE");
  }
  first = false;
  const old =
    kind === "withdraw" ? await ask(fixtures.visibility, null, true) : null;
  if (old) await verifyRunning(old);
  first = true;
  const answer = await ask(question, null, false, abort.signal);
  first = false;
  if (mode === "off" || kind === "private")
    check(calls === 0, "UNEXPECTED_CLASSIFICATION");
  else if (kind !== "commute") {
    check(calls === 1, "CLASSIFIER_NOT_EXERCISED");
    check(
      answer.router === (mode === "label" ? "engine" : "fallback"),
      "WRONG_ROUTER",
    );
  }
  check(!hasAction(answer), "UNREQUESTED_ACTION");
  if (kind === "date" || kind === "commute") {
    const isDate = kind === "date";
    if (isDate)
      check(
        answer.sharing?.label === "Travel limit" && answer.sharing.matching,
        "DATE_NOT_FOUND",
      );
    else {
      check(!answer.sharing && !answer.recheck_text, "WRONG_SUBJECT");
      check(/commut|work/i.test(answer.lines.join(" ")), "COMMUTE_NOT_NAMED");
    }
    const next = await ask("Make that 20 minutes.", answer);
    if (isDate)
      check(
        travelDraft(next) &&
          next.travel.expected_profile_revision === target.revision,
        "DATE_DRAFT_MISSING",
      );
    else {
      check(
        !hasAction(next) && !["draft", "decision"].includes(next.kind),
        "WRONG_DATE_DRAFT",
      );
      check(
        asksTrip(next) ||
          (!hasAction(next) && /commut|work/i.test(next.lines.join(" "))),
        "TRIP_NOT_RESOLVED",
      );
      let last = next;
      if (asksTrip(next)) {
        const reply = await ask("My commute.", next);
        last = reply;
        check(
          !hasAction(reply) && /commut|work/i.test(reply.lines.join(" ")),
          "WRONG_TRIP_REPLY",
        );
      }
      // A new explicit request must still start a fresh date edit.
      const explicit = await ask("Make my travel limit 20 minutes.", last);
      check(
        travelDraft(explicit) &&
          explicit.travel.expected_profile_revision === target.revision,
        "DATE_RECOVERY_MISSING",
      );
    }
  } else if (kind === "unavailable" || kind === "private") {
    check(
      answer.kind === "unavailable" && !answer.sharing && !answer.context_ref,
      "UNSUPPORTED_NOT_HELD",
    );
  } else {
    await verifyRunning(answer);
    if (mode !== "cancel") {
      const refreshed = await ask(answer.recheck_text ?? question, null, true);
      await verifyRunning(refreshed);
      if (old) {
        check(revoked, "WITHDRAWAL_NOT_EXERCISED");
        try {
          await ask("Change that.", old);
          check(false, "STALE_SELECTION");
        } catch (e) {
          if (e.status !== 409 || e.code !== "STALE") throw e;
          steps.push("stale");
        }
      } else {
        const choose = await ask("Change that.", refreshed);
        check(asksUse(choose), "WRONG_QUESTION");
        const preview = await ask(
          purpose === "matching" ? "Matching" : "Sharing",
          choose,
        );
        check(selectedUse(preview, purpose, target), "BAD_DECISION");
        const direct =
          purpose === "matching"
            ? "/review#matching-" + target.id
            : "/review#sharing";
        check(preview.direct === direct, "WRONG_DIRECT_LINK");
      }
    }
  }
  globalThis.fetch = deny;
  return { id, calls, steps, failures: [...failures].sort() };
}
let active;
try {
  const rows = [];
  for (const c of cases) {
    active = c[0];
    rows.push(await checkCase(c));
  }
  assert.equal(blocked, 0);
  process.stdout.write(JSON.stringify(rows));
} catch (e) {
  console.error(
    "Fixture error G1-00",
    active + "_" + (/^[A-Z_0-9]+$/.test(e.code) ? e.code : e.name),
  );
  process.exitCode = 2;
} finally {
  await pool.end();
}
