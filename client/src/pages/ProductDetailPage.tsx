import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getProduct } from "../api/products";
import { getImportIssues } from "../api/reports";
import { getTransactions } from "../api/transactions";
import { ErrorNotice, ExpiryBadge, PageHeader, StatCard, SuccessNotice } from "../components/common";
import { AdjustButton, ReceiveButton, SellButton } from "../components/inventory/StockActions";
import { ProductFormDialog } from "../components/ProductFormDialog";
import { TransactionTypeBadge } from "../components/TransactionTypeBadge";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardHeader, CardTitle } from "../components/ui/card";
import { Table, TableMessage, TBody, TD, TH, THead, TR } from "../components/ui/table";
import { MANAGER_ROLES, useCurrentUser } from "../context/CurrentUserContext";
import { useApi } from "../hooks/useApi";
import { daysUntil, formatDate, formatDateTime, formatInt, formatMoney, supplierStatusVariant } from "../lib/format";

export function ProductDetailPage() {
  const id = Number(useParams().id);
  const { hasRole } = useCurrentUser();
  const [showEmpty, setShowEmpty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const product = useApi(() => getProduct(id), [id]);
  const transactions = useApi(() => getTransactions({ productId: id, pageSize: 15 }), [id]);
  // All issues are fetched once (a few hundred rows) and matched to this product's batches.
  const issues = useApi(() => getImportIssues());

  const reload = (msg: string) => {
    setMessage(msg);
    void product.reload();
    void transactions.reload();
  };

  if (product.error) {
    return (
      <div className="space-y-4">
        <Link to="/products" className="text-sm text-muted-foreground hover:text-foreground">
          ← Products
        </Link>
        <ErrorNotice>{product.error}</ErrorNotice>
      </div>
    );
  }
  const p = product.data;
  if (!p) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const supplierName = new Map(p.suppliers.map((s) => [s.supplierId, s.supplierName]));
  const issuesByBatch = new Map<number, string[]>();
  for (const i of issues.data ?? []) {
    if (i.productId === p.productId && i.batchId) {
      issuesByBatch.set(i.batchId, [...(issuesByBatch.get(i.batchId) ?? []), i.issueType]);
    }
  }
  const batches = showEmpty ? p.batches : p.batches.filter((b) => b.quantityOnHand > 0);
  const sellable = p.batches
    .filter((b) => b.quantityOnHand > 0 && daysUntil(b.expirationDate) >= 0)
    .reduce((sum, b) => sum + b.quantityOnHand, 0);
  const ref = { productId: p.productId, productName: p.productName };

  return (
    <div className="space-y-6">
      <Link to="/products" className="text-sm text-muted-foreground hover:text-foreground">
        ← Products
      </Link>
      <PageHeader
        title={p.productName}
        description={`${p.categoryName} · ${formatMoney(p.unitPrice)} per unit`}
        actions={
          <>
            {!p.isActive && <Badge variant="secondary">Inactive</Badge>}
            {p.isActive && <SellButton product={ref} onDone={reload} />}
            {p.isActive && <ReceiveButton product={ref} productSuppliers={p.suppliers} onDone={reload} />}
            {hasRole(...MANAGER_ROLES) && (
              <ProductFormDialog
                product={p}
                trigger={<Button variant="outline">Edit</Button>}
                onSaved={() => reload("Product saved.")}
              />
            )}
          </>
        }
      />

      <SuccessNotice onClose={() => setMessage(null)}>{message}</SuccessNotice>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="On hand (all batches)" value={formatInt(p.totalOnHand)} tone={p.isLowStock ? "warning" : "default"} hint={p.isLowStock ? "At or below minimum" : undefined} />
        <StatCard label="Sellable (not expired)" value={formatInt(sellable)} />
        <StatCard label="Minimum stock level" value={formatInt(p.minStockLevel)} />
        <StatCard
          label="Next expiration"
          value={<span className="text-xl">{formatDate(p.nextExpirationDate)}</span>}
          hint={p.nextExpirationDate ? undefined : "No stock"}
          tone={p.nextExpirationDate && daysUntil(p.nextExpirationDate) < 0 ? "danger" : "default"}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Batches</CardTitle>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} />
            Show empty batches ({p.batches.length - p.batches.filter((b) => b.quantityOnHand > 0).length})
          </label>
        </CardHeader>
        <Table>
          <THead>
            <TR>
              <TH>Lot</TH>
              <TH>Supplier</TH>
              <TH className="text-right">On hand</TH>
              <TH className="text-right">Received qty</TH>
              <TH className="text-right">Unit cost</TH>
              <TH>Received</TH>
              <TH>Expires</TH>
              <TH>Location</TH>
              <TH />
            </TR>
          </THead>
          <TBody>
            {batches.length === 0 && <TableMessage colSpan={9}>No batches with stock.</TableMessage>}
            {batches.map((b) => {
              const days = daysUntil(b.expirationDate);
              return (
                <TR key={b.batchId} className={days < 0 && b.quantityOnHand > 0 ? "bg-red-50/50" : undefined}>
                  <TD className="font-mono text-xs whitespace-nowrap">
                    {b.lotNumber}
                    {issuesByBatch.get(b.batchId)?.map((t) => (
                      <Badge key={t} variant="outline" className="ml-2 border-amber-300 text-amber-800" title="Flagged during CSV import">
                        {t}
                      </Badge>
                    ))}
                  </TD>
                  <TD className="text-muted-foreground">{supplierName.get(b.supplierId) ?? `#${b.supplierId}`}</TD>
                  <TD className="text-right tabular-nums font-medium">{formatInt(b.quantityOnHand)}</TD>
                  <TD className="text-right tabular-nums text-muted-foreground">{formatInt(b.quantityReceived)}</TD>
                  <TD className="text-right tabular-nums">{formatMoney(b.unitCost)}</TD>
                  <TD className="whitespace-nowrap">{formatDate(b.receivedDate)}</TD>
                  <TD className="whitespace-nowrap">
                    {formatDate(b.expirationDate)} {b.quantityOnHand > 0 && <ExpiryBadge days={days} />}
                  </TD>
                  <TD className="text-muted-foreground">{b.warehouseLocation ?? "—"}</TD>
                  <TD className="text-right">
                    <AdjustButton batch={b} onDone={reload} />
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Suppliers</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <TR>
                <TH>Supplier</TH>
                <TH>Status</TH>
                <TH className="text-right">Reorder qty</TH>
              </TR>
            </THead>
            <TBody>
              {p.suppliers.length === 0 && <TableMessage colSpan={3}>No suppliers linked.</TableMessage>}
              {p.suppliers.map((s) => (
                <TR key={s.supplierId}>
                  <TD>
                    <Link to={`/suppliers?selected=${s.supplierId}`} className="hover:underline">
                      {s.supplierName}
                    </Link>
                  </TD>
                  <TD>
                    <Badge variant={supplierStatusVariant(s.status)}>{s.status}</Badge>
                  </TD>
                  <TD className="text-right tabular-nums">{formatInt(s.reorderQuantity)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent transactions</CardTitle>
            <Link to={`/transactions?productId=${p.productId}`} className="text-sm text-muted-foreground hover:text-foreground">
              Full history →
            </Link>
          </CardHeader>
          <Table>
            <THead>
              <TR>
                <TH>When</TH>
                <TH>Type</TH>
                <TH>Lot</TH>
                <TH className="text-right">Change</TH>
                <TH>User</TH>
              </TR>
            </THead>
            <TBody>
              {transactions.error && <TableMessage colSpan={5} error>{transactions.error}</TableMessage>}
              {transactions.data?.items.length === 0 && <TableMessage colSpan={5}>No transactions yet.</TableMessage>}
              {transactions.data?.items.map((t) => (
                <TR key={t.transactionId}>
                  <TD className="whitespace-nowrap text-muted-foreground">{formatDateTime(t.createdAt)}</TD>
                  <TD>
                    <TransactionTypeBadge type={t.type} />
                  </TD>
                  <TD className="font-mono text-xs whitespace-nowrap">{t.lotNumber}</TD>
                  <TD className={`text-right tabular-nums font-medium ${t.quantityChange > 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {t.quantityChange > 0 ? "+" : ""}
                    {formatInt(t.quantityChange)}
                  </TD>
                  <TD className="text-muted-foreground">{t.userFullName}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
