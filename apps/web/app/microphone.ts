import {
  maxBytes,
  minBytes,
  rate,
  limitSeconds,
} from "../../../packages/contracts/microphone";

// Local feedback only. Inspect 100 ms at a time without retaining a second
// audio buffer. Once sound is detected, normal pauses must not trigger a warning.
export type InputLevel = "waiting" | "quiet" | "sound" | "loud";

export function inputLevel(report: (level: InputLevel) => void) {
  let level: InputLevel = "waiting";
  let samples = 0,
    squared = 0,
    clipped = 0,
    windows = 0,
    lastOverload = -Infinity;
  return (chunk: Uint8Array) => {
    const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    for (let i = 0; i < view.byteLength; i += 2) {
      const value = view.getInt16(i, true) / 32768;
      squared += value * value;
      if (Math.abs(value) > 0.995) clipped++;
      if (++samples !== rate / 10) continue;
      windows++;
      // Keep the warning steady through short bursts of clipping. Avoid
      // repeating live status changes while the speaker adjusts the phone.
      if (clipped >= samples * 0.02) lastOverload = windows;
      const next =
        windows - lastOverload < 8
          ? "loud"
          : squared / samples >= 0.0001
            ? "sound"
            : level === "waiting" && windows >= 12
              ? "quiet"
              : level;
      if (next !== level) {
        level = next;
        report(next);
      }
      samples = squared = clipped = 0;
    }
  };
}

// Keep a single bounded utterance in memory. A cancelled permission prompt
// may resolve after navigating away. Its stream must never start buffering.
export async function listen(
  signal: AbortSignal,
  interrupted: () => void,
  report: (level: InputLevel) => void,
) {
  signal.throwIfAborted();
  if (
    !window.isSecureContext ||
    document.hidden ||
    !navigator.mediaDevices?.getUserMedia
  )
    throw Error("UNAVAILABLE");
  const audio = new AudioContext({ sampleRate: rate });
  let stream: MediaStream | undefined, worklet: AudioWorkletNode | undefined;
  let timeout: number | undefined,
    used = 0,
    disposed = false;
  const bytes = new Uint8Array(maxBytes);
  const measure = inputLevel(report);
  const dispose = () => {
    disposed = true;
    signal.removeEventListener("abort", dispose);
    clearTimeout(timeout);
    stream?.getTracks().forEach((t) => {
      t.removeEventListener("ended", interrupted);
      t.removeEventListener("mute", interrupted);
      t.stop();
    });
    worklet?.port.close();
    worklet?.disconnect();
    if (audio.state !== "closed") void audio.close().catch(() => {});
    bytes.fill(0);
  };
  signal.addEventListener("abort", dispose, { once: true });
  try {
    if (audio.sampleRate !== rate || !audio.audioWorklet)
      throw Error("UNAVAILABLE");
    const resumed = audio.resume();
    // Do not request a stream until the member has explicitly chosen the mic.
    const opening = navigator.mediaDevices
      .getUserMedia({ video: false, audio: { channelCount: 1 } })
      .then((value) => {
        stream = value;
        if (disposed || signal.aborted || document.hidden) {
          dispose();
          throw Error("CANCELLED");
        }
      });
    await Promise.all([
      resumed,
      opening,
      audio.audioWorklet.addModule("/shero-voice-pcm.js"),
    ]);
    signal.throwIfAborted();
    const live = stream as MediaStream | undefined;
    if (
      live?.getAudioTracks().length !== 1 ||
      live.getAudioTracks()[0].readyState !== "live" ||
      audio.state !== "running"
    )
      throw Error("UNAVAILABLE");
    for (const t of live.getTracks()) {
      t.addEventListener("ended", interrupted);
      t.addEventListener("mute", interrupted);
    }
    worklet = new AudioWorkletNode(audio, "shero-voice", {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    // An Android permission result can precede the first input frame.
    // Start the short capture deadline now, but cue the speaker only once
    // the capture graph has delivered bytes. Silence is a valid first frame.
    let ready!: () => void, cancelStart!: () => void;
    const first = new Promise<void>((resolve, reject) => {
      ready = resolve;
      cancelStart = () => reject(new Error("CANCELLED"));
    });
    signal.addEventListener("abort", cancelStart, { once: true });
    worklet.onprocessorerror = interrupted;
    worklet.port.onmessage = ({ data }: { data: ArrayBuffer }) => {
      const chunk = new Uint8Array(data);
      if (disposed) {
        chunk.fill(0);
        return;
      }
      if (
        !signal.aborted &&
        !document.hidden &&
        used + chunk.length <= bytes.length
      ) {
        measure(chunk);
        bytes.set(chunk, used);
        used += chunk.length;
        if (used === chunk.length && used > 0) ready();
      } else if (!signal.aborted) interrupted();
      chunk.fill(0);
    };
    audio
      .createMediaStreamSource(live)
      .connect(worklet)
      .connect(audio.destination);
    timeout = window.setTimeout(interrupted, limitSeconds * 1000);
    try {
      await first;
    } finally {
      signal.removeEventListener("abort", cancelStart);
    }
    signal.throwIfAborted();
    return () => {
      signal.throwIfAborted();
      const pcm = bytes.slice(0, used);
      dispose();
      if (pcm.length < minBytes || !pcm.some((b) => b !== 0)) {
        pcm.fill(0);
        throw Error("EMPTY");
      }
      return pcm;
    };
  } catch (err) {
    dispose();
    throw err;
  }
}
