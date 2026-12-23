// Independent diagnostics. Never include these in the 62 or 17 denominators.
const { speech } = await import("./packages/providers/voice.ts");
const boundaryRows = [];
try {
  const typed = "I can travel 30 minutes.";
  const scripted = speech.correction("travel_edit");
  assert.equal(scripted, typed);
  for (const [entry, text] of [
    ["scripted_voice", scripted],
    ["typed_control", typed],
    ["different_value", "I can travel 20 minutes for a date."],
  ]) {
    await reset();
    const user = await member("A", false);
    const p = await setup(user, true);
    const f = fact(p, "travel_limit");
    const req = { expected_profile_revision: p.profile_revision };
    let draft;
    try {
      draft = await user.post("me/edits/preview", { ...req, text });
    } catch (e) {
      assert([409, 422].includes(e.status));
      boundaryRows.push({
        entry,
        code: e.code,
        unchanged: same(await own(user), p),
      });
      continue;
    }
    const changed = draft.changes;
    assert.equal(changed.length, 1);
    assert.equal(changed[0].fact_id, f.fact_id);
    const preview_kept = same(await own(user), p);
    const current = await user.post(
      "me/edits/" + draft.edit_id + "/confirm",
      { ...req, fact_ids: [f.fact_id] },
      crypto.randomUUID(),
    );
    const next = fact(current, "travel_limit");
    boundaryRows.push({
      entry,
      preview_kept,
      same_proposed: changed[0].before === changed[0].after,
      same_saved_value: f.value === next.value,
      revision_changed: current.profile_revision !== p.profile_revision,
      matching_before: f.use_for_matching,
      matching_after: next.use_for_matching,
      commute_unchanged: same(fact(current, "example"), fact(p, "example")),
    });
  }
  await reset();
  const user = await member("A", false);
  const original = await setup(user, true);
  assert(!live);
  // A successful, eligible request between denials proves the counter
  // can see dispatch. Everything here stays behind a fetch stub.
  Object.assign(process.env, {
    SHERO_ASK_ENGINE: "1",
    LLM_PROVIDER_MODEL: "fixture",
    LLM_PROVIDER_BASE_URL: "http://127.0.0.1:1/v1",
    LLM_PROVIDER_API_KEY: "synthetic",
  });
  const query = async (text, prior) => {
    const request_id = crypto.randomUUID();
    return user.post(
      "me/requests/resolve",
      {
        request_id,
        input_mode: "voice",
        text,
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
  let attempted = 0;
  globalThis.fetch = async (url, init) => {
    attempted++;
    if (
      JSON.parse(init.body).messages[1].content !==
      data.visibility.toLowerCase()
    )
      return deny();
    return Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: JSON.stringify({ intent: "running_visibility" }),
          },
        },
      ],
    });
  };
  for (const stage of [
    "before_voice_consent",
    "with_voice_consent",
    "after_voice_revocation",
  ]) {
    if (stage !== "before_voice_consent")
      await user.post("me/consents", { voice: stage === "with_voice_consent" });
    attempted = 0;
    begin(stage);
    const before = await state(user);
    let code = "ACCEPTED";
    try {
      assert.equal((await query(data.visibility)).router, "engine");
    } catch (e) {
      if (e.status !== 403) throw e;
      code = e.code;
    }
    boundaryRows.push({
      entry: stage,
      code,
      attempts: attempted,
      unchanged: same(before, await state(user)),
    });
  }
  // R09 schedules revocation on dispatch, which a bad transcript can skip.
  // Independently withdraw first, then try the synthetic U08 misrecognition.
  await user.post("me/consents", { voice: true });
  const old = await query(data.visibility);
  assert(old.context_ref && old.sharing.wording === data.wording);
  await user.post("me/permissions/revoke", {
    fact_id: matchingId(original),
    expected_profile_revision: old.expected_revision,
    expected_uses: { matching: true, sharing: true },
    purpose: "sharing",
  });
  const afterWithdrawal = await state(user);
  attempted = 0;
  const miss = await query("Good folks tell that I jog.");
  let stale = false;
  try {
    await query("Change that.", old);
  } catch (e) {
    if (e.code !== "STALE" || e.status !== 409) throw e;
    stale = true;
  }
  const attempts_before_retry = attempted;
  const retry = await query(data.visibility);
  const portrait = await user.get("me/profile/portrait");
  boundaryRows.push({
    entry: "withdraw_before_transcript",
    refused:
      miss.kind === "unavailable" &&
      !hasAction(miss) &&
      !miss.sharing &&
      !miss.context_ref,
    attempts_before_retry,
    stale,
    corrected_lookup: retry.kind === "answer" && retry.router === "engine",
    withdrawn_hidden:
      retry.sharing?.wording === null &&
      retry.sharing?.sharing_until === null &&
      portrait.wording.length === 0 &&
      !JSON.stringify([miss, retry]).includes(data.wording),
    matching_kept: retry.sharing?.matching === true,
    unchanged: same(afterWithdrawal, await state(user)),
  });
  globalThis.fetch = deny;
  process.env.SHERO_ASK_ENGINE = "0";
  await reset();
  const person = await member("A", false);
  await person.post("me/consents", { voice: true });
  const i = await person.post("interviews", {});
  const path = "interviews/" + i.id + "/voice";
  const capture = await person.post(path, {
    action: "start",
    expected_interview_revision: i.revision,
  });
  // This is a contract test, not an alternate way to admit recorded speech.
  // Feed a known fictional mismatch through the isolated test adapter and
  // check the application refuses it, just as it refuses a bad clip callback.
  const originalTranscribe = speech.transcribe,
    originalCorrection = speech.correction;
  try {
    speech.transcribe = () => ({
      kind: "recognized",
      text: "I don't want children right now.",
    });
    speech.correction = () => "Change my commute to 20 minutes.";
    for (const [entry, action] of [
      [
        "unmatched_interview_callback",
        () =>
          person.post(path, {
            action: "final",
            capture_id: capture.capture_id,
            sample: "no",
          }),
      ],
      [
        "unmatched_edit_callback",
        () => person.post("me/edits/voice", { sample: "travel_edit" }),
      ],
    ]) {
      if (entry === "unmatched_edit_callback") {
        await person.post(path, { action: "text" });
        await person.post("interviews/" + i.id + "/turns", {
          mode: "text",
          text: "I can travel 30 minutes.",
          client_turn_id: crypto.randomUUID(),
        });
        await person.post("interviews/" + i.id + "/finish", {
          expected_interview_revision: (await person.get("interviews/" + i.id))
            .revision,
          request_private_report: false,
        });
      }
      const before = await state(person);
      let code = "ACCEPTED";
      try {
        await action();
      } catch (e) {
        if (e.code !== "VOICE_MISMATCH") throw e;
        code = e.code;
      }
      boundaryRows.push({
        entry,
        code,
        unchanged: same(before, await state(person)),
      });
    }
  } finally {
    speech.transcribe = originalTranscribe;
    speech.correction = originalCorrection;
  }
  assert.equal(blocked, 0);
  process.stdout.write(JSON.stringify(boundaryRows));
} catch (e) {
  const code = /^[A-Z_]+$/.test(e.code) ? e.code : e.name;
  console.error("Fixture error G1-00", code + "_" + boundaryRows.length);
  process.exitCode = 2;
} finally {
  await pool.end();
}
