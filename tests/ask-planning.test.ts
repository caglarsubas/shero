import { expect, test } from "vitest";
import type { AskResult } from "../packages/contracts/ask";
import { execute } from "../packages/db/commands";
import { connect } from "./connect";
import { reset } from "./helpers";

test("J08 · a named DC area and an exact day prefill only current permitted choices", async () => {
  await reset();
  const { a, d, id } = await connect();
  const route = `connections/${id}/plans` as const;
  const before = await a.get(route);
  const peer = await d.get(route);
  async function ask(text: string) {
    const request_id = crypto.randomUUID();
    const result = await execute(
      a.owner,
      "POST",
      "me/requests/resolve",
      { request_id, text, input_mode: "text" },
      request_id,
    );
    expect(result.status).toBe(200);
    const view = result.data as AskResult;
    expect(view.decision).toBeUndefined();
    return view;
  }
  const intent = "Could we meet Thursday, February 11 at 6 pm in Central DC?";
  const valid = await ask(intent);
  expect(valid.planning?.windows.map((w) => w.label)).toEqual([
    "Thu, Feb 11 · 6–8 pm DC",
  ]);
  expect(valid.planning?.selected_zone).toBe("central");
  expect(valid.lines.join(" ")).not.toContain("Choose");
  const area = await ask("Could we do Thursday after six in West DC?");
  expect(area.planning?.windows).toHaveLength(2);
  expect(area.planning?.selected_zone).toBe("west");
  const day = await ask("Could we meet on Feb 11, 2027?");
  expect(day.planning?.windows).toEqual(valid.planning?.windows);
  expect(day.planning?.selected_zone).toBeUndefined();
  const compact = await ask("Thu, Feb 11 · 6–8 pm DC, Central DC");
  expect(compact.planning).toEqual(valid.planning);
  const weekend = await ask("Plan a date on 2027-02-13 at 2 pm in East DC");
  expect(weekend.planning?.windows.map((w) => w.label)).toEqual([
    "Sat, Feb 13 · 2–4 pm DC",
  ]);
  expect(weekend.planning?.selected_zone).toBe("east");
  for (const text of [
    "Could we do Friday, February 11 at 6 pm in Central DC?",
    "Plan a date on February 11, 2028",
    "Could we meet February 11 at 2 pm?",
    "Plan a date on February 11 or February 18",
    "Plan a date on February 11 in Central DC or West DC",
    "Could we meet Thursday after six in Central DC, East DC?",
    "Could we do Thursday at 6:30 pm in Central DC?",
    "Could we meet February 11 at 6 pm PST?",
    "Plan a date on 02/11 in Central DC",
    "Plan a date for two in Central DC",
    "Plan a date for two on Thursday in Central DC",
    "Could we meet February 11, not in Central DC?",
  ])
    expect((await ask(text)).planning, text).toBeUndefined();
  expect(await a.get(route)).toEqual(before);
  expect(await d.get(route)).toEqual(peer);
  await d.post(`connections/${id}/close`, {});
  expect((await ask(intent)).planning).toBeUndefined();
});
