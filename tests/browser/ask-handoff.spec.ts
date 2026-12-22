import { readFile, writeFile, mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { member, reset } from "../helpers";
import { connect } from "../connect";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
const opener = "Would you like to compare our favorite Saturday books?";
const chat = "Help me start a conversation.";
const plan = "Could we do Thursday after six?";
async function ask(page: Page, text: string) {
  await page.getByRole("button", { name: "Ask Shero", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Ask Shero" });
  await dialog
    .getByRole("textbox", { name: "Ask Shero", exact: true })
    .fill(text);
  await dialog.getByRole("button", { name: "Ask", exact: true }).click();
  if (text === chat) await dialog.getByLabel("Private draft").fill(opener);
  if (text === plan) {
    const dates = dialog.getByLabel("When in DC?");
    const date = dates.locator("option").filter({ hasText: /Thu, Feb 11/ });
    await expect(date).toHaveCount(1);
    await dates.selectOption({ label: await date.innerText() });
    await dialog.getByLabel("Where?").selectOption({ label: "Central DC" });
  }
  return dialog;
}
async function visit(page: Page, path: string) {
  await login(page.request, "A");
  await page.goto(url + path);
}
for (const path of ["/home", "/connection"]) {
  test(`J07 · edited draft enters the empty composer only from ${path}`, async ({
    page,
  }) => {
    await reset();
    const { a, id, d } = await connect();
    await visit(page, path);
    const dialog = await ask(page, chat);
    await dialog
      .getByRole("button", { name: "Use as a draft" })
      .click({ timeout: 2500 });
    const box = page.getByLabel("Message", { exact: true });
    await expect(box).toHaveValue(opener);
    await expect(box).toBeFocused();
    await expect(page).toHaveURL(`${url}/connection`);
    expect((await a.get(`connections/${id}/messages`)).messages).toEqual([]);
    expect((await d.get(`connections/${id}/messages`)).messages).toEqual([]);
    expect(
      await page.evaluate(() =>
        JSON.stringify([localStorage, sessionStorage, history.state]),
      ),
    ).not.toContain(opener);
    if (path === "/home") await capture(page, "composer");
    await page.reload();
    await expect(box).toHaveValue("");
  });
}
for (const path of ["/home", "/connection"]) {
  test(`J08 · review Thursday and Central DC alongside previous availability from ${path}`, async ({
    page,
  }) => {
    await reset();
    const { a, id, d } = await connect();
    const route = `connections/${id}/plans` as const;
    const current = await a.get(route);
    const first = current.windows[0];
    const before = await a.post(route, {
      action: "offer",
      expected_revision: current.revision,
      windows: [first.id],
      zones: ["west"],
    });
    const peer = await d.get(route);
    await visit(page, path);
    const dialog = await ask(page, plan);
    await dialog.getByRole("button", { name: "Review availability" }).click();
    const form = page.getByRole("region", { name: "Make a plan" });
    await expect(
      form.getByRole("heading", { name: "Make a plan" }),
    ).toBeFocused();
    await expect(form).toContainText(/Unsaved · Thu, Feb 11/);
    await expect(form.getByLabel("Central DC", { exact: true })).toBeChecked();
    await expect(form.getByLabel("West DC", { exact: true })).toBeChecked();
    await expect(form.getByLabel(/Thu, Feb 11/)).toBeChecked();
    await expect(form.getByLabel(first.label, { exact: true })).toBeChecked();
    await expect(
      form.getByRole("button", { name: "Save availability" }),
    ).toBeEnabled();
    expect(await a.get(route)).toEqual(before);
    expect(await d.get(route)).toEqual(peer);
    if (path === "/home") await capture(page, "availability");
    await form.getByRole("button", { name: "Cancel edit" }).click();
    expect(await a.get(route)).toEqual(before);
    expect(await d.get(route)).toEqual(peer);
  });
}
test("J08 · changed plan revision prevents handoff into a new offer", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  const route = `connections/${id}/plans` as const;
  const current = await a.get(route);
  await visit(page, "/home");
  const dialog = await ask(page, plan);
  const saved = await a.post(route, {
    action: "offer",
    expected_revision: current.revision,
    windows: [current.windows[0].id],
    zones: ["east"],
  });
  await dialog.getByRole("button", { name: "Review availability" }).click();
  await expect(dialog).toContainText(/plans changed|latest information/);
  await expect(
    dialog.getByRole("button", { name: "Review availability" }),
  ).toHaveCount(0);
  await expect(page).toHaveURL(`${url}/home`);
  expect(await a.get(route)).toEqual(saved);
});
test("J08 · a draft never silently replaces an edit already open", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  const route = `connections/${id}/plans` as const;
  const before = await a.get(route);
  await visit(page, "/connection");
  await page.getByRole("button", { name: "Choose times and places" }).click();
  await page.getByLabel("East DC", { exact: true }).check();
  const dialog = await ask(page, plan);
  await dialog.getByRole("button", { name: "Review availability" }).click();
  await expect(dialog).toContainText("current plan edits");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByLabel("East DC", { exact: true })).toBeChecked();
  await expect(
    page.getByLabel("Central DC", { exact: true }),
  ).not.toBeChecked();
  expect(await a.get(route)).toEqual(before);
});
test("J07 · closed connection drops a stale draft and keeps it out of messages", async ({
  page,
}) => {
  await reset();
  const { d, id } = await connect();
  await visit(page, "/home");
  const dialog = await ask(page, chat);
  await d.post(`connections/${id}/close`, {});
  await dialog.getByRole("button", { name: "Use as a draft" }).click();
  await expect(dialog).toContainText(
    /verify this conversation|latest information/,
  );
  await expect(dialog.getByLabel("Private draft")).toHaveCount(0);
  await expect(page).toHaveURL(`${url}/home`);
  await page.goto(`${url}/connection`);
  await expect(page.locator("main")).not.toContainText(opener);
  await expect(page.getByLabel("Message", { exact: true })).toHaveCount(0);
});
test("J07 · a switched identity cannot receive the same pair’s draft", async ({
  page,
}) => {
  await reset();
  const { d, id } = await connect();
  await visit(page, "/home");
  const dialog = await ask(page, chat);
  await page.context().clearCookies();
  await login(page.request, "D");
  await dialog.getByRole("button", { name: "Use as a draft" }).click();
  await expect(page).toHaveURL(/\/join/);
  await page.goto(`${url}/connection`);
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("");
  expect((await d.get(`connections/${id}/messages`)).messages).toEqual([]);
});
test("J11 · review goes to the pause control and then the private choices", async ({
  page,
}) => {
  await reset();
  const { a } = await connect();
  await visit(page, "/home");
  let dialog = await ask(page, "Can I pause?");
  await dialog.getByRole("link", { name: "Review pause options" }).click();
  const target = page.locator("#pause-choices");
  await expect(target).toBeFocused();
  await expect(target).toHaveText("Pause search");
  await capture(page, "pause");
  expect((await a.get("me/home")).search).not.toBe("paused");
  await a.post("me/pause", {});
  await page.goto(`${url}/connection`);
  dialog = await ask(page, "Can I pause?");
  await dialog.getByRole("link", { name: "Review pause options" }).click();
  await expect(
    page.getByRole("region", { name: "Pause choices" }),
  ).toBeFocused();
  expect((await a.get("me/home")).search).toBe("paused");
});
async function capture(page: Page, name: string) {
  if (page.context().browser()?.browserType().name() === "chromium") {
    await page.waitForTimeout(550);
    await page.screenshot({ path: `.local/ask-handoff/${name}.png` });
  }
}

// Compare identical unsaved availability from Home. Each completed input
// (including a select) counts once. Do not include login, exit or reset.
test("J08 · both routes reach the same unsaved availability", async ({
  page,
  browserName,
}) => {
  await reset();
  const { a, id, d } = await connect();
  const route = `connections/${id}/plans` as const;
  const current = await a.get(route);
  const before = await a.post(route, {
    action: "offer",
    expected_revision: current.revision,
    windows: [current.windows[0].id],
    zones: ["west"],
  });
  const peer = await d.get(route);
  await visit(page, "/home");
  const collect = async () => {
    const form = page.getByRole("region", { name: "Make a plan" });
    await expect(
      form.getByRole("button", { name: "Save availability" }),
    ).toBeEnabled();
    await expect(form.getByLabel(/Thu, Feb 11/)).toBeChecked();
    await expect(form.getByLabel("Central DC", { exact: true })).toBeChecked();
    expect(await a.get(route)).toEqual(before);
    expect(await d.get(route)).toEqual(peer);
    return form.locator("label:has(input:checked)").allTextContents();
  };
  const counts = { direct: 0, assisted: 0, fullySpecified: 0 };
  const act = async (path: keyof typeof counts, action: Promise<unknown>) => {
    await action;
    counts[path]++;
  };
  await act(
    "direct",
    page.getByRole("link", { name: "Open connection" }).click(),
  );
  await act(
    "direct",
    page.getByRole("link", { name: "Plan together" }).click(),
  );
  await act(
    "direct",
    page.getByRole("button", { name: "Edit availability" }).click(),
  );
  await act("direct", page.getByLabel("Central DC", { exact: true }).check());
  await act("direct", page.getByLabel(/Thu, Feb 11/).check());
  const baseline = await collect();
  expect(baseline).toHaveLength(4);

  await page.goto(`${url}/home`);
  await act(
    "assisted",
    page.getByRole("button", { name: "Ask Shero", exact: true }).click(),
  );
  const dialog = page.getByRole("dialog", { name: "Ask Shero" });
  await act(
    "assisted",
    dialog.getByRole("textbox", { name: "Ask Shero" }).fill(plan),
  );
  await act(
    "assisted",
    dialog.getByRole("button", { name: "Ask", exact: true }).click(),
  );
  const dates = dialog.getByLabel("When in DC?");
  const selected = await dates
    .locator("option")
    .filter({ hasText: /Thu, Feb 11/ })
    .innerText();
  await act("assisted", dates.selectOption({ label: selected }));
  await act(
    "assisted",
    dialog.getByLabel("Where?").selectOption({ label: "Central DC" }),
  );
  await act(
    "assisted",
    dialog.getByRole("button", { name: "Review availability" }).click(),
  );
  expect(await collect()).toEqual(baseline);

  const fullySpecifiedPrompt =
    "Could we meet Thursday, February 11 at 6 pm in Central DC?";
  await page.goto(`${url}/home`);
  await act(
    "fullySpecified",
    page.getByRole("button", { name: "Ask Shero", exact: true }).click(),
  );
  await act(
    "fullySpecified",
    dialog
      .getByRole("textbox", { name: "Ask Shero" })
      .fill(fullySpecifiedPrompt),
  );
  await act(
    "fullySpecified",
    dialog.getByRole("button", { name: "Ask", exact: true }).click(),
  );
  await expect(dates.locator("option:checked")).toHaveText(selected);
  await expect(dialog.getByLabel("Where?")).toHaveValue("central");
  await expect(dialog).not.toContainText("Choose a date");
  await expect(page).toHaveURL(`${url}/home`);
  await capture(page, "prefilled");
  await act(
    "fullySpecified",
    dialog.getByRole("button", { name: "Review availability" }).click(),
  );
  expect(await collect()).toEqual(baseline);
  expect(counts).toEqual({ direct: 5, assisted: 6, fullySpecified: 4 });
  const dir = ".local/ask-handoff";
  await mkdir(dir, { recursive: true });
  await writeFile(
    `${dir}/${browserName}.json`,
    `${JSON.stringify(
      {
        build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
        browserName,
        synthetic: true,
        journey: "J08",
        endpoint:
          "Same four selections in the unsaved availability form from Home",
        scope:
          "A click, complete text entry or select counts once. Login, exit and reset excluded.",
        ...counts,
        fullySpecifiedPrompt,
        confirmed: 0,
        serviceStateUnchanged: true,
      },
      null,
      2,
    )}\n`,
  );
});

test("J08 · no window opens the real planning heading from Home and in chat", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  const route = `connections/${id}/plans` as const;
  const before = await a.get(route);
  await visit(page, "/home");
  for (const start of ["/home", "/connection"]) {
    expect(new URL(page.url()).pathname).toBe(start);
    const dialog = await ask(page, "Could we meet February 11 at 2 pm?");
    await expect(dialog).toContainText("No available window");
    await dialog.getByRole("link", { name: "Plan together" }).click();
    await expect(dialog).not.toBeVisible();
    const title = page.locator("#plan-heading");
    await expect(title).toBeFocused();
    await expect(title).toBeInViewport();
    await page.getByLabel("Message", { exact: true }).focus();
  }
  expect(await a.get(route)).toEqual(before);
});
const reportQuestion = "I need to report someone.";
test("J13 · Report reaches evidence for open and closed connections, including from Safety Center", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  await visit(page, "/home");
  for (const state of ["Open", "Closed"]) {
    if (state === "Closed") {
      await a.post(`connections/${id}/close`, {});
      await page.goto(`${url}/help/safety`);
    }
    const dialog = await ask(page, reportQuestion);
    const report = dialog.getByRole("link").first();
    await expect(report).toHaveAccessibleName("Report a concern");
    await report.click();
    await expect(dialog).not.toBeVisible();
    const choices = page.locator("#connection-reports");
    await expect(choices).toBeFocused();
    await expect(choices).toContainText(`Member D · ${state}`);
    const open = choices.getByRole("button", { name: "Report", exact: true });
    await expect(open).toBeInViewport();
    if (page.context().browser()?.browserType().name() === "chromium")
      await page.screenshot({
        path: `.local/ask-handoff/report-${state.toLowerCase()}.png`,
      });
    await open.click();
    await expect(
      page.getByRole("dialog", { name: "Report this connection" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
  }
  const safety = await ask(page, "I need to block someone.");
  await safety.getByRole("link", { name: "Block a member" }).click();
  await expect(page.locator("#block-accounts")).toBeFocused();
});
test("J13 · before setup the category form is reachable without a missing block target", async ({
  page,
}) => {
  await reset();
  await visit(page, "/home");
  const dialog = await ask(page, reportQuestion);
  await expect(dialog).toContainText("category");
  await expect(
    dialog.getByRole("link", { name: "Block a member" }),
  ).toHaveCount(0);
  await dialog.getByRole("link", { name: "Report a concern" }).click();
  await expect(page.locator("#report-concern")).toBeFocused();
  const concern = page.getByRole("combobox", { name: "Concern", exact: true });
  await expect(concern).toBeInViewport();
  await member("A", false);
  await page.goto(`${url}/home`);
  const again = await ask(page, reportQuestion);
  await again.getByRole("link", { name: "Report a concern" }).click();
  await expect(page.locator("#report-concern")).toBeFocused();
  await expect(concern).toBeInViewport();
});
