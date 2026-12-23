import { expect, test } from "vitest";
import { inputLevel, type InputLevel } from "../apps/web/app/microphone";

test("The level indicator ignores isolated peaks and preserves all PCM bytes", () => {
  const changes: InputLevel[] = [];
  const check = inputLevel((v) => changes.push(v));
  function feed(samples: number, amplitude: number) {
    const pcm = Buffer.alloc(2 * samples);
    for (let i = 0; i < samples; i++)
      pcm.writeInt16LE(i % 2 ? amplitude : -amplitude, 2 * i);
    const original = Buffer.from(pcm);
    for (let i = 0; i < pcm.length; i += 256) check(pcm.subarray(i, i + 256));
    expect(pcm.equals(original)).toBe(true);
  }
  feed(19199, 15);
  expect(changes).toEqual([]);
  feed(1, 0);
  expect(changes).toEqual(["quiet"]);
  feed(1, 32767);
  feed(1599, 700);
  feed(48000, 0);
  expect(changes).toEqual(["quiet", "sound"]);
  feed(4800, 32767);
  for (let i = 0; i < 6; i++) {
    feed(3040, 1400);
    feed(3040, 32767);
  }
  feed(6400, 1400);
  expect(changes).toEqual(["quiet", "sound", "loud"]);
  feed(8000, 1400);
  expect(changes).toEqual(["quiet", "sound", "loud", "sound"]);
  const fresh = inputLevel((v) => changes.push(v));
  fresh(Buffer.alloc(38400));
  expect(changes.at(-1)).toBe("quiet");
});
