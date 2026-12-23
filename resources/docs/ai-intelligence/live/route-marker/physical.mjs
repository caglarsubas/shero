// Verify the published physical observations and original frames without a device.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hash, utterances } from "../inputs.mjs";
const here = import.meta.dirname;
const eq = assert.deepStrictEqual;
const local = (name) => JSON.parse(readFileSync(join(here, name + ".json")));
const folder = join(here, "../../../validation/voice-route");
const result = local("results");
const old = local("screens");
const final = local("wording-screens");
const render = local("render");
const service = local("service");
const published = JSON.parse(readFileSync(join(folder, "replay.json")));
eq(published.comparison_sha256, hash(readFileSync(join(here, "service.json"))));
eq(published.service_sha256, service.service_sha256);
eq(published.decoder_sha256, result.decoder_sha256);
eq(published.frozen_revision, result.revision);
eq(published.build, final.build);
eq(published.synthetic, true);
eq(published.microphone, false);
for (const key of ["gb", "us", "text"]) {
  const app = published.inputs[key];
  eq(app.application_replay.case_ids, service.case_ids);
  for (const mode of ["control", "live"]) {
    const replay = service.inputs[key][mode];
    for (const name of [
      "passed",
      "total",
      "matching_rows",
      "failures",
      "changed",
      "dispatch_changes",
    ])
      eq(app[mode][name], replay[name]);
    eq(app[mode].primary_calls, replay.primary.length);
    eq(app[mode].separate_probes, replay.probes.length);
  }
}
eq(hash(readFileSync(join(folder, "app.sha256"))), final.manifest_sha256);
eq(readFileSync(join(folder, "BUILD_ID"), "utf8").trim(), final.build);
eq(render.source_manifests, [old.manifest_sha256, final.manifest_sha256]);
eq(final.build, "GkrXkEMuhXShbNjhT4gEs");
eq(
  final.manifest_sha256,
  "c19ceba3d254b7c955845f44d645f71dd2598f3fe9604ccd6b12f722347580e1",
);
eq(old.build, "zuxhREazS8mcJrsRNtswe");
eq(
  old.manifest_sha256,
  "81ca8c823ab40aa1179149e21c7b059d86bc21e5b1f905be1c398082070f5f76",
);
eq(final.service_sha256, service.service_sha256);
eq(old.service_sha256, service.service_sha256);
eq(
  render.after,
  "I can’t check this by voice. Type your question instead. Nothing has been sent.",
);
const questions = ["U03", "U53", "U54", "U56"];
const voices = ["gb", "us"];
const inputs = {};
for (const voice of voices) {
  const r = result.inputs[voice].recognition;
  const words = {
    ...Object.fromEntries(utterances.map((u) => [u.id, u.text])),
    ...r.raw_differences,
  };
  eq(hash(JSON.stringify(words)), r.transcript_sha256);
  eq(published.inputs[voice].first_pass_sha256, r.transcript_sha256);
  for (const [key, heard] of Object.entries(
    published.inputs[voice].raw_examples,
  ))
    eq(words[key], heard);
  eq(final.voices[voice].transcript_sha256, r.transcript_sha256);
  eq(final.voices[voice], old.voices[voice]);
  eq(render.voices[voice], { checked: 65, changed: questions, unchanged: 61 });
  inputs[voice] = words;
}
for (const [side, dimensions] of [
  ["cover", [411, 869, "CLOSED"]],
  ["inner", [749, 750, "OPENED"]],
]) {
  const receipt = final.physical[side];
  const file = (name) => readFileSync(join(folder, side, name));
  const raw = file("run.json");
  eq(hash(raw), receipt.receipt_sha256);
  eq(
    hash(readFileSync(join(folder, "prior", side, "run.json"))),
    old.physical[side].receipt_sha256,
  );
  const run = JSON.parse(raw);
  eq(run.build, final.build);
  eq(run.mode, "--speech-" + side);
  eq(run.synthetic, true);
  eq(run.finished, receipt.finished_utc);
  eq(run.checks.length, 19);
  eq(new Set(run.checks).size, 19);
  eq(receipt.checks, 19);
  eq(receipt.shared_frames_changed, []);
  eq(run.captures.length, 26);
  eq(new Set(run.captures.map((c) => c.name)).size, 26);
  eq(Object.keys(old.physical[side].screenshots).length, 18);
  for (const shot of run.captures) {
    eq([shot.width, shot.height, shot.posture], dimensions);
    eq(shot.overflow, 0);
    eq(shot.overrideActive, false);
    assert(/^[a-zA-Z0-9-]+$/.test(shot.name));
    const image = hash(file(shot.name + ".png"));
    eq(image, receipt.screenshots[shot.name], shot.name);
    const prior = old.physical[side].screenshots[shot.name];
    if (prior) {
      eq(image, prior);
      eq(
        hash(readFileSync(join(folder, "prior", side, shot.name + ".png"))),
        prior,
      );
    }
  }
  eq(
    Object.keys(receipt.screenshots).sort(),
    [
      ...Object.keys(old.physical[side].screenshots),
      ...voices.flatMap((v) =>
        questions.map((id) => v + "-" + id + "-outside"),
      ),
    ].sort(),
  );
  const rows = run.observations;
  eq(rows.length, 19);
  eq(hash(JSON.stringify(rows)), receipt.observation_sha256);
  eq(rows.at(-1), { reads: 20, lookups: 6, otherWrites: 0, unchanged: true });
  for (const voice of voices) {
    for (const id of ["U07", "U08", "U48", "U12", "U13", ...questions]) {
      const r = rows.find((x) => x.id === id && x.voice === voice);
      eq(r.heard, inputs[voice][id]);
      eq(r.edited, false);
      if (questions.includes(id) || id === "U12" || id === "U13") {
        eq(r.state, { U12: "private", U13: "change" }[id] ?? "outside");
        eq(r.lookups, 0);
        eq(r.rawMarkerSent, false);
      } else {
        eq(
          [r.router, r.journey, r.askedOnce, r.preApprovalLookups],
          ["engine", "J04", true, 0],
        );
      }
    }
  }
  console.log(
    side,
    run.build,
    "19/19, 26 frames, 6 deliberate lookups, no writes",
  );
}
