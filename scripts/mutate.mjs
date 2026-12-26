import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { clearTimeout, setTimeout } from "node:timers";
import { mutants } from "./mutants.mjs";
import { workspace } from "./packages.mjs";

// `pnpm test:mutation firebase` runs only the mistakes that say so, or that are in a file with that name.
const [, , wanted = ""] = process.argv;

// Long enough for all tests of a package on a slow machine.
const PATIENCE = 60_000;

for (const { file, find, describes } of mutants) {
  const places =
    readFileSync(path.join(workspace, file), "utf8").split(find).length - 1;

  if (places !== 1) {
    console.error(
      `"${describes}" fits ${places} places in ${file}. It has to fit one:\n${find}`,
    );
    process.exit(1);
  }
}

// Vitest writes its report into one file for all runs unless it is told otherwise.
const reports = mkdtempSync(path.join(tmpdir(), "anchor-mutants-"));

const running = new Set();

// Each run is a process group of its own, so one that hangs would outlive this script.
process.on("exit", () => {
  for (const pid of running) {
    process.kill(-pid, "SIGKILL");
  }

  rmSync(reports, { recursive: true, force: true });
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => process.exit(1));
}

const TIMED_OUT = /^(?:\w*Error: )?(?:Test|Hook) timed out in /;

// A test that ran out of time says that the machine is slow, or that the mistake hangs. Only one that saw something wrong has noticed it.
const countFailures = (report) => {
  try {
    return JSON.parse(readFileSync(report, "utf8"))
      .testResults.flatMap(({ assertionResults }) => assertionResults)
      .filter(
        ({ status, failureMessages }) =>
          status === "failed" &&
          !failureMessages.every((message) => TIMED_OUT.test(message)),
      ).length;
  } catch {
    return null;
  }
};

// A mistake runs the tests of the package it is in. `vue*` is Vue and its server render, and `firebase*` would be three adapters.
const getProject = (file) => {
  const [, group, adapter] = file.split("/");

  return group === "adapters" ? adapter : `${group}*`;
};

const run = (project, number, extra = []) =>
  new Promise((resolve) => {
    const report = path.join(
      reports,
      `${project.replace("*", "")}-${number}.json`,
    );

    const child = spawn(
      "node_modules/.bin/vitest",
      [
        "run",
        "--config",
        "scripts/mutate.config.mjs",
        "--project",
        project,
        "--reporter",
        "json",
        "--outputFile",
        report,
        // What a random story notices today, it can miss tomorrow. A mistake counts only when a fixed test sees it.
        "--exclude",
        "**/*.oracle.property.test.ts",
        ...extra,
        "--maxWorkers",
        "1",
      ],
      {
        cwd: workspace,
        // Short stories are enough here, and each mistake plays all of them.
        env: { ...process.env, ANCHOR_MUTANT: number, ANCHOR_DEPTH: "3" },
        stdio: "ignore",
        detached: true,
      },
    );

    running.add(child.pid);

    let hangs = false;

    const timer = setTimeout(() => {
      hangs = true;
      process.kill(-child.pid, "SIGKILL");
    }, PATIENCE);

    child.on("close", (code) => {
      clearTimeout(timer);
      running.delete(child.pid);
      resolve({ code, hangs, failures: countFailures(report) });
    });
  });

// A run for every core. More of them at once are so slow that healthy tests time out.
const runEach = async (entries, handleEntry) => {
  const waiting = [...entries];

  const work = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      await handleEntry(next);
    }
  };

  await Promise.all(Array.from({ length: availableParallelism() }, work));
};

const planted = [...mutants.entries()].filter(([, { file, describes }]) =>
  `${file}: ${describes}`.includes(wanted),
);

const count = planted.length;

const projects = new Set(planted.map(([, { file }]) => getProject(file)));

const red = [];

await runEach(projects, async (project) => {
  const { code, failures } = await run(project, undefined);

  if (code !== 0 || failures !== 0) {
    red.push(project);
  }
});

if (red.length > 0) {
  console.error(
    `These tests are red before any mistake is planted: ${red.join(", ")}. A mutation run against them proves nothing. Without \`pnpm build\` the bindings are always red.`,
  );
  process.exit(1);
}

console.log(`Baseline green. Planting ${count} mistakes.\n`);

const survivors = [];

await runEach(planted, async ([number, { file, describes }]) => {
  const project = getProject(file);
  const first = await run(project, `${number}`);

  // Laws and sweeps are patient, so they wait for a mistake that hangs. The other tests say what is wrong with it, and none that only waits counts, so they may be cut short.
  const { failures } = first.hangs
    ? await run(project, `${number}`, [
        "--exclude",
        "**/laws/**",
        "--exclude",
        "**/interleavings.test.ts",
        "--testTimeout",
        "100",
      ])
    : first;

  // A run also fails when the mistake does not compile, and then no test has noticed it.
  if (failures > 0) {
    console.log(`caught   ${describes} (${failures} tests went red)`);

    return;
  }

  survivors.push(describes);
  console.log(`SURVIVED ${describes}`);
});

console.log(`\n${count - survivors.length} of ${count} mutants caught.`);

if (survivors.length > 0) {
  console.error(
    `\nSurvivors, each a missing test or dead code:\n  ${survivors.join("\n  ")}`,
  );
  process.exit(1);
}
