// phase2.ts — fase 2 Kociemba, ditulis sendiri dari nol di sesi ini.
// Koordinat: corner permutation (40320), 8 edge U/D permutation (40320),
// slice edge permutation (24). Move fase 2: U,U2,U',D,D2,D',R2,L2,F2,B2.
// Pruning: BFS gabungan (cp,slice) dan (ep,slice). IDA* deterministik
// (budget node tetap, tanpa jam/waktu/random). TypeScript erasable-syntax saja.

import {
  applyMove, applyMoves, cloneCubie, isSolved, solvedCubie,
  phase1Heuristic, phase1Search,
  type Cubie, type Phase1Tables,
} from './solver.ts';

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function permRank(p: number[]): number {
  let r = 0;
  const n = p.length;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) c++;
    r = r * (n - i) + c;
  }
  return r;
}

function unrankPerm(rank: number, n: number): number[] {
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const p: number[] = [];
  let r = rank;
  for (let i = n; i >= 1; i--) {
    const f = FACT[i - 1];
    const idx = (r / f) | 0;
    p.push(avail.splice(idx, 1)[0]);
    r %= f;
  }
  return p;
}

export const N_CP = 40320;
export const N_EP8 = 40320;
export const N_SLICE_P = 24;

// Move fase 2 (indeks move solver.ts): U,U2,U',D,D2,D',R2,L2,F2,B2.
export const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

export function cpCoord(c: Cubie): number { return permRank(c.cp); }
export function ep8Coord(c: Cubie): number { return permRank(c.ep.slice(0, 8)); }
export function slicePermCoord(c: Cubie): number {
  return permRank([c.ep[8] - 8, c.ep[9] - 8, c.ep[10] - 8, c.ep[11] - 8]);
}

function cpCubie(p: number): Cubie {
  const c = solvedCubie();
  c.cp = unrankPerm(p, 8);
  return c;
}
function epCubie(p: number): Cubie {
  const c = solvedCubie();
  const q = unrankPerm(p, 8);
  for (let i = 0; i < 8; i++) c.ep[i] = q[i];
  return c;
}
function sliceCubieP(p: number): Cubie {
  const c = solvedCubie();
  const q = unrankPerm(p, 4);
  for (let i = 0; i < 4; i++) c.ep[8 + i] = 8 + q[i];
  return c;
}

function buildCpMove(): Uint16Array {
  const t = new Uint16Array(N_CP * 10);
  for (let v = 0; v < N_CP; v++) {
    const c = cpCubie(v);
    for (let k = 0; k < 10; k++) t[v * 10 + k] = cpCoord(applyMove(c, P2_MOVES[k]));
  }
  return t;
}
function buildEpMove(): Uint16Array {
  const t = new Uint16Array(N_EP8 * 10);
  for (let v = 0; v < N_EP8; v++) {
    const c = epCubie(v);
    for (let k = 0; k < 10; k++) t[v * 10 + k] = ep8Coord(applyMove(c, P2_MOVES[k]));
  }
  return t;
}
function buildSliceMove(): Uint16Array {
  const t = new Uint16Array(N_SLICE_P * 10);
  for (let v = 0; v < N_SLICE_P; v++) {
    const c = sliceCubieP(v);
    for (let k = 0; k < 10; k++) t[v * 10 + k] = slicePermCoord(applyMove(c, P2_MOVES[k]));
  }
  return t;
}

function bfsPrune(n: number, moveTable: Uint16Array, nMoves: number): Int8Array {
  const dist = new Int8Array(n).fill(-1);
  const queue = new Int32Array(n);
  let head = 0; let tail = 0;
  dist[0] = 0; queue[tail++] = 0;
  while (head < tail) {
    const v = queue[head++];
    const d = dist[v];
    const base = v * nMoves;
    for (let k = 0; k < nMoves; k++) {
      const w = moveTable[base + k];
      if (dist[w] < 0) { dist[w] = d + 1; queue[tail++] = w; }
    }
  }
  return dist;
}

// BFS gabungan (a,b): indeks a*N_B+b, move table a dan b.
function bfsPrunePair(nA: number, nB: number, moveA: Uint16Array, moveB: Uint16Array): Int8Array {
  const n = nA * nB;
  const dist = new Int8Array(n).fill(-1);
  const queue = new Int32Array(n);
  let head = 0; let tail = 0;
  dist[0] = 0; queue[tail++] = 0;
  while (head < tail) {
    const v = queue[head++];
    const d = dist[v];
    const a = (v / nB) | 0; const b = v % nB;
    const ab = a * 10; const bb = b * 10;
    for (let k = 0; k < 10; k++) {
      const w = moveA[ab + k] * nB + moveB[bb + k];
      if (dist[w] < 0) { dist[w] = d + 1; queue[tail++] = w; }
    }
  }
  return dist;
}

export type Phase2Tables = {
  cpMove: Uint16Array; epMove: Uint16Array; sliceMove: Uint16Array;
  cpSlicePrune: Int8Array; epSlicePrune: Int8Array;
};

export function initPhase2Tables(): Phase2Tables {
  const cpMove = buildCpMove();
  const epMove = buildEpMove();
  const sliceMove = buildSliceMove();
  const cpSlicePrune = bfsPrunePair(N_CP, N_SLICE_P, cpMove, sliceMove);
  const epSlicePrune = bfsPrunePair(N_EP8, N_SLICE_P, epMove, sliceMove);
  return { cpMove, epMove, sliceMove, cpSlicePrune, epSlicePrune };
}

export function phase2Heuristic(t: Phase2Tables, cp: number, ep: number, sl: number): number {
  const a = t.cpSlicePrune[cp * N_SLICE_P + sl];
  const b = t.epSlicePrune[ep * N_SLICE_P + sl];
  return a > b ? a : b;
}

const OPP2 = [3, 4, 5, 0, 1, 2]; // face lawan: U<->D, R<->L, F<->B

// IDA* fase 2: dari cubie G1 ke solved, hanya 10 move fase 2.
// stats (bila diberi) menerima total node yang dipakai, untuk budget global.
export function phase2Search(c: Cubie, t: Phase2Tables, maxDepth: number, nodeBudget: number, stats?: { nodes: number }): number[] | null {
  const cp0 = cpCoord(c); const ep0 = ep8Coord(c); const sl0 = slicePermCoord(c);
  const h0 = phase2Heuristic(t, cp0, ep0, sl0);
  if (h0 === 0) return [];
  const path = new Array<number>(maxDepth);
  let nodes = 0;
  let aborted = false;
  let foundLen = -1;

  function dfs(cp: number, ep: number, sl: number, depth: number, bound: number, prevFace: number): boolean {
    if (aborted) return false;
    if (++nodes > nodeBudget) { aborted = true; return false; }
    const h = phase2Heuristic(t, cp, ep, sl);
    if (h === 0) { foundLen = depth; return true; } // solved sebelum bound: solusi sepanjang depth
    if (depth + h > bound) return false;
    if (depth === bound) return false;
    for (let k = 0; k < 10; k++) {
      const m = P2_MOVES[k];
      const face = (m / 3) | 0;
      if (face === prevFace) continue;
      if (prevFace >= 0 && OPP2[prevFace] === face && face < prevFace) continue;
      path[depth] = m;
      if (dfs(t.cpMove[cp * 10 + k], t.epMove[ep * 10 + k], t.sliceMove[sl * 10 + k], depth + 1, bound, face)) return true;
      if (aborted) return false;
    }
    return false;
  }

  for (let bound = h0; bound <= maxDepth; bound++) {
    nodes = 0; aborted = false; foundLen = -1;
    if (dfs(cp0, ep0, sl0, 0, bound, -1)) {
      if (stats) stats.nodes += nodes;
      return path.slice(0, foundLen);
    }
    if (stats) stats.nodes += nodes;
    if (aborted) return null;
  }
  return null;
}

// Kumpulkan solusi fase 1 dari SEMUA panjang yang ditemui selama satu DFS
// sampai maxDepth (bukan hanya panjang tepat): tiap simpul G1 (h==0) dicatat.
// Jauh lebih banyak kandidat per node daripada enumerasi panjang-tepat.
export function phase1Candidates(c: Cubie, t: Phase1Tables, maxDepth: number, maxCount: number, nodeBudget: number): number[][] {
  const out: number[][] = [];
  const tw0 = twistOf(c); const fl0 = flipOf(c); const sl0 = sliceOf(c);
  const path = new Array<number>(maxDepth);
  let nodes = 0;
  let aborted = false;

  function dfs(tw: number, fl: number, sl: number, d: number, prevFace: number): void {
    if (aborted || out.length >= maxCount) return;
    if (++nodes > nodeBudget) { aborted = true; return; }
    const h = phase1Heuristic(t, tw, fl, sl);
    if (d + h > maxDepth) return;
    if (h === 0 && d > 0) {
      out.push(path.slice(0, d));
      if (out.length >= maxCount) return;
    }
    if (d === maxDepth) return;
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (face === prevFace) continue;
      if (prevFace >= 0 && OPP2[prevFace] === face && face < prevFace) continue;
      path[d] = m;
      dfs(t.twistMove[tw * 18 + m], t.flipMove[fl * 18 + m], t.sliceMove[sl * 18 + m], d + 1, face);
      if (aborted || out.length >= maxCount) return;
    }
  }
  dfs(tw0, fl0, sl0, 0, -1);
  return out;
}

// Kumpulkan sampai maxCount solusi fase 1 dengan panjang TEPAT depth (DFS, urutan deterministik).
export function phase1Solutions(c: Cubie, t: Phase1Tables, depth: number, maxCount: number, nodeBudget: number): number[][] {
  const out: number[][] = [];
  if (depth < 0) return out;
  // Koordinat awal via cubie representatif: pakai phase1Search-style lewat tabel.
  // Hitung twist/flip/slice dari c dengan fungsi solver (diimpor ulang di bawah via closure).
  const tw0 = twistOf(c); const fl0 = flipOf(c); const sl0 = sliceOf(c);
  const path = new Array<number>(depth);
  let nodes = 0;
  let aborted = false;

  function dfs(tw: number, fl: number, sl: number, d: number, prevFace: number): void {
    if (aborted || out.length >= maxCount) return;
    if (++nodes > nodeBudget) { aborted = true; return; }
    const h = phase1Heuristic(t, tw, fl, sl);
    if (d + h > depth) return;
    if (d === depth) { if (h === 0) out.push(path.slice()); return; }
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (face === prevFace) continue;
      if (prevFace >= 0 && OPP2[prevFace] === face && face < prevFace) continue;
      path[d] = m;
      dfs(t.twistMove[tw * 18 + m], t.flipMove[fl * 18 + m], t.sliceMove[sl * 18 + m], d + 1, face);
      if (aborted || out.length >= maxCount) return;
    }
  }
  dfs(tw0, fl0, sl0, 0, -1);
  return out;
}

// Koordinat fase 1 dari cubie (duplikasi kecil rumus solver.ts agar phase1Solutions mandiri).
function twistOf(c: Cubie): number {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + c.co[i];
  return t;
}
function flipOf(c: Cubie): number {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = f * 2 + c.eo[i];
  return f;
}
function sliceOf(c: Cubie): number {
  const pos: number[] = [];
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) pos.push(i);
  const binom = (n: number, k: number): number => {
    if (k < 0 || k > n || n < 0) return 0;
    let r = 1;
    for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
    return r;
  };
  return 494 - (binom(pos[3], 4) + binom(pos[2], 3) + binom(pos[1], 2) + binom(pos[0], 1));
}

export { applyMoves, cloneCubie, isSolved, phase1Search };
