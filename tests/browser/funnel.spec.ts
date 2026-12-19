import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { seedPool } from "../../packages/db/pairing";
import { dispatchProposal } from "../../packages/db/proposals";
import { advance, apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

// Three disjoint reviewed pairs, with no bookings or plans. Only the two
// private reports of the same later day can confirm a second meeting.
async function introduce(key: string) {
  const reviewer = apiFor("reviewer");
  const option = async () => {
    const pair = (await reviewer.get("reviews")).pool?.options.find(
      (row) => row.members.join("") === key,
    );
    if (!pair) throw Error("MISSING_DEMO_PAIR");
    return pair;
  };
  const { members, expected_revisions } = await option();
  const [a, b] = members.map((actor) => apiFor(actor));
  await reviewer.post("reviews", { members, expected_revisions });
  for (const side of [a, b]) {
    const [request] = (await side.get("me/introductions")).requests;
    await side.post(`reviews/${request.id}/intent`, { current: true });
  }
  const { review } = await option();
  if (!review) throw Error("REVIEW_REQUIRED");
  await reviewer.post(`reviews/${review.id}/approve`, {
    expected_revisions,
    review_version: review.review_version,
  });
  await dispatchProposal();
  await dispatchProposal();
  const { proposal } = await a.get("me/introductions");
  if (!proposal) throw Error("OFFER_REQUIRED");
  const decision = `proposals/${proposal.id}/decisions` as const;
  await a.post(decision, { decision: "accept" });
  const { connection_id } = await b.post(decision, { decision: "accept" });
  if (!connection_id) throw Error("CONNECTION_REQUIRED");
  return { a, b, path: `connections/${connection_id}/outcomes` as const };
}

test("M7 support compares resolved offers, 14-day results and private second-date follow-up", async ({
  page,
}) => {
  await reset();
  await seedPool();
  const pairs = [];
  for (const key of ["AD", "BC", "EF"]) pairs.push(await introduce(key));
  await advance(14 * 86400);
  const metrics = () => apiFor("support").get("operations/metrics");
  for (const [i, { a, b, path }] of pairs.entries()) {
    for (const side of [a, b]) {
      let state = await side.post(path, {
        action: "attendance",
        attendance: "yes",
        met_on: "2027-02-10",
        expected_revision: 0,
      });
      if (i !== 2 || side === a) {
        state = await side.post(path, {
          action: "feedback",
          again: i === 1 && side === b ? "unsure" : "yes",
          impression: "PRIVATE-SENTINEL",
          expected_revision: state.revision,
        });
      }
      if (i === 2 && side === b) continue;
      if (i === 2 && side === a)
        expect((await metrics()).second_dates).toBeNull();
      await side.post(path, {
        action: "second",
        second_attendance: "yes",
        second_met_on: i === 1 && side === b ? "2027-02-16" : "2027-02-15",
        expected_revision: state.revision,
      });
    }
  }
  const data = await metrics();
  expect(data).toMatchObject({
    activity: {
      proposals: 3,
      batches: 1,
      delivered_pairs: 3,
      resolved: 3,
      expired: 0,
      cancelled: 0,
      agreed_plans: 0,
    },
    conversion_14d: { count: 3, total: 3 },
    interest_14d: { count: 1, total: 2 },
    second_dates: {
      confirmed: { count: 1, total: 3 },
      coverage: { count: 2, total: 3 },
      disputed: 1,
      one_sided: 1,
      unknown: 0,
    },
  });
  expect(JSON.stringify(data)).not.toMatch(
    /PRIVATE-SENTINEL|2027-02-1[056]|member_id|second_attendance|second_met_on|00000000-/,
  );
  const web = await startWeb();
  try {
    await login(page.request, "support");
    await page.goto(`${url}/home`);
    const pilot = page
      .locator("details")
      .filter({ has: page.getByText("Pilot feasibility", { exact: true }) });
    await pilot.locator("summary").click();
    await expect(pilot.locator(".pilot-targets dd")).toHaveText([
      "3 of 24",
      "3 of 10",
      "3 of 6",
      "2 of 5",
      "1 of 3",
    ]);
    await expect(pilot.locator(".second-total strong")).toHaveText(
      "1 / 3 · 33.3%",
    );
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      expect(
        await page.evaluate(() => {
          const root = document.documentElement;
          const original = root.style.fontSize;
          const normal = root.scrollWidth - innerWidth;
          root.style.fontSize = "200%";
          const enlarged = root.scrollWidth - innerWidth;
          root.style.fontSize = original;
          return [normal, enlarged];
        }),
      ).toEqual([0, 0]);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await mkdir(".local/inspection", { recursive: true });
    await pilot.screenshot({ path: ".local/inspection/m7-funnel.png" });
    const { a, path } = pairs[2];
    await a.post(path, {
      action: "forget_second",
      expected_revision: (await a.get(path)).revision,
    });
    await page.getByRole("button", { name: "Refresh metrics" }).click();
    await pilot.locator("summary").click();
    await expect(pilot).toContainText("Results stay private");
    await expect(pilot.locator(".second-total")).toHaveCount(0);
  } finally {
    await stop(web);
  }
});
