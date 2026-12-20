import { expect, type Locator, type Page } from "@playwright/test";
import { seedPool } from "../../packages/db/pairing";
import { dispatchProposal } from "../../packages/db/proposals";
import { pool } from "../../packages/db/core";
import { reviewedOffer } from "../connect";
import { advance, apiFor, reset } from "../helpers";
import { url } from "../services";

export async function runMemory(
  p: Page,
  driver: {
    capture: (p: Page, name: string) => Promise<void>;
    touch: (item: Locator) => Promise<void>;
  },
) {
  const { touch, capture } = driver;
  const checks: string[] = [];
  async function show(target: Locator, name: string) {
    await expect(target).toBeVisible();
    await target.evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await expect(target).toBeInViewport();
    await capture(p, name);
  }
  function pass(check: string) {
    checks.push(check);
    console.log("PASS", check);
  }
  await reset();
  await seedPool();
  const a = apiFor("A");
  const old = (await a.get("me/profile")).review.facts.find(
    (f) => f.field === "travel_limit",
  );
  if (!old) throw Error("MISSING_FIXTURE");
  await p.goto(`${url}/join`);
  const login = p.getByRole("button", {
    name: "Start as member A",
    exact: true,
  });
  await touch(login);
  await expect(login).toHaveCount(0);
  await p.goto(`${url}/me`);
  await touch(
    p.getByRole("link", { name: "What Shero remembers", exact: true }),
  );
  const travel = p.getByRole("region", { name: "Travel limit", exact: true });
  const button = (name: string) =>
    travel.getByRole("button", { name, exact: true });
  const requirement = travel.getByLabel("Make this a requirement");
  await expect(travel).toContainText("Only you");
  await expect(travel.getByLabel(/May share/)).toHaveCount(0);
  await expect(requirement).not.toBeChecked();
  await touch(requirement);
  await touch(button("Travel limit end dates"));
  await touch(button("7 days"));
  await expect(
    travel.getByLabel("Matching end date", { exact: true }),
  ).toHaveValue("2027-02-14");
  await expect(travel).toContainText("Search pauses");
  await show(travel.locator(".memory-dates"), "matching-preview");
  pass("Preview identifies the last permitted DC day and the search hold");
  await touch(button("Save permissions"));
  await expect(travel).toContainText("Matching through Feb 14, 2027");
  await p.reload();
  await expect(requirement).toBeChecked();
  await show(travel.locator(".memory-status"), "matching-saved");
  const through = "2027-02-15T05:00:00.000Z";
  const saved = (await a.get("me/profile")).review.facts.find(
    (f) => f.fact_id === old.fact_id,
  );
  expect(saved).toMatchObject({
    matching_until: through,
    strength: "requirement",
    use_for_matching: true,
    share_allowed: false,
    source_expires_at: old.source_expires_at,
  });
  pass(
    "Reload retains the firm matching choice, keeps sharing off and preserves the source expiry",
  );
  await advance(6 * 86400);
  await a.confirmReadiness();
  await apiFor("D").confirmReadiness();
  const { proposal, d } = await reviewedOffer();
  const path = `proposals/${proposal.id}` as const;
  const peer = await d.get(path);
  expect(peer.card).toEqual(proposal.own_card);
  expect(JSON.stringify(peer)).not.toContain(old.fact_id);
  expect(JSON.stringify(peer)).not.toMatch(/30 minutes|ROUTE-X/);
  expect(Date.parse(proposal.expires_at)).toBeGreaterThan(Date.parse(through));
  await p.goto(`${url}/proposal`);
  const expand = async (title: string) =>
    touch(p.getByText(title, { exact: true }));
  const why = p.getByRole("region", {
    name: "Why this introduction",
    exact: true,
  });
  await expand("Why this introduction?");
  await expect(why).toContainText("Shared direction");
  await expect(why).toContainText("Practicality");
  await expect(why).toContainText("Why now");
  await expect(why).not.toContainText(/minutes|Thursday|ROUTE-X|%/);
  await show(why, "why");
  pass(
    "The introduction uses approved reasons, with no private limit in the shared explanation or partner response",
  );
  await expand("My matching checks");
  const personal = p.getByRole("region", {
    name: "My matching checks",
    exact: true,
  });
  await expect(personal).toContainText("30 minutes");
  const source = personal.getByRole("link", {
    name: /View travel limit source/,
  });
  await expect(source).toHaveAttribute("href", `/review#fact-${old.fact_id}`);
  await show(source.locator(".."), "checks");
  expect(await d.get(path)).toEqual(peer);
  pass(
    "The owner can trace the actual travel check to its private dated source",
  );
  await advance(14 * 3600);
  await p.reload();
  const closed = p.getByRole("heading", {
    name: "This introduction has closed.",
  });
  await expect(closed).toBeVisible();
  await expect(p.locator("main")).not.toContainText(
    /Member D|30 minutes|ROUTE-X/,
  );
  await show(closed, "closed");
  expect(await d.get(path)).toMatchObject({
    state: "closed",
    own_card: null,
    card: null,
  });
  while (await dispatchProposal()) {}
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
  expect((await pool.query("SELECT FROM decisions")).rowCount).toBe(0);
  pass(
    "At midnight DC both cards close with no decision or queued notice delivered",
  );
  await p.goto(`${url}/review#fact-${old.fact_id}`);
  await expect(travel).toContainText("Matching ended");
  await expect(requirement).toBeChecked();
  await expect(travel.getByLabel("Use for matching")).not.toBeChecked();
  expect((await a.get("me/home")).gate?.held_requirement).toBe(true);
  await show(travel.locator(".memory-status"), "matching-ended");
  pass("Expiry holds search and preserves the firm requirement until review");
  return checks;
}
