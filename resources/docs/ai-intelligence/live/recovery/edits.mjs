// Runs only in a fresh fixture database behind the frozen Unix socket guard.
// These diagnostics are independent of the 79 conversation and Review checks.
const checks = [];
let stage = "start";
try {
  assert(!live);
  for (const entry of [
    "typed",
    "scripted",
    "ask",
    "clarified",
    "older_preview",
    "actual_change",
  ]) {
    stage = entry;
    await reset();
    const user = await member("A", false);
    if (entry === "scripted") await user.post("me/consents", { voice: true });
    const p = await setup(user, true);
    const original = fact(p, "travel_limit");
    const commute = fact(p, "example");
    assert(original.use_for_matching && original.value === "30 minutes");
    assert(commute.private_only && commute.value.includes("45"));
    const rev = { expected_profile_revision: p.profile_revision };
    const typed = "I can travel 30 minutes.";
    const text =
      entry === "scripted"
        ? (await user.post("me/edits/voice", { sample: "travel_edit" })).text
        : typed;
    assert.equal(text, typed);
    assert(same(await own(user), p));
    const corrected = "I can travel 20 minutes for a date.";
    const preview = (t) => user.post("me/edits/preview", { ...rev, text: t });
    const confirm = (id, key) =>
      user.post(
        "me/edits/" + id + "/confirm",
        { ...rev, fact_ids: [original.fact_id] },
        key,
      );
    const ask = (value, prior) => {
      const request_id = crypto.randomUUID();
      return user.post(
        "me/requests/resolve",
        {
          request_id,
          input_mode: "text",
          text: value,
          ...(prior
            ? {
                context_ref: prior.context_ref,
                expected_revision: prior.expected_revision,
              }
            : {}),
        },
        request_id,
      );
    };
    let action;
    const status = [];
    if (entry === "older_preview") {
      // Exact old preview shape, unexpired, same owner, revision, fact and source.
      // Its only proposed value equals the existing one. Exercise confirm directly.
      const proposal = {
        field: "travel_limit",
        fact_id: original.fact_id,
        before: original.value,
        after: original.value,
        source_turn_id: original.source_turn_id,
        evidence: text,
        reset_uses: true,
        affected_outputs: ["profile", "matching_withdrawn"],
      };
      const {
        rows: [{ id }],
      } = await pool.query(
        "INSERT INTO edit_previews(member_id,base_revision,changes,expires_at) VALUES ($1,$2,$3,$4) RETURNING id",
        [
          user.owner,
          p.profile_revision,
          JSON.stringify([proposal]),
          new Date(Date.parse(start) + 600000),
        ],
      );
      action = async () => {
        await confirm(id, crypto.randomUUID());
        return "APPLIED";
      };
    } else if (entry === "ask" || entry === "clarified") {
      action = async () => {
        let v;
        if (entry === "clarified") {
          const question = await ask("Make that 30 minutes.");
          assert(asksTrip(question));
          v = await ask("For a date.", question);
        } else v = await ask("Change my travel limit to 30 minutes.");
        if (hasAction(v)) return "ACTION_OFFERED";
        return v.kind === "answer" &&
          /30/.test(lines(v)) &&
          /already|unchanged|still|no change|nothing|stays/i.test(lines(v))
          ? "ALREADY_SET"
          : "NO_ACKNOWLEDGEMENT";
      };
    } else if (entry === "actual_change") {
      const draft = await preview(corrected);
      assert(same(await own(user), p));
      assert.equal(draft.changes.length, 1);
      assert.equal(draft.changes[0].before, "30 minutes");
      assert.equal(draft.changes[0].after, "20 minutes");
      const key = crypto.randomUUID();
      action = async () => {
        await confirm(draft.edit_id, key);
        return "SAVED";
      };
    } else
      action = async () => {
        const draft = await preview(text);
        return draft.edit_id || draft.changes?.length
          ? "PREVIEW_OFFERED"
          : "NO_PREVIEW";
      };
    const before = await state(user);
    let first;
    for (let i = 0; i < 2; i++) {
      try {
        status.push(await action());
      } catch (e) {
        if (![409, 422].includes(e.status) || !/^[A-Z_]+$/.test(e.code))
          throw e;
        status.push(e.code);
      }
      if (i === 0) first = await state(user);
    }
    const after = await state(user);
    const f = fact(after.profile, "travel_limit");
    checks.push({
      entry,
      status,
      initial_state_kept: same(before, first),
      second_state_kept: same(first, after),
      profile_kept: same(p, after.profile),
      revision_delta: after.profile.profile_revision - p.profile_revision,
      matching_on: f.use_for_matching,
      commute_kept: same(commute, fact(after.profile, "example")),
      minutes: parseInt(f.value, 10),
    });
  }
  assert.equal(blocked, 0);
  process.stdout.write(JSON.stringify(checks));
} catch (e) {
  console.error(
    "Fixture error G1-00",
    stage + "_" + (/^[A-Z_]+$/.test(e.code) ? e.code : e.name),
  );
  process.exitCode = 2;
} finally {
  await pool.end();
}
