// Local prototype only. Run from repo root with Playwright browsers installed.
const { chromium, webkit } = require("@playwright/test");
const { pathToFileURL } = require("node:url");
const { resolve } = require("node:path");
const assert = require("node:assert/strict");
const url = pathToFileURL(
  resolve(process.argv[2] || __dirname + "/index.html"),
).href;
async function run(engine) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const errors = [];
    p.on("pageerror", (error) => errors.push(error.message));
    p.on("request", (req) => {
      if (/^https?:/.test(req.url())) errors.push("Network access");
    });
    p.setDefaultTimeout(2500);
    await p.goto(url);
    const state = () => p.locator("#sh-assistant").getAttribute("data-view");
    const screen = p.locator(".sh-content");
    const has = async (expected) =>
      assert(
        (await screen.innerText())
          .toLowerCase()
          .includes(expected.toLowerCase()),
        expected + " missing in " + (await state()),
      );
    let steps = 0;
    async function act(id) {
      const btn = p.locator('button[data-act="' + id + '"]:visible').first();
      assert(await btn.count(), id + " unavailable in " + (await state()));
      await btn.click();
    }
    async function ask(q) {
      const input = p.locator(".sh-input input");
      await input.fill(q);
      await input.press("Enter");
    }
    async function check(step) {
      if (typeof step === "number") {
        await p.selectOption("select", String(step));
        return;
      }
      const [action, expected] = step.split(":");
      if (action.startsWith("?")) await ask(action.slice(1));
      else if (action) await act(action);
      if (expected)
        assert.equal(
          await state(),
          expected,
          step + " landed on " + (await state()),
        );
      assert.deepEqual(errors, []);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "viewport overflow: " + step,
      );
      steps++;
    }
    async function path(...list) {
      for (const step of list) await check(step);
    }
    await path(
      1,
      "redeem:verify",
      "verifyAll:interview",
      "sample",
      "rest:rest",
      "resumeInterview:interview",
    );
    assert.equal(
      await p.locator("[data-field=answer]").inputValue(),
      "I run on Saturdays.",
    );
    await path(
      "finish:review",
      "?What would someone see about my running?:visibility",
    );
    await has("Nothing about running is shared");
    await path("share:share", "?yes:share", "approve:visibility");
    await has("Matching stays off");
    await has("I enjoy weekend runs");
    assert(!(await screen.innerText()).includes("Saturdays"));
    await path(
      "ready:ready",
      "start:wait",
      "release:offer",
      "why:why",
      "recipient:recipient",
      "offer:offer",
      "accept:yes",
      "?Can I message him?:answer",
      "back:yes",
      "mutual:chat",
    );
    await p.locator("[data-field=draft]").fill("A private unsent draft");
    await path("?Help me start a conversation:opener", "back:chat");
    assert.equal(
      await p.locator("[data-field=draft]").inputValue(),
      "A private unsent draft",
    );
    await path(
      "sendChat:chat",
      "?Could we do Thursday after six?:plan",
      "propose:proposed",
      "?Who can see my plan?:answer",
      "back:proposed",
      "agree:day",
      "sendplan:sendplan",
      "sharePlan:day",
      "revise:revise",
      "propose:proposed",
    );
    await has("Old reminder and link removed");
    await path("agree:day");
    await has("No outside contact");
    await path(
      "homeSafe:homeSafe",
      "afterDate:feedback",
      "met:interest",
      "positive:nextstep",
      "quieter:quieter",
      "quiet:nextstep",
      "askAgain:again",
      "twoAsks:plan",
    );
    await has("Feb 20");
    await path(1, "full:full", "queue:waitlist", "leaveQueue:join");
    await path(
      2,
      "photo:photo",
      "verifyAll:interview",
      "voice:voice",
      "listen:listening",
      "transcribe:interview",
      "finish:review",
    );
    await path(
      4,
      "share:share",
      "expire:unknown",
      "review:review",
      "matching:matching",
      "toggleMatch:review",
      "share:share",
      "approve:visibility",
      "stopShare:visibility",
    );
    await has("Matching stays on");
    await path(
      "review:review",
      "prepare:prepare",
      "createReport:reflection",
      "eraseReport:eraseReport",
      "purge:review",
      "?Make my travel limit 20 minutes:travel",
      "saveTravel:travelMatch",
      "permitTravel:review",
    );
    await has("20 min");
    await path(
      5,
      "?Hide my profile:hide",
      "incog:privacy",
      "home:wait",
      "release:hold",
      "releaseOne:offer",
      "pass:pass",
      "endOffer:wait",
    );
    assert.equal(await p.locator("[data-act=release]").count(), 0);
    await path(
      6,
      "?Where did I stop?:review",
      "home:offer",
      "accept:yes",
      "?Why Theo?:why",
      "offer:yes",
      "withdraw:withdraw",
      "endOffer:wait",
    );
    await path(
      7,
      "?We met:answer",
      "back:chat",
      "?Read our chat:answer",
      "back:chat",
    );
    await path(
      9,
      "?Could we try quieter places?:quieter",
      "quiet:day",
      "viewplan:viewplan",
      "revokeLink:day",
      "?Can I pause?:pause",
      "doPause:paused",
      "home:day",
    );
    await path(10, "missed:nextstep", "planNew:plan");
    await path(
      11,
      "askAgain:again",
      "undoAsk:nextstep",
      "close:close",
      "confirmClose:ready",
      "help:help",
      "report:report",
    );
    await path(
      12,
      "friend:friend",
      "invite:event",
      "joinClub:club",
      "clubmatch:clubmatch",
      "cMatch:club",
      "clubshow:clubshow",
      "cShow:club",
      "leaveEvent:event",
    );
    await path(
      13,
      "block:block",
      "ban:help",
      "report:report",
      "concern:reportReview",
      "submitReport:case",
    );
    await path(
      14,
      "history:history",
      "stopShare:visibility",
      "account:account",
      "disable:review",
      "help:help",
      "back:review",
      "account:account",
      "privacy:privacy",
      "copy:copy",
      "makeCopy:copy",
      "openCopy:data",
      "privacy:privacy",
      "remove:remove",
      "back:privacy",
      "remove:remove",
      "erase:deleted",
    );
    await path(
      15,
      "trial:trial",
      "receipt:receipt",
      "dispute:dispute",
      "requestSupport:answer",
    );
    console.log(engine.name(), steps, "interactions and state checks passed");
  } finally {
    await browser.close();
  }
}
Promise.all([run(chromium), run(webkit)]).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
