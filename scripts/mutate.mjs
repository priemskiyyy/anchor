import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { clearTimeout, setTimeout } from "node:timers";
import { mutants } from "./mutants.mjs";
import { workspace } from "./packages.mjs";

// `pnpm test:mutation firebase` runs only the mistakes that say so, or that are in a file with that name.
const [, , wanted = ""] = process.argv;

// How long all tests of a package may take before any mistake is planted, also on a slow machine.
const BASELINE_PATIENCE = 300_000;

// A run is slow on a slow machine without hanging, so the first run of its package says what is too long.
const getPatience = (took) => Math.max(60_000, took * 3);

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

const run = (project, number, patience, extra = []) =>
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

    const started = performance.now();
    let hangs = false;

    const timer = setTimeout(() => {
      hangs = true;
      process.kill(-child.pid, "SIGKILL");
    }, patience);

    child.on("close", (code) => {
      clearTimeout(timer);
      running.delete(child.pid);
      resolve({
        code,
        hangs,
        took: performance.now() - started,
        failures: countFailures(report),
      });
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
const patiences = new Map();

await runEach(projects, async (project) => {
  const { code, took, failures } = await run(
    project,
    undefined,
    BASELINE_PATIENCE,
  );

  patiences.set(project, getPatience(took));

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
const unanswered = [];

// Laws and sweeps play every order, which takes most of the time.
const WITHOUT_LAWS = [
  "--exclude",
  "**/laws/**",
  "--exclude",
  "**/interleavings.test.ts",
];

// `null` when no run ended with a report, which says nothing about the mistake.
const plant = async ([number, { file }]) => {
  const project = getProject(file);
  const patience = patiences.get(project);

  // Most mistakes are noticed without the laws.
  const quick = await run(project, `${number}`, patience, WITHOUT_LAWS);

  if (quick.failures > 0) {
    return quick.failures;
  }

  const complete = quick.hangs
    ? quick
    : await run(project, `${number}`, patience);

  if (!complete.hangs) {
    return complete.failures;
  }

  // Laws and sweeps are patient, so they wait for a mistake that hangs. The other tests say what is wrong with it, and none that only waits counts, so they may be cut short.
  const { failures } = await run(project, `${number}`, patience, [
    ...WITHOUT_LAWS,
    "--testTimeout",
    "100",
  ]);

  return failures;
};

const judge = ({ describes }, failures) => {
  // A run also fails when the mistake does not compile, and then no test has noticed it.
  if (failures > 0) {
    console.log(`caught   ${describes} (${failures} tests went red)`);

    return;
  }

  survivors.push(describes);
  console.log(`SURVIVED ${describes}`);
};

await runEach(planted, async (entry) => {
  const failures = await plant(entry);

  if (failures === null) {
    unanswered.push(entry);

    return;
  }

  judge(entry[1], failures);
});

const silent = [];

// Alone on the machine, what still gives no answer does so because of the mistake.
for (const entry of unanswered) {
  const failures = await plant(entry);

  if (failures === null) {
    silent.push(entry[1].describes);
    console.log(`NO ANSWER ${entry[1].describes}`);

    continue;
  }

  judge(entry[1], failures);
}

console.log(
  `\n${count - survivors.length - silent.length} of ${count} mutants caught.`,
);

if (silent.length > 0) {
  console.error(
    `\nNo run ended with a report, also alone. The mistake hangs or does not start, so another one has to say the same:\n  ${silent.join("\n  ")}`,
  );
}

if (survivors.length > 0) {
  console.error(
    `\nSurvivors, each a missing test or dead code:\n  ${survivors.join("\n  ")}`,
  );
}

if (survivors.length > 0 || silent.length > 0) {
  process.exit(1);
}
