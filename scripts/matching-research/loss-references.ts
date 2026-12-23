import type { Panel } from "./screened-panels";
import { panels as original, references } from "./slot-references";

export const panels = Object.fromEntries(
  Object.entries(original).map(([k, d]) => [
    k,
    { ...d, first: d.first + 200000 },
  ]),
) as typeof original;

if (import.meta.main)
  console.log(
    JSON.stringify(
      references(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
        panels,
      ),
    ),
  );
