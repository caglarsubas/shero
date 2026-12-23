import { randomUUID } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { execute } from "../../../../../../packages/db/commands";
import { config } from "../../../../../../packages/db/config";
import { fail, pool, Rejection } from "../../../../../../packages/db/core";
import { session } from "../../../../../../packages/db/session";
import { accessPath } from "../../../../../../packages/db/account-access";

import { micEnabled } from "../../../../../../packages/providers/mic-mode";
import {
  maxBytes,
  minBytes,
  micMime,
} from "../../../../../../packages/contracts/microphone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const request_id = randomUUID();
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Request-Id": request_id,
  };
  try {
    const { method } = request;
    const host = request.headers.get("host");
    const parts = (await params).path;
    const path = parts.join("/");
    if (
      !config.runtime ||
      !host ||
      !/^(127\.0\.0\.1|localhost):\d+$/.test(host) ||
      request.headers.has("forwarded") ||
      (request.headers.has("x-forwarded-host") &&
        request.headers.get("x-forwarded-host") !== host)
    )
      fail("LOCAL_ONLY", 403);
    if (
      parts.some((v) => !/^[a-z0-9-]{1,64}$/.test(v)) ||
      request.nextUrl.search
    )
      fail("INVALID_PATH", 404);
    if (method === "GET" && path === "health") {
      await pool.query("SELECT 1 FROM members LIMIT 1");
      return NextResponse.json(
        { status: "ok", mode: "synthetic" },
        { headers },
      );
    }
    let input: unknown = {};
    const microphone = path === "me/voice/microphone";
    if (microphone && (method !== "POST" || !micEnabled()))
      fail("NOT_FOUND", 404);
    if (method !== "GET") {
      if (request.headers.get("origin") !== `http://${host}`)
        fail("ORIGIN_REQUIRED", 403);
    }
    if (method !== "GET" && !microphone) {
      if (!request.headers.get("content-type")?.startsWith("application/json"))
        fail("JSON_REQUIRED");
      const raw = await request.text();
      if (raw.length > 16000) fail("INVALID_FIELDS");
      try {
        input = JSON.parse(raw);
      } catch {
        fail("INVALID_FIELDS");
      }
    }
    const key = request.headers.get("idempotency-key") ?? undefined;
    // Browsers share cookies across ports. Give each local server and
    // database its own name so a demo tab cannot replace a test login.
    // The host check above requires a numeric port. The DB name comes
    // from the validated runtime and slot, never from the request.
    const port = host.split(":")[1];
    const cookieName = `shero-local-${port}-${config.connection.database}`;
    const auth = await session(
      request.cookies.get(cookieName)?.value,
      method,
      path,
      input,
      request.headers.get("x-csrf-token"),
      key,
      request.headers.get("user-agent"),
    );
    if (
      path === "session" ||
      accessPath(path) ||
      path === "session/challenge" ||
      path === "session/approval"
    ) {
      const response = NextResponse.json(auth.data, { headers });
      if (auth.cookie)
        response.cookies.set(cookieName, auth.cookie, {
          httpOnly: true,
          sameSite: "strict",
          path: "/api/v1",
          maxAge: 43200,
        });
      return response;
    }
    if (!auth.owner) fail("LOGIN_REQUIRED", 401);
    // Read the bounded binary body only after session, origin and CSRF checks.
    // Never pass audio to JSON, the command journal, a file or an external service.
    if (microphone) {
      const size = Number(request.headers.get("content-length"));
      if (
        request.headers.get("content-type") !== micMime ||
        request.headers.has("content-encoding") ||
        !Number.isInteger(size) ||
        size < minBytes ||
        size > maxBytes ||
        size % 2
      )
        fail("INVALID_FIELDS");
      const pcm = Buffer.from(await request.arrayBuffer());
      if (pcm.length !== size) {
        pcm.fill(0);
        fail("INVALID_FIELDS");
      }
      input = { pcm, grant: request.headers.get("x-voice-grant") };
    }
    const { status, data } = await execute(
      auth.owner,
      method,
      path,
      input,
      key,
      auth.hash,
      request.signal,
    );
    return NextResponse.json(data, { headers, status });
  } catch (error) {
    const rejection =
      error instanceof Rejection
        ? error
        : error instanceof ZodError
          ? new Rejection("INVALID_FIELDS", 422)
          : new Rejection("UNAVAILABLE", 500);
    const { code, status } = rejection;
    if (status === 500) console.error(request_id, code);
    return NextResponse.json(
      {
        code,
        request_id,
        recovery:
          status === 401
            ? "sign_in"
            : status === 409
              ? "refresh"
              : status === 422
                ? "revise"
                : "retry",
      },
      { status, headers },
    );
  }
}
export { handle as GET, handle as POST, handle as DELETE };
