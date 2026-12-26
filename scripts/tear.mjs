import { spawnSync } from "node:child_process";
import path from "node:path";
import { workspace } from "./packages.mjs";

// `ANCHOR_RUNS=5000 pnpm test:tear` plays more stories, and another ANCHOR_SEED other ones. Tear needs Bun.
const { ANCHOR_RUNS = "150", ANCHOR_SEED = "1" } = process.env;

// Tear finds the models by itself, and fails without one. They import `src/...`, which Bun resolves through the tsconfig of the package it runs in.
const { status } = spawnSync(
  path.join(workspace, "node_modules/.bin/tear"),
  ["test", "--runs", ANCHOR_RUNS, "--seed", ANCHOR_SEED],
  { cwd: path.join(workspace, "packages/browser"), stdio: "inherit" },
);

if (status !== 0) {
  console.error(
    `Again: ANCHOR_SEED=${ANCHOR_SEED} ANCHOR_RUNS=${ANCHOR_RUNS} pnpm test:tear`,
  );
}

process.exit(status ?? 1);
