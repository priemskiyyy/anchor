import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { PAGE, SUPABASE_AUTH } from "anchor-integration/shared/endpoints";

const getPath = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const PAGES = [
  "keycloak",
  "oidc",
  "oidc/silent",
  "oidc/popup",
  "supabase",
  "firebase",
];

export default defineConfig({
  root: getPath("./page"),
  build: {
    outDir: getPath("./dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: PAGES.map((page) => getPath(`./page/${page}/index.html`)),
    },
  },
  preview: {
    host: new URL(PAGE).hostname,
    port: Number(new URL(PAGE).port),
    strictPort: true,
    proxy: {
      "/auth/v1": {
        target: SUPABASE_AUTH,
        rewrite: (path) => path.replace("/auth/v1", ""),
      },
    },
  },
});
