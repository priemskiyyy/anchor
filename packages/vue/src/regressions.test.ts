import { mount } from "@vue/test-utils";
import { createAnchor, signedIn } from "src/composables/anchor.fixture";
import { useSession } from "src/composables/useSession";
import { AnchorProvider } from "src/context/AnchorProvider";
import type { RegisteredSessionState } from "src/types/Register";
import { afterEach, expect, test } from "vitest";
import type { ComputedRef, EffectScope } from "vue";
import {
  defineComponent,
  effectScope,
  h,
  nextTick,
  onScopeDispose,
  shallowRef,
  watch,
} from "vue";

const views = new Set<{ unmount: () => void }>();

afterEach(() => {
  for (const view of views) {
    view.unmount();
  }

  views.clear();
});

const selectSubject = (state: RegisteredSessionState) =>
  state.status === "signed-in" ? state.session.principal.subject : state.status;

test("a change made by a synchronous watcher of the first value reaches the component", async () => {
  const { mock, anchor } = createAnchor({ answer: signedIn("ada") });

  await anchor.start();

  const Subject = defineComponent(() => {
    const subject = useSession(selectSubject);

    watch(
      subject,
      (current) => {
        if (current !== "ada") {
          return;
        }

        mock.push(signedIn("grace"));
      },
      { flush: "sync" },
    );

    return () => h("p", subject.value);
  });

  const view = mount(
    defineComponent(
      () => () => h(AnchorProvider, { anchor }, () => h(Subject)),
    ),
  );

  views.add(view);
  await nextTick();

  expect(selectSubject(anchor.session.get())).toBe("grace");
  expect(
    view.text(),
    "the session changed after the binding read it and before it subscribed, so the previous person stays on screen",
  ).toBe("grace");
});

// The shared composable of Vue's effectScope RFC, which VueUse ships as createSharedComposable.
const createSharedSubject = () => {
  let subscribers = 0;
  let scope: EffectScope | null = null;
  let shared: ComputedRef<string> | null = null;

  return (): ComputedRef<string> => {
    subscribers += 1;
    scope = scope ?? effectScope(true);

    const subject =
      shared ?? scope.run(() => useSession(selectSubject)) ?? null;

    if (subject === null) {
      throw new Error("Expected the scope to run");
    }

    shared = subject;
    onScopeDispose(() => {
      subscribers -= 1;

      if (subscribers > 0) {
        return;
      }

      scope?.stop();
      scope = null;
      shared = null;
    });

    return subject;
  };
};

test("a session shared through a detached effect scope follows the Anchor until that scope stops, whoever called first", async () => {
  const { mock, anchor, live } = createAnchor({ answer: signedIn("ada") });
  const useSharedSubject = createSharedSubject();
  const isFirstShown = shallowRef(true);

  await anchor.start();

  const Subject = defineComponent(() => {
    const subject = useSharedSubject();

    return () => h("p", subject.value);
  });

  const view = mount(
    defineComponent(
      () => () =>
        h(AnchorProvider, { anchor }, () => [
          isFirstShown.value ? h(Subject, { key: "first" }) : null,
          h(Subject, { key: "second" }),
        ]),
    ),
  );

  views.add(view);
  await nextTick();
  expect(view.text()).toBe("adaada");

  isFirstShown.value = false;
  await nextTick();
  mock.push(signedIn("grace"));
  await nextTick();

  expect(
    view.text(),
    "the component still mounted shows the previous person, because the subscription went with the component that called first",
  ).toBe("grace");

  view.unmount();
  views.clear();
  expect(live.subscriptions).toBe(0);
});
