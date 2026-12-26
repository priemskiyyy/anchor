/** What can be seen from outside after a step. */
export type Moment = {
  /** `ada#1` is ada under the first key. */
  state: string;
  /** Every state that a listener heard, in its order. */
  heard: string[];
  /** Each call of the application and how it ended. */
  calls: string[];
  /** What the provider was asked for, and what Anchor gave up while it was still open. */
  asked: string[];
};
