import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Client, type PoolClient } from "pg";
import { config } from "./config";
import { clock, context, grant, pool, transaction } from "./core";
import { seedWaitingPhoto } from "./setup";
import { screenLegacyPhotos } from "./image-screening";
import { digest } from "../providers/local";

const marker = "shero-synthetic-only-v1";
const database = config.connection.database;

export async function prepareTest() {
  if (!config.test || !database.startsWith("shero_test_"))
    throw new Error("TEST_DB_REQUIRED");
  const admin = new Client({ ...config.connection, database: "postgres" });
  await admin.connect();
  try {
    if (
      !(
        await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [
          database,
        ])
      ).rowCount
    ) {
      // database is generated only from a validated slot. Never adopt an existing DB.
      await admin.query(`CREATE DATABASE "${database}"`);
      await pool.query("CREATE TABLE test_marker (label text primary key)");
      await pool.query("INSERT INTO test_marker VALUES ($1)", [marker]);
    }
  } finally {
    await admin.end();
  }
  await transaction(assertTest);
  await migrate();
}
export async function assertTest(db: PoolClient) {
  if (
    !config.test ||
    !database.startsWith("shero_test_") ||
    !(
      await db.query(
        "SELECT 1 FROM public.test_marker WHERE label=$1 AND current_database()=$2",
        [marker, database],
      )
    ).rowCount
  )
    throw new Error("TEST_MARKER_REQUIRED");
}
export async function migrate() {
  await transaction(async (db) => {
    if (config.test) await assertTest(db);
    await db.query("SELECT pg_advisory_xact_lock(829210)");
    await db.query(
      "CREATE TABLE IF NOT EXISTS schema_history (name text primary key, digest text NOT NULL, applied_at timestamptz DEFAULT now())",
    );
    const dir = new URL("./migrations/", import.meta.url);
    for (const name of (await readdir(dir))
      .filter((n) => /^\d+.*\.sql$/.test(n))
      .sort()) {
      const sql = await readFile(new URL(name, dir), "utf8");
      const hash = createHash("sha256").update(sql).digest("hex");
      const { rows } = await db.query(
        "SELECT digest FROM schema_history WHERE name=$1",
        [name],
      );
      if (rows.length) {
        if (rows[0].digest !== hash)
          throw new Error(`MIGRATION_CHANGED_${name}`);
        continue;
      }
      await db.query(sql);
      if (name === "050_image_screening.sql") await screenLegacyPhotos(db);
      await db.query("INSERT INTO schema_history(name,digest) VALUES($1,$2)", [
        name,
        hash,
      ]);
    }
  });
}

export const actors = [
  ..."ABCDEFGHIJ",
  "reviewer",
  "support",
  "safety",
  "organizer",
  "backup",
  "reviewer2",
];
export function actorId(actor: string) {
  const i = actors.indexOf(actor);
  if (i < 0) throw new Error("NO_FIXTURE");
  return `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
}
export async function seed() {
  const { seedWaiting } = await import("./interview");
  await transaction(async (db) => {
    const now = await clock(db);
    for (const actor of actors) {
      const owner = actorId(actor);
      const role =
        actor.length === 1
          ? "member"
          : actor === "backup"
            ? "safety"
            : actor === "reviewer2"
              ? "reviewer"
              : actor;
      const created = await db.query(
        "INSERT INTO members(id,actor,role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
        [owner, actor, role],
      );
      if (!created.rowCount || role !== "member") continue;
      const waiting = actor === "J",
        capacity = actor !== "I";
      await db.query(
        "INSERT INTO admissions(member_id,adult,area,account_control) VALUES ($1,$2,$3,$4)",
        [owner, waiting || null, waiting ? "dc" : null, waiting],
      );
      await db.query(
        "INSERT INTO invitations(member_id,campaign,code_hash,capacity,redeemed_at) VALUES ($1,'fixture',$2,$3,$4)",
        [
          owner,
          digest(capacity ? "DC-LOCAL" : "WAIT-LOCAL"),
          capacity,
          waiting ? now : null,
        ],
      );
      if (waiting) {
        const ctx = await context(db, owner);
        await grant(ctx, "processing", true);
        await db.query(
          "INSERT INTO readiness(member_id,waiting_since,reconfirmed_at,next_review_at) VALUES ($1,$2,$2,$2::timestamptz + interval '3 days')",
          [owner, now],
        );
        await seedWaiting(ctx);
        await seedWaitingPhoto(ctx);
        await db.query(
          "INSERT INTO verification_checks(member_id,kind) SELECT $1,unnest(ARRAY['account','adult','photo'])",
          [owner],
        );
      }
    }
    await db.query(`INSERT INTO review_batches(staffed_by)
      SELECT id FROM members WHERE actor='reviewer' AND role='reviewer'
      AND NOT EXISTS(SELECT 1 FROM review_batches)
      ON CONFLICT DO NOTHING`);
  });
}
