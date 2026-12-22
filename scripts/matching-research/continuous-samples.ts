import { runStream, setupStream, streamTeam } from "./continuous-trial";
import { teamSize } from "./shared-types";

export const splits = {
  train: { first: 150000, pools: 4800 },
  calibrate: { first: 155000, pools: 1600 },
  validate: { first: 157000, pools: 1600 },
} as const;
export const shard = 800;
export function streamSamples(first: number, pools: number) {
  if (
    !Number.isSafeInteger(first) ||
    first % teamSize ||
    !Number.isSafeInteger(pools) ||
    pools <= 0 ||
    pools % teamSize ||
    !Object.values(splits).some(
      (x) => first >= x.first && first + pools <= x.first + x.pools,
    )
  )
    throw new Error("INVALID_SAMPLE");
  const setup = setupStream(),
    rows = [];
  for (let start = first; start < first + pools; start += teamSize) {
    const group = start / teamSize;
    const design = {
      activeWeeks: group % 4 === 0 ? 52 : 26,
      busy: !!(Math.floor(group / 4) % 2),
      pressure: Math.floor(group / 8) % 4 === 0,
    };
    const team = streamTeam(start, design, setup);
    const run = runStream(team, design, setup, {
      desk: "together",
      adaptive: true,
      model: "none",
    });
    for (const [i, r] of run.rows.entries()) {
      rows.push({
        index: start + i,
        ...design,
        loss: r.impact.loss,
        steps: r.approvals.map(({ week, prior, features }) => ({
          week,
          prior,
          features,
        })),
      });
    }
  }
  return rows;
}
if (import.meta.main)
  console.log(JSON.stringify(streamSamples(Number(process.argv[2]), shard)));
