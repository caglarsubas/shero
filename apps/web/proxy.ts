import { NextResponse, type NextRequest } from "next/server";
import { micEnabled } from "../../packages/providers/mic-mode";

// next.config denies all media by default. Only a top-level loopback document
// in the local, opt-in microphone rehearsal can ask for microphone access.
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  if (
    micEnabled() &&
    request.method === "GET" &&
    request.headers.get("sec-fetch-dest") === "document" &&
    /^(127\.0\.0\.1|localhost):\d+$/.test(request.headers.get("host") ?? "")
  ) {
    response.headers.set(
      "Permissions-Policy",
      "microphone=(self), camera=(), geolocation=()",
    );
  }
  return response;
}
export const config = {
  matcher: ["/((?!api/|_next/|voice/|shero-voice-pcm.js).*)"],
};
