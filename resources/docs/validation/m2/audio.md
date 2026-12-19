# M2 synthetic audio fixtures

The [26 public MP3s](../../../../apps/web/public/voice/) contain 12 prompts, eight answers, four corrections, one second of silence and one second of generated noise. All words come from the [fixture manifest](../../../../packages/contracts/voice.ts). No microphone, member audio or external speech service was used. Denial, failure and disconnection are events without clips.

## Reproduction

From the repository root, use Node 24.21.0 with the locked workspace dependencies, CPython 3.12.11, `espeakng-loader==0.2.4` (eSpeak NG 1.52.0), FFmpeg 8.1.1 and LAME 3.100. These generation tools are unnecessary for playback.

1. Iterate `samples`, then `edits`, then `voicePrompts` in declaration order. Use the exact UTF-8 `text` for samples and edits. For prompts use the string value and prefix the key with `prompt-`. Skip `denied`, `failure` and `disconnect`.
2. Load `espeakng_loader.get_library_path()` via Python `ctypes.CDLL`. Call `espeak_Initialize(2, 0, get_data_path().encode(), 0)` once. Register an `espeak_SetSynthCallback` that appends the returned signed 16-bit samples to a fresh buffer per clip.
3. Use `espeak_SetVoiceByName` with `en-us+f3` for every prompt, `en+m3` for `commitment`, `yes`, `example`, `boundary` and `reflection`, and `en-us+f2` for the rest. Set 155 words per minute with `espeak_SetParameter(1,155,0)`. For each nonempty phrase `b = text.encode()`, call `espeak_Synth(b, len(b)+1, 0, 1, 0, 1, None, None)`.
4. For `silence` use 22,050 zero samples. For `noise` instantiate `rng = random.Random(501)` once and concatenate 22,050 values of `struct.pack("<h", rng.randint(-2500, 2500))`.
5. Pipe each mono buffer into the following encoder with the corresponding fixture key. Call `espeak_Terminate()` after the last clip.

```sh
ffmpeg -f s16le -ac 1 -ar 22050 -i - -map_metadata -1 \
  -c:a libmp3lame -b:a 64k "apps/web/public/voice/${key}.mp3"
```

## Evidence boundary

The [offline adapter](../../../../packages/providers/voice.ts) maps a selected clip ID to a scripted transcript or failure. [Voice tests](../../../../tests/voice.test.ts) exercise ordering, recovery and scoring on injected transcript differences. The word-error calculation tests arithmetic only. Recognition quality, accent coverage, noisy-room usability and real device capture remain unmeasured. Different builds of the synthesizer or codec may produce different bytes.
