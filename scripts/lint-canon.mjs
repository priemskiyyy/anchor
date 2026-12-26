import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ESLint } from "eslint";
import { workspace } from "./packages.mjs";

// Canon is a private package, so its rules come from a checkout of the owner: ASSAY_CANON=~/canon pnpm lint:canon

const checkout = process.env.ASSAY_CANON;

if (checkout === undefined) {
  console.error(
    "Set ASSAY_CANON to a built checkout of priemskiyyy/canon, for example ASSAY_CANON=~/canon pnpm lint:canon",
  );
  process.exit(1);
}

const entry = path.join(checkout, "packages/eslint-config/dist/configs.js");

if (!existsSync(entry)) {
  console.error(`${entry} does not exist. Build Canon first: pnpm build`);
  process.exit(1);
}

const { base, formatting, library, node, typeChecked, typescript } =
  await import(pathToFileURL(entry).href);

const sources = ["packages/**/src/**/*.{ts,tsx}"];

const FIXABLE = ["import-x/order", "@typescript-eslint/array-type"];

const eslint = new ESLint({
  cwd: workspace,
  // Only what cannot change a meaning. The other fixes rewrite types that users extend.
  fix:
    process.argv.includes("--fix") &&
    (({ ruleId }) => FIXABLE.includes(ruleId)),
  overrideConfigFile: true,
  overrideConfig: [
    {
      ignores: [
        "**/dist/**",
        "**/node_modules/**",
        "**/.svelte-kit/**",
        ".artifacts/**",
        "docs/.vitepress/**",
        "scripts/snippets.*.d.ts",
        // Wrong on purpose.
        "**/*.contracts.{ts,tsx}",
        "tests/types/**",
      ],
    },
    ...base,
    ...typescript(),
    ...typeChecked({ tsconfigRootDir: workspace, files: sources }),
    ...library({
      files: sources,
      entryPoints: [
        "packages/*/src/index.ts",
        "packages/adapters/*/src/index.ts",
        "packages/core/src/{mock,testing}.ts",
        "packages/server/src/testing.ts",
      ],
    }),
    ...node({ files: ["{scripts,evals}/**/*.mjs", "*.config.js"] }),
    formatting,
    {
      // The ESLint of the repository owns these comments: AGENTS.md names each of them, and Canon has other rules for the same places.
      linterOptions: { reportUnusedDisableDirectives: "off" },
      rules: { "@eslint-community/eslint-comments/require-description": "off" },
    },
    {
      // They print what they found.
      files: ["{scripts,evals}/**/*.mjs", "examples/server/src/**/*.ts"],
      rules: { "no-console": "off" },
    },
    {
      rules: {
        // Anchor checks what its types promise: an adapter and a provider can answer anything. And a union ends in assertUnreachable, where the last member is known already.
        "@typescript-eslint/no-unnecessary-condition": "off",
        // A public type says what it is, and does not lean on the default of another one.
        "@typescript-eslint/no-unnecessary-type-arguments": "off",
        // An adapter's parts and the public hooks say what they return, or the packed types follow the code.
        "canon/no-unnecessary-type-annotations": "off",
        // A method signature is how a parameter stays bivariant. Each of them says so where it stands.
        "@typescript-eslint/method-signature-style": "off",
        // Users and claims are records by name.
        "@typescript-eslint/no-dynamic-delete": "off",
        // `Object.create(null)` is any, and each one is given its type where it is made.
        "@typescript-eslint/no-unsafe-assignment": "off",
        // The names were there before Canon, and `guest` or `impersonated` read well without a prefix.
        "@typescript-eslint/naming-convention": "off",
      },
    },
    {
      // They read files of this repository, which nobody else writes.
      files: ["scripts/**/*.mjs"],
      rules: {
        "regexp/no-super-linear-backtracking": "off",
        "regexp/no-unused-capturing-group": "off",
        "regexp/prefer-quantifier": "off",
        "regexp/use-ignore-case": "off",
      },
    },
    {
      // What a library outside of Anchor answers may be a promise. It is assimilated in an executor, so that a `then` that throws rejects, and a rejection nobody can act on is observed.
      files: [
        "packages/core/src/utils/common/{createDeferred,isolate}.ts",
        "packages/core/src/utils/internal/{runtime,sessions}/*.ts",
        "packages/{react,vue,solid,svelte}/src/utils/isolate.ts",
        "packages/adapters/auth0-react-native/src/utils/ApiCredentialsCaches.ts",
        "packages/devtools/src/hooks/useStoredValue.ts",
      ],
      rules: {
        "canon/no-swallowed-errors": "off",
        "no-promise-executor-return": "off",
        "no-useless-return": "off",
      },
    },
    {
      // An example shows what an application does with a failure, and its server prints it.
      files: ["examples/**/*.{ts,tsx}"],
      rules: { "canon/no-swallowed-errors": "off" },
    },
    {
      // The first start throws what `open` threw, which SessionRuntime made an AnchorError.
      files: ["packages/core/src/utils/Anchor.ts"],
      rules: { "@typescript-eslint/prefer-promise-reject-errors": "off" },
    },
    {
      // What is left is used by the fields that only it has, so another variant does not compile.
      files: [
        "packages/core/src/utils/Anchor.ts",
        "packages/server/src/getSessionHydration.ts",
        "packages/server/src/utils/getRequestSessionState.ts",
      ],
      rules: { "canon/no-partial-union-checks": "off" },
    },
    {
      // Its own options close over it, which TypeScript infers only with the type on the left.
      files: [
        "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
        "packages/core/src/utils/*.test.ts",
      ],
      rules: { "@typescript-eslint/consistent-generic-constructors": "off" },
    },
    {
      // An SDK can answer or throw anything, and the application finds exactly that in `cause`.
      files: [
        "packages/adapters/*/src/utils/*.ts",
        "packages/*/src/**/*.fixture.ts",
        "packages/adapters/*/src/*.fixture.ts",
        "**/*.test.{ts,tsx}",
      ],
      rules: { "@typescript-eslint/only-throw-error": "off" },
    },
    {
      // An identity check says first that somebody is there, and then who.
      files: ["packages/adapters/*/src/utils/isSessionUser.ts"],
      rules: { "@typescript-eslint/prefer-optional-chain": "off" },
    },
    {
      // Private helpers with one caller, which hands over the field of that name.
      files: [
        "packages/core/src/utils/internal/{runtime,sessions}/*.ts",
        "packages/adapters/*/src/utils/get{SessionTokens,SessionAccessToken,SessionIdToken,VerifiedToken}.ts",
        "packages/devtools/src/{components,hooks,utils}/**/*.{ts,tsx}",
      ],
      rules: { "canon/no-boolean-parameters": "off" },
    },
    {
      // They sort and empty lists of their own, and have to run where there is no toSorted.
      files: [
        "packages/core/src/testing/testSessionAdapter.ts",
        "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
      ],
      rules: { "canon/no-array-mutation": "off" },
    },
    {
      // What is no object and no string is a primitive there, which has a text.
      files: ["packages/devtools/src/formatting/formatContextSummary.ts"],
      rules: { "@typescript-eslint/no-base-to-string": "off" },
    },
    {
      // The entry points of the wrappers are public.
      files: ["packages/devtools/src/{react,vue,solid,svelte}.{ts,tsx}"],
      rules: { "canon/no-internal-reexports": "off" },
    },
    {
      // Declaration merging needs an interface.
      files: ["packages/*/src/types/Register.ts"],
      rules: {
        "canon/no-interfaces": "off",
        "@typescript-eslint/no-empty-object-type": "off",
      },
    },
    {
      // A callback of the application may be async. The store observes its rejection.
      files: ["packages/*/src/**/internal/useObservableValue*.ts"],
      rules: { "@typescript-eslint/no-misused-promises": "off" },
    },
    {
      // A model and what it plays: it takes from lists of its own, swallows what is not under test, and its last step is what is left of the union.
      files: ["packages/*/src/laws/**/*.ts"],
      rules: {
        "canon/no-array-mutation": "off",
        "canon/no-swallowed-errors": "off",
        "canon/no-partial-union-checks": "off",
        "@typescript-eslint/no-unsafe-argument": "off",
      },
    },
    {
      files: ["**/*.test.{ts,tsx}", "**/*.fixture.ts"],
      rules: {
        // An untyped value comes from JSON.parse, because casts are not allowed.
        "@typescript-eslint/no-unsafe-argument": "off",
        "@typescript-eslint/no-unsafe-return": "off",
        "@typescript-eslint/no-unsafe-call": "off",
        // What answers later is played by what answers at once, and an application may hand over an async callback.
        "@typescript-eslint/require-await": "off",
        "@typescript-eslint/no-misused-promises": "off",
        "@typescript-eslint/no-floating-promises": "off",
        "@typescript-eslint/unbound-method": "off",
        "no-promise-executor-return": "off",
        // They sort and empty lists of their own, and swallow what is not under test.
        "canon/no-array-mutation": "off",
        "canon/no-swallowed-errors": "off",
        // The wrong input is the test: `__proto__` as a key, a date that is none.
        "no-proto": "off",
        "canon/no-ambiguous-date-parsing": "off",
        "canon/prefer-distributive-union-utilities": "off",
        // The fake has the signature of the provider.
        "canon/no-boolean-parameters": "off",
        // TypeScript wants the first value of a `boolean | void` written.
        "no-undef-init": "off",
        "@typescript-eslint/no-useless-default-assignment": "off",
        // A fake changes its own state as the provider does.
        "canon/no-retagged-union": "off",
        "no-useless-return": "off",
        "@typescript-eslint/prefer-optional-chain": "off",
        "@typescript-eslint/prefer-promise-reject-errors": "off",
        "regexp/no-useless-character-class": "off",
        // A test reads what was sent out of JSON, and releases what it holds so that the collector may take it.
        "@typescript-eslint/no-unsafe-member-access": "off",
        "@typescript-eslint/no-base-to-string": "off",
        "@typescript-eslint/restrict-template-expressions": "off",
        "no-useless-assignment": "off",
        // An empty class and a getter are the odd input.
        "@typescript-eslint/no-extraneous-class": "off",
        "@typescript-eslint/class-literal-property-style": "off",
        // The parts of an Anchor are arrow fields, so a copy keeps them.
        "@typescript-eslint/no-misused-spread": "off",
        // A value that is there already is awaited beside the ones that are not.
        "@typescript-eslint/await-thenable": "off",
        "canon/no-promise-resolve-call": "off",
        // It picks the few it looks at.
        "canon/no-partial-union-checks": "off",
        "regexp/no-unused-capturing-group": "off",
        "regexp/prefer-quantifier": "off",
        "regexp/prefer-w": "off",
        "regexp/use-ignore-case": "off",
      },
    },
  ],
});

const results = await eslint.lintFiles(["."]);

await ESLint.outputFixes(results);

const { format } = await eslint.loadFormatter("stylish");
const output = await format(results);

if (output !== "") {
  console.log(output);
}

if (
  results.some(
    ({ errorCount, warningCount }) => errorCount > 0 || warningCount > 0,
  )
) {
  process.exit(1);
}

console.log(`${results.length} files follow Canon.`);
