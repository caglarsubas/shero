import { mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { seedPool } from "../../packages/db/pairing";
import { apiFor, reset, member } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let server: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  server = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(server));
test.beforeEach(async () => reset());
const section = (p: Page) => p.getByRole("region", { name: "Search setup" });
const join = (p: Page) =>
  p.getByRole("button", { name: /My intent is current/ });
async function inspect(page: Page, state: string) {
  const setup = section(page);
  await expect(setup.getByText("Next step", { exact: true })).toHaveCount(1);
  await expect(join(page)).toHaveCount(0);
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      expect(
        await setup.evaluate(async (el, size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return (
            document.documentElement.scrollWidth === innerWidth &&
            [...el.querySelectorAll("a")].every(
              (a) => a.getBoundingClientRect().height >= 44,
            )
          );
        }, size),
      ).toBe(true);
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
  await page.screenshot({
    path: `.local/inspection/m9-setup-${state}.png`,
    fullPage: true,
  });
}

test("M9 Home separates missing answers, matching permission, photo checks and settings from the report", async ({
  page,
}) => {
  const a = await member("A", true);
  const { id } = await a.post("interviews", {});
  const response = await a.post(`interviews/${id}/turns`, {
    text: "I can travel 20 minutes. Keep ROUTE-X private.",
    mode: "text",
    client_turn_id: crypto.randomUUID(),
  });
  await a.post(`interviews/${id}/finish`, {
    request_private_report: true,
    expected_interview_revision: response.revision,
  });
  const before = await a.get("me/profile");
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  const panel = section(page);
  await expect(panel.getByText("No answer", { exact: true })).toHaveCount(2);
  await expect(panel.getByText("Check answer", { exact: true })).toHaveCount(1);
  await expect(panel).not.toContainText(/ROUTE-X|20 minutes/);
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "queued",
  );
  const alert = page.getByRole("link", { name: "Optional ready alert" });
  const report = page.getByRole("link", { name: "My report" });
  const gap = async () => {
    const [a, b] = await Promise.all([
      alert.boundingBox(),
      report.boundingBox(),
    ]);
    if (!a || !b) throw Error("Missing report actions");
    return Math.max(b.x - (a.x + a.width), b.y - (a.y + a.height));
  };
  await page.setViewportSize({ width: 320, height: 844 });
  await expect.poll(gap).toBeGreaterThanOrEqual(6);
  await inspect(page, "missing");
  const details = panel.getByRole("link", { name: "Review my details" });
  await expect(details).toHaveAttribute("href", "/review#essentials");
  await details.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Your essentials" }),
  ).toBeFocused();
  expect(await a.get("me/profile")).toEqual(before);
});

test("M9 Home pinpoints a time and travel conflict, then waits for explicit readiness", async ({
  page,
}) => {
  await seedPool();
  const a = apiFor("A");
  const current = await a.get("me/candidates");
  await a.post("me/candidates", {
    expected_profile_revision: current.profile_revision,
    settings: {
      ...current.settings,
      windows: ["sat_evening"],
      home_zone: "east",
      zones: ["west"],
    },
  });
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  const setup = section(page);
  await expect(setup).toContainText("None of your chosen times");
  await expect(setup).toContainText("None of your chosen areas");
  await expect(setup).not.toContainText(
    /ROUTE-X|Saturday|east|west|30 minutes/i,
  );
  await inspect(page, "conflict");
  await setup.getByRole("link", { name: "Meeting preferences" }).click();
  await page.getByRole("checkbox", { name: "Central DC" }).check();
  await page.getByRole("checkbox", { name: "Monday 6–8 pm" }).check();
  await page.getByRole("button", { name: "Review preferences" }).click();
  await page
    .getByRole("button", { name: "Confirm and allow matching" })
    .click();
  await page.getByText("Private preferences saved").waitFor();
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(join(page)).toBeVisible();
  expect((await a.get("me/home")).search).toBe("setup");
  await join(page).click();
  await expect(
    page.getByRole("heading", { name: "Still looking" }),
  ).toBeVisible();
  expect((await a.get("me/home")).search).toBe("looking");
});
