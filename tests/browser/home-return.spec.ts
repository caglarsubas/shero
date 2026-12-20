import { expect, test } from "@playwright/test";
import { offered } from "../connect";
import { reset, advance } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));

for (const moveToHelp of [false, true]) {
  test(`M14 Home hides an expiring offer and ${moveToHelp ? "respects focus on Help" : "announces closure and keeps Safety Center close"}`, async ({
    page,
  }) => {
    await reset();
    const { a, proposal } = await offered();
    await a.post(`proposals/${proposal.id}/decisions`, { decision: "accept" });
    await advance(48 * 3600 - 2);
    await login(page.request, "A");
    await page.goto(`${url}/home`);
    const view = page.getByRole("link", { name: "View introduction" });
    const help = page.getByRole("link", { name: "Help", exact: true });
    const title = page.locator("main h1");
    await expect(title).toHaveText("Your answer is private");
    await view.focus();
    let resolve!: () => void;
    const promise = new Promise<void>((release) => {
      resolve = release;
    });
    await page.route("**/me/home", async (route) => {
      await promise;
      await route.continue();
    });
    try {
      await advance(2);
      await expect(page.getByText("Checking the latest status…")).toBeVisible({
        timeout: 4500,
      });
      await expect(view).toHaveCount(0);
      await expect(page.locator("main")).not.toContainText("Your answer");
      if (moveToHelp) await help.focus();
    } finally {
      resolve();
    }
    await expect(title).toHaveText("This introduction has closed.");
    await expect(moveToHelp ? help : title).toBeFocused();
    const safety = page.getByRole("link", {
      name: "Safety Center",
      exact: true,
    });
    await expect(safety).toBeInViewport();
    await safety.click();
    await expect(
      page.getByRole("button", { name: "Save safety report" }),
    ).toBeEnabled();
    await expect(view).toHaveCount(0);
  });
}
