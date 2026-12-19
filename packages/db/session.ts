import { randomBytes } from "node:crypto";
import { keyInput, nothing, signIn } from "../contracts/account";
import { digest, syntheticProviders } from "../providers/local";
import { stopVoice } from "./voice";
import { context, fail, transaction } from "./core";

type SessionRow = {
  id: string;
  member_id: string | null;
  csrf: string;
  actor: string | null;
  role: string | null;
};
const providers = syntheticProviders();
export async function session(
  token: string | undefined,
  method: string,
  path: string,
  body: unknown,
  csrf: string | null,
  key: string | undefined,
) {
  const read = method === "GET";
  const sessionRoute = path === "session";
  return transaction(async (db) => {
    const hash = digest(token ?? "");
    const {
      rows: [row],
    } = await db.query<SessionRow>(
      `SELECT s.id,s.member_id,s.csrf,m.actor,m.role
      FROM sessions s LEFT JOIN members m ON s.member_id=m.id
      WHERE token_hash=$1 AND expires_at>clock_timestamp() FOR UPDATE OF s`,
      [hash],
    );
    if (!row) {
      if (!sessionRoute || !read) fail("LOGIN_REQUIRED", 401);
      const secret = randomBytes(32).toString("hex");
      await db.query(
        "DELETE FROM sessions WHERE expires_at<=clock_timestamp()",
      );
      const created = await db.query(
        "INSERT INTO sessions(token_hash,expires_at) VALUES ($1,clock_timestamp()+interval '12 hours') RETURNING csrf",
        [digest(secret)],
      );
      return {
        cookie: secret,
        data: { csrf: created.rows[0].csrf as string, actor: null, role: null },
        owner: null,
        hash,
      };
    }
    if (read && csrf && row.csrf !== csrf) fail("CSRF_REQUIRED", 403);
    if (!read) {
      if (csrf !== row.csrf) fail("CSRF_REQUIRED", 403);
      keyInput.parse(key);
    }
    if (!sessionRoute && !row.member_id) fail("LOGIN_REQUIRED", 401);
    if (sessionRoute && !read) {
      const fp = digest(JSON.stringify(body));
      const previous = await db.query(
        "SELECT fingerprint FROM session_receipts WHERE session_id=$1 AND method=$2 AND key=$3",
        [row.id, method, key],
      );
      if (previous.rowCount) {
        if (previous.rows[0].fingerprint !== fp) fail("KEY_REUSED", 409);
      } else {
        if (row.member_id && row.role === "member")
          await stopVoice(await context(db, row.member_id));
        if (method === "POST") {
          const { actor } = signIn.parse(body);
          if (!providers.auth(actor)) fail("FIXTURE_ONLY", 403);
          const target = await db.query(
            "SELECT id,role FROM members WHERE actor=$1",
            [actor],
          );
          if (!target.rowCount) fail("SEED_REQUIRED", 409);
          row.actor = actor;
          row.role = target.rows[0].role;
          row.member_id = target.rows[0].id;
        } else {
          nothing.parse(body);
          row.actor = null;
          row.role = null;
          row.member_id = null;
        }
        await db
          .query(
            "UPDATE sessions SET member_id=$1,csrf=gen_random_uuid() WHERE id=$2 RETURNING csrf",
            [row.member_id, row.id],
          )
          .then(({ rows }) => {
            row.csrf = rows[0].csrf;
          });
        await db.query(
          "INSERT INTO session_receipts(session_id,method,key,fingerprint) VALUES ($1,$2,$3,$4)",
          [row.id, method, key, fp],
        );
      }
    }
    return {
      owner: row.member_id,
      data: { actor: row.actor, role: row.role, csrf: row.csrf },
      hash,
    };
  });
}
