# Testing components over the mock adapter

Read this with the react-session skill: the test renders `Account` and imports `auth` from its Setup.

## Test a component over the mock adapter

Use this when a component test needs session states without the provider SDK.

```tsx
// src/Account.test.tsx
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { AnchorProvider } from "@priemskiyyy/anchor-react";
import type {
  RegisteredTokenProfile,
  RegisteredUser,
} from "@priemskiyyy/anchor-react";
import { act, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Account } from "src/Account";
import { auth } from "src/anchor";

test("a signed-out provider renders the signed-out screen", async () => {
  const mock = createMockAdapter<RegisteredUser, RegisteredTokenProfile>({
    tokens: { api: {} },
  });
  const anchor = new Anchor({ adapter: { ...mock.adapter, native: auth } });

  render(
    <AnchorProvider anchor={anchor}>
      <Account />
    </AnchorProvider>,
  );

  expect(screen.getByRole("paragraph").textContent).toBe(
    "Restoring your session",
  );

  await act(() => anchor.start());

  expect(screen.getByRole("paragraph").textContent).toBe("Signed out");

  anchor.dispose();
});
```

- The provider takes the registered Anchor type, and the mock adapter's own `native` is `{ name }`. So the test gives the mock adapter the application's SDK object as `native`.
- Everything else is the mock's: the test-sessions skill covers `push`, `change` and held calls.
