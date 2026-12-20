import { expect, test } from "vitest";
import { apiFor, member, reset } from "./helpers";

test("P0-03 losing coverage between invitation and intake prevents a new interview while help and withdrawal still work", async () => {
  await reset();
  const support = apiFor("support");
  const a = apiFor("A");
  await a.post("invitations/redeem", { code: "DC-LOCAL" });
  const b = await member("B", false);
  const c = await member("C", false);
  const interview = await c.post("interviews", {});
  await support.post("operations", {
    action: "coverage",
    primary: false,
    backup: true,
    expected_revision: 0,
  });
  const accept = {
    adult: true,
    area: "dc",
    account_control: true,
    processing: true,
    research: false,
    report: false,
  };
  await expect(a.post("me/consents", accept)).rejects.toMatchObject({
    code: "SERVICE_PAUSED",
  });
  expect((await a.get("me/setup")).processing).toBe(false);
  await expect(b.post("interviews", {})).rejects.toMatchObject({
    code: "SERVICE_PAUSED",
  });
  expect((await b.get("me/home")).interview).toBeNull();
  expect((await c.post("interviews", {})).id).toBe(interview.id);
  await c.post(`interviews/${interview.id}/finish`, {
    request_private_report: false,
    expected_interview_revision: interview.revision,
  });
  await b.post("me/consents", { processing: false });
  expect((await b.get("me/setup")).processing).toBe(false);
  await a.post("safety/reports", { category: "other" });
  expect((await apiFor("backup").get("safety/cases")).cases).toHaveLength(1);
  await support.post("operations", {
    action: "coverage",
    primary: true,
    backup: true,
    expected_revision: 1,
  });
  await expect(a.post("me/consents", accept)).rejects.toMatchObject({
    code: "SERVICE_PAUSED",
  });
  await support.post("operations", { action: "resume", expected_revision: 2 });
  await a.post("me/consents", accept);
  expect((await a.post("interviews", {})).id).toBeTruthy();
});
