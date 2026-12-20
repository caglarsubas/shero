import { expect, test } from "@playwright/test";
import { clock, pool, transaction } from "../../packages/db/core";
import { pruneInterviews } from "../../packages/db/interview";
import { seedPool } from "../../packages/db/pairing";
import { apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));

test("M17 a removed requirement needs an explicit current choice before search restarts", async ({
  page,
}) => {
  await seedPool();
  const owner = apiFor("A");
  const profile = await owner.get("me/profile");
  const draft = await owner.post("me/edits/preview", {
    expected_profile_revision: profile.profile_revision,
    text: "I want children.",
  });
  const fact_id = draft.changes[0].fact_id;
  const changed = await owner.post(`me/edits/${draft.edit_id}/confirm`, {
    expected_profile_revision: profile.profile_revision,
    fact_ids: [fact_id],
  });
  await owner.post("me/profile/confirm", {
    expected_profile_revision: changed.profile_revision,
    facts: [
      {
        fact_id,
        strength: "requirement",
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  await pool.query(
    "UPDATE turns SET expires_at=(SELECT instant FROM local_clock) WHERE id=(SELECT source_turn_id FROM facts WHERE id=$1)",
    [fact_id],
  );
  await transaction(async (db) => pruneInterviews(db, await clock(db)));
  await login(page.request, "A");
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto(`${url}/home`);
  const panel = page.getByRole("region", { name: "Before you start looking" });
  const confirm = panel.getByRole("button", { name: /My intent is current/ });
  const choice = panel.getByRole("checkbox", {
    name: /using only my current requirements/,
  });
  await expect(panel).toContainText("A requirement expired.");
  await expect(panel).not.toContainText(/children/i);
  await expect(
    panel.getByRole("link", { name: "Review or add a requirement" }),
  ).toHaveAttribute("href", "/review");
  await expect(choice).not.toBeChecked();
  await expect(confirm).toBeDisabled();
  expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await choice.press("Space");
  await expect(confirm).toBeEnabled();
  await page.reload();
  await expect(choice).not.toBeChecked();
  await expect(confirm).toBeDisabled();
  await choice.press("Space");
  await confirm.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Still looking" }),
  ).toBeVisible();
  expect((await owner.get("me/home")).search).toBe("looking");
});
