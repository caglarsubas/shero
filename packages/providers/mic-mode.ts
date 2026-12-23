// Server only. An ordinary build or local demo must continue denying capture.
export function micEnabled() {
  return (
    process.env.SHERO_RUNTIME === "test" &&
    process.env.SHERO_BROWSER_HARNESS === "1" &&
    process.env.SHERO_MICROPHONE === "1" &&
    !!process.env.SHERO_EVALUATION_DIRECTORY
  );
}
