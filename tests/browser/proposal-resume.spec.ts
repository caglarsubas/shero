import { mkdir } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { connect, offered } from "../connect";
import { advance, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(() => reset());

const yes = "I’d like to meet";
const question = "Would you like to meet?";
const explanation = "Your review closed when you left. No answer was sent.";
const closed = "This introduction has closed.";
const title = (page: Page) => page.locator("main h1");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function open(page: Page, path = "/proposal") {
  await login(page.request, "A");
  await page.goto(url + path);
  await expect(title(page)).toBeVisible();
}

// Dispatch the browser transitions in one task. The page must be masked
// before suspension, even if the browser freezes without another frame.
async function background(page: Page, hidden: boolean) {
  return page.evaluate((hidden) => {
    if (hidden)
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
    else Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    return document.querySelector("main")?.textContent;
  }, hidden);
}

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function waitForCheck(page: Page) {
  const { promise, resolve } = gate();
  await page.route("**/me/introductions", async (route) => {
    await promise;
    await route.continue();
  });
  return resolve;
}

test("M14 app switch dismisses a pending pass and explains the fresh deadline without a decision", async ({
  page,
}) => {
  const { a, d } = await offered();
  const before = await a.get("me/introductions");
  const other = await d.get("me/introductions");
  await open(page);
  await page.getByRole("link", { name: "Review my decision" }).click();
  await expect(page).toHaveURL(/#your-decision$/);
  await button(page, "Pass").click();
  await page.getByLabel("Private reason").selectOption("timing");
  const release = await waitForCheck(page);
  try {
    expect(await background(page, true)).not.toMatch(/Member D|Pass|Timing/);
    await background(page, false);
    await expect(page.getByText("Checking the latest status…")).toBeVisible();
    await expect(page.locator("dialog, main article, main time")).toHaveCount(
      0,
    );
    await expect(button(page, yes)).toHaveCount(0);
  } finally {
    release();
  }
  await expect(title(page)).toHaveText(question);
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveAccessibleDescription(/No answer was sent/);
  await expect(page).toHaveURL(`${url}/proposal`);
  await expect(page.getByText(explanation)).toBeInViewport({ ratio: 1 });
  await expect(title(page)).toBeInViewport({ ratio: 1 });
  await expect(page.locator("main time")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: ".local/inspection/m14-offer-resumed.png" });
  expect(await a.get("me/introductions")).toEqual(before);
  expect(await d.get("me/introductions")).toEqual(other);
  await button(page, "Pass").click();
  await expect(page.getByLabel("Private reason")).toHaveValue("");
  await button(page, "Cancel").click();
  await expect(page.getByText(explanation)).toHaveCount(0);
});

test("M14 pagehide masks a decision before the visibility event and a restored history page checks identity again", async ({
  page,
}) => {
  await offered();
  await open(page);
  await button(page, "Pass").click();
  const masked = await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pagehide", { persisted: true }),
    );
    return document.querySelector("main")?.textContent;
  });
  expect(masked).not.toMatch(/Member D|Pass|timing/i);
  await expect(page.locator("dialog,main article")).toHaveCount(0);
  await advance(48 * 3600);
  const session = page.waitForRequest("**/api/v1/session");
  await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
  });
  await session;
  await expect(title(page)).toHaveText(closed);
  await expect(page.locator("main")).not.toContainText(
    /Member D|timing|answer/i,
  );
});

test("M14 retry after a failed return reads only the latest offer and keeps safety reachable", async ({
  page,
}) => {
  const { a, proposal } = await offered();
  await open(page);
  await button(page, "Pass").click();
  await background(page, true);
  await a.post(`proposals/${proposal.id}/decisions`, { decision: "accept" });
  await page.route("**/me/introductions", (route) => route.abort());
  await background(page, false);
  const retry = button(page, "Try again");
  await expect(retry).toBeFocused();
  await expect(page.getByRole("link", { name: "Safety Center" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/Member D|Timing|saved/);
  await page.screenshot({ path: ".local/inspection/m14-offer-retry.png" });
  await page.unroute("**/me/introductions");
  await retry.press("Enter");
  await expect(title(page)).toHaveText("Your answer is saved");
  await expect(title(page)).toBeFocused();
  await expect(button(page, "Withdraw")).toBeVisible();
  await expect(page.getByText(explanation)).toHaveCount(0);
});

test("M14 a late successful yes cannot show the old offer across a background expiry", async ({
  page,
}) => {
  const { a, d } = await offered();
  await open(page);
  const sent = gate();
  const delivery = gate();
  let writes = 0;
  await page.route("**/proposals/*/decisions", async (route) => {
    writes++;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    sent.resolve();
    await delivery.promise;
    await route.fulfill({ response });
  });
  await button(page, yes).click();
  await sent.promise;
  await background(page, true);
  await advance(48 * 3600);
  const resume = await waitForCheck(page);
  try {
    await background(page, false);
    const reply = page.waitForResponse("**/proposals/*/decisions");
    delivery.resolve();
    await reply;
    await expect(page.getByText("Checking the latest status…")).toBeVisible();
    await expect(page.locator("main")).not.toContainText(
      /Member D|Your answer is saved/,
    );
  } finally {
    resume();
    delivery.resolve();
  }
  await expect(title(page)).toHaveText(closed);
  await expect(title(page)).toBeFocused();
  expect(writes).toBe(1);
  expect((await a.get("me/introductions")).proposal?.state).toBe("closed");
  expect((await d.get("me/introductions")).proposal?.state).toBe("closed");
});

test("M14 connected drafts remain local and hidden until the same connection is verified", async ({
  page,
}) => {
  const { a, id } = await connect();
  await open(page, "/connection");
  const draft = page.getByLabel("Message", { exact: true });
  const text = "Would Monday work?";
  await draft.fill(text);
  const resume = await waitForCheck(page);
  try {
    await background(page, true);
    await background(page, false);
    await expect(title(page)).toHaveText("Checking your introduction");
    await expect(draft).not.toBeVisible();
    await expect(page.getByText("Chat with member D")).not.toBeVisible();
  } finally {
    resume();
  }
  await expect(draft).toBeVisible();
  await expect(draft).toHaveValue(text);
  expect((await a.get(`connections/${id}/messages`)).messages).toEqual([]);
});
