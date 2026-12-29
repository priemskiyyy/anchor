import { Pulse } from "@priemskiyyy/pulse";
import type { LifecycleState } from "@priemskiyyy/pulse";
import { reactNative } from "@priemskiyyy/pulse/react-native";
import type { AppStateStatus } from "@priemskiyyy/pulse/react-native";
import { createMockAdapter as createMockLifecycle } from "@priemskiyyy/pulse/testing";
import { createMockAdapter } from "src/mock/createMockAdapter";
import { Anchor } from "src/utils/Anchor";
import { signedOut } from "src/utils/answers.fixture";
import type { User } from "src/utils/answers.fixture";
import { expect, onTestFinished, test } from "vitest";

// The hint that the documentation gives for the return to the foreground, over the real Pulse.

const FOREGROUND = {
  phase: "foreground",
  interaction: "available",
} satisfies LifecycleState;

const BACKGROUND = {
  phase: "background",
  interaction: "unavailable",
} satisfies LifecycleState;

// Every read the mock settles has settled once a macrotask runs.
const tick = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const create = (pulse: Pulse) => {
  const mock = createMockAdapter<User>({ answer: signedOut });

  const anchor = new Anchor({
    adapter: mock.adapter,
    hints: [({ sync }) => pulse.on("foreground", () => sync())],
  });

  onTestFinished(() => {
    anchor.dispose();
    pulse.dispose();
  });

  return { mock, anchor };
};

test("a return to the foreground reads the session again, leaving reads nothing, and dispose ends it", async () => {
  const lifecycle = createMockLifecycle({ initial: FOREGROUND });
  const pulse = new Pulse({ adapter: lifecycle.adapter });
  const { mock, anchor } = create(pulse);

  pulse.start();
  await anchor.start();
  lifecycle.emit(BACKGROUND);
  await tick();

  expect(mock.reads).toHaveLength(1);

  lifecycle.emit(FOREGROUND);
  await tick();

  expect(mock.reads).toHaveLength(2);

  anchor.dispose();
  lifecycle.emit(BACKGROUND);
  lifecycle.emit(FOREGROUND);
  await tick();

  expect(mock.reads).toHaveLength(2);
});

test("an application that starts in the background reads again when it first comes to the foreground", async () => {
  const lifecycle = createMockLifecycle({ initial: BACKGROUND });
  const pulse = new Pulse({ adapter: lifecycle.adapter });
  const { mock, anchor } = create(pulse);

  pulse.start();
  await anchor.start();
  lifecycle.emit(FOREGROUND);
  await tick();

  expect(mock.reads).toHaveLength(2);
});

test("over React Native's AppState, a system dialog on iOS reads nothing, and a trip through the background reads once", async () => {
  const listeners = new Set<(status: AppStateStatus) => void>();

  const pulse = new Pulse({
    adapter: reactNative({
      platform: "ios",
      appState: {
        isAvailable: true,
        currentState: "active",
        addEventListener: (_type, listener) => {
          listeners.add(listener);

          return { remove: () => listeners.delete(listener) };
        },
      },
    }),
  });

  const { mock, anchor } = create(pulse);

  const pass = async (statuses: AppStateStatus[]) => {
    for (const status of statuses) {
      for (const listener of listeners) {
        listener(status);
      }

      await tick();
    }
  };

  pulse.start();
  await anchor.start();
  await pass(["inactive", "active"]);

  expect(mock.reads).toHaveLength(1);

  await pass(["inactive", "background", "inactive", "active"]);

  expect(mock.reads).toHaveLength(2);
});
