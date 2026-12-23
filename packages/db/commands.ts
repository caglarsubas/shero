import { ownSafety, reviewFinding } from "./fraud";
import { micEnabled } from "../providers/mic-mode";
import { minBytes, maxBytes } from "../contracts/microphone";
import {
  decodePcm,
  decodeFixture,
  offlineAvailable,
} from "../providers/fixture-speech";
import { visibilityRoute } from "./privacy-visibility";
import { exportRoute } from "./privacy-export";
import { privacyRequests } from "./privacy-requests";
import { recoveryReview } from "./recovery-review";
import { effectiveStaff } from "./staff";
import { costsRoute } from "./costs";
import { operationLock, operationsRoute } from "./operations";
import { deletionRoute } from "./deletion";
import { metricsRoute } from "./metrics";
import { ZodError } from "zod";
import { keyInput } from "../contracts/account";
import { digest } from "../providers/local";
import { accountRoute, getSetup, readiness, voiceGrant } from "./account";
import { type Ctx, context, fail, transaction } from "./core";
import { interviewRoute } from "./interview";
import { setupRoute, verificationAppeals } from "./setup";
import { imageSafetyReceipts } from "./image-screening";
import { routeWithEngine, type Routing } from "../providers/ask-engine";
import { askInput } from "../contracts/ask";
import { resolveRequest } from "./ask";
import { controls } from "./controls";
import { candidateRoute } from "./candidates";
import { reviewerRoute, invalidateRequests } from "./pairing";
import { proposalRoute, reconcile } from "./proposals";
import { evidenceRoute } from "./evidence";
import { venueRoute } from "./venue";
import { contactRoute, history } from "./contact";
import { lockMemberCommand, intentPath, contactPath } from "./pair-locks";
import { reportRoute } from "./report";
import { requireSession, staffAccess } from "./session";

async function project(
  ctx: Ctx,
  role: string,
  method: string,
  path: string,
  body: unknown,
  sessionHash?: string,
  routing?: Routing,
) {
  if (path === "operations/privacy") {
    if (role !== "support") fail("ACCESS_DENIED", 403);
    return privacyRequests(ctx, method, body, true);
  }
  if (path === "operations/recovery") {
    if (role !== "support") fail("ACCESS_DENIED", 403);
    return recoveryReview(ctx, method, body);
  }
  if (path === "operations/costs") {
    if (role !== "support") fail("ACCESS_DENIED", 403);
    return costsRoute(ctx, method, body);
  }
  if (path === "operations/metrics" || path === "operations/deletions") {
    if (role !== "support") fail("ACCESS_DENIED", 403);
    return path === "operations/metrics"
      ? metricsRoute(ctx, method, path, body)
      : deletionRoute(ctx, method, path, body);
  }
  if (path === "operations" || path.startsWith("operations/"))
    return operationsRoute(ctx, method, path, body);
  if (path.startsWith("safety/findings/")) {
    if (role !== "safety") fail("ACCESS_DENIED", 403);
    return reviewFinding(ctx, method, path, body);
  }
  if (path === "safety/images") {
    if (role !== "safety" || method !== "GET") fail("ACCESS_DENIED", 403);
    return imageSafetyReceipts(ctx);
  }
  if (path === "safety/verification") {
    if (role !== "safety") fail("ACCESS_DENIED", 403);
    return verificationAppeals(ctx, method, body);
  }
  if (path === "safety/cases" || path.startsWith("safety/cases/"))
    return evidenceRoute(ctx, method, path, body);
  if (role !== "member") {
    if (role !== "reviewer") fail("ACCESS_DENIED", 403);
    return reviewerRoute(ctx, method, path, body);
  }
  if (
    path === "reviews" ||
    (path.startsWith("reviews/") && !intentPath.test(path))
  )
    fail("ACCESS_DENIED", 403);
  const setup = await getSetup(ctx);
  if (
    setup.deleted &&
    !["GET me/setup", "POST safety/reports", "DELETE me"].includes(
      `${method} ${path}`,
    )
  )
    fail("ACCOUNT_CLOSED", 403);
  if (path === "me/safety") return ownSafety(ctx, method, body);
  if (setup.safety_hold) {
    const protectedAccess =
      [
        "me/setup",
        "me/controls",
        "safety/reports",
        "blocks",
        "me/connections",
        "help",
        "me/consents",
      ].includes(path) ||
      (method === "DELETE" && path === "me") ||
      (path.startsWith("me/privacy/") && path !== "me/privacy/approve") ||
      path.startsWith("me/account/") ||
      contactPath.exec(path)?.[2] === "evidence";
    const contact =
      /^(?:connections|proposals|reviews)\//.test(path) ||
      [
        "me/introductions",
        "me/privacy/approve",
        "me/readiness",
        "me/requests/resolve",
      ].includes(path);
    if (!protectedAccess && (setup.safety_hold !== "restrict" || contact))
      fail("SAFETY_LIMIT", 403);
  }
  if (path === "me/requests/resolve" && method === "POST")
    return resolveRequest(ctx, setup, body, routing);
  if (path === "me/privacy/visibility" || path === "me/privacy/approve")
    return visibilityRoute(ctx, method, path, body);
  if (path === "me/privacy/export" || path.startsWith("me/privacy/export/"))
    return exportRoute(ctx, method, path, body, sessionHash);
  if (path === "me/privacy/requests")
    return privacyRequests(ctx, method, body, false);
  if (
    path === "safety/reports" &&
    body &&
    typeof body === "object" &&
    "connection_id" in body
  )
    return evidenceRoute(ctx, method, path, body);
  if (
    path === "me/venue-preference" ||
    path === "me/connections" ||
    path === "me/candidates" ||
    path === "me/candidates/checks" ||
    path === "me/introductions" ||
    /^(reviews|connections|proposals)\//.test(path)
  ) {
    if (!setup.can_interview) fail("SETUP_REQUIRED", 403);
    if (path === "me/venue-preference") return venueRoute(ctx, method, body);
    if (path === "me/connections" && method === "GET") return history(ctx);
    const match = contactPath.exec(path);
    if (match)
      return match[2] === "evidence"
        ? evidenceRoute(ctx, method, path, body)
        : contactRoute(ctx, match[1], method, match[2], body);
    if (path === "me/candidates" || path === "me/candidates/checks")
      return candidateRoute(ctx, method, path, body);
    return proposalRoute(ctx, method, path, body);
  }
  if (
    path.startsWith("me/photos/") ||
    ["me/photos", "me/values", "me/verification", "me/communities"].includes(
      path,
    )
  ) {
    if (!setup.can_interview) fail("SETUP_REQUIRED", 403);
    return setupRoute(ctx, method, path, body);
  }
  if (/^(interviews|me\/(profile|permissions|edits|report))(\/|$)/.test(path)) {
    if (!setup.can_interview) fail("SETUP_REQUIRED", 403);
    if (path.startsWith("me/report"))
      return reportRoute(ctx, method, path, body);
    return interviewRoute(ctx, method, path, body);
  }
  return accountRoute(ctx, method, path, body);
}

export async function execute(
  owner: string,
  method: string,
  path: string,
  body: unknown,
  key?: string,
  sessionHash?: string,
  disconnected?: AbortSignal,
) {
  const live = path === "me/voice/microphone";
  if (method === "POST" && (live || path === "me/voice/fixture")) {
    if (!offlineAvailable() || live !== micEnabled()) fail("NOT_FOUND", 404);
    // Authorize on each side of the potentially slow local call. No open
    // transaction during inference, no durable question, transcript or key.
    const allowed = () =>
      transaction(async (db) => {
        await operationLock(db);
        const ctx = await context(db, owner, true);
        await requireSession(db, owner, sessionHash);
        const setup = await getSetup(ctx);
        if (!setup.can_interview || setup.safety_hold || !setup.voice)
          fail("VOICE_PERMISSION_REQUIRED", 403);
        return voiceGrant(ctx);
      });
    const pcm =
      live &&
      body &&
      typeof body === "object" &&
      "pcm" in body &&
      Buffer.isBuffer(body.pcm)
        ? body.pcm
        : undefined;
    try {
      const before = await allowed();
      if (live) {
        if (
          !pcm ||
          !body ||
          typeof body !== "object" ||
          !("grant" in body) ||
          Object.keys(body).length !== 2 ||
          pcm.length < minBytes ||
          pcm.length > maxBytes ||
          pcm.length % 2 ||
          !pcm.some((b) => b !== 0)
        )
          fail("INVALID_FIELDS");
        if (body.grant !== before || disconnected?.aborted)
          fail("VOICE_PERMISSION_REQUIRED", 403);
      }
      const data = pcm
        ? await decodePcm(pcm, disconnected)
        : await decodeFixture(body, disconnected);
      if (before !== (await allowed()) || disconnected?.aborted)
        fail("VOICE_PERMISSION_REQUIRED", 403);
      return { status: 200, data };
    } finally {
      pcm?.fill(0);
    }
  }
  let routing: Routing | undefined;
  if (method === "POST" && path === "me/requests/resolve") {
    const parsed = askInput.safeParse(body);
    if (parsed.success) {
      routing = await routeWithEngine(
        parsed.data,
        () =>
          transaction(async (db) => {
            const ctx = await context(db, owner, true);
            await requireSession(db, owner, sessionHash);
            const { rowCount } = await db.query(
              "SELECT 1 FROM members WHERE id=$1 AND role='member' AND NOT suspended AND deleted_at IS NULL",
              [owner],
            );
            if (!rowCount) return false;
            const setup = await getSetup(ctx);
            return (
              !setup.safety_hold &&
              setup.can_interview &&
              (parsed.data.input_mode !== "voice" || setup.voice)
            );
          }),
        disconnected,
      );
    }
  }
  const result = await runCommand(
    owner,
    method,
    path,
    body,
    key,
    sessionHash,
    routing,
  );
  // Release member, review and batch locks before projecting a whole queue.
  // A retry after a failed refresh reuses the committed command receipt.
  const data = result.refreshQueue
    ? (await runCommand(owner, "GET", "reviews", {}, undefined, sessionHash))
        .data
    : result.data;
  return { data, status: result.status };
}

async function runCommand(
  owner: string,
  method: string,
  path: string,
  body: unknown,
  key?: string,
  sessionHash?: string,
  routing?: Routing,
) {
  let staff = false;
  try {
    const outcome = await transaction(async (db) => {
      // A reviewer must see grants committed while awaiting member locks.
      // Only aggregate metrics use a transaction-wide snapshot.
      if (path === "operations/metrics" && method === "GET")
        await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
      await operationLock(db, method, path);
      const staffPath =
        (path === "reviews" || path.startsWith("reviews/")) &&
        !intentPath.test(path);
      if (!staffPath) await lockMemberCommand(db, owner, path, body);
      else if (method !== "GET")
        await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
          JSON.stringify([owner, method, path, key]),
        ]);
      const ctx = await context(db, owner, staffPath);
      await requireSession(db, owner, sessionHash);
      const {
        rows: [{ role, suspended }],
      } = await db.query("SELECT role,suspended FROM members WHERE id=$1", [
        owner,
      ]);
      staff = role !== "member" && sessionHash !== undefined;
      if (
        role !== "member" &&
        (suspended || !(await effectiveStaff(db, owner, ctx.now)))
      )
        fail("ACCESS_DENIED", 403);
      // The resolver uses POST for private input and the normal CSRF,
      // session and lock checks. Never persist or fingerprint the prompt.
      const write =
        method !== "GET" &&
        !(method === "POST" && path === "me/requests/resolve");
      const identity = [owner, method, path, key];
      const fingerprint = write ? digest(JSON.stringify(body)) : "";
      let status = 200;
      if (write) {
        keyInput.parse(key);
        const {
          rows: [prior],
        } = await db.query(
          "SELECT fingerprint,status,reference FROM command_receipts WHERE member_id=$1 AND method=$2 AND path=$3 AND key=$4",
          identity,
        );
        if (prior) {
          if (prior.fingerprint !== fingerprint) fail("KEY_REUSED", 409);
          ctx.replay = { reference: prior.reference };
          status = prior.status;
        } else if (path === "me/report/retry" || path === "me/privacy/export")
          status = 202;
        else if (
          path === "reviews" ||
          path.endsWith("/approve") ||
          path === "interviews" ||
          /\/(turns|preview)$/.test(path) ||
          path === "help" ||
          path.endsWith("/messages") ||
          path === "safety/reports" ||
          (path === "me/photos" &&
            body &&
            typeof body === "object" &&
            "action" in body &&
            body.action === "add") ||
          path === "waitlist"
        )
          status = 201;
      }
      let data = await project(
        ctx,
        role,
        method,
        path,
        body,
        sessionHash,
        routing,
      );
      if (ctx.conflict) return { conflict: ctx.conflict };
      if (write && !ctx.replay) {
        // A lost requirement or verification ends a wait. Restoring it later
        // must not put someone back in search without a new decision.
        if (
          /^me\/(candidates|photos|verification|profile|edits|permissions)(\/|$)/.test(
            path,
          ) &&
          (
            await db.query("SELECT 1 FROM readiness WHERE member_id=$1", [
              owner,
            ])
          ).rowCount &&
          !(await readiness(ctx)).eligible
        )
          await db.query("DELETE FROM readiness WHERE member_id=$1", [owner]);
        if (
          role === "member" &&
          (/^me\/(candidates|consents|communities|pause|photos|verification|profile|edits|permissions|readiness)(\/|$)/.test(
            path,
          ) ||
            path === "blocks")
        ) {
          if (
            path === "me/pause" ||
            (path === "me/consents" && !(await getSetup(ctx)).can_interview)
          )
            await invalidateRequests(db, [owner]);
          if (
            path === "blocks" &&
            body &&
            typeof body === "object" &&
            "actor" in body &&
            "blocked" in body &&
            body.blocked
          )
            await db.query(
              `UPDATE pair_intents SET invalidated=true WHERE member_id=$1 AND (SELECT id FROM members WHERE actor=$2) IN(a,b)`,
              [owner, body.actor],
            );
          await reconcile(ctx);
          if (path === "blocks") data = await controls(ctx);
        }
        const ids = data as {
          id?: string;
          edit_id?: string;
          ticket_id?: string;
        } | null;
        await db.query(
          `INSERT INTO command_receipts(member_id,method,path,key,fingerprint,status,reference,occurred_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            ...identity,
            fingerprint,
            status,
            ctx.reference ?? ids?.edit_id ?? ids?.id ?? ids?.ticket_id ?? null,
            ctx.now,
          ],
        );
      }
      // Account deletion itself revokes the caller's sessions.
      if (method !== "DELETE" || path !== "me")
        await requireSession(db, owner, sessionHash);
      if (staff) await staffAccess(db, owner, write ? "write" : "read", path);
      return {
        status,
        data,
        refreshQueue: write && staffPath && role === "reviewer",
      };
    });
    if (outcome.conflict) fail(outcome.conflict, 409);
    return {
      data: outcome.data,
      status: outcome.status ?? 200,
      refreshQueue: outcome.refreshQueue,
    };
  } catch (error) {
    // A denied request rolled back. Record the outcome separately, without
    // retaining request parameters or the identity of the subject.
    if (staff)
      await transaction((db) => staffAccess(db, owner, "denied", path));
    if (error instanceof ZodError) fail("INVALID_FIELDS");
    throw error;
  }
}
