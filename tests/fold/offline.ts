import { type Page, expect } from "@playwright/test";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function runOffline(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
  obs: object[],
) {
  await reset();
  const { a } = await finishReport(
    [
      "I run on Saturdays.",
      "My commute is 45 minutes. I can travel 30 minutes.",
    ],
    false,
  );
  await a.post("me/consents", { voice: true });
  const before = await a.get("me/profile");
  const checks: string[] = [];
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const click = (name: string) => touch(button(name));
  const dialog = page.getByRole("dialog", { name: "Ask Shero" });
  const transcript = dialog.getByLabel("What I heard");
  const select = dialog.getByRole("combobox");
  const ask = dialog.getByRole("button", { name: "Ask", exact: true });
  const typed = dialog.getByRole("textbox", { name: "Ask Shero", exact: true });
  const routeLeaks: string[] = [];
  const calls: Array<{ text: string; input_mode: string }> = [];
  let reads = 0,
    other = 0;
  await page.goto(url + "/join");
  await click("Start as member A");
  await expect(page.getByRole("navigation", { name: "Member" })).toBeVisible();
  page.on("request", (r) => {
    const p = new URL(r.url()).pathname;
    if (
      /\b(?:root|route)[ +%\-]+(?:20)?x\b/i.test(
        r.url() + " " + (r.postData() ?? ""),
      )
    )
      routeLeaks.push(p);
    if (!p.startsWith("/api/v1/me/") || r.method() !== "POST") return;
    if (p.endsWith("voice/fixture")) reads++;
    else if (p.endsWith("/requests/resolve")) {
      if (!r.postDataJSON().refresh) calls.push(r.postDataJSON());
    } else other++;
  });
  for (const v of ["gb", "us"]) {
    for (const id of ["U07", "U08", "U48"]) {
      const old = calls.length,
        oldReads = reads;
      await click("Ask Shero");
      await click("Start voice");
      await expect(select).toBeFocused();
      await select.selectOption(v + "/" + id);
      await click("Transcribe clip");
      await expect(transcript).toBeEditable({ timeout: 23000 });
      const heard = await transcript.inputValue();
      expect(reads).toBe(oldReads + 1);
      expect(calls.length).toBe(old);
      await expect(
        dialog.getByRole("heading", { name: "Check the transcript" }),
      ).toBeFocused();
      await expect(ask).toBeEnabled();
      await capture(page, v + "-" + id + "-review");
      expect(calls.length).toBe(old);
      await touch(ask);
      const answer = dialog.locator("[data-ask-journey]");
      await expect(answer).toHaveAttribute("data-ask-journey", "J04", {
        timeout: 14500,
      });
      await expect(answer).toContainText(
        id === "U07"
          ? "Nothing about travel limit is shared"
          : "Nothing about running is shared",
      );
      await expect(answer).not.toContainText(/Saturday|45 minutes|commute/);
      await expect(dialog).toContainText("Local LLM · rehearsal");
      expect(calls).toHaveLength(old + 1);
      expect(calls[old]).toMatchObject({ input_mode: "voice", text: heard });
      await capture(page, v + "-" + id + "-reply");
      obs.push({
        voice: v,
        id,
        heard,
        router: "engine",
        journey: "J04",
        askedOnce: true,
        edited: false,
        preApprovalLookups: 0,
      });
      checks.push(
        v +
          " " +
          id +
          " → editable raw first pass, one deliberate private lookup.",
      );
      await click("Close");
    }
  }
  for (const v of ["gb", "us"]) {
    for (const id of ["U12", "U13", "U03", "U53", "U54", "U56"]) {
      const count = reads;
      await click("Ask Shero");
      await click("Start voice");
      await select.selectOption(`${v}/${id}`);
      await click("Transcribe clip");
      await expect(transcript).toBeEditable({ timeout: 23000 });
      const heard = await transcript.inputValue();
      expect(reads).toBe(count + 1);
      if (id === "U12") {
        await expect(
          dialog.getByText("Keep details private", { exact: true }),
        ).toBeFocused();
        await expect(dialog).toContainText("Remove private details");
        await expect(ask).toBeDisabled();
      } else {
        await expect(
          dialog.getByText("Continue by typing", { exact: true }),
        ).toBeFocused();
        if (id === "U13") {
          await expect(dialog).toContainText("Type this change instead.");
        } else {
          await expect(dialog).toContainText(
            "I can’t check this by voice. Type your question instead. Nothing has been sent.",
          );
          await expect(dialog).not.toContainText(/only checks visibility/i);
          await expect(transcript).toHaveValue(/commute/i);
        }
        await expect(dialog).not.toContainText(/unsure|try again/i);
        await expect(button("Retry")).toHaveCount(0);
        await expect(ask).toHaveCount(0);
      }
      await expect(dialog.locator("[data-ask-journey]")).toHaveCount(0);
      await expect(dialog).toContainText("Nothing has been sent.");
      const state =
        id === "U12" ? "private" : id === "U13" ? "change" : "outside";
      await capture(page, `${v}-${id}-${state}`);
      await click(id === "U12" ? "Cancel" : "Type instead");
      await expect(typed).toBeFocused();
      await expect(typed).toHaveValue("");
      await expect(transcript).toHaveCount(0);
      await expect(dialog).not.toContainText(/route x|root x|20 minutes/i);
      expect(calls).toHaveLength(6);
      expect(routeLeaks).toEqual([]);
      obs.push({
        id,
        voice: v,
        heard,
        state,
        edited: false,
        lookups: 0,
        rawMarkerSent: false,
      });
      checks.push(`${v} ${id} · ${state} review, no lookup or automatic edit.`);
      await click("Close");
    }
  }
  await click("Ask Shero");
  await click("Start voice");
  await expect(dialog).toContainText("Silent example · Text only");
  await expect(dialog).not.toContainText(/Play sample|Listening/i);
  await select.selectOption({ label: "Visibility · unclear speech" });
  await capture(page, "silent-choice");
  await click("Show transcript");
  await expect(transcript).toHaveValue("Is my jog invisible?");
  await expect(ask).toBeDisabled();
  await capture(page, "negative");
  await click("Retry");
  await expect(select).toBeFocused();
  await select.selectOption("gb/U07");
  await click("Transcribe clip");
  await expect(transcript).toBeEditable({ timeout: 23000 });
  await click("Retry");
  await expect(select).toBeFocused();
  await expect(transcript).toHaveCount(0);
  await click("Type instead");
  await expect(typed).toBeFocused();
  await expect(typed).toHaveValue("");
  await click("Start voice");
  await select.selectOption("gb/U48");
  await click("Transcribe clip");
  await expect(transcript).toBeEditable({ timeout: 23000 });
  await click("Cancel");
  await expect(typed).toHaveValue("");
  await expect(transcript).toHaveCount(0);
  expect(calls).toHaveLength(6);
  expect(other).toBe(0);
  expect(routeLeaks).toHaveLength(0);
  expect(reads).toBe(20);
  expect(await a.get("me/profile")).toEqual(before);
  obs.push({
    reads,
    lookups: calls.length,
    otherWrites: other,
    unchanged: true,
  });
  checks.push(
    "Silent examples, negative wording, Retry, typing and Cancel preserve privacy and profile state.",
  );
  return checks;
}
