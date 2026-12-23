import { expect, type Page, type Locator } from "@playwright/test";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function seedTrips() {
  await reset();
  const { a, review } = await finishReport(
    ["My commute is 45 minutes. I can travel 30 minutes."],
    false,
  );
  const date = review.review.facts.find((f) => f.field === "travel_limit");
  const commute = review.review.facts.find((f) => f.field === "example");
  if (!date || !commute) throw Error("missing trips");
  const before = await a.post("me/profile/confirm", {
    expected_profile_revision: review.profile_revision,
    facts: [
      {
        fact_id: date.fact_id,
        strength: date.strength,
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  return async () => {
    const after = await a.get("me/profile");
    expect(after.profile_revision).toBe(before.profile_revision);
    expect(after.review.facts).toEqual(before.review.facts);
  };
}

export function listen() {
  const events: object[] = [];
  Object.assign(window, { sheroMedia: events });
  let seq = 0;
  window.Audio = new Proxy(window.Audio, {
    construct(target, args) {
      const a = Reflect.construct(target, args) as HTMLAudioElement;
      if (!String(args[0]).includes("travel_edit")) return a;
      const n = ++seq;
      for (const name of [
        "play",
        "playing",
        "pause",
        "ended",
        "error",
        "timeupdate",
      ]) {
        a.addEventListener(name, (event) =>
          events.push({
            n,
            event: name,
            trusted: event.isTrusted,
            time: Math.round(a.currentTime * 1000),
            duration: Math.round(a.duration * 1000) || null,
            muted: a.muted,
          }),
        );
      }
      return a;
    },
  });
}
export async function runTrips(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
  observations: object[],
) {
  const unchanged = await seedTrips();
  const checks: string[] = [];
  const calls: string[] = [];
  let asks = 0;
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.endsWith("/requests/resolve") && !r.postDataJSON()?.refresh)
      asks++;
    if (r.method() === "POST" && path.startsWith("/api/v1/me/edits/"))
      calls.push(
        path.endsWith("/voice")
          ? "voice"
          : path.endsWith("/preview")
            ? "preview"
            : "unexpected",
      );
  });
  const n = (k: string) => calls.filter((x) => x === k).length;
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const click = (name: string) => touch(btn(name));
  const source = page.locator("#commute-source");
  const field = page.getByLabel("What should I change?");
  const pick = page.getByLabel("Voice correction");
  const snap = async (name: string) => {
    await capture(page, name);
    observations.push({
      name,
      asks,
      previews: n("preview"),
      voiceTranscripts: n("voice"),
      unexpected: n("unexpected"),
    });
  };
  const read = () =>
    page.evaluate(
      () =>
        Reflect.get(window, "sheroMedia") as Array<{
          n: number;
          event: string;
          time: number;
          duration: number;
          trusted: boolean;
          muted: boolean;
        }>,
    );
  const scroll = async (t: Locator) =>
    t.evaluate((e) =>
      e.scrollIntoView({ behavior: "instant", block: "center" }),
    );
  await page.goto(`${url}/join`);
  await click("Start as member A");
  await expect(page.getByRole("navigation", { name: "Member" })).toBeVisible();
  await click("Ask Shero");
  const dialog = page.getByRole("dialog", { name: "Ask Shero" });
  await dialog
    .getByRole("textbox", { name: "Ask Shero" })
    .fill("Who can see my commute?");
  await click("Ask");
  await expect(dialog).toContainText("Your commute stays private");
  await expect(dialog).not.toContainText(/30 minutes|45 minutes/);
  await snap("01-ask");
  await touch(dialog.getByRole("link", { name: "Review my choices" }));
  await page.waitForURL(`${url}/review#memory`);
  const open = async () => {
    await click("Correct my commute");
    await expect(source).toContainText("45 minutes");
    await expect(field).toBeFocused();
    await expect(pick).toHaveValue("");
  };
  await expect(btn("Correct my commute")).toBeVisible();
  await snap("02-shortcut");
  await page.evaluate(listen);
  await open();
  await touch(field);
  await field.fill("Change my commute.");
  await snap("03-keyboard");
  await click("Preview changes");
  await expect(page.locator("#commute-help")).toContainText(
    "How long is your commute?",
  );
  await snap("04-retry");
  checks.push("Ask to private commute shortcut, keyboard and scoped retry");
  await pick.selectOption({ label: "Travel for dates" });
  await scroll(pick);
  await expect(field).toHaveValue("Change my commute.");
  await snap("05-sample");
  await click("Play correction");
  await expect(btn("Allow simulated voice")).toBeVisible();
  await snap("06-opt-in");
  await click("Allow simulated voice");
  const voice = async () => {
    await expect
      .poll(read)
      .toContainEqual(
        expect.objectContaining({ event: "ended", trusted: true }),
      );
    await expect(field).toHaveValue("I can travel 30 minutes.");
  };
  if (await page.getByText(/Audio couldn’t play/).isVisible()) {
    await snap("06-retry-play");
    await click("Play correction");
  }
  await voice();
  await expect(source).toContainText("45 minutes");
  expect(n("voice")).toBe(1);
  const media = await read();
  const end = media.find((e) => e.event === "ended");
  if (!end) throw new Error("Missing media completion");
  expect(end.time).toBeGreaterThan(500);
  expect(Math.abs(end.time - end.duration)).toBeLessThan(100);
  expect(
    media.some((e) => e.n === end.n && e.event === "playing" && e.trusted),
  ).toBe(true);
  await snap("07-played");
  const old = n("preview");
  await click("Preview changes");
  await expect(
    page.getByText("Is 30 minutes for your commute or travel to a date?"),
  ).toBeFocused();
  expect(n("preview")).toBe(old);
  await snap("08-which-trip");
  await click("Travel for dates");
  const change = page
    .locator("section")
    .filter({ has: page.locator(".changes-heading") })
    .last();
  const unchangedTravel =
    "Your date travel limit is already 30 minutes. Nothing changed.";
  async function neutral() {
    await expect(
      change.getByRole("heading", { name: unchangedTravel }),
    ).toBeFocused();
    await expect(change.getByRole("checkbox")).toHaveCount(0);
    await expect(btn("Confirm selected changes")).toHaveCount(0);
    await expect(btn("Edit")).toBeEnabled();
    await expect(
      change.getByRole("button", { name: "Cancel", exact: true }),
    ).toBeEnabled();
    await unchanged();
  }
  await neutral();
  await snap("09-unchanged");
  await click("Edit");
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("I can travel 30 minutes.");
  await field.fill("I can travel 30 minutes for a date.");
  await click("Preview changes");
  await neutral();
  await snap("09b-typed");
  await touch(change.getByRole("button", { name: "Cancel", exact: true }));
  await unchanged();
  checks.push(
    "MP3 completed with one scripted transcript. Both spoken sample and typed 30 minutes are unchanged, without confirmation or reset.",
  );
  await open();
  await field.fill("Change my commute.");
  await pick.selectOption("travel_edit");
  await click("Play correction");
  await expect
    .poll(async () =>
      (await read()).some(
        (e) => e.n > end.n && e.event === "playing" && e.trusted,
      ),
    )
    .toBe(true);
  await click("Interrupt");
  await pick.selectOption("");
  await expect(btn("Play correction")).toHaveCount(0);
  await page.waitForTimeout(end.duration + 200);
  await expect(field).toHaveValue("Change my commute.");
  expect(n("voice")).toBe(1);
  const log = await read();
  expect(log.some((e) => e.n > end.n && e.event === "ended")).toBe(false);
  expect(log.some((e) => e.n > end.n && e.event === "pause" && e.trusted)).toBe(
    true,
  );
  observations.push({ media: log });
  await scroll(pick);
  await snap("10-interrupted-clear");
  checks.push(
    "Interrupted second clip and cleared selection, no transcript or draft replacement",
  );
  await field.fill("I can travel 20 minutes.");
  const count = n("preview");
  await click("Preview changes");
  await expect(
    page.getByText("Is 20 minutes for your commute or travel to a date?"),
  ).toBeFocused();
  await snap("11-ambiguous");
  expect(n("preview")).toBe(count);
  await click("My commute");
  await expect(page.getByText(/can’t edit your commute/)).toBeFocused();
  expect(n("preview")).toBe(count);
  checks.push("No preview before trip resolution or from a number alone");
  await touch(field);
  await field.fill("Change my commute to 20 minutes.");
  await page.waitForTimeout(600);
  await snap("11-typed");
  await page.evaluate(`(()=>{
    const rows=[]
    const start=performance.now()
    const sample=()=>{
      const h=document.querySelector(".changes-heading")
      const group=h?.closest("section")
      const pos=(e)=>{if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]}
      const box=group?.querySelector("p")
      const row={ms:Math.round(performance.now()-start),top:Math.round(scrollY),height:innerHeight,visual:visualViewport?.height,heading:pos(h),subject:pos(group?.querySelector("label")),checkbox:pos(group?.querySelector("input")),beforeAfter:pos(box),after:pos(box?.querySelector("strong")),buttons:Array.from(group?.querySelectorAll("button")??[]).map(b=>[b.innerText.trim(),pos(b)]),active:document.activeElement?.tagName}
      rows.push(row)
      if(row.ms<3800) setTimeout(sample,50)
    }
    Object.assign(window,{sampledTrips:rows});sample()
  })()`);
  await click("Preview changes");
  await expect(change).toContainText("Your commute stays private");
  await snap("12a-first");
  await page.waitForTimeout(2300);
  await snap("12b-settled");
  observations.push({
    layout: await page.evaluate(
      () => Reflect.get(window, "sampledTrips") as unknown[],
    ),
  });
  await touch(change.getByRole("button", { name: "Cancel", exact: true }));
  await unchanged();
  await open();
  await field.fill("I can travel 20 minutes for a date.");
  await click("Preview changes");
  await expect(change).toContainText("Before · 30 minutes");
  await expect(change).toContainText("After · 20 minutes");
  await snap("13-date-preview");
  await touch(change.getByRole("button", { name: "Cancel", exact: true }));
  await unchanged();
  await snap("14-canceled");
  expect(n("unexpected")).toBe(0);
  checks.push(
    "45 to 20 private commute and 30 to 20 date previews canceled. Same profile revision and matching status",
  );
  await click("Ask Shero");
  const askInput = dialog.getByRole("textbox", { name: "Ask Shero" });
  await askInput.fill("Make my travel limit 30 minutes.");
  await click("Ask");
  await expect(dialog).toContainText(unchangedTravel);
  await expect(btn("Save travel limit")).toHaveCount(0);
  await snap("15-ask-unchanged");
  await click("Edit");
  await page.getByLabel("Travel limit in minutes").fill("20");
  await click("Review change");
  await expect(dialog).toContainText("30 minutes to 20 minutes");
  await expect(dialog).toContainText("withdraw matching");
  await snap("16-ask-twenty");
  await touch(dialog.getByRole("button", { name: "Cancel", exact: true }));
  await unchanged();
  checks.push(
    "Ask offered Edit and Cancel for 30 minutes, then an unsaved 20-minute change with matching consequence.",
  );
  const countBefore = asks;
  await click("Start voice");
  const select = dialog.getByLabel("Simulated question");
  const transcript = dialog.getByLabel("What I heard");
  await expect(select).toBeFocused();
  await select.selectOption({ label: "Visibility · unclear speech" });
  await click("Show transcript");
  await expect(transcript).toHaveValue("Is my jog invisible?");
  await expect(btn("Ask")).toBeDisabled();
  await snap("17-uncertain");
  await click("Retry");
  await expect(select).toBeFocused();
  await snap("17b-retry-focus");
  await select.selectOption({ label: "Travel · unclear speech" });
  await click("Show transcript");
  await expect(transcript).toHaveValue("Good folks tell how far I travel.");
  await snap("18-retry");
  await click("Type instead");
  await expect(askInput).toHaveValue("");
  await click("Start voice");
  await select.selectOption({ label: "Jogging · unclear speech" });
  await click("Show transcript");
  await expect(transcript).toHaveValue("Good folks tell that I jog.");
  await click("Cancel");
  await expect(askInput).toHaveValue("");
  await click("Start voice");
  await select.selectOption({ label: "Travel · unclear speech" });
  await click("Show transcript");
  await expect(transcript).toHaveValue("Good folks tell how far I travel.");
  await touch(transcript);
  await transcript.fill("Is my travel limit visible?");
  await snap("19-edited");
  expect(asks).toBe(countBefore);
  await click("Ask");
  await expect(dialog).toContainText("Nothing about travel limit is shared");
  await snap("20-corrected");
  expect(asks).toBe(countBefore + 1);
  expect(n("unexpected")).toBe(0);
  await unchanged();
  checks.push(
    "All three uncertain examples stayed local. Retry, typing and Cancel made no lookup. Explicit correction made one new lookup.",
  );
  return checks;
}

// Measure without scrolling. The focus outline must clear the keyboard,
// the top bar and any scrolling parent, as must both ends of every button.
export async function editingBounds(page: Page, name: string) {
  const transcript = name === "19-edited";
  const field = page.getByLabel(
    transcript ? "What I heard" : "What should I change?",
  );
  const bounds = await field.evaluate((area, ask) => {
    const viewport = window.visualViewport;
    const offset = viewport?.offsetTop ?? 0;
    const root = area.closest(ask ? "form" : "section.note");
    if (!root) throw Error("Missing editor");
    const panel = area.closest("dialog");
    const bar = panel?.querySelector(".ask-top");
    const top = Math.max(offset, bar?.getBoundingClientRect().bottom ?? 0);
    const bottom = Math.min(
      offset + (viewport?.height ?? innerHeight),
      panel?.getBoundingClientRect().bottom ?? Infinity,
    );
    const buttons = ask
      ? Array.from(root.querySelectorAll("button"))
      : Array.from(
          root.querySelectorAll(
            'button[type="submit"], .correction-actions button',
          ),
        );
    return [area, ...buttons].map((el) => {
      const b = el.getBoundingClientRect();
      const inset = el === area ? 7 : 4;
      const hit = [b.left + 12, b.right - 12].every((x) =>
        [b.top + 12, b.bottom - 12].every((y) =>
          el.contains(document.elementFromPoint(x, y)),
        ),
      );
      return {
        label: el === area ? "field" : el.textContent?.trim(),
        above: b.top - top,
        below: bottom - b.bottom,
        height: b.height,
        hit,
        inside:
          b.left >= inset &&
          b.right <= innerWidth - inset &&
          b.top >= top + inset &&
          b.bottom <= bottom - inset,
      };
    });
  }, transcript);
  expect(bounds.map((b) => b.label)).toEqual(
    transcript
      ? ["field", "Retry", "Type instead", "Cancel", "Ask"]
      : ["field", "Preview changes", "Cancel"],
  );
  for (const b of bounds) {
    expect(b, `${name} ${b.label}`).toMatchObject({ inside: true, hit: true });
    expect(b.height).toBeGreaterThanOrEqual(transcript ? 52 : 44);
  }
  return bounds;
}
