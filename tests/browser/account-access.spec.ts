import { mkdir } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";
import axe from "axe-core";
import { advance, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async () => {
  await reset();
  await member("A", false);
});
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const press = async (page: Page, label: string) =>
  button(dialog(page), label).press("Enter");

async function inspect(page: Page, name: string) {
  const panel = dialog(page);
  await expect(panel).toBeVisible();
  expect(await panel.innerHTML()).not.toMatch(
    /[\da-f]{64}|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}/i,
  );
  for (const width of [1280, 749, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      const measured = await panel.evaluate(async (el, scale) => {
        const root = document.documentElement;
        root.style.fontSize = scale;
        await document.fonts.ready;
        return {
          page: root.scrollWidth > innerWidth,
          dialog: el.scrollWidth > el.clientWidth,
          small: [...el.querySelectorAll("button,select")].flatMap(
            (control) => {
              const { width, height } = control.getBoundingClientRect();
              return width < 44 || height < 44
                ? [{ width, height, name: control.textContent }]
                : [];
            },
          ),
        };
      }, size);
      expect(measured, `${name} ${width}px and ${size}`).toEqual({
        page: false,
        dialog: false,
        small: [],
      });
    }
  }
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await page.screenshot({ path: `.local/inspection/m23-${name}.png` });
}
async function recover(page: Page) {
  await page.goto(`${url}/join`);
  await expect(button(page, "Recover account")).toBeVisible();
  await button(page, "Recover account").press("Enter");
  await expect(dialog(page).getByLabel("Fictional member")).toHaveValue("A");
}

async function access(page: Page) {
  await login(page.request, "A");
  await page.goto(`${url}/me`);
  await expect(button(page, "Sign-in and devices")).toBeVisible();
  await button(page, "Sign-in and devices").press("Enter");
  await expect(
    dialog(page).getByRole("heading", { name: "Active devices" }),
  ).toBeVisible();
}

test("FG-01 recover a lost session through the simulated inbox and open private device history", async ({
  page,
  browser,
}) => {
  const lost = await browser.newPage();
  try {
    await login(lost.request, "A");
    await recover(page);
    await inspect(page, "request");
    await press(page, "Request recovery link");
    await expect(
      dialog(page).getByText("Check your simulated inbox"),
    ).toBeFocused();
    await inspect(page, "inbox");
    await press(page, "Open simulated link");
    await expect(
      dialog(page).getByText("Sign in on this device?"),
    ).toBeFocused();
    await inspect(page, "recover");
    await press(page, "Recover and sign in");
    await expect(page).toHaveURL(`${url}/me#access`);
    await expect(dialog(page)).toContainText("Account recovered");
    await expect(dialog(page)).toContainText("This device");
    await expect(button(dialog(page), "Sign out device")).toHaveCount(0);
    await inspect(page, "recovered");
    await page.reload();
    await expect(dialog(page)).toContainText("Account recovered");
    await page.keyboard.press("Escape");
    await expect(button(page, "Sign-in and devices")).toBeFocused();
    await lost.goto(`${url}/me`);
    await expect(button(lost, "Start as member A")).toBeVisible();
  } finally {
    await lost.close();
  }
});
test("FG-01 verify both contacts and review private history", async ({
  page,
}) => {
  await access(page);
  // Done restores focus on the next frame. Verify that handoff before
  // sending Enter to the next private action.
  const summary = dialog(page).getByText(
    /These fictional contacts stay private/,
  );
  await expect(dialog(page)).toContainText("m•••01@example.invalid");
  await press(page, "Change email");
  await expect(dialog(page)).not.toContainText("m•••11@example.invalid");
  await press(page, "Confirm current email");
  await expect(dialog(page)).toContainText("m•••11@example.invalid");
  await press(page, "Verify new email");
  await expect(dialog(page)).toContainText("Email changed");
  await press(page, "Done");
  await expect(summary).toBeFocused();
  await expect(dialog(page)).toContainText("m•••11@example.invalid");
  await press(page, "Change phone");
  await inspect(page, "current");
  await press(page, "Confirm current phone");
  await expect(dialog(page)).toContainText("0111");
  await inspect(page, "replacement");
  await press(page, "Verify new phone");
  await expect(dialog(page).getByText("Phone changed")).toBeFocused();
  await press(page, "Done");
  await expect(summary).toBeFocused();
  await expect(dialog(page)).toContainText("0111");
  await expect(dialog(page)).toContainText("Your sign-in details changed");
  await expect(dialog(page)).toContainText("Sign-in history");
  await press(page, "Report unfamiliar activity");
  await press(page, "Report sign-in");
  await expect(dialog(page)).toContainText("Report saved");
});
test("FG-01 revoke one session from a second device", async ({
  page,
  browser,
}) => {
  const second = await browser.newPage();
  try {
    await login(second.request, "A");
    await access(page);
    await inspect(page, "devices");
    await press(page, "Sign out device");
    await inspect(page, "sign-out");
    await press(page, "Cancel");
    await press(page, "Sign out device");
    await press(page, "Confirm sign-out");
    await expect(dialog(page)).toContainText("Device signed out");
    await second.goto(`${url}/me`);
    await expect(button(second, "Start as member A")).toBeVisible();
  } finally {
    await second.close();
  }
});

test("FG-01 every other device must sign in again after sign-out, and the current session stays active", async ({
  page,
  browser,
}) => {
  const first = await browser.newPage(),
    second = await browser.newPage();
  try {
    await login(first.request, "A");
    await login(second.request, "A");
    await access(page);
    await expect(button(dialog(page), "Sign out device")).toHaveCount(2);
    await press(page, "Sign out other devices");
    await press(page, "Confirm sign-out");
    await expect(dialog(page)).toContainText("Other devices signed out");
    await press(page, "Done");
    await expect(button(dialog(page), "Sign out device")).toHaveCount(0);
    await expect(dialog(page)).toContainText("Remote sign-out");
    for (const other of [first, second]) {
      await other.goto(`${url}/me`);
      await expect(button(other, "Start as member A")).toBeVisible();
    }
  } finally {
    await first.close();
    await second.close();
  }
});

test("FG-01 unavailable and known members get the same recovery response, and review grants no sign-in", async ({
  page,
}) => {
  await recover(page);
  await press(page, "Request recovery link");
  await expect(button(dialog(page), "Open simulated link")).toBeVisible();
  const known = await dialog(page).innerText();
  await page.keyboard.press("Escape");
  await expect(button(page, "Recover account")).toBeFocused();
  await button(page, "Recover account").press("Enter");
  await dialog(page).getByLabel("Fictional member").selectOption("K");
  await press(page, "Request recovery link");
  await expect(button(dialog(page), "Open simulated link")).toBeVisible();
  expect(await dialog(page).innerText()).toBe(known);
  await press(page, "Open simulated link");
  await expect(dialog(page)).toContainText(
    "This request is no longer available",
  );
  await press(page, "Start over");
  await dialog(page).getByLabel("Fictional member").selectOption("A");
  await press(page, "Request recovery link");
  await press(page, "Request human review");
  await expect(dialog(page)).toContainText("Review requested");
  await inspect(page, "review");
  await press(page, "Done");
  await page.reload();
  await expect(button(page, "Start as member A")).toBeVisible();
});

test("FG-01 a dropped inbox reply and expired proof both allow safe recovery from scratch", async ({
  page,
}) => {
  await recover(page);
  await press(page, "Request recovery link");
  await expect(button(dialog(page), "Open simulated link")).toBeVisible();
  await page.route("**/me/recovery", (route) => route.abort(), { times: 1 });
  await press(page, "Open simulated link");
  await expect(dialog(page)).toContainText("We couldn’t confirm the result");
  await press(page, "Reload");
  await expect(button(page, "Recover account")).toBeVisible();
  await button(page, "Recover account").press("Enter");
  await press(page, "Request recovery link");
  await press(page, "Open simulated link");
  await expect(button(dialog(page), "Recover and sign in")).toBeVisible();
  await advance(601);
  await press(page, "Recover and sign in");
  await expect(dialog(page)).toContainText(
    "This request is no longer available",
  );
  await inspect(page, "expired");
  await press(page, "Start over");
  await press(page, "Request recovery link");
  await press(page, "Open simulated link");
  await press(page, "Recover and sign in");
  await expect(dialog(page)).toContainText("Account recovered");
});

test("FG-01 closing or losing a contact check preserves the previous contact and masks the panel offline", async ({
  page,
}) => {
  await access(page);
  await press(page, "Change phone");
  await press(page, "Confirm current phone");
  await expect(dialog(page)).toContainText("0111");
  await press(page, "Cancel");
  await expect(dialog(page)).toContainText("0101");
  await press(page, "Change phone");
  await press(page, "Confirm current phone");
  await expect(button(dialog(page), "Verify new phone")).toBeVisible();
  await advance(601);
  await press(page, "Verify new phone");
  await expect(dialog(page)).toContainText(
    "This request is no longer available",
  );
  await press(page, "Start over");
  await expect(dialog(page)).toContainText("0101");
  await page.context().setOffline(true);
  try {
    await expect(dialog(page)).toContainText("Check your connection");
    await expect(dialog(page)).not.toContainText("0101");
  } finally {
    await page.context().setOffline(false);
  }
  await expect(dialog(page)).toContainText("0101");
});

test("FG-01 leaving while the simulated inbox is loading cancels the pending change", async ({
  page,
}) => {
  await access(page);
  await press(page, "Change phone");
  await press(page, "Confirm current phone");
  await expect(button(dialog(page), "Verify new phone")).toBeVisible();
  let deliver = () => {};
  const paused = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route(
    "**/me/contact",
    async (route) => {
      await paused;
      await route.continue();
    },
    { times: 1 },
  );
  const inbox = page.waitForRequest("**/me/contact");
  try {
    await press(page, "Verify new phone");
    await inbox;
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
  } finally {
    deliver();
  }
  await expect(button(page, "Sign-in and devices")).toBeEnabled();
  await button(page, "Sign-in and devices").press("Enter");
  await expect(dialog(page)).toContainText("0101");
  await expect(dialog(page)).not.toContainText("Phone changed");
});

test("FG-01 a stale sign-out confirmation refreshes the list without targeting another device", async ({
  page,
  browser,
}) => {
  const other = await browser.newPage();
  try {
    await login(other.request, "A");
    await other.goto(`${url}/me`);
    await access(page);
    await press(page, "Sign out device");
    await button(other, "Sign out").click();
    await expect(button(other, "Start as member A")).toBeVisible();
    await press(page, "Confirm sign-out");
    await expect(dialog(page)).toContainText("Your devices have changed");
    await press(page, "Start over");
    await expect(button(dialog(page), "Sign out device")).toHaveCount(0);
    await expect(dialog(page)).toContainText("This device");
  } finally {
    await other.close();
  }
});
