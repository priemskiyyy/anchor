/** What the provider can hold. Everybody whose name begins with ada is one person in one context, except for `org`, which is ada in another organization. Whoever is unreadable has a principal, and the mapper of the application throws for them. */
export type Who =
  | "ada"
  | "ada renamed"
  | "ada blocked"
  | "ada unreadable"
  | "org"
  | "bob"
  | "bob unreadable"
  | "nobody";

export type Step =
  /** The provider says who it holds now. */
  | { op: "push"; who: Who }
  /** The provider holds somebody else and says nothing. */
  | { op: "change"; who: Who }
  | { op: "invalidate" }
  | { op: "sync" }
  /** The running read is answered with who is there `now`, or with who was there when it was asked (`then`). */
  | { op: "read"; how: "now" | "then" | "fails" | "refused" }
  /** Asked of the session of now, or of the first one that anybody had. */
  | { op: "token"; of: "current" | "first" }
  | { op: "minted"; how: "works" | "fails" }
  | { op: "end"; of: "current" | "first" }
  | { op: "ended"; how: "works" | "unknown" | "fails" }
  | { op: "wait"; ms: number }
  | { op: "dispose" };
