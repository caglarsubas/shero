import { input } from "./paired-model";
import { qualifies, type Fit } from "./selective-model";
import { collect } from "./selective-sample";

export function extend(first: number, size: number, fit: Fit) {
  return collect("extension", first, size, (pair, prior) =>
    qualifies(fit, input(pair, prior)),
  );
}
if (import.meta.main) {
  if (process.argv[2] !== "extension")
    throw new Error("INVALID_EVIDENCE_STAGE");
  console.log(
    JSON.stringify(
      extend(
        Number(process.argv[3]),
        Number(process.argv[4]),
        JSON.parse(process.argv[5]),
      ),
    ),
  );
}
