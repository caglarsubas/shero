// Fictional two-partner funnel. No live files, credentials or network.
import assert from "node:assert/strict";

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const one = (n) => Number(n.toFixed(1));
const friends = [0, 0, 0, 0, 2, 2, 1, 1];
const extra = [0, 0, 0, 0, 0, 0, 5, 5]; // one separately attributed placement
const middle = [0.55, 0.3];
const plus = (...paths) => paths[0].map((_, i) => sum(paths.map((p) => p[i])));

// Week of first readiness is age zero. The first two weeks always use 50%.
function forecast(codes, later = 0.5, [first, fourth] = middle) {
  const weeks = Array(9).fill(0);
  codes.forEach((num, i) => {
    const ready = num * (i < 2 ? 0.5 : later);
    weeks[i] += ready;
    let remaining = ready * first;
    for (let w = i + 1; w < weeks.length; w++) {
      weeks[w] += remaining;
      remaining *= Math.cbrt(fourth / first);
    }
  });
  return weeks;
}
const end = (...args) =>
  forecast(...args)
    .slice(6, 8)
    .map(one);
const base = plus(Array(8).fill(8), friends);
const visitStress = 0.5 * 0.2 * 0.02;
for (const [views, visitRate, expected] of [
  [0, 0, 14.7],
  [190, visitStress, 15],
  [190, 0.01, 16.2],
  [430, 0.01, 18.2],
  [580, 0.01, 19.4],
  [2000, 0.01, 31.1],
]) {
  const visits = views * 16 * visitRate;
  const organic = Array(8).fill((visits * 0.25) / 8);
  const value = end(plus(base, organic))[1];
  assert.equal(value, expected);
  console.log(
    "Views each / total / DC visits / invitations / active week 8",
    views,
    views * 16,
    one(visits),
    one(sum(organic)),
    value,
  );
}
// The previous 32k illustration depended on higher volume in the later weeks.
assert.equal(end(plus(base, [4, 4, 13, 13, 11, 11, 12, 12]))[1], 32.8);
assert.equal(Math.ceil(32000 / 190), 169);

const repeat = (n) => [8, 8, n, n, n, n, n, n];
const regular = repeat(15);
const target = plus(regular, friends, extra);
const volume = plus([8, 8, 20, 20, 20, 20, 16, 16], friends, extra);
assert.deepEqual(target, [8, 8, 15, 15, 17, 17, 21, 21]);
assert.deepEqual(volume, [8, 8, 20, 20, 22, 22, 22, 22]);
assert.deepEqual([sum(regular), sum(target), sum(volume)], [106, 122, 144]);
assert.deepEqual(end(plus(base, extra)), [16.4, 18.6]);
assert.deepEqual(end(target), [25.8, 28.8]);
assert.deepEqual(end(target, 0.6), [30.6, 34.2]);
assert.deepEqual(end(target, 0.6, [0.4, 0.2]), [25.1, 27.6]);
assert.deepEqual(end(plus(regular, friends), 0.6), [27.6, 29.6]);
assert.deepEqual(end(plus(regular, extra), 0.6), [28.8, 32.3]);
assert.deepEqual(
  end(
    plus(
      regular,
      friends,
      extra.map((n) => n * 0.4),
    ),
    0.6,
  ),
  [28.8, 31.4],
);
assert.deepEqual(end(volume), [30.4, 32.9]);
assert.deepEqual(end(plus(repeat(14), friends, extra), 0.6), [29, 32.5]);
for (const [path, rate] of [
  [target, 0.5],
  [target, 0.6],
  [volume, 0.5],
]) {
  console.log(
    "Codes, later yield, weeks 1-9",
    sum(path),
    rate,
    forecast(path, rate).map(one),
  );
}
for (const [idx, goal] of [
  [6, 30],
  [7, 30],
  [7, 40],
]) {
  const fromFirstTwo = forecast(target, 0)[idx];
  const threshold =
    (goal - fromFirstTwo) / (forecast(target, 1)[idx] - fromFirstTwo);
  console.log(
    "Minimum yield from week 3, rounded up to 0.1 point",
    idx + 1,
    goal,
    Math.ceil(threshold * 1000) / 10,
  );
}
const ready = 16 * 0.5 + (sum(target) - 16) * 0.6;
assert.equal(one(ready), 71.6);
assert.equal((sum(target) - sum(friends)) / 0.25, 464);
assert.equal((sum(target) - sum(friends)) / 0.1, 1160);
const hostA = [0, 1, 4, 6];
const hostB = [2, 3, 5, 7];
assert.deepEqual(
  [hostA, hostB].map((weeks) => sum(weeks.map((i) => regular[i])) / 0.25),
  [184, 240],
);
assert.equal((160 / ready).toFixed(2), "2.23");
assert.equal((160 / forecast(target, 0.6)[7]).toFixed(2), "4.68");
assert.equal((sum(volume) - sum(friends)) / 0.25, 552);
assert.equal(60 + 100 + 90, 250);
for (const n of [21, 22]) {
  const minutes = (13.5 + 2) * 60 + n * 12;
  assert.ok(minutes <= 20 * 60);
  console.log("Founder minutes", n, minutes);
}
