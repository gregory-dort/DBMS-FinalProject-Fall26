import type { ReactNode } from "react";

interface AsyncProps<T> {
  /** The object useApi returns (or the same three fields). */
  state: { data: T | null; loading: boolean; error: string | null };
  /** Rendered once data has arrived; `data` is never null here. */
  children: (data: T) => ReactNode;
  /** Optional: when it returns true, show emptyText instead of children. */
  isEmpty?: (data: T) => boolean;
  emptyText?: string;
}

/**
 * Shows "Loading…", the error, or an empty message, so pages only handle the happy path.
 * Checks `data === null` rather than `loading`, so a reload() keeps showing the old data instead of flashing.
 */
export function Async<T>({ state, children, isEmpty, emptyText = "Nothing to show." }: AsyncProps<T>) {
  if (state.error) return <p className="text-sm text-destructive">{state.error}</p>;
  if (state.data === null) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (isEmpty?.(state.data)) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return <>{children(state.data)}</>;
}
