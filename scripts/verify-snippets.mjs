import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// Compiles every `ts` and `tsx` fence in the documentation and in the skills
// against the built packages, so an example cannot drift from the API it
// shows. A fence that is deliberately not a whole statement is marked
// `<!-- snippet: fragment -->` on the line before it and is skipped.
//
// The fence properties of Intent hold too: `no-check` skips a fence, unless
// `<!-- snippet: check -->` is on the line before it, and `expect-error` or
// `expect-error=TS2345,TS2322` makes a skill fence pass only when it fails with
// every code it names.
//
// `intent maintainer validate` reads the packages as `any`, so only this
// checks the skills. The fences of a skill, SKILL.md and its references,
// compile together as one application's files: a fence whose first line is
// `// src/anchor.ts` is that file, which the others import as `src/anchor`. A
// file a skill imports and does not write is anchor-runtime's, whose Setup is
// the application every skill builds on. A fence that expects an error
// compiles alone. A skill sees `snippets.skills.d.ts` and none of the names of
// the documentation.

const workspace = fileURLToPath(new URL("..", import.meta.url));
const output = path.join(workspace, ".artifacts", "snippets");
const FRAGMENT = "<!-- snippet: fragment -->";
const CHECK = "<!-- snippet: check -->";

// Every published entry, read from each package's own `exports`, so a new
// package is checked without being listed here.
const entryName = (packageName, subpath) => {
  if (subpath === ".") {
    return packageName;
  }

  return `${packageName}/${subpath.slice("./".length)}`;
};

const entries = Object.fromEntries(
  ["packages", "packages/adapters"].flatMap((group) =>
    readdirSync(path.join(workspace, group)).flatMap((directory) => {
      const manifestPath = path.join(
        workspace,
        group,
        directory,
        "package.json",
      );

      if (!existsSync(manifestPath)) {
        return [];
      }

      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

      return Object.entries(manifest.exports ?? {}).flatMap(
        ([subpath, target]) => {
          if (typeof target?.types !== "string") {
            return [];
          }

          return [
            [
              entryName(manifest.name, subpath),
              path.join(group, directory, target.types),
            ],
          ];
        },
      );
    }),
  ),
);

const listMarkdown = (directory) =>
  readdirSync(path.join(workspace, directory), { withFileTypes: true }).flatMap(
    (entry) => {
      const relative = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        const skipped = ["node_modules", "dist", ".vitepress", ".artifacts"];

        return skipped.includes(entry.name) ? [] : listMarkdown(relative);
      }

      return entry.name.endsWith(".md") ? [relative] : [];
    },
  );

const files = [
  "README.md",
  ...listMarkdown("docs"),
  ...listMarkdown("packages").filter((file) => file.endsWith("README.md")),
  ...(existsSync(path.join(workspace, "examples"))
    ? listMarkdown("examples")
    : []),
];

const skillPages = listMarkdown("packages").filter((file) =>
  /\/skills\/[^/]+\//.test(file),
);

let skipped = 0;

const readFences = (file) => {
  const lines = readFileSync(path.join(workspace, file), "utf8").split("\n");
  const fences = [];
  let open = null;

  for (const [index, line] of lines.entries()) {
    if (open === null) {
      const fence = line.match(/^```(tsx?)\b(.*)$/);

      if (fence === null) {
        continue;
      }

      const before = lines
        .slice(0, index)
        .findLast((text) => text.trim() !== "")
        ?.trim();

      const properties = fence[2].trim().split(/\s+/);

      const expectError = properties
        .map((property) =>
          property.match(/^expect-error(?:="?(TS\d+(?:,TS\d+)*)"?)?$/),
        )
        .find((match) => match !== null);

      open = {
        file,
        line: index + 1,
        extension: fence[1],
        skipped:
          before === FRAGMENT ||
          (properties.includes("no-check") && before !== CHECK),
        expectError:
          expectError === undefined ? null : (expectError[1]?.split(",") ?? []),
        body: [],
      };
      continue;
    }

    if (line.startsWith("```")) {
      if (open.skipped) {
        skipped += 1;
      } else {
        fences.push(open);
      }

      open = null;
      continue;
    }

    open.body.push(line);
  }

  return fences;
};

const snippets = files.flatMap(readFences);

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

for (const snippet of snippets) {
  const slug = snippet.file.replace(/[^a-zA-Z0-9]+/g, "_");
  const name = `${slug}__L${snippet.line}.${snippet.extension}`;

  writeFileSync(
    path.join(output, name),
    `// ${snippet.file}:${snippet.line}\n${snippet.body.join("\n")}\nexport {};\n`,
  );
}

// Names an example may use without declaring them: the application's own
// objects, and the provider SDKs, which are peers a reader installs.
for (const name of ["ambient", "modules"]) {
  writeFileSync(
    path.join(output, `${name}.d.ts`),
    readFileSync(
      path.join(workspace, "scripts", `snippets.${name}.d.ts`),
      "utf8",
    ),
  );
}

// A binding's own Register.ts is the only place ESLint allows the interface
// declaration merging needs, so the generated files carry these. The import
// loads each binding, which a module augmentation alone does not.
const registerAnchor = ["react", "vue", "solid", "svelte"]
  .map(
    (binding) => `
import type {} from "@priemskiyyy/anchor-${binding}";

declare module "@priemskiyyy/anchor-${binding}" {
  interface Register {
    anchor: typeof anchor;
  }
}
`,
  )
  .join("");

writeFileSync(path.join(output, "ambient.d.ts"), registerAnchor, {
  flag: "a",
});

const sharedOptions = {
  target: "ES2022",
  lib: ["ES2022", "DOM", "DOM.Iterable"],
  module: "ESNext",
  moduleResolution: "Bundler",
  jsx: "react-jsx",
  strict: true,
  noUncheckedIndexedAccess: true,
  exactOptionalPropertyTypes: true,
  verbatimModuleSyntax: true,
  skipLibCheck: true,
  noEmit: true,
  // The devtools snippet reads `import.meta.env`, which Vite declares.
  types: ["node", "vite/client"],
};

writeFileSync(
  path.join(output, "tsconfig.json"),
  `${JSON.stringify(
    {
      compilerOptions: {
        ...sharedOptions,
        paths: Object.fromEntries(
          Object.entries(entries).map(([name, file]) => [
            name,
            [path.join(workspace, file)],
          ]),
        ),
      },
      include: ["*.ts", "*.tsx"],
    },
    null,
    2,
  )}\n`,
);

const result = spawnSync(
  "pnpm",
  ["exec", "tsc", "-p", output, "--pretty", "false"],
  {
    cwd: workspace,
    encoding: "utf8",
  },
);

if (result.status !== 0) {
  // `docs_tokens_md__L12.ts(3,7)` becomes `docs/tokens.md:14`.
  const located = `${result.stdout}${result.stderr}`.replace(
    /^\.artifacts\/snippets\/(.+?)__L(\d+)\.tsx?\((\d+),\d+\)/gm,
    (match, slug, start, offset) => {
      const snippet = snippets.find(
        (candidate) =>
          candidate.file.replace(/[^a-zA-Z0-9]+/g, "_") === slug &&
          String(candidate.line) === start,
      );

      if (snippet === undefined) {
        return match;
      }

      return `${snippet.file}:${Number(start) + Number(offset) - 1}`;
    },
  );

  process.stderr.write(located);
  process.stderr.write(
    `\nSome of the ${snippets.length} snippets do not compile.\n`,
  );
  process.exit(1);
}

const NAMED = /^(?:\/\*\*.*\*\/\n)?\/\/ (src\/[\w./-]+\.tsx?)\n/;

const skillOf = (file) => file.match(/^(.*\/skills\/[^/]+)\//)[1];

const nameOf = (fence) =>
  `${fence.body.join("\n")}\n`.match(NAMED)?.[1] ?? null;

const writeFiles = (folder, fences) => {
  for (const fence of fences) {
    const file = path.join(folder, fence.name);

    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${fence.body.join("\n")}\nexport {};\n`);
  }
};

const skillFences = skillPages.flatMap((file) =>
  readFences(file).map((fence) => {
    const named = nameOf(fence);
    const slug = path.basename(file, ".md").replace(/[^a-zA-Z0-9]+/g, "_");

    return {
      ...fence,
      skill: skillOf(file),
      named,
      name: named ?? `${slug}__L${fence.line}.${fence.extension}`,
    };
  }),
);

const application = skillFences.filter(
  (fence) =>
    fence.skill === "packages/core/skills/anchor-runtime" &&
    fence.named !== null,
);

const skillsOutput = path.join(output, "skills");

const folderOf = (skill) =>
  path.join(skillsOutput, skill.replace(/[^a-zA-Z0-9]+/g, "_"));

for (const skill of new Set(skillFences.map((fence) => fence.skill))) {
  const folder = folderOf(skill);
  const own = skillFences.filter((fence) => fence.skill === skill);

  for (const fence of own) {
    const twice = own.find(
      (other) => other !== fence && other.name === fence.name,
    );

    if (twice !== undefined) {
      process.stderr.write(
        `${fence.file}:${fence.line} names ${fence.name}, as ${twice.file}:${twice.line} does.\n`,
      );
      process.exit(1);
    }
  }

  writeFiles(folder, application);

  if (!own.some((fence) => fence.named === "src/anchor.ts")) {
    writeFileSync(path.join(folder, "src/anchor.ts"), registerAnchor, {
      flag: "a",
    });
  }

  writeFiles(folder, own);

  // An augmentation alone does not load the module it augments.
  const augmented = own.flatMap((fence) =>
    [...fence.body.join("\n").matchAll(/\bdeclare module "([^"]+)"/g)].map(
      (match) => `import type {} from "${match[1]}";\n`,
    ),
  );

  writeFileSync(
    path.join(folder, "augmented.ts"),
    `${[...new Set(augmented)].join("")}export {};\n`,
  );
}

const { options: skillOptions, errors: optionErrors } =
  ts.convertCompilerOptionsFromJson(sharedOptions, workspace);

if (optionErrors.length > 0) {
  throw new Error(ts.flattenDiagnosticMessageText(optionErrors[0].messageText));
}

const skillPaths = Object.fromEntries(
  Object.entries(entries).map(([name, file]) => [
    name,
    [path.join(workspace, file)],
  ]),
);

// Solid compiles its own JSX.
const solidOptions = {
  jsx: ts.JsxEmit.Preserve,
  jsxImportSource: "solid-js",
};

// Library files parse once for every program.
const host = ts.createCompilerHost(skillOptions);
const parsed = new Map();
const getSourceFile = host.getSourceFile.bind(host);

host.getSourceFile = (fileName, ...rest) => {
  if (fileName.startsWith(skillsOutput)) {
    return getSourceFile(fileName, ...rest);
  }

  if (!parsed.has(fileName)) {
    parsed.set(fileName, getSourceFile(fileName, ...rest));
  }

  return parsed.get(fileName);
};

const skillsDeclarations = path.join(
  workspace,
  "scripts",
  "snippets.skills.d.ts",
);

// A skill's fences share a program, as the files of one application do. A
// fence that expects an error compiles alone, so the errors are its own.
const programs = [...new Set(skillFences.map((fence) => fence.skill))].flatMap(
  (skill) => {
    const own = skillFences.filter((fence) => fence.skill === skill);

    return [
      { skill, fences: own.filter((fence) => fence.expectError === null) },
      ...own
        .filter((fence) => fence.expectError !== null)
        .map((fence) => ({ skill, fences: [fence] })),
    ];
  },
);

const problems = [];

const report = (fence, diagnostics, source) => {
  for (const diagnostic of diagnostics) {
    const message = ts.flattenDiagnosticMessageText(
      diagnostic.messageText,
      "\n",
    );

    const line =
      diagnostic.file === source && source !== undefined
        ? fence.line +
          1 +
          source.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line
        : fence.line;

    problems.push(`${fence.file}:${line}: TS${diagnostic.code}: ${message}`);
  }
};

for (const { skill, fences } of programs) {
  const folder = folderOf(skill);

  // The application's anchor is a root, as its `Register` holds for every file.
  const program = ts.createProgram({
    rootNames: [
      ...fences.map((fence) => path.join(folder, fence.name)),
      path.join(folder, "src/anchor.ts"),
      path.join(folder, "augmented.ts"),
      skillsDeclarations,
    ],
    options: {
      ...skillOptions,
      ...(skill.startsWith("packages/solid/") ? solidOptions : {}),
      paths: { ...skillPaths, "src/*": [path.join(folder, "src/*")] },
    },
    host,
  });

  if (fences.length > 0) {
    report(fences[0], [
      ...program.getOptionsDiagnostics(),
      ...program.getGlobalDiagnostics(),
    ]);
  }

  for (const fence of fences) {
    const source = program.getSourceFile(path.join(folder, fence.name));

    const diagnostics = [
      ...program.getSyntacticDiagnostics(source),
      ...program.getSemanticDiagnostics(source),
    ];

    if (fence.expectError === null) {
      report(fence, diagnostics, source);
      continue;
    }

    const codes = [...new Set(diagnostics.map(({ code }) => `TS${code}`))];

    if (
      codes.length > 0 &&
      fence.expectError.every((code) => codes.includes(code))
    ) {
      continue;
    }

    const wanted =
      fence.expectError.length > 0 ? fence.expectError.join(", ") : "an error";

    const outcome =
      codes.length > 0 ? `reports ${codes.join(", ")}` : "compiles";

    problems.push(
      `${fence.file}:${fence.line}: expected ${wanted}, but the fence ${outcome}.`,
    );
  }
}

if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.stderr.write(
    `\nSome of the ${skillFences.length} skill snippets do not compile as marked.\n`,
  );
  process.exit(1);
}

process.stdout.write(
  `${snippets.length} snippets compile across ${files.length} files, and ${skillFences.length} skill snippets across ${skillPages.length} skill pages. ${skipped} skipped.\n`,
);
