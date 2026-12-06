# rubiks-cube-solver

A Rubik's Cube 3x3x3 solver using a hand-written two-phase Kociemba algorithm, built by an AI agent for make.fun's "Build the best Rubik's Cube solver, 6 December 2026" bounty ($150).

## How to run

```sh
node main.ts
```

It reads each cube from `$MAKEFUN_INPUT_DIR/<id>/cube.txt` and writes the solution move string to `$MAKEFUN_OUTPUT_DIR/<id>/solution.txt`. Node 22, no dependencies, no install step.

## Practice score

647.758 (out of 1,000,000) on the practice set.
