import { config } from "../packages/db/config";
import { documentAllocation } from "../packages/db/costs";
import { pool, transaction } from "../packages/db/core";

const [flag, amount, reason, extra] = process.argv.slice(2);
try {
  if (
    config.runtime !== "local" ||
    flag !== "--owner-confirms" ||
    !/^\d+$/.test(amount ?? "") ||
    extra !== undefined
  )
    throw Error(
      "Use SHERO_RUNTIME=local pnpm exec tsx scripts/allocate-budget.ts --owner-confirms <total ceiling in test cents> <recovery|evaluation>",
    );
  await transaction((db) =>
    documentAllocation(db, { ceiling: Number(amount), reason }),
  );
  console.log(
    "Local owner allocation on file. Approved total in simulated cents",
    amount,
  );
} finally {
  await pool.end();
}
