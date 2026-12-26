import { cleanup, render } from "@solidjs/testing-library";
import { onMount } from "solid-js";
import { AnchorProvider } from "src/context/AnchorProvider";
import { createAnchor, signedIn } from "src/primitives/anchor.fixture";
import { useSession } from "src/primitives/useSession";
import { afterEach, expect, test } from "vitest";

afterEach(cleanup);

test("a component reads the real state in its own onMount, because it is mounted by then", async () => {
  const { anchor } = createAnchor({ answer: signedIn("ada") });
  const read: string[] = [];

  await anchor.start();

  const Probe = () => {
    const status = useSession((state) => state.status);

    onMount(() => {
      read.push(status());
    });

    return <p>{status()}</p>;
  };

  render(() => (
    <AnchorProvider anchor={anchor}>
      <Probe />
    </AnchorProvider>
  ));

  expect(
    read,
    "onMount runs once, so what it read is all it will ever know: the Anchor was signed in long before",
  ).toEqual(["signed-in"]);
});
