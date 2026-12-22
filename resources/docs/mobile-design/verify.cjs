const { chromium, webkit } = require("@playwright/test"),
  path = require("node:path"),
  assert = require("node:assert/strict");
// Serve the study to Playwright from local files. No application process or external network.
const origin = "https://shero-study.invalid";
const url = origin + "/mobile-design/index.html";
const issues = [];
const scenarios = [
  "offer",
  "review",
  "home",
  "check",
  "plan",
  "report",
  "interview",
  "welcome",
];
async function verify(engine) {
  const b = await engine.launch(),
    p = await b.newPage({ reducedMotion: "reduce" });
  p.setDefaultTimeout(5000);
  try {
    let tested = 0;
    await p.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (
        u.origin !== origin ||
        !(
          u.pathname.startsWith("/mobile-design/") ||
          /^\/validation\/m(20|21)\/(cover|mobile)\/[\w-]+\.png$/.test(
            u.pathname,
          )
        )
      )
        return route.abort();
      return route.fulfill({
        path: path.resolve(__dirname, "..", "." + u.pathname),
      });
    });
    p.on("pageerror", (e) => issues.push(e.message));
    p.on("requestfailed", (r) => issues.push(r.url()));
    await p.goto(url);
    await p.addScriptTag({ path: require.resolve("axe-core") });
    for (const [width, height, zoom] of [
      [1380, 944],
      [1031, 768],
      [768, 1024],
      [749, 823],
      [568, 320],
      [412, 915],
      [390, 844],
      [320, 568],
      [320, 667, 2],
    ]) {
      await p.setViewportSize({ width, height });
      await p.evaluate(
        (z) =>
          (document.documentElement.style.fontSize = z === 2 ? "200%" : "100%"),
        zoom,
      );
      for (const scene of scenarios) {
        await p.evaluate((s) => {
          document.querySelector('#scenes [data-task="' + s + '"]').click();
        }, scene);
        await p.evaluate(() => document.fonts.ready);
        const result = await p.evaluate(() => {
          const site = document.documentElement,
            paper = document.getElementById("paper"),
            frame = document.querySelector(".shell");
          return [
            site.scrollWidth - site.clientWidth,
            paper.scrollWidth - paper.clientWidth,
            frame.scrollWidth - frame.clientWidth,
            Array.from(document.images)
              .filter((i) => i.src && i.complete && !i.naturalWidth)
              .map((i) => i.src),
            paper.clientHeight,
          ];
        });
        if (
          result.slice(0, 3).some((n) => n > 1) ||
          result[3].length ||
          !result[4]
        )
          issues.push([engine.name(), scene, width, zoom, result]);
        tested++;
        if (width === 390) {
          const scan = await p.evaluate(async () => {
            let s = await axe.run(document, {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
              },
            });
            return s.violations.map((v) => [
              v.id,
              ...v.nodes.map((n) => n.target),
            ]);
          });
          if (scan.length) issues.push([engine.name(), scene, scan]);
          await p.locator("button.compare").click();
          await p.waitForFunction(
            () => document.querySelector("#capture").naturalWidth > 0,
          );
          await p.locator("[data-task=close]").click();
        }
        if (scene === "welcome" && width === 320 && !zoom)
          console.log(
            engine.name(),
            "welcome 320",
            await p.locator(".primary").boundingBox(),
          );
      }
    }
    console.log(engine.name(), "layouts", tested);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(url + "?phone#review");
    const view = async (t) => {
      await p.goto(url + "?phone#" + t);
      await p.waitForFunction(
        (t) => document.title.includes(t),
        {
          review: "Private review",
          interview: "Interview",
          offer: "Introduction",
          home: "Home",
          check: "Private check-in",
          plan: "Date plan",
          welcome: "Welcome",
        }[t],
      );
    };
    const click = async (t) =>
      p
        .locator('.device [data-task="' + t + '"]')
        .first()
        .click();
    const has = async (t) =>
      assert((await p.locator("#page").innerText()).includes(t), t);
    const no = async (t) =>
      assert(
        !(await p.locator("#page").innerText()).includes(t),
        "unexpected " + t,
      );
    await view("welcome");
    await p.setViewportSize({ width: 320, height: 568 });
    const first = await p.locator(".primary").boundingBox();
    assert(first.y + first.height <= 568);
    console.log(engine.name(), "welcome 320 solo", first);
    await p.setViewportSize({ width: 390, height: 844 });
    await click("interview");
    await click("voice");
    await click("sample");
    assert(await p.locator("#finish").isDisabled());
    await click("pause");
    await click("return");
    assert((await p.locator("#answer").inputValue()).includes("Saturdays"));
    await click("discard");
    await click("finish");
    await click("preview");
    await no("You both enjoy");
    await click("return");
    await click("travel");
    await click("change");
    await click("confirm20");
    await click("travelConfirm");
    await has("Updated from 30");
    assert.equal(await p.locator("[data-task=travel]").count(), 0);
    await click("match");
    await click("matchOn");
    await click("preview");
    await has("You both enjoy");
    await click("allow");
    await click("portrait");
    await has("I enjoy weekend runs");
    await no("Saturdays");
    await no("20 minutes");
    await click("return");
    await click("stop");
    await click("revoke");
    await has("On · Preference");
    await click("portrait");
    await has("No words approved");
    // Portrait-only, then matching-only. Discard an invalidated preview and test the small-screen choice bar.
    await click("return");
    await click("unmatch");
    await click("matchOff");
    await click("preview");
    await p.evaluate(() =>
      document.querySelector("#notes [data-task=outdated]").click(),
    );
    await has("Your choices changed");
    assert.equal(await p.locator("[data-task=allow]").count(), 0);
    await click("return");
    await click("portrait");
    await has("No words approved");
    await click("return");
    await click("preview");
    await click("allow");
    await has("Matching is still off.");
    await click("portrait");
    await has("I enjoy weekend runs");
    await no("Saturdays");
    await click("return");
    await click("match");
    await click("matchOn");
    await click("stop");
    await click("revoke");
    await click("preview");
    await p.setViewportSize({ width: 320, height: 667 });
    for (const scale of ["100%", "200%"]) {
      await p.evaluate(
        (s) => (document.documentElement.style.fontSize = s),
        scale,
      );
      const boxes = await p
        .locator("#choice button")
        .evaluateAll((buttons) =>
          buttons.map((b) => b.getBoundingClientRect().toJSON()),
        );
      assert.equal(boxes.length, 2);
      for (const box of boxes) {
        assert(
          box.width >= 52 &&
            box.height >= 52 &&
            box.left >= 0 &&
            box.right <= 320,
        );
        if (scale === "100%") assert(box.bottom <= 667 - 64);
      }
      assert(
        Math.max(
          boxes[1].top - boxes[0].bottom,
          boxes[1].left - boxes[0].right,
        ) >= 12,
      );
    }
    await p.evaluate(() => (document.documentElement.style.fontSize = "100%"));
    await p.setViewportSize({ width: 390, height: 844 });
    await click("return");
    await view("offer");
    await click("accept");
    await click("decide");
    await has("Your yes is private");
    await click("withdraw");
    await click("decide");
    await has("has closed");
    await no("Theo");
    await click("help");
    await click("past");
    await click("reportConcern");
    await click("backSupport");
    await view("plan");
    await click("agree");
    await click("reschedule");
    await click("return");
    await has("You both agreed");
    await click("reschedule");
    await p.check("#newTime");
    await click("replaceTime");
    await has("No current plan");
    await no("Linden");
    await view("check");
    await p.getByLabel("Yes, we met").check();
    await p.locator("#met").fill("2027-02-11");
    assert(await p.locator("#saveCheck").isDisabled());
    await p.locator("#met").fill("2027-02-08");
    await click("reportConcern");
    await click("backSupport");
    assert.equal(await p.locator("#met").inputValue(), "2027-02-08");
    await click("saveCheck");
    await has("meet again");
    await p.getByLabel("Unsure").check();
    await click("saveCheck");
    await has("Private answer saved");
    await click("editAttendance");
    await click("clearAttendance");
    await p.getByLabel("Still planning").check();
    await click("saveCheck");
    await no("meet again");
    await view("home");
    for (const [state, copy] of [
      ["hold", "on hold"],
      ["pending", "review is pending"],
      ["wait", "still looking"],
    ]) {
      await p.evaluate(
        (t) => document.querySelector("[data-task=example-" + t + "]").click(),
        state,
      );
      await has(copy);
    }
    await p.goto(url);
    await p.locator("#mobile").selectOption("review");
    await click("preview");
    await click("return");
    await p.locator("#member [data-task=help]").click();
    await click("backSupport");
    assert(
      await p
        .locator("#member [data-task=help]")
        .evaluate((b) => b === document.activeElement),
    );
    console.log(engine.name(), "flows OK");
  } finally {
    await b.close();
  }
}
Promise.allSettled([verify(chromium), verify(webkit)]).then((results) => {
  for (const r of results)
    if (r.status === "rejected") {
      console.log(r.reason);
      process.exitCode = 1;
    }
  if (issues.length) {
    console.log(JSON.stringify(issues, null, 2));
    process.exitCode = 1;
  }
});
