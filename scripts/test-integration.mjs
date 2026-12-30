import { spawnSync } from "node:child_process";
import { workspace } from "./packages.mjs";

const COMPOSE = ["compose", "-f", "integration/compose.yaml"];

const run = (command, args) =>
  spawnSync(command, args, { cwd: workspace, stdio: "inherit" }).status ?? 1;

// Ctrl+C reaches the child too; this process stays to remove the containers.
process.on("SIGINT", () => {});

let status = 1;

try {
  if (run("docker", [...COMPOSE, "up", "-d", "--wait"]) === 0) {
    status = run("pnpm", [
      "exec",
      "playwright",
      "test",
      "-c",
      "integration/playwright.config.ts",
      ...process.argv.slice(2),
    ]);
  }
} finally {
  run("docker", [...COMPOSE, "down", "-v"]);
}

process.exit(status);
