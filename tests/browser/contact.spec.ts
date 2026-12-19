import { mkdir } from "node:fs/promises";
import { expect, test, type Page, type Locator } from "@playwright/test";
import { dispatchContact } from "../../packages/db/contact";
import { offered, connect } from "../connect";
import { advance, reset } from "../helpers";
import { login, startWeb, startWorker, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(async () => stop(web));
test.beforeEach(async () => reset());
const button = (p: Page | Locator, name: string) =>
  p.getByRole("button", { name, exact: true });
const link = (p: Page, name: string) =>
  p.getByRole("link", { name, exact: true });
const compose = (p: Page) => p.getByLabel("Message", { exact: true });
async function open(p: Page, actor: string, path = "/connection") {
  await login(p.request, actor);
  await p.goto(url + path);
  await expect(p.locator("main h1")).toBeVisible();
}
async function inspect(p: Page, name: string) {
  expect(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await p.screenshot({ path: `.local/inspection/${name}.png`, fullPage: true });
}

test("M4-01 M4-03 mutual acceptance to two-sided chat, plan and private answers through separate browsers", async ({
  page: a,
  browser,
}) => {
  const fixture = await offered();
  const d = await browser.newPage({ viewport: { width: 320, height: 810 } });
  const worker = startWorker();
  try {
    await open(a, "A", "/proposal");
    await open(d, "D", "/proposal");
    await button(a, "I’d like to meet").click();
    await expect(a.locator("main h1")).toHaveText("Your answer is saved");
    await expect(compose(a)).toHaveCount(0);
    await button(d, "I’d like to meet").click();
    await expect(compose(d)).toBeVisible();
    await a.reload();
    await button(a, "Use as a draft").click();
    await expect(compose(a)).toHaveValue(/relaxed first meeting/);
    await expect(d.locator("ol.thread-log")).toHaveCount(0);
    const first = "How about tea after work? ☕";
    const reply = "Sounds good. Let’s pick a public place.";
    await compose(a).fill(first);
    await button(a, "Send").click();
    await expect(d.locator(".thread-log")).toContainText(first, {
      timeout: 9000,
    });
    await compose(d).fill(reply);
    await button(d, "Send").click();
    await expect(a.locator(".thread-log")).toContainText(reply, {
      timeout: 9000,
    });
    await expect(a.locator("main")).not.toContainText(/read at|last seen/i);
    await d.reload();
    await expect(d.locator(".thread-log")).toContainText(first);
    await expect(d.locator(".thread-log")).toContainText(reply);
    await inspect(d, "chat-320");
    const [{ id }] = (await fixture.a.get("me/connections")).connections;
    const [slot] = (await fixture.a.get(`connections/${id}/plans`)).windows;
    for (const p of [a, d]) {
      await p.reload();
      await button(p, "Choose times and places").click();
      await p.getByLabel("Central DC", { exact: true }).check();
      await p.getByLabel(slot.label, { exact: true }).check();
      await button(p, "Save availability").click();
      await expect(p.getByText("My private availability")).toBeVisible();
    }
    await d.getByLabel(slot.label, { exact: true }).check();
    await d.getByLabel(/Linden Reading Café/).check();
    await button(d, "Suggest this plan").click();
    await expect(d.getByText("Your suggestion")).toBeVisible();
    await a.reload();
    await button(a, "Agree to this plan").click();
    await expect(a.getByText("Agreed plan", { exact: true })).toBeVisible();
    await advance(12 * 3600);
    const check = `connections/${id}/outcomes` as const;
    for (const [p, answer, detail] of [
      [a, "Yes", "I liked the tea."],
      [d, "Unsure", "I need more time."],
    ] as const) {
      await link(p, "Private check-in").click();
      await expect(p.locator("main h1")).toHaveText(
        "Did you get a chance to meet?",
      );
      await expect(p.getByText("I liked the tea.")).toHaveCount(0);
      await p.getByLabel("Yes, we met").check();
      await p.getByLabel("When did you meet?").fill("2027-02-08");
      await button(p, "Save attendance").click();
      await p.getByLabel(answer, { exact: true }).check();
      await p.getByLabel("What stood out?").fill(detail);
      await button(p, "Save private feedback").click();
      await expect(button(p, "Edit feedback")).toBeVisible();
    }
    expect((await fixture.a.get(check)).again).toBe("yes");
    expect((await fixture.d.get(check)).again).toBe("unsure");
    await a.reload();
    await expect(a.locator("main")).not.toContainText("I need more time.");
    expect(
      (await fixture.d.get(`connections/${id}/messages`)).messages.map(
        (m) => m.text,
      ),
    ).toEqual([first, reply]);
  } finally {
    await stop(worker);
    await d.close();
  }
});

test("M4-02 MK-10 after a block only selected messages reach the assigned safety browser", async ({
  page: d,
  browser,
}) => {
  const { id, a } = await connect();
  const path = `connections/${id}/messages` as const;
  const included = "Example request for money",
    privateText = "Unrelated private greeting",
    pending = "Should never arrive";
  for (const text of [privateText, included]) {
    await a.post(path, { text });
    await dispatchContact();
  }
  await open(d, "D");
  await expect(d.locator(".thread-log")).toContainText(included);
  await a.post(path, { text: pending });
  await button(d, "Block").click();
  await button(d.getByRole("dialog"), "Block").click();
  await expect(d.locator("main h1")).toHaveText(
    "This introduction has closed.",
  );
  await dispatchContact();
  await link(d, "Safety Center").click();
  await button(d, "Report").click();
  const dialog = d.getByRole("dialog");
  await dialog.getByLabel("Concern").selectOption("scam");
  await button(dialog, "Show messages").click();
  await dialog.getByRole("checkbox", { name: /Example request/ }).check();
  await expect(dialog).not.toContainText(pending);
  await expect(dialog).toContainText("1 selected");
  await d.setViewportSize({ width: 390, height: 1320 });
  await inspect(d, "evidence-selection");
  await button(dialog, "Save safety report").click();
  await expect(
    d.getByText("Safety report saved locally.", { exact: true }),
  ).toBeVisible();
  const staff = await browser.newPage({
    viewport: { width: 768, height: 870 },
  });
  try {
    await open(staff, "safety", "/home");
    await expect(staff.locator("main h1")).toHaveText("Assigned safety cases");
    await expect(staff.locator("main")).not.toContainText(included);
    await button(staff, "Open case").click();
    const reading = staff.getByRole("dialog");
    await expect(reading).toContainText(included);
    await expect(reading).not.toContainText(privateText);
    await expect(reading).not.toContainText(pending);
    await inspect(staff, "assigned-case");
  } finally {
    await staff.close();
  }
});

test("M4-02 report from chat can block immediately, clearing the partner’s open conversation", async ({
  page: a,
  browser,
}) => {
  const { id, d } = await connect();
  await d.post(`connections/${id}/messages`, {
    text: "Example unwanted message.",
  });
  await dispatchContact();
  const peer = await browser.newPage();
  try {
    await open(peer, "D");
    await open(a, "A");
    await expect(compose(peer)).toBeVisible();
    await button(a, "Report").click();
    const modal = a.getByRole("dialog");
    await modal.getByLabel("Concern").selectOption("harassment");
    await modal.getByLabel(/Block now/).check();
    await button(modal, "Save safety report").click();
    for (const page of [a, peer]) {
      await expect(page.locator("main h1")).toHaveText(
        "This introduction has closed.",
        { timeout: 8500 },
      );
      await expect(compose(page)).toHaveCount(0);
      await expect(page.locator("main")).not.toContainText(
        "Example unwanted message.",
      );
    }
    await expect(peer.locator("body")).not.toContainText(
      /harassment|was blocked/i,
    );
  } finally {
    await peer.close();
  }
});

test("M4-05 pausing and returning preserves chat until closure and requires reconfirmation to search", async ({
  page,
}) => {
  await connect();
  await open(page, "A", "/me");
  await button(page, "Pause search").click();
  await expect(page.getByText(/Search is paused/)).toBeVisible();
  await link(page, "Open connection").click();
  await compose(page).fill("Still here");
  await button(page, "Send").click();
  await expect(page.locator(".thread-log")).toContainText("Still here");
  await button(page, "Close connection").click();
  await button(page.getByRole("dialog"), "Close connection").click();
  await link(page, "Check my readiness").click();
  await button(page, "Return to setup").click();
  await expect(page.locator("main h1")).not.toHaveText("Still looking");
  await button(
    page,
    "My intent is current and I can meet within 14 days",
  ).click();
  await expect(page.locator("main h1")).toHaveText("Still looking");
});

test("M4-04 About me controls change and forget venue settings without changing matching", async ({
  page,
}) => {
  const { id, a, d } = await connect();
  const path = `connections/${id}/outcomes` as const;
  const before = await a.get("me/candidates");
  const attendance = await a.post(path, {
    action: "attendance",
    attendance: "yes",
    met_on: "2027-02-08",
    expected_revision: 0,
  });
  const feedback = await a.post(path, {
    action: "feedback",
    again: "no",
    impression: "The room was too loud.",
    expected_revision: attendance.revision,
  });
  await a.post(path, {
    action: "approve",
    quiet: "prefer",
    expected_revision: feedback.revision,
  });
  await open(page, "A", "/me");
  const region = page
    .locator("section")
    .filter({ hasText: "Your venue preference" });
  await expect(region).toContainText("Show quieter places first");
  for (const choice of ["Change venue preference", "Forget venue preference"]) {
    await button(page, choice).click();
    await button(page.getByRole("dialog"), choice).click();
    if (choice.startsWith("Change"))
      await expect(region).toContainText("Suggest quiet places only");
  }
  await expect(region).toHaveCount(0);
  await page.reload();
  await expect(page.locator("main h1")).toHaveText("About me");
  await expect(region).toHaveCount(0);
  expect(await a.get(path)).toMatchObject({
    quiet: null,
    impression: null,
    again: "no",
  });
  expect((await d.get(path)).again).toBeNull();
  expect(await a.get("me/candidates")).toEqual(before);
});
