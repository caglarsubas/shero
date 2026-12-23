// Optional offline control for the signed 16 kHz worklet. Synthetic files only.
// This never opens an audio device, loads a model, or contacts a service.
import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { hash } from "../inputs.mjs";

const [, , app, cache] = process.argv;
assert(
  app && cache,
  "Expected app source root and pinned synthetic PCM directory",
);
const source = read(join(app, "apps/web/public/shero-voice-pcm.js"));
assert.equal(
  hash(source),
  "4104ae2ccc6a9094ed739f5d13f2dca73759f3885a899b5f6654ed5f57a7a8a9",
);
const manifest = read(join(import.meta.dirname, "../first-pass/audio.json"));
assert.equal(
  hash(manifest),
  "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b",
);

let Worklet, chunks;
vm.runInNewContext(source.toString(), {
  AudioWorkletProcessor: class {
    port = {
      postMessage(bytes, transfer) {
        assert.equal(transfer[0], bytes);
        chunks.push(Buffer.from(bytes));
      },
    };
  },
  registerProcessor(id, ctor) {
    assert.equal(id, "shero-voice");
    Worklet = ctor;
  },
});
let clips = 0,
  frames = 0;
for (const [voice, data] of Object.entries(JSON.parse(manifest).clips)) {
  for (const [id, sha] of Object.entries(data.sha256)) {
    const input = read(join(cache, voice, id + ".pcm"));
    assert.equal(hash(input), sha);
    assert(
      input.length >= 3200 && input.length <= 480000 && !(input.length % 2),
    );
    const worklet = new Worklet();
    chunks = [];
    for (let start = 0; start < input.length; start += 256) {
      const mono = Float32Array.from({ length: 128 }, (_, i) => {
        const n = start + i * 2;
        return n < input.length ? input.readInt16LE(n) / 32768 : 0;
      });
      const output = new Float32Array(128);
      assert.equal(worklet.process([[mono]], [[output]]), true);
      assert(output.every((x) => x === 0));
      frames++;
    }
    const result = Buffer.concat(chunks);
    assert.equal(result.length, Math.ceil(input.length / 256) * 256);
    assert(result.subarray(input.length).every((x) => x === 0));
    assert.equal(hash(result.subarray(0, input.length)), sha);
    clips++;
  }
}
assert.equal(clips, 130);
chunks = [];
new Worklet().process([[new Float32Array([-1.5, -1, -0.5, 0, 0.5, 1, 1.5])]]);
assert.equal(chunks[0].toString("hex"), "0080008000c000000040ff7fff7f");
console.log(
  JSON.stringify({
    source: "synthetic_only",
    clips,
    frames,
    worklet_sha256: hash(source),
    silent_output: true,
    clamping: true,
  }),
);
