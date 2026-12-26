import { svelte } from "@sveltejs/vite-plugin-svelte";
import vue from "@vitejs/plugin-vue";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import solid from "vite-plugin-solid";
import { defineConfig } from "vitest/config";
import type { TestProjectConfiguration } from "vitest/config";

type ProjectOptions = {
  environment: "node" | "jsdom";
  dedupe: string[];
};

const project = (
  directory: string,
  name: string,
  options: Partial<ProjectOptions> = {},
) =>
  ({
    extends: true,
    resolve: {
      alias: {
        src: fileURLToPath(
          new URL(`./${directory}/${name}/src`, import.meta.url),
        ),
      },
      dedupe: options.dedupe ?? [],
    },
    test: {
      name,
      include: [`${directory}/${name}/src/**/*.test.{ts,tsx}`],
      environment: options.environment ?? "node",
    },
  }) satisfies TestProjectConfiguration;

const exists = (path: string) => existsSync(new URL(path, import.meta.url));

const adapters = new URL("./packages/adapters/", import.meta.url);

// Dependencies Vitest compiles itself, so a test can replace the native modules they import.
const inlinedDependencies: Record<string, RegExp[]> = {
  "better-auth": [/@better-auth\/expo/],
  "firebase-react-native": [/@react-native-firebase/],
  "auth0-react-native": [/react-native-auth0/],
};

const adapterProjects = (
  existsSync(adapters) ? readdirSync(adapters) : []
).flatMap((name) => {
  if (!existsSync(new URL(`${name}/package.json`, adapters))) {
    return [];
  }

  const adapterProject = project("packages/adapters", name, {
    dedupe: ["react-native", "@react-native-firebase/app"],
  });

  const inline = inlinedDependencies[name];

  if (inline === undefined) {
    return [adapterProject];
  }

  return [
    {
      ...adapterProject,
      test: { ...adapterProject.test, server: { deps: { inline } } },
    },
  ];
});

const bindings: Record<string, TestProjectConfiguration[]> = {
  react: [
    {
      ...project("packages", "react", {
        environment: "jsdom",
        // A binding must render against the same React instance as the renderer under test.
        dedupe: ["react", "react-dom"],
      }),
      test: {
        name: "react",
        environment: "jsdom",
        include: ["packages/react/src/**/*.test.{ts,tsx}"],
        exclude: ["**/*.server.test.{ts,tsx}"],
      },
    },
    {
      ...project("packages", "react", { dedupe: ["react", "react-dom"] }),
      test: {
        name: "react-ssr",
        environment: "node",
        include: ["packages/react/src/**/*.server.test.{ts,tsx}"],
      },
    },
  ],
  vue: [
    {
      ...project("packages", "vue", {
        environment: "jsdom",
        dedupe: ["vue"],
      }),
      test: {
        name: "vue",
        environment: "jsdom",
        include: ["packages/vue/src/**/*.test.ts"],
        exclude: ["**/*.server.test.ts"],
      },
    },
    {
      ...project("packages", "vue", { dedupe: ["vue"] }),
      test: {
        name: "vue-ssr",
        include: ["packages/vue/src/**/*.server.test.ts"],
        environment: "node",
      },
    },
  ],
  solid: [
    {
      ...project("packages", "solid"),
      plugins: [solid()],
      resolve: {
        alias: {
          src: fileURLToPath(new URL("./packages/solid/src", import.meta.url)),
        },
        conditions: ["development", "browser"],
        dedupe: ["solid-js"],
      },
      test: {
        name: "solid",
        environment: "jsdom",
        include: ["packages/solid/src/**/*.test.{ts,tsx}"],
        exclude: ["**/*.server.test.tsx", "**/hydration.test.tsx"],
        server: {
          deps: { inline: [/solid-js/, /@solidjs\/testing-library/] },
        },
      },
    },
    {
      ...project("packages", "solid"),
      plugins: [solid({ ssr: true })],
      test: {
        name: "solid-ssr",
        environment: "node",
        include: ["packages/solid/src/**/*.server.test.tsx"],
      },
    },
    {
      ...project("packages", "solid"),
      // In jsdom this compiles hydratable DOM output, which claims the markup the server test pins.
      plugins: [solid({ ssr: true })],
      resolve: {
        alias: {
          src: fileURLToPath(new URL("./packages/solid/src", import.meta.url)),
        },
        conditions: ["development", "browser"],
        dedupe: ["solid-js"],
      },
      test: {
        name: "solid-hydration",
        environment: "jsdom",
        include: ["packages/solid/src/**/hydration.test.tsx"],
        server: {
          deps: { inline: [/solid-js/, /@solidjs\/testing-library/] },
        },
      },
    },
  ],
  svelte: [
    {
      ...project("packages", "svelte"),
      plugins: [svelte({ configFile: false })],
      resolve: { conditions: ["browser"] },
      test: {
        name: "svelte",
        environment: "jsdom",
        include: ["packages/svelte/src/**/*.test.ts"],
        exclude: ["**/*.server.test.ts"],
      },
    },
    {
      ...project("packages", "svelte"),
      plugins: [svelte({ configFile: false })],
      test: {
        name: "svelte-ssr",
        environment: "node",
        include: ["packages/svelte/src/**/*.server.test.ts"],
      },
    },
  ],
};

const bindingProjects = Object.entries(bindings).flatMap(([name, projects]) => {
  if (!exists(`./packages/${name}/package.json`)) {
    return [];
  }

  return projects;
});

// The packages beside the bindings: the browser hints in jsdom, React Native's hint and the server reads in Node.
const hintProjects: TestProjectConfiguration[] = [
  ...(exists("./packages/browser/package.json")
    ? [project("packages", "browser", { environment: "jsdom" })]
    : []),
  ...(exists("./packages/react-native/package.json")
    ? [project("packages", "react-native")]
    : []),
  ...(exists("./packages/server/package.json")
    ? [project("packages", "server")]
    : []),
];

const devtoolsAlias = {
  src: fileURLToPath(new URL("./packages/devtools/src", import.meta.url)),
  // The wrappers import the inspector by its package name, which resolves to the source here.
  "@priemskiyyy/anchor-devtools": fileURLToPath(
    new URL("./packages/devtools/src/index.ts", import.meta.url),
  ),
};

const devtoolsProjects: TestProjectConfiguration[] = [
  {
    extends: true,
    // The inspector is compiled as its bundle is, and its wrappers are tested through every binding, Svelte's included.
    plugins: [
      solid({ solid: { delegateEvents: false } }),
      svelte({ configFile: false }),
    ],
    resolve: {
      alias: devtoolsAlias,
      conditions: ["development", "browser"],
      dedupe: ["react", "react-dom", "vue"],
    },
    test: {
      name: "devtools",
      include: ["packages/devtools/src/**/*.test.{ts,tsx}"],
      exclude: ["**/*.server.test.{ts,tsx}"],
      environment: "jsdom",
      // The TanStack shell is inlined, or it is loaded as its server build, which mounts nothing.
      server: {
        deps: {
          inline: [
            /solid-js/,
            /@solidjs\/testing-library/,
            /@tanstack\/(?:react-)?devtools/,
          ],
        },
      },
    },
  },
  {
    extends: true,
    // Every wrapper renders on a real server, with no window and each framework's server build.
    plugins: [
      solid({ ssr: true, solid: { delegateEvents: false } }),
      svelte({ configFile: false }),
    ],
    resolve: {
      alias: devtoolsAlias,
      dedupe: ["react", "react-dom", "vue", "solid-js"],
    },
    test: {
      name: "devtools-ssr",
      include: ["packages/devtools/src/**/*.server.test.{ts,tsx}"],
      environment: "node",
    },
  },
];

// Every example gets its project here, added only once its directory exists,
// so a later task that adds one never has to edit this file.
const examples: Record<string, TestProjectConfiguration[]> = {
  shared: [
    {
      extends: true,
      test: {
        name: "example-shared",
        include: ["examples/shared/**/*.test.ts"],
      },
    },
  ],
  react: [
    {
      extends: true,
      resolve: {
        alias: {
          src: fileURLToPath(new URL("./examples/react/src", import.meta.url)),
        },
        dedupe: ["react", "react-dom"],
      },
      test: {
        name: "example-react",
        include: ["examples/react/src/**/*.test.{ts,tsx}"],
        environment: "jsdom",
        server: { deps: { inline: [/@phosphor-icons\/react/] } },
      },
    },
  ],
  vue: [
    {
      extends: true,
      plugins: [vue()],
      resolve: {
        alias: {
          src: fileURLToPath(new URL("./examples/vue/src", import.meta.url)),
        },
        dedupe: ["vue"],
      },
      test: {
        name: "example-vue",
        include: ["examples/vue/src/**/*.test.ts"],
        environment: "jsdom",
      },
    },
  ],
  solid: [
    {
      extends: true,
      plugins: [solid()],
      resolve: {
        alias: {
          src: fileURLToPath(new URL("./examples/solid/src", import.meta.url)),
        },
        conditions: ["development", "browser"],
        dedupe: ["solid-js"],
      },
      test: {
        name: "example-solid",
        include: ["examples/solid/src/**/*.test.{ts,tsx}"],
        environment: "jsdom",
        server: { deps: { inline: [/solid-js/, /@solidjs\/testing-library/] } },
      },
    },
  ],
  svelte: [
    {
      extends: true,
      plugins: [svelte({ configFile: false })],
      resolve: {
        alias: {
          src: fileURLToPath(new URL("./examples/svelte/src", import.meta.url)),
        },
        conditions: ["browser"],
      },
      test: {
        name: "example-svelte",
        include: ["examples/svelte/src/**/*.test.ts"],
        environment: "jsdom",
      },
    },
  ],
  server: [
    {
      extends: true,
      resolve: {
        alias: {
          src: fileURLToPath(new URL("./examples/server/src", import.meta.url)),
        },
      },
      test: {
        name: "example-server",
        include: ["examples/server/src/**/*.test.ts"],
      },
    },
  ],
};

const exampleProjects = Object.entries(examples).flatMap(([name, projects]) => {
  if (!exists(`./examples/${name}/package.json`)) {
    return [];
  }

  return projects;
});

export default defineConfig({
  test: {
    globals: false,
    restoreMocks: true,
    projects: [
      project("packages", "core"),
      ...bindingProjects,
      ...hintProjects,
      ...(exists("./packages/devtools/package.json") ? devtoolsProjects : []),
      ...adapterProjects,
      ...exampleProjects,
    ],
  },
});
