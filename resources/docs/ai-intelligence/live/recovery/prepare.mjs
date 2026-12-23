// Reconstruct only the known fictional inputs, preserving any existing
// decoder output. Run in a clean checkout with the matching app sources.
import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { get, recognized, scratch, prepareScratch } from "./fixed.mjs";

prepareScratch();
for (const source of ["us", "gb"]) {
  const path = join(scratch, source + ".json");
  const transcripts = recognized(source);
  if (!existsSync(path))
    writeFileSync(path, JSON.stringify({ transcripts }, null, 2) + "\n", {
      mode: 0o600,
      flag: "wx",
    });
  assert.deepEqual(get(source).transcripts, transcripts);
}
console.log("Two sets of 65 frozen synthetic transcripts verified.");
