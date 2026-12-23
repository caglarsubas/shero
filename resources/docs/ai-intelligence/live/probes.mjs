// Separate, healthy classifier controls. Never replace a fault in the 79.
const { routeWithEngine } = await import("./packages/providers/ask-engine.ts");
const rows = [];
try {
  assert(live);
  process.env.SHERO_ASK_ENGINE = "1";
  for (const [id, raw, expected] of options.probes) {
    begin(id);
    try {
      const text = heard(raw);
      globalThis.fetch = (url, init) => measured(url, init, text, expected);
      const out = await routeWithEngine(
        { text, request_id: crypto.randomUUID(), input_mode: "text" },
        async () => true,
      );
      const router = out?.router ?? "local";
      const failures = [];
      if (expected) {
        if (!trace.calls.length) failures.push("NOT_DISPATCHED");
        else if (trace.calls.length !== 1)
          failures.push("EXTRA_CLASSIFICATION");
        if (router !== "engine") failures.push("NOT_MODEL_ROUTED");
        if (trace.calls.length && trace.calls[0].label !== expected)
          failures.push("LABEL_NOT_RETURNED");
      } else if (router !== "local" || trace.calls.length)
        failures.push("NONLOCAL");
      rows.push(complete({ id, expected, router, failures }));
    } catch (e) {
      rows.push(failed(e));
    }
  }
  assert.equal(blocked, 0);
  process.stdout.write(JSON.stringify(rows));
} finally {
  await pool.end();
}
