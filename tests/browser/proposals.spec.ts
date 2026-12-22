import { mkdir } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { seedPool } from "../../packages/db/pairing";
import { advance, apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(async () => stop(web));
test.beforeEach(async () => {
  await reset();
  await seedPool();
});

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const title = (page: Page) => page.locator("main h1");
const pair = (page: Page) => page.locator('details[aria-label="Pair A + D"]');
const closed = "This introduction has closed.";
const consent = "My goal is current and I can meet within 14 days";
async function signIn(page: Page, actor: string, path = "/home") {
  await login(page.request, actor);
  await page.goto(url + path);
  await expect(title(page)).toBeVisible();
}
async function inspect(page: Page, name: string) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `.local/inspection/${name}.png`,
    fullPage: true,
  });
}
async function showPair(page: Page) {
  if ((await pair(page).getAttribute("open")) === null)
    await pair(page).locator("summary").click();
}

// Short setup for independent pass/withdrawal/block/expiry paths. The full
// reviewer and two-person flow below drives every step through the browser.
async function release() {
  const staff = apiFor("reviewer");
  const option = (await staff.get("reviews")).pool?.options.find(
    (row) => row.members.join("") === "AD",
  );
  if (!option) throw new Error("EXPECTED_AD");
  const { members, expected_revisions } = option;
  await staff.post("reviews", { members, expected_revisions });
  for (const actor of members) {
    const member = apiFor(actor);
    const [check] = (await member.get("me/introductions")).requests;
    await member.post(`reviews/${check.id}/intent`, { current: true });
  }
  const review = (await staff.get("reviews")).pool?.options.find(
    (row) => row.members.join("") === "AD",
  )?.review;
  if (!review) throw new Error("EXPECTED_REVIEW");
  await staff.post(`reviews/${review.id}/approve`, {
    expected_revisions,
    review_version: review.review_version,
  });
}

test("M3-01 private preferences validate, preview and withdraw without a disclosure", async ({
  page,
}) => {
  const member = apiFor("A");
  const before = await member.get("me/candidates");
  await signIn(page, "A", "/me");
  await link(page, "Meeting preferences").click();
  await page.setViewportSize({ width: 320, height: 780 });
  await expect(page.getByLabel("My age")).toHaveValue(
    String(before.settings?.age),
  );
  await page.getByLabel("Minimum age").fill("39");
  await page.getByLabel("Maximum age").fill("38");
  await button(page, "Review preferences").click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByLabel("Maximum age")).toBeFocused();
  await page.getByLabel("Minimum age").fill("29");
  await inspect(page, "preferences-320");
  await button(page, "Review preferences").click();
  await button(dialog(page), "Keep editing").click();
  expect(await member.get("me/candidates")).toEqual(before);
  await button(page, "Review preferences").click();
  await button(dialog(page), "Confirm and allow matching").click();
  await expect(page.getByText("Private preferences saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Minimum age")).toHaveValue("29");
  await button(page, "Remove preferences").click();
  await button(dialog(page), "Remove preferences").click();
  await expect(page.getByText("Matching preferences removed")).toBeVisible();
  expect((await member.get("me/candidates")).settings).toBeNull();
});

test("M3-01 M3-02 M3-04 MK-06 reviewer checks both previews, private intent, mutual connection and voluntary closure", async ({
  page: staff,
  browser,
}) => {
  const a = await browser.newPage({ viewport: { width: 320, height: 780 } });
  const d = await browser.newPage({ viewport: { width: 768, height: 980 } });
  try {
    await signIn(staff, "reviewer");
    await expect(title(staff)).toHaveText("Review queue");
    await expect(
      staff.locator("dl div").filter({ hasText: "Eligible" }),
    ).toContainText("6/7");
    await showPair(staff);
    await expect(pair(staff).getByRole("article")).toHaveCount(2);
    await expect(pair(staff).getByRole("article").first()).toContainText(
      "Member D",
    );
    await expect(pair(staff).getByRole("article").last()).toContainText(
      "Member A",
    );
    await expect(staff.locator("main")).not.toContainText(
      /ROUTE-X|Sundays|Saturdays|private reflection/i,
    );
    await inspect(staff, "review-queue");
    await button(pair(staff), "Request intent checks").click();
    await expect(pair(staff).locator("summary")).toContainText(
      "0 of 2 confirmed",
    );
    await showPair(staff);
    await expect(button(pair(staff), "Approve introduction")).toBeDisabled();
    await button(pair(staff), "Hold pair").click();
    await dialog(staff)
      .getByLabel("Private hold reason")
      .selectOption("clarify");
    await button(dialog(staff), "Confirm hold").click();
    await expect(pair(staff).locator("summary")).toContainText("On hold");
    await showPair(staff);
    await expect(button(pair(staff), "Resolve hold")).toBeVisible();
    await button(pair(staff), "Resolve hold").click();
    await expect(dialog(staff)).toContainText("original deadline");
    await expect(dialog(staff)).toContainText("Needs clarification");
    await button(dialog(staff), "Request fresh intent checks").click();
    await expect(pair(staff).locator("summary")).toContainText(
      "0 of 2 confirmed",
    );

    for (const [member, actor] of [
      [a, "A"],
      [d, "D"],
    ] as const) {
      await signIn(member, actor);
      await expect(title(member)).toHaveText("Still open to meeting?");
      await expect(member.locator("main")).not.toContainText(
        /Member [A-J]|Pair [A-J]/,
      );
      await button(member, consent).click();
      await expect(title(member)).toHaveText("Intent confirmed");
      await expect(link(member, "View introduction")).toHaveCount(0);
    }

    await button(staff, "Refresh").click();
    await expect(pair(staff).locator("summary")).toContainText(
      "Ready for review",
    );
    await showPair(staff);
    await button(pair(staff), "Approve introduction").click();
    await dialog(staff)
      .getByLabel(/I checked both cards/)
      .check();
    await button(dialog(staff), "Release introduction").click();
    await expect(pair(staff)).toHaveCount(0);
    const pool = staff.getByRole("region", { name: "DC pool" });
    await expect(pool).toContainText("Staffing allows up to 4 more pairs");
    await pool.getByText("How coverage is counted", { exact: true }).click();
    await expect(pool.getByText(/1 of 5 introductions released/)).toBeVisible();

    await a.reload();
    await link(a, "View introduction").click();
    await expect(title(a)).toHaveText("Would you like to meet?");
    await expect(a.locator("main time")).toHaveAttribute(
      "datetime",
      "2027-02-10T15:00:00.000Z",
    );
    await expect(a.getByRole("heading", { name: "Member D" })).toBeVisible();
    await a.getByText("What they can see about me").click();
    await expect(a.getByRole("heading", { name: "Member A" })).toBeVisible();
    await a.getByText("Which of my changes did Shero check?").click();
    await expect(
      a.getByText("We checked your updated travel limit of 30 minutes."),
    ).toBeVisible();
    await expect(a.getByRole("article").last()).not.toContainText(
      /30 minutes|ROUTE-X/,
    );
    await inspect(a, "proposal-320");
    await button(a, "I’d like to meet").click();
    await expect(title(a)).toHaveText("Your answer is saved");
    await expect(button(a, "Withdraw")).toBeVisible();
    await d.reload();
    await link(d, "View introduction").click();
    await expect(title(d)).toHaveText("Would you like to meet?");
    await expect(d.locator("main")).not.toContainText(
      /has accepted|already said yes|Your answer is saved|30 minutes|ROUTE-X/,
    );
    await inspect(d, "proposal-768");
    await button(d, "I’d like to meet").click();
    await expect(title(d)).toHaveText("You’re connected");
    await expect(d).toHaveURL(`${url}/connection`);
    await advance(48 * 3600);
    await a.reload();
    await expect(title(a)).toHaveText("You’re connected");
    await expect(a.locator("main time")).toHaveCount(0);
    await inspect(a, "connection");
    await button(a, "Close connection").click();
    await button(dialog(a), "Close connection").click();
    await expect(title(a)).toHaveText(closed);
    await d.reload();
    await expect(title(d)).toHaveText(closed);
    await expect(link(d, "Safety Center")).toBeVisible();
  } finally {
    await a.close();
    await d.close();
  }
});

test("FG-18 a held pair past its deadline needs explicit resolution before requesting new intent", async ({
  page,
}) => {
  const reviewer = apiFor("reviewer");
  const pairAD = (await reviewer.get("reviews")).pool?.options.find(
    (option) => option.members.join("") === "AD",
  );
  if (!pairAD) throw new Error("EXPECTED_AD");
  const { members, expected_revisions } = pairAD;
  const response = await reviewer.post("reviews", {
    members,
    expected_revisions,
  });
  const review = response.pool?.options.find(
    (option) => option.members.join("") === "AD",
  )?.review;
  if (!review) throw new Error("EXPECTED_REVIEW");
  await reviewer.post(`reviews/${review.id}/hold`, {
    expected_revisions,
    review_version: review.review_version,
    reason: "safety",
  });
  await advance(86400);
  await signIn(page, "reviewer");
  await showPair(page);
  await button(pair(page), "Resolve hold").click();
  await expect(dialog(page)).toContainText("Safety concern");
  await expect(dialog(page)).toContainText("original deadline passed");
  await button(dialog(page), "Clear expired hold").click();
  await expect(
    page.getByText("Expired hold cleared", { exact: true }),
  ).toBeVisible();
  await showPair(page);
  await expect(button(pair(page), "Request intent checks")).toBeVisible();
  expect((await apiFor("A").get("me/introductions")).requests).toEqual([]);
});

test("M8 private matching check explains the current rule, links to its source and closes on withdrawal", async ({
  page,
}) => {
  await release();
  await signIn(page, "D", "/proposal");
  const summary = page.getByText("Which of my changes did Shero check?");
  const checks = page.getByRole("region", { name: "How your changes applied" });
  await expect(summary).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(/30 minutes|ROUTE-X/);
  await signIn(page, "A", "/proposal");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(checks).toContainText("30 minutes");
  await expect(checks).toContainText(
    "At least one meeting area fits your limit",
  );
  await expect(checks).not.toContainText(
    /ROUTE-X|20 minutes|central|Thursday/i,
  );
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const font of ["100%", "200%"]) {
      expect(
        await page.evaluate(async (size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return document.documentElement.scrollWidth - innerWidth;
        }, font),
      ).toBe(0);
    }
  }
  await page.evaluate(() =>
    document.documentElement.style.removeProperty("font-size"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await inspect(page, "m8-update");
  await link(page, "Review travel limit").click();
  const source = page.getByRole("region", { name: "Travel limit" });
  await expect(source).toBeFocused();
  await expect(source).toContainText("I can travel 30 minutes");
  await button(source, "Stop using for matching").click();
  await expect(
    page.getByText("Matching stopped. Portrait wording is off."),
  ).toBeVisible();
  await page.goto(`${url}/proposal`);
  await expect(title(page)).toHaveText(closed);
  await expect(summary).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("30 minutes");
});

test("M3-01 a private Not now holds the pair without revealing the other member", async ({
  page,
}) => {
  const staff = apiFor("reviewer");
  const option = (await staff.get("reviews")).pool?.options.find(
    (row) => row.members.join("") === "AD",
  );
  if (!option) throw new Error("EXPECTED_AD");
  await staff.post("reviews", {
    members: option.members,
    expected_revisions: option.expected_revisions,
  });
  await signIn(page, "A");
  await button(page, "Not now").click();
  await expect(button(page, consent)).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("Member D");
  expect(
    (await staff.get("reviews")).pool?.options.find(
      (row) => row.members.join("") === "AD",
    )?.review?.state,
  ).toBe("held");
  expect((await apiFor("D").get("me/introductions")).requests).toEqual([]);
});

test("M3-03 MK-07 refreshed presentation disappears on permission withdrawal after one yes", async ({
  page,
}) => {
  await release();
  await signIn(page, "D", "/proposal");
  await button(page, "I’d like to meet").click();
  await expect(title(page)).toHaveText("Your answer is saved");
  const a = apiFor("A");
  const fact = (await a.get("me/profile")).review.facts.find(
    (f) => f.share_allowed,
  );
  if (!fact) throw new Error("MISSING_SHARED_FACT");
  await a.post("me/permissions/revoke", {
    fact_id: fact.fact_id,
    purpose: "sharing",
  });
  await expect(title(page)).toHaveText(closed, { timeout: 9000 });
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(
    /permission|withdraw|Member A/i,
  );
});

test("M3-04 a stale card cannot accept at 48 hours and a network loss hides both previews", async ({
  page,
}) => {
  await release();
  const a = apiFor("A");
  const { proposal } = await a.get("me/introductions");
  await signIn(page, "D", "/proposal");
  await expect(button(page, "I’d like to meet")).toBeVisible();
  try {
    await page.context().setOffline(true);
    await expect(page.getByRole("article")).toHaveCount(0);
    await expect(
      page.getByText(/can’t confirm the latest status/),
    ).toBeVisible();
  } finally {
    await page.context().setOffline(false);
  }
  await expect(button(page, "I’d like to meet")).toBeVisible();
  await advance(48 * 3600 - 60);
  await a.post(`proposals/${proposal?.id}/decisions`, { decision: "accept" });
  await advance(60);
  await button(page, "I’d like to meet").click();
  await expect(title(page)).toHaveText(closed);
  await expect(page.getByRole("article")).toHaveCount(0);
  expect((await a.get("me/introductions")).proposal?.state).toBe("closed");
});

for (const choice of [
  "Pass",
  "Withdraw",
  "Something is wrong",
  "Block",
  "Report",
  "Pause search",
] as const) {
  test(`M3-05 ${choice} closes neutrally, keeps safety reporting and never replaces the offer`, async ({
    page,
  }) => {
    await release();
    await signIn(page, "A", choice === "Pause search" ? "/home" : "/proposal");
    if (choice === "Withdraw") {
      await button(page, "I’d like to meet").click();
      await expect(title(page)).toHaveText("Your answer is saved");
    }
    await button(page, choice).click();
    if (choice !== "Pause search") {
      if (choice === "Pass")
        await dialog(page).getByLabel("Private reason").selectOption("timing");
      if (choice === "Report")
        await dialog(page).getByLabel("Concern").selectOption("scam");
      await button(
        dialog(page),
        choice === "Something is wrong" ? "Flag for review" : choice,
      ).click();
    }
    await expect(title(page)).toHaveText(closed);
    await signIn(page, "D", "/proposal");
    await expect(title(page)).toHaveText(closed);
    await expect(link(page, "Safety Center")).toBeVisible();
    await expect(page.locator("main")).not.toContainText(
      /pass|withdraw|pause|timing|scam|block|Member A/i,
    );
    await link(page, "Check my readiness").click();
    await expect(title(page)).toHaveText(closed);
    await expect(link(page, "View introduction")).toHaveCount(0);
  });
}
