import { mkdir } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { tick } from "../../apps/worker/jobs";
import { context, transaction } from "../../packages/db/core";
import { seedPool } from "../../packages/db/pairing";
import { requestReport } from "../../packages/db/report";
import { reviewedOffer } from "../connect";
import { type Api, apiFor, reset } from "../helpers";
import { richEdit } from "../rich-fixture";
import { login, startWeb, stop, url } from "../services";

const a = apiFor("A"),
  d = apiFor("D");
const line = "I enjoy weekend runs";
const goal = "I’m looking for a committed relationship.";
const joint = "You both enjoy weekend runs.";
const commitment = "You both want a committed relationship.";
const ownerCard = (page: Page) =>
  page.getByRole("article", { name: "Member A’s card" });
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async () => {
  await reset();
  await seedPool();
});

async function edit(member: Api, text: string, wording: string | null = null) {
  const { profile_revision: expected_profile_revision } =
    await member.get("me/profile");
  const draft = await member.post("me/edits/preview", {
    expected_profile_revision,
    text,
  });
  const [{ fact_id }] = draft.changes;
  const changed = await member.post(`me/edits/${draft.edit_id}/confirm`, {
    expected_profile_revision,
    fact_ids: [fact_id],
  });
  expect(changed.review.facts.find((f) => f.fact_id === fact_id)).toMatchObject(
    { use_for_matching: false, share_allowed: false },
  );
  await member.post("me/profile/confirm", {
    expected_profile_revision: changed.profile_revision,
    facts: [
      {
        fact_id,
        strength: "preference",
        use_for_matching: true,
        share_allowed: !!wording,
        approved_wording: wording,
      },
    ],
  });
  await member.confirmReadiness();
}

async function openOffer(page: Page, actor: string) {
  await login(page.request, actor);
  const home = page.waitForResponse(`${url}/api/v1/me/home`);
  await page.goto(`${url}/proposal`);
  await expect(page.locator("main h1")).toHaveText("Would you like to meet?");
  return (await home).json();
}

for (const matching of [false, true]) {
  for (const sharing of [false, true]) {
    test(`S04 recipient sees only authorized running wording and reasons (matching ${matching}, portrait ${sharing})`, async ({
      page,
    }) => {
      // D independently permits both uses. The shared goal keeps the pair
      // eligible even when A has not authorized a running reason.
      await edit(d, "I run on Sundays.", line);
      const profile = await a.get("me/profile");
      const run = profile.review.facts.find((f) => f.field === "running_day");
      if (!run) throw Error("Missing running fact");
      await a.post("me/profile/confirm", {
        expected_profile_revision: profile.profile_revision,
        facts: [
          {
            fact_id: run.fact_id,
            strength: "preference",
            use_for_matching: matching,
            share_allowed: sharing,
            approved_wording: sharing ? line : null,
          },
        ],
      });
      await a.confirmReadiness();
      const { proposal } = await reviewedOffer();
      const home = await openOffer(page, "D");
      const card = home.introduction.proposal.card;
      expect(card).toEqual(proposal.own_card);
      expect(card).toEqual({
        actor: "A",
        photos: ["park"],
        portrait: sharing ? [goal, line] : [goal],
        reasons: matching && sharing ? [commitment, joint] : [commitment],
        difference: null,
      });
      await expect(ownerCard(page)).toContainText(commitment);
      await expect(
        ownerCard(page).getByText(line, { exact: true }),
      ).toHaveCount(sharing ? 1 : 0);
      await expect(
        ownerCard(page).getByText(joint, { exact: true }),
      ).toHaveCount(matching && sharing ? 1 : 0);
      const body = page.locator("body");
      for (const surface of [
        JSON.stringify(home),
        await body.innerHTML(),
        await body.ariaSnapshot(),
      ]) {
        expect(surface).not.toMatch(/Saturday|ROUTE-X|30 minutes/i);
        if (!sharing || !matching) expect(surface).not.toContain(joint);
      }
      if (sharing && matching) await capture(page, "recipient-joint");
    });
  }
}

async function privateMaterial() {
  const added = await a.post("me/photos", {
    action: "add",
    fixture: "studio",
    acknowledge_reset: true,
    expected_revision: (await a.get("me/photos")).revision,
  });
  const verified = await a.post("me/verification", {
    action: "start",
    consent: true,
    expected_revision: added.revision,
  });
  const privatePhoto = verified.photos.find((p) => p.fixture === "studio");
  if (!privatePhoto || privatePhoto.share_allowed)
    throw Error("Expected a private photo");
  await a.confirmReadiness();
  // The seeded interview has already finished. Run only its explicitly
  // requested reflection, then keep the worker stopped for the offer.
  await a.post("me/consents", { report: true });
  await transaction(async (db) => requestReport(await context(db, a.owner)));
  await tick();
  const report = await a.get("me/report");
  if (!report?.content) throw Error("Expected a ready reflection");
  const expected_report_revision = report.report_revision;
  const edit = await a.post("me/report/edits/preview", {
    section_key: "story",
    expected_report_revision,
    text: richEdit,
  });
  const saved = await a.post(`me/report/edits/${edit.edit_id}/confirm`, {
    expected_report_revision,
  });
  expect(saved?.content?.sections[0].observation).toBe(richEdit);
  return privatePhoto.id;
}

async function capture(page: Page, name: string) {
  // Full-page captures should anchor fixed elements to the first viewport.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `.local/inspection/s04-${name}.png`,
    fullPage: true,
  });
}

test("S04 corrected travel and private material stay with the owner, and withdrawal retires the open offer", async ({
  page,
  browser,
}) => {
  // D's private checks must be distinguishable from both of A's limits.
  const originalAnswer = (await d.get("me/home")).interview?.last_answer;
  expect(originalAnswer).toContain("I can travel 20 minutes.");
  await edit(d, "I can travel 45 minutes.");
  const correction = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await login(correction.request, "A");
    await correction.goto(`${url}/review`);
    const travel = correction.getByRole("region", {
      name: "Travel limit",
      exact: true,
    });
    await expect(travel).toContainText("30 minutes");
    await travel.getByRole("button", { name: "Correct", exact: true }).click();
    await correction
      .getByLabel("What should I change?")
      .fill("I can travel 20 minutes.");
    await correction.getByRole("button", { name: "Preview changes" }).click();
    await expect(correction.locator("main")).toContainText(
      "Before · 30 minutes",
    );
    await expect(correction.locator("main")).toContainText(
      "After · 20 minutes",
    );
    await expect(correction.locator("main")).toContainText(
      "Saving will replace your 30-minute limit. Confirm 20 minutes separately to use it for matching.",
    );
    await expect(correction.locator("main")).not.toContainText(
      "matching withdrawn",
    );
    const limit = async () =>
      (await a.get("me/profile")).review.facts.find(
        (f) => f.field === "travel_limit",
      );
    expect(await limit()).toMatchObject({
      value: "30 minutes",
      use_for_matching: true,
    });
    await correction.screenshot({
      path: ".local/inspection/s04-correction.png",
    });
    await correction
      .getByRole("button", { name: "Confirm selected changes" })
      .click();
    await expect(travel).toBeFocused();
    await expect(travel).toContainText("20 minutes");
    await expect(travel).not.toContainText("30 minutes");
    await expect(
      travel.getByRole("button", { name: "Preview exact wording" }),
    ).toHaveCount(0);
    const choice = travel.getByLabel("Use for matching");
    await expect(choice).not.toBeChecked();
    expect(await limit()).toMatchObject({
      value: "20 minutes",
      use_for_matching: false,
      share_allowed: false,
    });
    await correction.screenshot({
      path: ".local/inspection/s04-corrected.png",
    });
    await choice.check();
    await travel.getByTestId("confirm-fact").click();
    await expect(
      travel.getByRole("button", { name: "Stop using for matching" }),
    ).toBeVisible();
    expect(await limit()).toMatchObject({
      value: "20 minutes",
      use_for_matching: true,
      share_allowed: false,
    });
    expect(JSON.stringify(await a.get("me/profile/portrait"))).not.toMatch(
      /minutes|travel/i,
    );
    await a.confirmReadiness();
  } finally {
    await correction.close();
  }
  const photoId = await privateMaterial();
  const { review } = await a.get("me/profile");
  const run = review.facts.find((f) => f.field === "running_day");
  if (!run) throw Error("Missing running fact");
  expect(run.quote).toContain("I run on Saturdays");
  const { proposal } = await reviewedOffer();
  const path = `proposals/${proposal.id}` as const;
  const owner = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await openOffer(owner, "A");
    await owner.getByText("What they can see about me").click();
    await owner.getByText("Which of my changes did Shero check?").click();
    await expect(
      owner.getByText("We checked your updated travel limit of 20 minutes."),
    ).toBeVisible();
    await expect(ownerCard(owner)).not.toContainText(
      /20 minutes|30 minutes|studio|Saturday|ROUTE-X/i,
    );
    await capture(owner, "offer-owner");
  } finally {
    await owner.close();
  }
  const home = await openOffer(page, "D");
  const checkPrivacy = (text: string) => {
    expect(text).not.toMatch(
      /I run on|Saturday|ROUTE-X|20 minutes|30 minutes|studio/i,
    );
    expect(text).not.toContain(richEdit);
    expect(text).not.toContain(photoId);
    for (const fact of review.facts) expect(text).not.toContain(fact.fact_id);
  };
  const checkRecipient = async () => {
    checkPrivacy(JSON.stringify(await d.get("me/introductions")));
    checkPrivacy(JSON.stringify(await d.get(path)));
    checkPrivacy(await page.locator("body").innerHTML());
    checkPrivacy(await page.locator("body").ariaSnapshot());
  };
  // D's own original answer is immutable and contains "20 minutes".
  // Verify it independently, then inspect every other response field.
  const {
    interview: { last_answer, ...interview },
    ...rest
  } = home;
  expect(last_answer).toBe(originalAnswer);
  checkPrivacy(JSON.stringify({ ...rest, interview }));
  expect(home.introduction.proposal.card).toEqual(proposal.own_card);
  expect(proposal.own_card).toMatchObject({
    photos: ["park"],
    reasons: [commitment],
  });
  await expect(ownerCard(page)).toContainText(line);
  await page.getByText("Why this introduction?").click();
  await page.getByText("My matching checks", { exact: true }).click();
  await expect(
    page.getByRole("region", { name: "My matching checks" }),
  ).toContainText("45 minutes");
  await checkRecipient();
  await capture(page, "recipient");

  await a.post("me/permissions/revoke", {
    fact_id: run.fact_id,
    purpose: "sharing",
  });
  await expect(page.locator("main h1")).toHaveText(
    "This introduction has closed.",
    { timeout: 9000 },
  );
  await expect(
    d.post(`${path}/decisions`, { decision: "accept" }),
  ).rejects.toMatchObject({ status: 409 });
  expect(await d.get(path)).toMatchObject({
    state: "closed",
    card: null,
    own_card: null,
    accepted: false,
  });
  await checkRecipient();
  await expect(page.locator("main")).not.toContainText(
    /Member A|weekend runs|withdraw|permission/i,
  );
  await expect(page.locator("article")).toHaveCount(0);
  await capture(page, "recipient-closed");
});
