import { expect, test } from "@playwright/test";
import { apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

test("FG-18 help follows service hours without exposing the duty roster or losing safety access", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    await login(page.request, "A");
    await page.goto(`${url}/help`);
    await expect(page.getByText("Simulated hours · All day")).toBeVisible();
    const support = apiFor("support");
    const { settings, revision } = await support.get("operations/admin");
    await support.post("operations/admin", {
      ...settings,
      action: "settings",
      expected_revision: revision,
      opens: 9,
      closes: 18,
      releases: false,
    });
    await expect(
      page.getByText("Simulated hours · 09:00–18:00 DC time"),
    ).toBeVisible({ timeout: 9000 });
    await expect(page.getByText(/Admissions, introductions/)).toBeVisible();
    await expect(page.locator("main")).not.toContainText(
      /reviewer 1|primary responder|backup responder/i,
    );
    await expect(page.getByText(/There are no staffed hours/)).toBeVisible();
    for (const width of [320, 411, 749]) {
      await page.setViewportSize({ width, height: 780 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page
      .getByRole("link", { name: "Safety Center", exact: true })
      .click();
    await expect(page).toHaveURL(/help\/safety/);
  } finally {
    await stop(web);
  }
});
