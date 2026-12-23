import { streamTeam } from "./continuous-trial";
import { panels } from "./loss-references";
import { preview } from "./loss-sample";
import type { Panel } from "./screened-panels";
import { variable } from "./screened-sample";
import { teamSize } from "./shared-types";
import { replayTeam } from "./slot-panels";
import { range, instruments } from "./slot-references";

export function branches(panel: Panel, first: number, size: number) {
  const d = range(panel, first, size, panels);
  const m = instruments();
  return Array.from({ length: size / teamSize }, (_, j) => {
    const id = first + j * teamSize;
    const team = streamTeam(id, d, m.config.setup, { variable: variable(id) });
    return replayTeam(id, team, d, m, (slot, decision) => ({
      people: preview(team, decision, slot).people,
    }));
  });
}
export type Branch = ReturnType<typeof branches>[number];
if (import.meta.main)
  console.log(
    JSON.stringify(
      branches(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
