// Staged by review.mjs after the frozen network guard and fictional setup.
// A direct service call has no knowledge of the selected editor. The last
// nine tests compare its interpretation with the editor's actual helper.
const { unnamedDuration } = await import("./packages/domain/interview.ts");
const checks = [
  ["S01", "example", "My commute is 20 minutes."],
  ["S02", "example", "Change my commute to 20 minutes."],
  ["S03", "example", "Set my commute to 20 mins."],
  ["S04", "example", "Update my commute to 20 min."],
  ["S05", "travel_limit", "I can travel 20 minutes for a date."],
  ["S06", "clarify", "Change my commute."],
  ["S07", "clarify", "I enjoy hiking."],
  ["S08", "clarify", "Make that 20 minutes."],
  ["E01", "ask", "I can travel 20 minutes."],
  ["E02", "ask", "I can  travel 20 minutes."],
  ["E03", "ask", "I can travel 20 minutes ."],
  ["E04", "ask", "I’ll travel 20 minutes."],
  ["E05", "ask", "I'll travel 20 minutes."],
  ["E06", "ask", "Actually, I can travel 20 minutes."],
  ["E07", "ask", "I can travel 20 minutes. Please leave the rest alone."],
  ["E08", "travel_limit", "I can travel 20 minutes for a date."],
  ["E09", "example", "My commute is 20 minutes."],
];

async function checkReview([id, expected, text]) {
  await reset();
  const api = await member("A", false);
  const profile = await setup(api, true);
  const before = await state(api);
  const revision = { expected_profile_revision: profile.profile_revision };
  const date = fact(profile, "travel_limit");
  const commute = fact(profile, "example");
  assert(date.use_for_matching && date.value === "30 minutes");
  assert(commute.private_only && /45 minutes/.test(commute.value));
  const failures = [];
  const check = (ok, name) => {
    if (!ok) failures.push(name);
  };
  const row = { id, failures };
  if (id.startsWith("E")) {
    const duration = unnamedDuration(text, true);
    row.asks_trip = duration !== undefined;
    if (expected === "ask") check(duration === 20, "MISSING_TRIP_QUESTION");
    else check(!row.asks_trip, "UNNECESSARY_TRIP_QUESTION");
  }

  let draft;
  try {
    draft = await api.post("me/edits/preview", { ...revision, text });
  } catch (e) {
    if (e.code !== "CLARIFY_CHANGE") throw e;
    row.service = "clarify";
    check(["clarify", "ask"].includes(expected), "EXPECTED_PREVIEW");
    check(same(before, await state(api)), "CLARIFICATION_WROTE_STATE");
    return row;
  }
  check(same(profile, await own(api)), "PREVIEW_CHANGED_PROFILE");
  const c = draft.changes[0];
  row.service =
    draft.changes.length !== 1
      ? "multiple"
      : c.fact_id === date.fact_id
        ? "date"
        : c.fact_id === commute.fact_id
          ? "commute"
          : "other";
  if (expected === "ask") {
    // This separate probe establishes what would happen without a UI guard.
    check(
      row.service === "date" && /20 minutes/.test(c.after),
      "UNEXPECTED_RAW_PREVIEW",
    );
    return row;
  }
  if (expected === "clarify") {
    failures.push("UNEXPECTED_PREVIEW");
    return row;
  }
  const target = fact(profile, expected);
  check(
    draft.changes.length === 1 &&
      c.fact_id === target.fact_id &&
      c.before === target.value &&
      /20 minutes/.test(c.after),
    "WRONG_PREVIEW",
  );
  if (failures.length || id.startsWith("E")) return row;
  const key = crypto.randomUUID();
  const confirm = () =>
    api.post(
      "me/edits/" + draft.edit_id + "/confirm",
      { ...revision, fact_ids: [target.fact_id] },
      key,
    );
  const saved = await confirm();
  const others = (p) => p.review.facts.filter((f) => f.field !== expected);
  const current = fact(saved, expected);
  check(
    same(others(saved), others(profile)) &&
      current.value === c.after &&
      current.fact_id === target.fact_id,
    "WRONG_SAVE",
  );
  check(
    !current.share_allowed &&
      !current.use_for_matching &&
      fact(saved, "example").private_only &&
      fact(saved, "travel_limit").use_for_matching === (expected === "example"),
    "WRONG_USE",
  );
  const once = await state(api);
  const twice = await confirm();
  check(same(saved, twice) && same(once, await state(api)), "SECOND_CHANGE");
  return row;
}
try {
  const results = [];
  for (const test of checks) results.push(await checkReview(test));
  assert.equal(blocked, 0);
  process.stdout.write(JSON.stringify(results));
} finally {
  await pool.end();
}
