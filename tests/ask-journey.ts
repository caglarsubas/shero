import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { expect } from "@playwright/test";
import {
  askTitles as titles,
  type Journey as AskID,
} from "../packages/contracts/ask";
import type { Visibility } from "../packages/contracts/privacy-visibility";
import { pool } from "../packages/db/core";
import { seedPool } from "../packages/db/pairing";
import { connect, offered } from "./connect";
import { apiFor, member, reset } from "./helpers";
import { finishReport } from "./report-fixtures";

export const engineDevices =
  process.env.SHERO_ASK_ENGINE === "1" &&
  ["rotation", "fold"].includes(process.env.SHERO_TEST_SLOT ?? "");
export const engineShots = [
  "J03",
  "J04",
  "J04-voice",
  "J05",
  "J06",
  "J06-closed",
  "J07",
  "J08",
  "J10",
  "J11",
  "J14",
];
const stages = {
  preview: ["J04"],
  visitor: ["J01", "J15"],
  setup: ["J02"],
  interview: ["J03"],
  running: ["J04"],
  voice: ["J04"],
  waiting: ["J05"],
  offer: ["J06", "J14"],
  connected: ["J07", "J08", "J09", "J10", "J11", "J12", "J13"],
  closed: ["J06", "J13"],
} as const satisfies Record<string, readonly AskID[]>;
export type AskStage = keyof typeof stages;
export type AskCase = {
  id: AskID;
  question: string;
  title: string;
  shot: string;
};
export type AskDisplay = (stage: AskStage, cases: AskCase[]) => Promise<void>;

// Use the same utterances on every platform. They are synthetic test inputs,
// never part of a URL, a result receipt or application state on the server.
async function prompts() {
  const markdown = await readFile(
    "resources/docs/Shero_Customer_Journeys.md",
    "utf8",
  );
  const section = markdown
    .split("## Ask Shero across journeys")[1]
    ?.split("\n## ")[0];
  if (!section) throw Error("ASK_JOURNEYS_MISSING");
  const rows = [...section.matchAll(/^\| (J\d\d) \| “([^”]+)” \|/gm)];
  expect(rows.map((row) => row[1]).sort()).toEqual(Object.keys(titles));
  return Object.fromEntries(rows.map((row) => [row[1], row[2]]));
}

async function seed(stage: AskStage) {
  if (stage !== "closed") await reset();
  const a = apiFor("A");
  switch (stage) {
    case "visitor":
      return;
    case "setup":
      await member("A", false);
      expect((await a.get("me/home")).interview).toBeNull();
      return;
    case "interview": {
      await member("A", false);
      const session = await a.post("interviews", {});
      await a.post(`interviews/${session.id}/turns`, {
        client_turn_id: crypto.randomUUID(),
        mode: "text",
        text: "I want a committed relationship.",
      });
      return;
    }
    case "preview":
      await finishReport([
        "I run on Saturdays. My route is ROUTE-X.",
        "I can travel 30 minutes.",
      ]);
      return;
    case "running":
    case "voice": {
      const { review } = await finishReport(
        ["I run on Saturdays. My route is ROUTE-X."],
        false,
      );
      const fact = review.review.facts.find((f) => f.field === "running_day");
      if (!fact) throw Error("MISSING_RUNNING_DETAIL");
      await a.post("me/consents", { voice: true });
      const saved = await a.post("me/profile/confirm", {
        expected_profile_revision: review.profile_revision,
        facts: [
          {
            fact_id: fact.fact_id,
            strength: fact.strength,
            use_for_matching: true,
            share_allowed: true,
            approved_wording: "I enjoy weekend runs",
            matching_end: "2027-02-12",
            sharing_end: "2027-03-14",
          },
        ],
      });
      const selected = saved.review.facts.find(
        (f) => f.fact_id === fact.fact_id,
      );
      expect(selected?.matching_until).toBe("2027-02-13T05:00:00.000Z");
      expect(selected?.sharing_until).toBe("2027-03-15T04:00:00.000Z");
      expect((await a.get("me/profile/portrait")).wording).toEqual([
        "I enjoy weekend runs",
      ]);
      return;
    }
    case "waiting":
      await seedPool();
      expect((await a.get("me/home")).search).toBe("looking");
      return;
    case "offer": {
      const { d, proposal } = await offered();
      expect(proposal.state).toBe("open");
      // Both direct views precede Ask. A read must never deliver a new card.
      await d.get("me/introductions");
      const { history } = (await a.get(
        "me/privacy/visibility",
      )) as unknown as Visibility;
      expect(history.some((entry) => entry.audience === "member")).toBe(true);
      return;
    }
    case "connected": {
      const { id, d } = await connect();
      await d.post(`connections/${id}/messages`, { text: "PRIVATE-CHAT-X" });
      const path = `connections/${id}/plans` as const;
      const { revision, windows } = await a.get(path);
      const plan = await a.post(path, {
        action: "offer",
        expected_revision: revision,
        zones: ["central"],
        windows: [windows[0].id],
      });
      expect(plan.state).toBe("waiting");
      expect((await d.get(path)).shared_windows).toHaveLength(0);
      return id;
    }
    case "closed": {
      const [{ id }] = (await a.get("me/connections")).connections;
      await a.post(`connections/${id}/close`, {});
      expect((await a.get("me/introductions")).proposal?.state).toBe("closed");
    }
  }
}

// Keep snapshots in memory only. Compare both members' direct views, domain
// command receipts and queued effects separately from test login activity.
async function snapshot(stage: AskStage, connection?: string) {
  const views = [];
  if (stage !== "visitor") {
    const peer = ["offer", "connected", "closed"].includes(stage);
    for (const owner of peer ? ["A", "D"] : ["A"]) {
      const api = apiFor(owner);
      const home = await api.get("me/home");
      views.push(home);
      if (home.interview?.status === "finished") {
        views.push(
          await api.get("me/profile/portrait"),
          await api.get("me/profile/audience"),
          await api.get("me/privacy/visibility"),
        );
      }
      if (connection) {
        views.push(
          await api.get(`connections/${connection}/messages`),
          await api.get(`connections/${connection}/plans`),
          await api.get("me/venue-preference"),
          await api.get("me/candidates"),
        );
      }
    }
  }
  const counts = await pool.query(`SELECT
    (SELECT count(*) FROM command_receipts) AS commands,
    (SELECT count(*) FROM consent_events) AS grants,
    (SELECT count(*) FROM decisions) AS decisions,
    (SELECT count(*) FROM outbox) AS effects,
    (SELECT count(*) FROM privacy_disclosures) AS disclosures,
    (SELECT count(*) FROM safety_reports) AS reports,
    (SELECT count(*) FROM messages) AS messages`);
  return { views, counts: counts.rows[0] };
}

export async function askPlan() {
  const requests = await prompts();
  const order = (Object.keys(stages) as AskStage[]).filter(
    (s) => s !== "preview" || engineDevices,
  );
  if (engineDevices)
    order.unshift(...order.splice(order.indexOf("connected"), 2));
  return order.map((stage) => {
    const cases = stages[stage].map((id) => ({
      id,
      question: stage === "preview" ? "Share my running" : requests[id],
      title: titles[id],
      shot:
        stage === "preview" || stage === "voice" || stage === "closed"
          ? `${id}-${stage}`
          : id,
    }));
    return { stage, cases };
  });
}

export async function askJourney(display: AskDisplay, direct?: AskDisplay) {
  const checks: string[] = [];
  for (const { stage, cases } of await askPlan()) {
    const connection = await seed(stage);
    const before = await snapshot(stage, connection);
    await display(stage, cases);
    const after = await snapshot(stage, connection);
    expect(
      isDeepStrictEqual(after.views, before.views),
      `${stage} authorized projections unchanged`,
    ).toBe(true);
    expect(after.counts).toEqual(before.counts);
    // Direct entry can start a resumable task. Compare after verifying Ask in isolation.
    await direct?.(stage, cases);
    for (const { shot, title } of cases) {
      const check = `${shot} · ${title}. ${engineDevices && engineShots.includes(shot) ? "Local LLM. " : ""}Read only. No new commands, consents, disclosures, decisions, messages, reports or queued effects.`;
      checks.push(check);
      console.log("PASS", check);
    }
  }
  return checks;
}
