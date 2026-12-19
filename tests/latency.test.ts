import { test, expect } from "vitest";
import { distribution } from "../packages/domain/latency";

test("M1 benchmark nearest-rank p90 includes missing outcomes at the end", () => {
  const sample = [10, 15, 20, 25, 30, 35, 40, 50, 60, 110].map((n) => n * 1000);
  expect(distribution(sample, 60000)).toMatchObject({
    p90_ms: 60000,
    on_time: 9,
  });
  sample[8] = 61000;
  expect(distribution(sample, 60000)).toMatchObject({
    p90_ms: 61000,
    on_time: 8,
  });
  expect(distribution([...sample.slice(0, 8), null, null], 60000)).toEqual({
    p90_ms: null,
    n: 10,
    missing: 2,
    on_time: 8,
    successful_p90_ms: 50000,
  });
});
