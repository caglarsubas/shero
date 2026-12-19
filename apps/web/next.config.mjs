if (
  process.env.SHERO_DEMO_AUTH ||
  (process.env.NEXT_PHASE === "phase-production-build" &&
    process.env.SHERO_RUNTIME)
)
  throw new Error("DEMO_DEPLOYMENT_REFUSED");
export default (phase) => {
  if (phase === "phase-production-build" && process.env.SHERO_RUNTIME)
    throw new Error("DEMO_DEPLOYMENT_REFUSED");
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
