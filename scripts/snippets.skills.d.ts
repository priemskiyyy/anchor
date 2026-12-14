// The components a skill's TypeScript imports from its own Vue and Svelte
// files, which only their compilers read.
declare module "*/Account.vue" {
  import type { Component } from "vue";

  const Account: Component;
  export default Account;
}

declare module "*/GreetingRoot.svelte" {
  import type { RegisteredAnchor } from "@priemskiyyy/anchor-svelte";
  import type { Component } from "svelte";

  const GreetingRoot: Component<{ anchor: RegisteredAnchor }>;
  export default GreetingRoot;
}
