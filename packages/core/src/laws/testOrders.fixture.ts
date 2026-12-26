import { listOrders } from "src/laws/listOrders.fixture";
import { playStory } from "src/laws/playStory";
import { foldStory } from "src/laws/truth/foldStory";
import type { Step } from "src/laws/types/Step";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const USUAL_DEPTH = 4;

/** How many steps a story has after its beginning. One more takes ten times longer. */
const DEPTH = Number(process.env.ANCHOR_DEPTH ?? USUAL_DEPTH);

/**
 * Every short order of what a provider can say and an application can do,
 * compared with the simple truth after each step. Nothing is left to luck.
 * Each beginning has a file of its own, so they run side by side.
 */
export const testOrders = (
  name: string,
  { beginning, count }: { beginning: Step[]; count: number },
) => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test(`every order holds after: ${name}`, { timeout: 3_000_000 }, async () => {
    let played = 0;

    for (const story of listOrders(beginning, DEPTH)) {
      const seen = await playStory({
        steps: story,
        passTime: (ms) => vi.advanceTimersByTimeAsync(ms),
      });

      const truth = foldStory(story);

      played += 1;

      // The whole comparison is slow, and nearly never needed.
      if (JSON.stringify(seen) === JSON.stringify(truth)) {
        continue;
      }

      expect(seen, JSON.stringify(story)).toEqual(truth);
    }

    // A story that gets lost is lost in silence.
    if (DEPTH !== USUAL_DEPTH) {
      return;
    }

    expect(played).toBe(count);
  });
};
