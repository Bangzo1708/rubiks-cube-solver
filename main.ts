// main.ts — entrypoint: jawab 10 kubus 3x3x3 (solver two-phase Kociemba, tulisan tangan).
// Baca $MAKEFUN_INPUT_DIR/<id>/cube.txt, tulis $MAKEFUN_OUTPUT_DIR/<id>/solution.txt.
// Deterministik: semua budget dalam node, tanpa jam/waktu/random/env sebagai variasi.
// TypeScript erasable-syntax saja (Node 22 type stripping).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  fromFacelets, initTables, phase1Search, applyMoves, isSolved, movesToString,
  type Cubie, type Phase1Tables,
} from './solver.ts';
import {
  initPhase2Tables, phase2Search, phase1Candidates,
  cpCoord, ep8Coord, slicePermCoord, phase2Heuristic,
  type Phase2Tables,
} from './phase2.ts';

const P1_CAND_BUDGET = 60_000_000; // node budget enumerasi kandidat fase-1 per kubus
const P1_CAND_MAX = 15000; // kandidat fase-1 maks per kubus
const P2_BUDGET = 250_000; // node budget tiap percobaan fase-2
const P2_TOTAL_BUDGET = 60_000_000; // node budget total fase-2 per kubus
const P2_FALLBACK_BUDGET = 20_000_000;
const P1_MAX_DEPTH = 12;

type Cand = { moves: number[]; d1: number; h0: number };

function solveCube(c: Cubie, t1: Phase1Tables, t2: Phase2Tables): number[] {
  // Satu DFS fase-1 sampai depth 12: kumpulkan semua state G1 yang ditemui.
  const raw = phase1Candidates(c, t1, P1_MAX_DEPTH, P1_CAND_MAX, P1_CAND_BUDGET);
  const seen = new Set<number>();
  const list: Cand[] = [];
  for (const moves of raw) {
    const g1 = applyMoves(c, moves);
    const cp = cpCoord(g1); const ep = ep8Coord(g1); const sl = slicePermCoord(g1);
    const key = cp * 967680 + ep * 24 + sl; // kunci unik state G1
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ moves, d1: moves.length, h0: phase2Heuristic(t2, cp, ep, sl) });
  }
  // Paling menjanjikan dulu: batas bawah total (d1+h0) terkecil.
  list.sort((a, b) => (a.d1 + a.h0) - (b.d1 + b.h0) || a.h0 - b.h0 || a.d1 - b.d1);
  let best: number[] | null = null;
  const stats = { nodes: 0 };
  for (const cand of list) {
    if (stats.nodes >= P2_TOTAL_BUDGET) break;
    if (best && best.length <= 19) break;
    const target = best ? best.length - 1 : 22; // cari yang lebih pendek dari best
    const maxD2 = target - cand.d1;
    if (maxD2 < 6 || cand.h0 > maxD2) continue;
    const g1 = applyMoves(c, cand.moves);
    const p2 = phase2Search(g1, t2, maxD2, P2_BUDGET, stats);
    if (p2) best = cand.moves.concat(p2);
  }
  if (best) return best;
  // Fallback: fase-1 minimal + fase-2 longgar (harus selalu ada solusi).
  const p1min = phase1Search(c, t1, P1_MAX_DEPTH, P1_CAND_BUDGET);
  if (p1min) {
    const g1 = applyMoves(c, p1min);
    const p2 = phase2Search(g1, t2, 18, P2_FALLBACK_BUDGET);
    if (p2) return p1min.concat(p2);
  }
  return [];
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const t1 = initTables();
const t2 = initPhase2Tables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const c = fromFacelets(facelets);
  let sol = '';
  if (c !== null) {
    const moves = solveCube(c, t1, t2);
    if (moves.length > 0 && isSolved(applyMoves(c, moves))) sol = movesToString(moves);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), sol + '\n');
}
