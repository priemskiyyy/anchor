import type { ObservableValue } from "@priemskiyyy/anchor";
import {
  computed,
  getCurrentScope,
  onMounted,
  onWatcherCleanup,
  shallowRef,
  watch,
} from "vue";
import type { ComputedRef, ShallowRef } from "vue";

export const useObservableValue = <TValue, TSelection>(
  observable: () => ObservableValue<TValue>,
  initial: TValue,
  select: (value: TValue) => TSelection,
): ComputedRef<TSelection> => {
  // Annotated, because `shallowRef` answers a generic with a conditional type that reads as `any`.
  const snapshot: ShallowRef<TValue> = shallowRef(initial);

  const scope = getCurrentScope();

  // Whoever watches the value synchronously may change it, so the subscription comes first.
  const follow = () =>
    watch(
      observable,
      (current) => {
        onWatcherCleanup(
          current.subscribe(() => {
            snapshot.value = current.get();
          }),
        );
        snapshot.value = current.get();
      },
      { immediate: true, flush: "sync" },
    );

  // Subscribed once mounted, so the server and the hydrating client both render `initial`. It lives as long as the scope that called, which a shared composable keeps beyond the component that mounted first.
  onMounted(() => scope?.run(follow));

  return computed(() => select(snapshot.value));
};
