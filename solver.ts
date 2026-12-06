// solver.ts — fondasi solver two-phase Kociemba, ditulis sendiri dari nol.
// Representasi cubie + koordinat fase 1 + pruning + IDA* fase 1.
// Murni & deterministik: tanpa Date / Math.random / env. TypeScript erasable-syntax saja.
//
// Konvensi (definisi kit, generator/subject/cube.mjs):
//   facelet string 54 huruf urutan Kociemba U,R,F,D,L,B; move m = face*3+power,
//   power 0 = quarter searah jarum jam, 1 = half, 2 = counter-quarter.
//   Corner: URF UFL ULB UBR DFR DLF DBL DRB (0..7).
//   Edge:   UR UF UL UB DR DF DL DB FR FL BL BR (0..11); slice edge = FR FL BL BR (8..11).

export const FACES = 'URFDLB';

export type Cubie = { cp: number[]; co: number[]; ep: number[]; eo: number[] };

export function solvedCubie(): Cubie {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

export function cloneCubie(c: Cubie): Cubie {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

// --- tabel facelet (definisi kit) ---
const F = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;
export const CORNER_FACELET: number[][] = [
  [F('U', 9), F('R', 1), F('F', 3)], [F('U', 7), F('F', 1), F('L', 3)],
  [F('U', 1), F('L', 1), F('B', 3)], [F('U', 3), F('B', 1), F('R', 3)],
  [F('D', 3), F('F', 9), F('R', 7)], [F('D', 1), F('L', 9), F('F', 7)],
  [F('D', 7), F('B', 9), F('L', 7)], [F('D', 9), F('R', 9), F('B', 7)],
];
export const EDGE_FACELET: number[][] = [
  [F('U', 6), F('R', 2)], [F('U', 8), F('F', 2)], [F('U', 4), F('L', 2)], [F('U', 2), F('B', 2)],
  [F('D', 6), F('R', 8)], [F('D', 2), F('F', 8)], [F('D', 4), F('L', 8)], [F('D', 8), F('B', 8)],
  [F('F', 6), F('R', 4)], [F('F', 4), F('L', 6)], [F('B', 6), F('L', 4)], [F('B', 4), F('R', 6)],
];
export const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
export const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// --- 6 quarter-turn dasar (definisi kit) + komposisi menjadi 18 move ---
type MoveT = { cp: number[]; co: number[]; ep: number[]; eo: number[] };
const BASIC: MoveT[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // U
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // R
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] }, // F
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // D
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // L
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] }, // B
];

// Komposisi: terapkan a dulu, lalu b. (c*a).cp[to] = c.cp[a.cp[to]] dst.
function composeMove(a: MoveT, b: MoveT): MoveT {
  const cp = new Array<number>(8); const co = new Array<number>(8);
  const ep = new Array<number>(12); const eo = new Array<number>(12);
  for (let to = 0; to < 8; to++) { cp[to] = a.cp[b.cp[to]]; co[to] = (a.co[b.cp[to]] + b.co[to]) % 3; }
  for (let to = 0; to < 12; to++) { ep[to] = a.ep[b.ep[to]]; eo[to] = (a.eo[b.ep[to]] + b.eo[to]) % 2; }
  return { cp, co, ep, eo };
}

// MOVES[m], m = face*3+power (0 quarter, 1 half, 2 counter-quarter).
export const MOVES: MoveT[] = (() => {
  const out: MoveT[] = new Array<MoveT>(18);
  for (let f = 0; f < 6; f++) {
    const q = BASIC[f];
    const h = composeMove(q, q);
    out[f * 3] = q;
    out[f * 3 + 1] = h;
    out[f * 3 + 2] = composeMove(h, q);
  }
  return out;
})();

export function moveName(m: number): string {
  return FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
}
export function movesToString(moves: number[]): string {
  return moves.map(moveName).join(' ');
}
export function parseMoves(text: string): number[] | null {
  const out: number[] = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const mm = /^([URFDLB])([2']?)$/.exec(tok);
    if (mm === null) return null;
    out.push(FACES.indexOf(mm[1]) * 3 + (mm[2] === '' ? 0 : mm[2] === '2' ? 1 : 2));
  }
  return out;
}

// --- parse facelet <-> cubie ---
export function fromFacelets(s: string): Cubie | null {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solvedCubie();
  const seenC = new Set<number>();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j; c.co[i] = ori;
  }
  const seenE = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]]; const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j; c.eo[i] = o;
  }
  if (toFacelets(c) !== s) return null;
  return c;
}

export function toFacelets(c: Cubie): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++)
    out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++)
    out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}

// --- aplikasi move ---
export function applyMove(c: Cubie, m: number): Cubie {
  const mv = MOVES[m];
  const cp = new Array<number>(8); const co = new Array<number>(8);
  const ep = new Array<number>(12); const eo = new Array<number>(12);
  for (let to = 0; to < 8; to++) { cp[to] = c.cp[mv.cp[to]]; co[to] = (c.co[mv.cp[to]] + mv.co[to]) % 3; }
  for (let to = 0; to < 12; to++) { ep[to] = c.ep[mv.ep[to]]; eo[to] = (c.eo[mv.ep[to]] + mv.eo[to]) % 2; }
  return { cp, co, ep, eo };
}

export function applyMoves(c: Cubie, moves: number[]): Cubie {
  let out = c;
  for (const m of moves) out = applyMove(out, m);
  return out;
}

export function isSolved(c: Cubie): boolean {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

export function isG1(c: Cubie): boolean {
  return twistCoord(c) === 0 && flipCoord(c) === 0 && sliceCoord(c) === 0;
}

// --- koordinat fase 1 ---
export const N_TWIST = 2187; // 3^7
export const N_FLIP = 2048;  // 2^11
export const N_SLICE = 495;  // C(12,4)
export const N_TWIST_FLIP = N_TWIST * N_FLIP;

export function twistCoord(c: Cubie): number {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + c.co[i];
  return t;
}
export function flipCoord(c: Cubie): number {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = f * 2 + c.eo[i];
  return f;
}
// Posisi 4 slice edge (ep 8..11) di antara 12 slot; rank kombinatorial.
// NOL HARUS di solved (slice edge di posisi 8..11): rank mentah memberi 494
// untuk solved, jadi dibalik (494 - rank) agar BFS pruning berakar di solved.
export function sliceCoord(c: Cubie): number {
  const pos: number[] = [];
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) pos.push(i);
  return (N_SLICE - 1) - (binom(pos[3], 4) + binom(pos[2], 3) + binom(pos[1], 2) + binom(pos[0], 1));
}
export function binom(n: number, k: number): number {
  if (k < 0 || k > n || n < 0) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}
function unrankSlice(rank: number): number[] {
  const pos = new Array<number>(4);
  let r = (N_SLICE - 1) - rank; // kebalikan sliceCoord: solved <-> 0
  for (let k = 4; k >= 1; k--) {
    let n = k - 1;
    while (binom(n + 1, k) <= r) n++;
    pos[k - 1] = n;
    r -= binom(n, k);
  }
  return pos;
}

// Cubie perwakilan: koordinat tertentu, sisanya identitas (valid untuk transisi koordinat).
function twistCubie(t: number): Cubie {
  const c = solvedCubie();
  let s = 0;
  for (let i = 0; i < 7; i++) { c.co[i] = t % 3; s += c.co[i]; t = (t / 3) | 0; }
  c.co[7] = (3 - (s % 3)) % 3;
  return c;
}
function flipCubie(f: number): Cubie {
  const c = solvedCubie();
  let s = 0;
  for (let i = 0; i < 11; i++) { c.eo[i] = f % 2; s += c.eo[i]; f = (f / 2) | 0; }
  c.eo[11] = s % 2;
  return c;
}
function sliceCubie(s: number): Cubie {
  const c = solvedCubie();
  const pos = unrankSlice(s);
  const rest: number[] = [];
  for (let i = 0; i < 12; i++) if (!pos.includes(i)) rest.push(i);
  const sliceEdges = [8, 9, 10, 11];
  const otherEdges = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let k = 0; k < 4; k++) c.ep[pos[k]] = sliceEdges[k];
  for (let k = 0; k < 8; k++) c.ep[rest[k]] = otherEdges[k];
  return c;
}

// Tabel transisi move: [coord][move] -> coord baru.
export function buildTwistMove(): Uint16Array {
  const t = new Uint16Array(N_TWIST * 18);
  for (let v = 0; v < N_TWIST; v++) {
    const c = twistCubie(v);
    for (let m = 0; m < 18; m++) t[v * 18 + m] = twistCoord(applyMove(c, m));
  }
  return t;
}
export function buildFlipMove(): Uint16Array {
  const t = new Uint16Array(N_FLIP * 18);
  for (let v = 0; v < N_FLIP; v++) {
    const c = flipCubie(v);
    for (let m = 0; m < 18; m++) t[v * 18 + m] = flipCoord(applyMove(c, m));
  }
  return t;
}
export function buildSliceMove(): Uint16Array {
  const t = new Uint16Array(N_SLICE * 18);
  for (let v = 0; v < N_SLICE; v++) {
    const c = sliceCubie(v);
    for (let m = 0; m < 18; m++) t[v * 18 + m] = sliceCoord(applyMove(c, m));
  }
  return t;
}

// --- pruning table fase 1 (BFS dari solved, jarak eksak dalam koordinat) ---
function bfsPrune(n: number, moveTable: Uint16Array): Int8Array {
  const dist = new Int8Array(n).fill(-1);
  const queue = new Int32Array(n);
  let head = 0; let tail = 0;
  dist[0] = 0; queue[tail++] = 0;
  while (head < tail) {
    const v = queue[head++];
    const d = dist[v];
    const base = v * 18;
    for (let m = 0; m < 18; m++) {
      const w = moveTable[base + m];
      if (dist[w] < 0) { dist[w] = d + 1; queue[tail++] = w; }
    }
  }
  return dist;
}

export type Phase1Tables = {
  twistMove: Uint16Array; flipMove: Uint16Array; sliceMove: Uint16Array;
  twistPrune: Int8Array; flipPrune: Int8Array; slicePrune: Int8Array;
  twistFlipPrune: Int8Array; // gabungan twist+flip, indeks twist*2048+flip
};

export function initTables(): Phase1Tables {
  const twistMove = buildTwistMove();
  const flipMove = buildFlipMove();
  const sliceMove = buildSliceMove();
  const twistPrune = bfsPrune(N_TWIST, twistMove);
  const flipPrune = bfsPrune(N_FLIP, flipMove);
  const slicePrune = bfsPrune(N_SLICE, sliceMove);
  // BFS gabungan twist+flip (heuristic jauh lebih kuat, kunci kecepatan IDA*).
  const tf = new Int8Array(N_TWIST_FLIP).fill(-1);
  const queue = new Int32Array(N_TWIST_FLIP);
  let head = 0; let tail = 0;
  tf[0] = 0; queue[tail++] = 0;
  while (head < tail) {
    const v = queue[head++];
    const d = tf[v];
    const tw = (v / N_FLIP) | 0; const fl = v % N_FLIP;
    const tb = tw * 18; const fb = fl * 18;
    for (let m = 0; m < 18; m++) {
      const w = twistMove[tb + m] * N_FLIP + flipMove[fb + m];
      if (tf[w] < 0) { tf[w] = d + 1; queue[tail++] = w; }
    }
  }
  return { twistMove, flipMove, sliceMove, twistPrune, flipPrune, slicePrune, twistFlipPrune: tf };
}

// Heuristic fase 1: max(jarak twist+flip gabungan, jarak slice).
export function phase1Heuristic(t: Phase1Tables, tw: number, fl: number, sl: number): number {
  const a = t.twistFlipPrune[tw * N_FLIP + fl];
  const b = t.slicePrune[sl];
  return a > b ? a : b;
}

// --- pencarian fase 1: IDA* ke subgroup G1 (twist=flip=slice=0) ---
const OPPOSITE = [3, 4, 5, 0, 1, 2]; // face lawan: U<->D, R<->L, F<->B

export function phase1Search(c: Cubie, t: Phase1Tables, maxDepth: number, nodeBudget: number): number[] | null {
  const tw0 = twistCoord(c); const fl0 = flipCoord(c); const sl0 = sliceCoord(c);
  const h0 = phase1Heuristic(t, tw0, fl0, sl0);
  if (h0 === 0) return [];
  const path = new Array<number>(maxDepth);
  let nodes = 0;
  let aborted = false;

  function dfs(tw: number, fl: number, sl: number, depth: number, bound: number, prevFace: number): boolean {
    if (aborted) return false;
    if (++nodes > nodeBudget) { aborted = true; return false; }
    const h = phase1Heuristic(t, tw, fl, sl);
    if (depth + h > bound) return false;
    if (depth === bound) return h === 0;
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (face === prevFace) continue; // jangan ulang face yang sama
      if (prevFace >= 0 && OPPOSITE[prevFace] === face && face < prevFace) continue; // face lawan: urutan kanonik
      path[depth] = m;
      const ntw = t.twistMove[tw * 18 + m];
      const nfl = t.flipMove[fl * 18 + m];
      const nsl = t.sliceMove[sl * 18 + m];
      if (dfs(ntw, nfl, nsl, depth + 1, bound, face)) return true;
      if (aborted) return false;
    }
    return false;
  }

  for (let bound = h0; bound <= maxDepth; bound++) {
    nodes = 0; aborted = false;
    if (dfs(tw0, fl0, sl0, 0, bound, -1)) return path.slice(0, bound);
    if (aborted) return null; // budget habis
  }
  return null;
}
