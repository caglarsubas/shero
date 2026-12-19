// Synthetic rehearsal only. Clone an actual PostgreSQL snapshot, erase one
// subject on the source, then reconcile the offline copy against the newer
// deletion ledger. The copy never serves a browser or worker.
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { Client, Pool, type PoolClient } from "pg";
import { assertTest } from "../packages/db/bootstrap";
import { config } from "../packages/db/config";
import { context, pool, transaction } from "../packages/db/core";
import { closeAccount } from "../packages/db/controls";
import {
  dispatchDeletion,
  localDeletionVerified,
  reconcileDeletion,
  type DeletionRecord,
} from "../packages/db/deletion";
import { reconcile } from "../packages/db/proposals";
import { dispatchContact } from "../packages/db/contact";
import { connect } from "../tests/connect";
import { apiFor, reset } from "../tests/helpers";

function requireCheck(condition: unknown): asserts condition {
  if (!condition) throw new Error("REHEARSAL_CHECK_FAILED");
}
const marker = "shero-synthetic-only-v1";
const source = "shero_test_restore";
const canary = "synthetic-restore-private-message";
const retained = "synthetic-selected-safety-copy";

async function prime() {
  await reset();
  const { a, d, id } = await connect();
  const chat = `connections/${id}/messages` as const;
  const { messages } = await d.post(chat, { text: retained });
  requireCheck(await dispatchContact());
  await a.post("safety/reports", {
    connection_id: id,
    category: "scam",
    message_ids: [messages[0].id],
  });
  await a.post(chat, { text: canary });
  await transaction(async (db) => {
    await assertTest(db);
    await db.query(
      "INSERT INTO simulated_processor_handles(member_id,processor) SELECT $1,unnest(enum_range(NULL::deletion_processor))",
      [a.owner],
    );
  });
}

// Use the command and worker code, never a list of ad-hoc recovery deletes.
// An absent ledger, mismatched identity or failed verification aborts before
// a recovered connection can become available.
async function restore(db: PoolClient, records: DeletionRecord[]) {
  requireCheck(records.length === 1);
  const [record] = records;
  const ctx = await context(db, record.member_id);
  const {
    rows: [member],
  } = await db.query(
    "SELECT actor,deleted_at FROM members WHERE id=$1 AND role='member'",
    [ctx.owner],
  );
  requireCheck(member);
  if (!member.deleted_at) {
    await reconcile(ctx, true);
    ctx.now = record.requested_at;
    await closeAccount(ctx, { confirm: true }, member.actor, false, record.id);
    requireCheck(await reconcileDeletion(db, record.id));
  }
  requireCheck(await localDeletionVerified(db, ctx.owner));
  requireCheck(
    (
      await db.query(
        "SELECT 1 FROM deletion_receipts WHERE id=$1 AND member_id=$2 AND reconciled_at IS NOT NULL",
        [record.id, ctx.owner],
      )
    ).rowCount === 1,
  );
}

async function drill() {
  // Run setup in a separate process so every connection to the template is
  // closed before CREATE DATABASE. Only the marked restore slot can be reset.
  await promisify(execFile)(
    process.execPath,
    ["--import", "tsx", fileURLToPath(import.meta.url), "--prime"],
    { timeout: 90000 },
  );
  const copyName = `shero_test_restore_${randomBytes(6).toString("hex")}`;
  const admin = new Client({ ...config.connection, database: "postgres" });
  const copy = new Pool({ ...config.connection, database: copyName, max: 1 });
  let created = false;
  await admin.connect();
  try {
    // The prime process has validated the source marker. The generated name
    // is never reused. CREATE fails if a database of that name already exists.
    await admin.query(
      `CREATE DATABASE "${copyName}" TEMPLATE "${source}" ALLOW_CONNECTIONS false`,
    );
    created = true;
    await admin.query(`REVOKE CONNECT ON DATABASE "${copyName}" FROM PUBLIC`);
    await admin.query(`ALTER DATABASE "${copyName}" ALLOW_CONNECTIONS true`);
    await transaction(assertTest);
    const a = apiFor("A");
    await a.delete("me", { confirm: true });
    requireCheck(await dispatchDeletion());
    const { rows: ledger } = await pool.query<DeletionRecord>(
      "SELECT id,member_id,requested_at FROM deletion_receipts WHERE reconciled_at IS NOT NULL",
    );
    requireCheck(ledger.length === 1 && ledger[0].member_id === a.owner);
    const db = await copy.connect();
    try {
      requireCheck(
        (
          await db.query(
            "SELECT 1 FROM public.test_marker WHERE label=$1 AND current_database()=$2",
            [marker, copyName],
          )
        ).rowCount === 1,
      );
      await db.query("BEGIN");
      await db.query("LOCK TABLE members IN ACCESS EXCLUSIVE MODE");
      requireCheck(
        (
          await db.query(
            "SELECT 1 FROM messages WHERE body=$1 AND delivered_at IS NULL",
            [canary],
          )
        ).rowCount === 1,
      );
      requireCheck(
        (
          await db.query("SELECT 1 FROM member_photos WHERE member_id=$1", [
            a.owner,
          ])
        ).rowCount === 1,
      );
      requireCheck(
        (
          await db.query(
            "SELECT 1 FROM simulated_processor_handles WHERE member_id=$1",
            [a.owner],
          )
        ).rowCount === 5,
      );
      await restore(db, ledger);
      await restore(db, ledger);
      await db.query("COMMIT");
      // Re-read after commit, including the deferred cascades and exceptions.
      requireCheck(await localDeletionVerified(db, a.owner));
      requireCheck(
        (
          await db.query("SELECT 1 FROM case_evidence WHERE body=$1", [
            retained,
          ])
        ).rowCount === 1,
      );
      requireCheck(
        (await db.query("SELECT 1 FROM first_ready WHERE member_id IS NULL"))
          .rowCount === 1,
      );
      requireCheck(
        (
          await db.query("SELECT 1 FROM profiles WHERE member_id=$1", [
            apiFor("D").owner,
          ])
        ).rowCount === 1,
      );
      requireCheck(
        (
          await db.query(
            "SELECT 1 FROM outbox WHERE event_type='deletion.reconciled'",
          )
        ).rowCount === 1,
      );
      requireCheck(
        (
          await db.query(
            "SELECT 1 FROM processor_deletions WHERE acknowledged_at IS NOT NULL AND removed=1",
          )
        ).rowCount === 5,
      );
      for (const query of [
        "SELECT 1 FROM case_evidence WHERE body=$1",
        "SELECT 1 FROM messages",
        "SELECT 1 FROM simulated_processor_handles",
        "SELECT 1 FROM outbox WHERE event_type IN ('message.queued','proposal.released','report.requested')",
      ])
        requireCheck(
          !(await db.query(query, query.includes("$1") ? [canary] : []))
            .rowCount,
        );
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  } finally {
    await copy.end();
    try {
      // Only drop the isolated copy created by this invocation. Never use
      // FORCE, a caller-selected name or an existing database.
      if (created) await admin.query(`DROP DATABASE "${copyName}"`);
    } finally {
      await admin.end();
    }
  }
  const result = {
    exercise: "M5-02",
    synthetic: true,
    completed_at: new Date().toISOString(),
    snapshot: "PostgreSQL template copy",
    stale_contact_found: true,
    ledger_replays: 2,
    reconciled: 1,
    processor_requests_confirmed: 5,
    remaining_delivery_jobs: 0,
    anonymous_readiness_preserved: true,
    selected_safety_evidence_preserved: true,
    other_account_preserved: true,
    copy_removed: true,
  };
  await mkdir(".local", { recursive: true });
  await writeFile(
    ".local/restore.json",
    `${JSON.stringify(result, null, 2)}\n`,
    { mode: 0o600 },
  );
  console.log(
    "M5-02 synthetic restore verified. Results in .local/restore.json",
  );
}

try {
  if (
    !config.test ||
    config.slot !== "restore" ||
    config.connection.database !== source
  )
    throw new Error("TEST_DB_REQUIRED");
  if (process.argv[2] === "--prime") await prime();
  else if (!process.argv[2]) await drill();
  else throw new Error("INVALID_OPTION");
} catch {
  console.error(
    "Restore rehearsal stopped. Verify the isolated restore test slot and PostgreSQL permissions.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
