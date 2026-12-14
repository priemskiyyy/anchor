# Server rendering and hydration

Read this when React components render on the server or hydrate on the client.

- On the server and until the client has hydrated, every hook reads `initializing`. So the server markup and the first client render agree, and the client then renders the real state.
- The bundle starts with `"use client"`, so the provider and the hooks import from a React Server Components tree.
- Request-scoped state on the server comes from `@priemskiyyy/anchor-server` (server-sessions skill), never from a client Anchor.
