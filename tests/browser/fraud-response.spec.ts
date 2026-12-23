import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { runFraud } from "../fold/fraud";
import { reset, apiFor } from "../helpers";
import { connect } from "../connect";
import { dispatchContact } from "../../packages/db/contact";
import { startWeb, stop, login, url } from "../services";
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/m26", { recursive: true });
});
test.afterAll(async () => stop(web));

test("FG-14 independent human decisions and withdrawal of contact", async ({
  page,
  browserName,
}) => {
  const checks = await runFraud(page, {
    touch: async (l) => {
      await l.click();
    },
    capture: async (p, name) => {
      await p.evaluate(async () => document.fonts.ready);
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await p.screenshot({ path: `.local/m26/${browserName}-${name}.png` });
    },
  });
  expect(checks).toHaveLength(7);
});

test.describe("Narrow screen", () => {
  // Set the initial size before the browser opens. Firefox may stall resizing a blank tab.
  test.use({ viewport: { width: 320, height: 667 } });
  test("J13 choose a single message, report and block independently, keep a receipt", async ({
    page,
    browserName,
  }) => {
    await reset();
    const { a, d, id } = await connect();
    await d.post(`connections/${id}/messages`, {
      text: "Please send a gift card.",
    });
    await dispatchContact();
    await d.post(`connections/${id}/messages`, {
      text: "Unrelated conversation",
    });
    await dispatchContact();
    await login(page.request, "A");
    await page.goto(`${url}/help/safety`);
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([
      320, 667,
    ]);
    await expect(
      page.getByText("Asked for money or a sign-in code?"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Report", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Concern").selectOption("scam");
    await dialog.getByRole("button", { name: "Show messages" }).click();
    await dialog.getByRole("checkbox", { name: /gift card/ }).check();
    await expect(
      dialog.getByRole("checkbox", { name: /Block now/ }),
    ).not.toBeChecked();
    await page.screenshot({ path: `.local/m26/${browserName}-report.png` });
    await dialog.getByRole("button", { name: "Save safety report" }).click();
    await expect(page.locator(".response-clock")).toContainText("Response due");
    expect((await a.get("me/controls")).blocked).toEqual([]);
    const staff = apiFor("safety");
    const [report] = (await staff.get("safety/cases")).cases;
    const detail = await staff.get(`safety/cases/${report.id}`);
    expect(detail.messages.map((m) => m.text)).toEqual([
      "Please send a gift card.",
    ]);
    expect((await d.get("me/safety")).actions).toEqual([]);
    await page.addStyleTag({ content: "html{font-size:200%!important}" });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
});
