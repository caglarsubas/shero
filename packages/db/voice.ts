import { meterSpeech } from "./costs";
import { randomUUID } from "node:crypto";
import { type Ctx, fail } from "./core";
import { timing, type ClockRecord } from "../domain/voice";
import {
  voiceCommand,
  voiceEdit,
  type Interview,
  type VoiceRecovery,
} from "../contracts/interview";
import { speech, speechCallback } from "../providers/voice";
import { edits, samples } from "../contracts/voice";
import { prohibited } from "../domain/interview";

export interface VoiceRecord extends ClockRecord {
  id: string;
  capture_id: string | null;
  capture_prepaid: boolean;
  misses: number;
  revision: number;
  topic: string;
}

// Called under the same member lock as permission changes and pause.
// A re-grant cannot recover an old capture ID.
export async function stopVoice(ctx: Ctx) {
  const {
    rows: [row],
  } = await ctx.db.query<VoiceRecord>(
    "SELECT * FROM interviews WHERE member_id=$1 AND mode='voice' AND status='active'",
    [ctx.owner],
  );
  if (row) await transition(ctx, row, "text", "idle");
}

async function requireVoice({ db, owner }: Ctx) {
  const { rowCount } = await db.query(
    "SELECT 1 FROM permissions WHERE member_id=$1 AND purpose='voice' AND subject='' AND allowed",
    [owner],
  );
  if (!rowCount) fail("VOICE_PERMISSION_REQUIRED", 403);
}

export async function voiceDraft(ctx: Ctx, body: unknown) {
  const { sample } = voiceEdit.parse(body);
  await requireVoice(ctx);
  await meterSpeech(ctx);
  const text = speech.correction(sample);
  if (prohibited(text)) fail("REPHRASE_PRIVATELY");
  if (text !== edits[sample].text) fail("VOICE_MISMATCH");
  return { text };
}

async function transition<T extends VoiceRecord>(
  ctx: Ctx,
  row: T,
  mode: Interview["mode"],
  state: Interview["voice_state"],
  capture: string | null = null,
) {
  const { active, voice } = timing(row, ctx.now);
  const missed = state === "missed";
  const { rows } = await ctx.db.query<T>(
    `
    UPDATE interviews SET mode=$3,voice_state=$4,capture_id=$5,active_ms=$6,voice_ms=$7,
      touched_at=$8,revision=revision+1,misses=misses+$9,missed_total=missed_total+$9
    WHERE member_id=$1 AND id=$2 RETURNING *`,
    [
      ctx.owner,
      row.id,
      mode,
      state,
      capture,
      active,
      voice,
      ctx.now,
      Number(missed),
    ],
  );
  return rows[0];
}

export async function receiveVoice<T extends VoiceRecord>(
  ctx: Ctx,
  row: T,
  body: unknown,
  view: (ctx: Ctx, row: T) => Promise<Interview>,
  accept: (text: string, capture: string) => Promise<Interview>,
): Promise<Interview> {
  const command = voiceCommand.parse(body);
  if (command.action === "recover") {
    // Under the same member lock as final delivery, close only the
    // unacknowledged capture. Never re-run recognition or submit from here.
    const { capture_id, expected_interview_revision } = command;
    let resolution: VoiceRecovery["resolution"] = "changed";
    if (
      !ctx.replay &&
      row.status === "active" &&
      row.capture_id === capture_id &&
      row.revision === expected_interview_revision
    ) {
      ctx.reference = capture_id;
      row = await transition(ctx, row, "text", "idle");
      resolution = "draft";
    } else if (
      ctx.replay?.reference === capture_id &&
      row.revision === expected_interview_revision + 1 &&
      row.status === "active" &&
      row.mode === "text"
    ) {
      // The check itself lost its reply. Restore a draft only if nothing
      // else has happened since we stopped this particular capture.
      resolution = "draft";
    } else if (
      (
        await ctx.db.query(
          "SELECT FROM turn_events WHERE interview_id=$1 AND client_turn_id=$2",
          [row.id, capture_id],
        )
      ).rowCount
    )
      resolution = "saved";
    const result: VoiceRecovery = { ...(await view(ctx, row)), resolution };
    return result;
  }
  if (ctx.replay && command.action !== "partial") {
    if (
      command.action === "start" &&
      (row.revision !== command.expected_interview_revision + 1 ||
        !row.capture_id)
    )
      fail("STALE_CAPTURE", 409);
    return view(ctx, row);
  }
  if (row.status !== "active") fail("STALE_CAPTURE", 409);
  if (
    "expected_interview_revision" in command &&
    command.expected_interview_revision !== undefined &&
    command.expected_interview_revision !== row.revision
  )
    fail("STALE_CAPTURE", 409);
  if (
    "capture_id" in command &&
    command.capture_id &&
    command.capture_id !== row.capture_id
  )
    fail("STALE_CAPTURE", 409);
  if (command.action === "text")
    return view(ctx, await transition(ctx, row, "text", "idle"));
  await requireVoice(ctx);
  if (command.action === "start") {
    if (row.topic === "Review" || timing(row, ctx.now).due)
      fail("REVIEW_FIRST", 409);
    await prepayCapture(ctx, row.id);
    return view(
      ctx,
      await transition(ctx, row, "voice", "listening", randomUUID()),
    );
  }
  if (command.action === "mute" || command.action === "interrupt") {
    return view(
      ctx,
      await transition(
        ctx,
        row,
        "voice",
        command.action === "mute" ? "muted" : "interrupted",
      ),
    );
  }
  if (row.mode !== "voice" || !row.capture_id) fail("STALE_CAPTURE", 409);
  // Repeating "processing" under a new command key must not invalidate
  // recovery or advance the interview. Reject stale captions before ASR.
  if (command.action !== "final" && row.voice_state !== "listening")
    fail("STALE_CAPTURE", 409);
  if (command.action === "processing") {
    return view(
      ctx,
      await transition(ctx, row, "voice", "thinking", row.capture_id),
    );
  }
  if (!("sample" in command)) fail("INVALID_FIELDS");
  // A pre-upgrade capture has no quote yet. Subsequent partial and final
  // callbacks are included in the fixed price of this particular capture.
  if (!row.capture_prepaid) await prepayCapture(ctx, row.id);
  let output: ReturnType<typeof speech.transcribe>;
  try {
    output = speechCallback.parse(speech.transcribe(command.sample));
  } catch {
    // Do not log provider exceptions, which can contain transcript text.
    return view(ctx, await transition(ctx, row, "text", "disconnected"));
  }
  if (output.kind === "recognized") {
    if (prohibited(output.text)) fail("REPHRASE_PRIVATELY");
    if (!output.text || output.text !== samples[command.sample].text)
      fail("VOICE_MISMATCH");
  }
  if (command.action === "partial") {
    const caption =
      output.kind === "recognized"
        ? output.text
            .split(" ")
            .slice(0, Math.ceil(output.text.split(" ").length / 2))
            .join(" ")
        : null;
    return { ...(await view(ctx, row)), caption };
  }
  if (output.kind === "recognized") return accept(output.text, row.capture_id);
  const mode = output.kind === "missed" && row.misses === 0 ? "voice" : "text";
  return view(ctx, await transition(ctx, row, mode, output.kind));
}

async function prepayCapture(ctx: Ctx, interview: string) {
  await meterSpeech(ctx);
  await ctx.db.query(
    "UPDATE interviews SET capture_prepaid=true WHERE id=$1 AND member_id=$2",
    [interview, ctx.owner],
  );
}
