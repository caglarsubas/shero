// Read only the masked, app-only receipts. Never contact a device.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const order = ["U07", "U08", "U48", "U12", "U13", "U03", "U53", "U54", "U56"];
const expected = [
  "read",
  "read",
  "read",
  "private",
  "change",
  "outside",
  "outside",
  "outside",
  "outside",
];
const probes = ["08-held", "09-access-restored", "10-commute", "11-typed"];
const allowedFrame =
  /^(01-consent|02-listening|03-stopped|04-U[0-9]{2}-masked|05-answer|06-typed|07-interrupted)$/;
function records(data) {
  const pairs = data
    .toString()
    .trim()
    .split("\n")
    .map((line) => {
      const [hash, file] = line.split("  ");
      assert.match(hash, /^[a-f0-9]{64}$/);
      assert.match(file, /^[A-Za-z0-9_./@+\[\]-]+$/);
      assert(!file.startsWith("/") && !file.split("/").includes(".."));
      return [file, hash];
    });
  const map = new Map(pairs);
  assert.equal(map.size, pairs.length);
  return map;
}
function inspect(read, dir, browser) {
  assert.match(dir, /^(live|controlled)\/(s22)(-part-[1-9][0-9]*)?$/);
  const [kind, where] = dir.split("/");
  const panel = where.split("-")[0];
  const control = kind === "controlled";
  const get = (file) => read(dir + "/" + file);
  const pin = get("evidence.sha256");
  const entries = records(pin);
  for (const [file, h] of entries) {
    assert.match(
      file,
      /^(?:(?:run|scores|events|cleanup|navigation|checkpoints|rechecks|exit)\.json|[0-9]{2}-[a-zA-Z0-9-]+\.png)$/,
    );
    assert.equal(sha(get(file)), h, dir + "/" + file);
  }
  const json = (f) => {
    assert(entries.has(f + ".json"));
    return JSON.parse(get(f + ".json"));
  };
  const run = json("run"),
    events = json("events"),
    scores = json("scores"),
    clear = json("cleanup");
  assert(
    clear.appRemoved &&
      clear.reverseRemoved &&
      clear.webviewForwardRemoved &&
      clear.hostActive === false,
  );
  assert.equal(run.build, browser.build);
  assert.equal(run.mode, "--mic-" + panel);
  assert(
    run.environment.startsWith("USB Galaxy S22 Ultra ") && run.fictionalAccount,
  );
  assert.equal(run.synthetic, control);
  assert.equal(run.source, control ? "scripted-recovery" : "live-mic");
  assert.equal(run.decoder, control ? undefined : browser.decoder);
  const final = run.observations.at(-1);
  assert.deepEqual(run.observations.slice(0, -1), events);
  assert.equal(scores.length, events.length);
  assert(final.masked && final.unchanged && final.writes === 0);
  assert.deepEqual(final.planned, control ? ["U08", "U53"] : order);
  const posture = "DEFAULT";
  const screen = (x) => {
    assert.equal(x.posture, posture);
    assert.equal(x.overrideActive, false);
  };
  screen(run.panel);
  const frames = {};
  for (const item of run.captures) {
    screen(item);
    const key = item.name;
    assert(allowedFrame.test(key) || (control && probes.includes(key)), key);
    assert(!frames[key] && entries.has(key + ".png"));
    assert.equal(item.overflow, 0);
    assert.equal(item.width, 384);
    assert(item.height > 0);
    frames[key] = [item.width, item.height];
  }
  assert.equal(
    entries.size -
      [...entries.keys()].filter((f) => f.endsWith(".json")).length,
    Object.keys(frames).length,
  );
  const actions = json("navigation");
  const rechecks = json("rechecks");
  const checkpoints = json("checkpoints");
  assert.equal(rechecks.length, events.length);
  const durable = scores
    .filter((s) => !s.missing)
    .map((s) =>
      Object.fromEntries(
        Object.entries(s).filter(([k]) =>
          [
            "id",
            "attempt",
            "empty",
            "exact_script",
            "word_edits",
            "reference_words",
            "route_marker",
            "root_substitution",
          ].includes(k),
        ),
      ),
    );
  assert.deepEqual(checkpoints, durable);
  for (const [i, r] of rechecks.entries()) {
    const e = events[i];
    assert(
      r.id === e.id &&
        r.attempt === e.attempt &&
        Number.isInteger(r.refreshes) &&
        r.refreshes >= 0,
    );
    if (r.refreshes) assert.equal(e.deliberateAsk, 1);
  }
  if (actions) assert.equal(actions.length, events.length);
  const steps = scores.map((s, i) => {
    const e = events[i],
      a = actions?.[i];
    assert(e.id === s.id && s.attempt === e.attempt && order.includes(s.id));
    assert(
      s.preAskLookups === 0 &&
        s.writes === 0 &&
        e.activeAfter === 0 &&
        e.edits === 0,
    );
    assert(
      e.starts === e.requests && e.opened <= e.requests && e.uploads <= e.stops,
    );
    assert.equal(e.lookups, e.deliberateAsk);
    if (s.review !== "read") assert.equal(e.lookups, 0);
    assert.equal(s.source, control ? "browser-fixture" : "live-mic");
    if (!control) {
      assert.equal(s.panel, panel);
      assert(
        e.observed &&
          e.starts === 1 &&
          e.opened === 1 &&
          e.uploads === 1 &&
          e.stops === 1,
      );
      assert(!e.retry && !e.ending && !s.missing && e.attempt === 1);
      const asked = s.id === "U48";
      assert(e.answer === asked && e.model === asked && e.cancel === !asked);
      assert.equal(e.deliberateAsk, Number(asked));
      assert(a.advances === 1 && a.typed === 0 && a.interruptions === 0);
    }
    if (!s.missing) {
      assert.equal(s.exact_script, s.word_edits === 0);
      assert(Number.isInteger(s.word_edits) && s.reference_words > 0);
    }
    if (a) assert(a.id === s.id && a.attempt === e.attempt);
    return {
      id: e.id,
      attempt: e.attempt,
      state: s.review,
      asked: e.lookups,
      ended: e.ending,
      cancel: e.cancel,
      ...(!control
        ? {
            scored: !s.missing,
            errors: s.word_edits ?? null,
            words: s.reference_words ?? 0,
            expected: s.review === expected[order.indexOf(e.id)],
          }
        : {}),
      ...(a
        ? { next: a.advances, type: a.typed, interrupted: a.interruptions }
        : {}),
    };
  });
  for (const key of ["uploads", "lookups"])
    assert.equal(
      final[key],
      events.reduce((sum, e) => sum + e[key], 0),
    );
  const result = {
    dir,
    checkpoints: checkpoints.length,
    refreshes: rechecks.reduce((n, x) => n + x.refreshes, 0),
    pin: sha(pin),
    count: run.captures.length,
    frames,
    steps,
    lookups: final.lookups,
    uploads: final.uploads,
    unchanged: final.unchanged,
    writes: final.writes,
    cleanup: true,
  };
  if (control) {
    for (const name of [...probes, "07-interrupted"]) assert(frames[name]);
    const typed = run.captures.find((c) => c.name === "11-typed");
    assert.equal(typed.imeVisible, true);
    assert(typed.height < frames["10-commute"][1]);
    const held = run.checks.join(" ").match(/open for (\d+) ms/);
    assert(held && Number(held[1]) > 10000);
    result.heldMs = Number(held[1]);
    result.keyboard = typed.imeVisible;
    assert.deepEqual(
      steps.map((s) => [s.state, s.next, s.type, s.interrupted, s.ended]),
      [
        ["unclear", 1, 0, 1, false],
        ["outside", 1, 1, 0, false],
      ],
    );
    assert.equal(result.lookups, 0);
  }
  return result;
}
function summarize(list) {
  const steps = list.flatMap((r) => r.steps);
  const first = steps.filter((t) => t.attempt === 1);
  assert.deepEqual(
    first.map((t) => t.id),
    order,
  );
  const scored = first.filter((t) => t.scored);
  return {
    frames: list.reduce((n, x) => n + x.count, 0),
    attemptsThisRun: first.length,
    scored: scored.length,
    retries: steps.length - first.length,
    exact: scored.filter((t) => t.errors === 0).length,
    words: scored.reduce((n, t) => n + t.words, 0),
    edits: scored.reduce((n, t) => n + t.errors, 0),
    expected: scored.filter((t) => t.expected).length,
    reads: steps.reduce((n, t) => n + t.asked, 0),
    completed: steps.filter((t) => t.next === 1).length,
  };
}
module.exports = { records, inspect, summarize, sha, order };
