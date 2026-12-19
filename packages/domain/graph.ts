// General-graph diagnostics and reviewer suggestions only. Each caller supplies
// the complete ready snapshot and the edges authorized for that calculation.
type Pair = [string, string];

function adjacency(vertices: string[], edges: Pair[]) {
  const index = new Map(vertices.map((id, i) => [id, i]));
  if (index.size !== vertices.length) throw new Error("DUPLICATE_VERTEX");
  const neighbors = vertices.map(() => new Set<number>());
  for (const [left, right] of edges) {
    const a = index.get(left),
      b = index.get(right);
    if (a === undefined || b === undefined || a === b)
      throw new Error("INVALID_PAIR");
    neighbors[a].add(b);
    neighbors[b].add(a);
  }
  return neighbors.map((set) => [...set].sort((a, b) => a - b));
}

// Edmonds' alternating forest with blossom contraction, adapted from the
// market guide's Appendix A. Indices follow the caller's wait priority.
function solve(neighbors: number[][], prioritize: boolean) {
  const n = neighbors.length;
  const mate = Array<number>(n).fill(-1);

  function search(root: number, exchange: boolean) {
    const base = neighbors.map((_, i) => i);
    const previous = Array<number>(n).fill(-1);
    const queue = [root];
    const outer = new Set(queue);

    function flip(end: number) {
      while (end !== -1) {
        const parent = previous[end];
        const next = mate[parent];
        mate[parent] = end;
        mate[end] = parent;
        end = next;
      }
    }

    // An edge between two outer vertices closes an odd cycle. Find the
    // shared ancestor, orient both paths, then expose the cycle as one base.
    function contract(a: number, b: number) {
      const ancestors = new Set<number>();
      for (let v = base[a]; v !== -1; v = base[previous[mate[v]]]) {
        ancestors.add(v);
        if (mate[v] === -1) break;
      }
      let common = base[b];
      while (!ancestors.has(common)) common = base[previous[mate[common]]];
      const cycle = new Set<number>();
      function orient(from: number, to: number) {
        while (base[from] !== common) {
          cycle.add(base[from]);
          cycle.add(base[mate[from]]);
          previous[from] = to;
          to = mate[from];
          from = previous[to];
        }
      }
      orient(a, b);
      orient(b, a);
      for (let i = 0; i < n; i++) {
        if (!cycle.has(base[i])) continue;
        base[i] = common;
        if (!outer.has(i)) {
          outer.add(i);
          queue.push(i);
        }
      }
    }

    for (let head = 0; head < queue.length; head++) {
      const a = queue[head];
      // In a maximum matching, an even alternating path can cover its
      // unmatched start by freeing its other end. Protect earlier vertices.
      if (exchange && a > root) {
        const end = mate[a];
        mate[a] = -1;
        flip(end);
        return;
      }
      for (const b of neighbors[a]) {
        if (base[a] === base[b] || mate[a] === b) continue;
        if (outer.has(b)) contract(a, b);
        else if (previous[b] === -1) {
          previous[b] = a;
          if (mate[b] === -1) {
            flip(b);
            return;
          }
          outer.add(mate[b]);
          queue.push(mate[b]);
        }
      }
    }
  }

  for (let v = 0; v < n; v++) if (mate[v] === -1) search(v, false);
  // Any other maximum matching differs by alternating cycles and even
  // paths. An exchange can therefore honor each earlier wait in turn
  // without reducing cardinality or displacing a higher-priority member.
  if (prioritize)
    for (let v = 0; v < n; v++) if (mate[v] === -1) search(v, true);
  return mate;
}

export function maximumMatching(vertices: string[], edges: Pair[]): Pair[] {
  const mate = solve(adjacency(vertices, edges), true);
  const pairs: Pair[] = [];
  for (const [i, j] of mate.entries())
    if (i < j) pairs.push([vertices[i], vertices[j]]);
  return pairs;
}

export function graphStats(vertices: string[], edges: Pair[]) {
  const neighbors = adjacency(vertices, edges);
  const ready = vertices.length;
  const degrees = neighbors.map((list) => list.length).sort((a, b) => a - b);
  const middle = Math.floor(ready / 2);
  const pairs = solve(neighbors, false).filter((j, i) => i < j).length;
  return {
    ready,
    edges: degrees.reduce((sum, degree) => sum + degree, 0) / 2,
    degrees,
    median: ready ? (degrees[middle] + degrees[ready - 1 - middle]) / 2 : null,
    zero_share: ready ? degrees.filter((d) => d === 0).length / ready : null,
    max_pairs: pairs,
    coverage: ready ? (2 * pairs) / ready : null,
  };
}
