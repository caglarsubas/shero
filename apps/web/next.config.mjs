import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Load only the local engine's server fields at runtime. Never load credentials
// in a build, pass them to next.config.env or make them available to the worker.
function loadAskEngine(phase) {
  const { SHERO_RUNTIME: runtime, SHERO_ASK_ENGINE: mode } = process.env;
  const local =
    phase === "phase-development-server" &&
    runtime === "local" &&
    process.env.SHERO_ASK_QUEUE === "shared" &&
    mode !== "0";
  const harness =
    phase === "phase-production-server" &&
    runtime === "test" &&
    process.env.SHERO_BROWSER_HARNESS === "1" &&
    mode === "1";
  if (!local && !harness) return;
  const file =
    (harness && process.env.SHERO_ASK_ENV_FILE) ||
    new URL("../../.env", import.meta.url);
  try {
    const env = parseEnv(readFileSync(file, "utf8"));
    const fields = [
      "LLM_PROVIDER_API_KEY",
      "LLM_PROVIDER_BASE_URL",
      "LLM_PROVIDER_MODEL",
    ];
    // Never splice a key from one configuration into another endpoint.
    if (fields.some((k) => process.env[k] !== undefined)) return;
    if (fields.every((k) => !!env[k]))
      for (const key of fields) process.env[key] = env[key];
  } catch {
    // No credential file is required for the offline rehearsal.
  }
}

if (
  process.env.SHERO_DEMO_AUTH ||
  (process.env.NEXT_PHASE === "phase-production-build" &&
    process.env.SHERO_RUNTIME)
)
  throw new Error("DEMO_DEPLOYMENT_REFUSED");
export default (phase) => {
  if (phase === "phase-production-build" && process.env.SHERO_RUNTIME)
    throw new Error("DEMO_DEPLOYMENT_REFUSED");
  loadAskEngine(phase);
  return {
    devIndicators: false,
    agentRules: false,
    experimental: { agentUpgrade: false },
    serverExternalPackages: ["pg"],
    poweredByHeader: false,
    async headers() {
      return [
        {
          source: "/:path*",
          headers: [
            {
              key: "Permissions-Policy",
              value: "microphone=(), camera=(), geolocation=()",
            },
            { key: "Referrer-Policy", value: "no-referrer" },
            {
              key: "Content-Security-Policy",
              value:
                "default-src 'self'; connect-src 'self' ws://127.0.0.1:* ws://localhost:*; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'" +
                (phase === "phase-development-server" ? " 'unsafe-eval'" : "") +
                "; frame-ancestors 'none'; form-action 'self'; object-src 'none'",
            },
          ],
        },
      ];
    },
  };
};
