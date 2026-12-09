import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getBatches } from "../api/inventory";
import { getSuppliers } from "../api/suppliers";
import { ExpiryBadge, PageHeader, Pagination, SuccessNotice } from "../components/common";
import { AdjustButton, DisposeExpiredButton, ReceiveButton, SellButton } from "../components/inventory/StockActions";
import { Card } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Table, TableMessage, TBody, TD, TH, THead, TR } from "../components/ui/table";
import { MANAGER_ROLES, useCurrentUser } from "../context/CurrentUserContext";
import { useApi } from "../hooks/useApi";
import { cn } from "../lib/utils";
import { formatDate, formatInt, formatMoney } from "../lib/format";
import type { BatchStatus } from "../types";

const PAGE_SIZE = 50;
const STATUS_TABS: { value: BatchStatus; label: string }[] = [
  { value: "in-stock", label: "In stock" },
  { value: "expiring", label: "Expiring soon" },
  { value: "expired", label: "Expired" },
  { value: "all", label: "All batches" },
];

export function InventoryPage() {
  const { hasRole } = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") ?? "in-stock") as BatchStatus;
  const days = Number(params.get("days") ?? 7);
  const supplierId = params.get("supplierId") ?? "";
  const search = params.get("search") ?? "";
  const page = Number(params.get("page") ?? 1);
  const [searchInput, setSearchInput] = useState(search);
  const [message, setMessage] = useState<string | null>(null);

  const { data: suppliers } = useApi(getSuppliers);
  const batches = useApi(
    () =>
      getBatches({
        status,
        days: status === "expiring" ? days : undefined,
        supplierId: supplierId ? Number(supplierId) : undefined,
        search: search || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
    [status, days, supplierId, search, page],
  );
  // Count of expired batches with stock, for the Dispose button.
  const expired = useApi(() => getBatches({ status: "expired", pageSize: 1 }));

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in changes)) next.delete("page");
    setParams(next, { replace: true });
  }

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== search) update({ search: searchInput.trim() || null });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const reload = (msg: string) => {
    setMessage(msg);
    void batches.reload();
    void expired.reload();
  };

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Every batch (delivery) in the warehouse, soonest expiration first."
        actions={
          <>
            <SellButton onDone={reload} />
            <ReceiveButton onDone={reload} variant="default" />
            <DisposeExpiredButton expiredCount={expired.data?.total} onDone={reload} />
          </>
        }
      />
      <div className="mb-4">
        <SuccessNotice onClose={() => setMessage(null)}>{message}</SuccessNotice>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <div className="flex rounded-lg border bg-muted p-0.5">
            {STATUS_TABS.map((t) => (
              <button
                key={t.value}
                onClick={() => update({ status: t.value === "in-stock" ? null : t.value })}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm text-muted-foreground transition",
                  status === t.value && "bg-white font-medium text-foreground shadow-xs",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          {status === "expiring" && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              within
              <Select className="w-28" value={String(days)} onChange={(e) => update({ days: e.target.value === "7" ? null : e.target.value })}>
                {[3, 7, 14, 30, 60].map((d) => (
                  <option key={d} value={d}>
                    {d} days
                  </option>
                ))}
              </Select>
            </label>
          )}
          <Input className="max-w-xs" placeholder="Search product or lot…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          <Select className="max-w-[220px]" value={supplierId} onChange={(e) => update({ supplierId: e.target.value || null })}>
            <option value="">All suppliers</option>
            {suppliers?.map((s) => (
              <option key={s.supplierId} value={s.supplierId}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>

        <Table>
          <THead>
            <TR>
              <TH>Product</TH>
              <TH>Lot</TH>
              <TH>Supplier</TH>
              <TH className="text-right">On hand</TH>
              <TH className="text-right">Unit cost</TH>
              <TH>Received</TH>
              <TH>Expires</TH>
              <TH>Location</TH>
              {hasRole(...MANAGER_ROLES) && <TH />}
            </TR>
          </THead>
          <TBody>
            {batches.loading && !batches.data && <TableMessage colSpan={9}>Loading…</TableMessage>}
            {batches.error && <TableMessage colSpan={9} error>{batches.error}</TableMessage>}
            {batches.data?.items.length === 0 && <TableMessage colSpan={9}>No batches match these filters.</TableMessage>}
            {batches.data?.items.map((b) => (
              <TR key={b.batchId} className={cn("hover:bg-muted/40", b.daysUntilExpiration < 0 && b.quantityOnHand > 0 && "bg-red-50/50")}>
                <TD>
                  <Link to={`/products/${b.productId}`} className="font-medium hover:underline">
                    {b.productName}
                  </Link>
                </TD>
                <TD className="font-mono text-xs whitespace-nowrap">{b.lotNumber}</TD>
                <TD className="text-muted-foreground">{b.supplierName}</TD>
                <TD className="text-right font-medium tabular-nums">
                  {formatInt(b.quantityOnHand)}
                  <span className="font-normal text-muted-foreground"> / {formatInt(b.quantityReceived)}</span>
                </TD>
                <TD className="text-right tabular-nums">{formatMoney(b.unitCost)}</TD>
                <TD className="whitespace-nowrap">{formatDate(b.receivedDate)}</TD>
                <TD className="whitespace-nowrap">
                  {formatDate(b.expirationDate)} {b.quantityOnHand > 0 && <ExpiryBadge days={b.daysUntilExpiration} />}
                </TD>
                <TD className="text-muted-foreground">{b.warehouseLocation ?? "—"}</TD>
                {hasRole(...MANAGER_ROLES) && (
                  <TD className="text-right">
                    <AdjustButton batch={b} onDone={reload} />
                  </TD>
                )}
              </TR>
            ))}
          </TBody>
        </Table>
        {batches.data && (
          <Pagination page={page} pageSize={PAGE_SIZE} total={batches.data.total} onPage={(n) => update({ page: String(n) })} />
        )}
      </Card>
    </div>
  );
}
