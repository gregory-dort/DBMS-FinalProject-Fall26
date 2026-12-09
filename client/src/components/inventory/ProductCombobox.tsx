/**
 * A searchable product picker: a button that opens a popover with a search box and a
 * keyboard-navigable list (↑/↓ to move, Enter to choose, Esc to close). Each row shows
 * the category, stock on hand and a Low / Out / Inactive badge.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Popover } from "radix-ui";
import { formatInt } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductStock } from "@/types";
import { Badge } from "../ui/badge";

/** Only this many matches are drawn at once; typing narrows the rest. */
const MAX_ROWS = 50;

export function ProductCombobox({
  products,
  value,
  onChange,
  disabledReason = (p) => (p.isActive ? null : "Inactive"),
}: {
  products: ProductStock[] | null;
  value: string;
  onChange: (productId: string) => void;
  /** Return a reason to make a product unselectable, or null to allow it. */
  disabledReason?: (p: ProductStock) => string | null;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = products?.find((p) => String(p.productId) === value) ?? null;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = products ?? [];
    if (!q) return all;
    const hits = all.filter((p) => p.productName.toLowerCase().includes(q) || p.categoryName.toLowerCase().includes(q));
    // Names that start with the query first, then the other matches, each keeping name order.
    const starts = hits.filter((p) => p.productName.toLowerCase().startsWith(q));
    return [...starts, ...hits.filter((p) => !p.productName.toLowerCase().startsWith(q))];
  }, [products, query]);
  const shown = matches.slice(0, MAX_ROWS);

  // Keep the highlighted row on a selectable product and in view.
  useEffect(() => {
    const first = shown.findIndex((p) => !disabledReason(p));
    setActive(first === -1 ? 0 : first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function choose(p: ProductStock) {
    if (disabledReason(p)) return;
    onChange(String(p.productId));
    setOpen(false);
    setQuery("");
  }

  function move(step: 1 | -1) {
    for (let i = 1; i <= shown.length; i++) {
      const next = (active + step * i + shown.length) % shown.length;
      if (!disabledReason(shown[next]!)) return setActive(next);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") (e.preventDefault(), move(1));
    else if (e.key === "ArrowUp") (e.preventDefault(), move(-1));
    else if (e.key === "Enter") {
      e.preventDefault();
      const p = shown[active];
      if (p) choose(p);
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={(o) => (setOpen(o), o || setQuery(""))}>
      <Popover.Trigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          className="flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-white px-3 text-left text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate">{selected.productName}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatInt(selected.totalOnHand)} on hand</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{products ? "Search for a product…" : "Loading products…"}</span>
          )}
          <span aria-hidden className="shrink-0 text-muted-foreground">
            ▾
          </span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-72 overflow-hidden rounded-md border bg-white shadow-lg"
        >
          <div className="border-b p-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Type a product or category…"
              aria-controls="product-combobox-list"
              aria-activedescendant={shown[active] ? `product-option-${shown[active].productId}` : undefined}
              className="h-8 w-full rounded border border-input px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          </div>
          <ul ref={listRef} id="product-combobox-list" role="listbox" className="max-h-72 overflow-y-auto py-1">
            {!products && <li className="px-3 py-2 text-sm text-muted-foreground">Loading…</li>}
            {products && shown.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No products match “{query}”.</li>}
            {shown.map((p, i) => {
              const reason = disabledReason(p);
              const isSelected = String(p.productId) === value;
              return (
                <li
                  key={p.productId}
                  id={`product-option-${p.productId}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={!!reason}
                  onMouseMove={() => !reason && setActive(i)}
                  onClick={() => choose(p)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm",
                    i === active && !reason && "bg-[#ecdcc6]",
                    reason && "cursor-not-allowed opacity-50",
                  )}
                >
                  <span className="min-w-0">
                    <span className={cn("block truncate", isSelected && "font-medium")}>
                      {isSelected && "✓ "}
                      {p.productName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{p.categoryName}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs tabular-nums text-neutral-700">{formatInt(p.totalOnHand)} on hand</span>
                    {!p.isActive ? (
                      <Badge variant="secondary">Inactive</Badge>
                    ) : p.totalOnHand === 0 ? (
                      <Badge variant="danger">Out</Badge>
                    ) : p.isLowStock ? (
                      <Badge variant="warning">Low</Badge>
                    ) : null}
                  </span>
                </li>
              );
            })}
            {matches.length > MAX_ROWS && (
              <li className="px-3 py-2 text-xs text-muted-foreground">
                Showing {MAX_ROWS} of {formatInt(matches.length)}. Keep typing to narrow it down.
              </li>
            )}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
