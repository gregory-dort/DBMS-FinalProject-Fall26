import { useState } from "react";
import { Link } from "react-router-dom";
import { getDashboard, getExpiring, getLowStock } from "../api/reports";
import { ErrorNotice, ExpiryBadge, PageHeader, StatCard, SuccessNotice } from "../components/common";
import { DisposeExpiredButton, ReceiveButton, SellButton } from "../components/inventory/StockActions";
import { Badge } from "../components/ui/badge";
import { Card, CardHeader, CardTitle } from "../components/ui/card";
import { Table, TableMessage, TBody, TD, TH, THead, TR } from "../components/ui/table";
import { useCurrentUser } from "../context/CurrentUserContext";
import { useApi } from "../hooks/useApi";
import { formatDate, formatInt, formatWholeMoney } from "../lib/format";

export function DashboardPage() {
  const { user } = useCurrentUser();
  const summary = useApi(getDashboard);
  const expiring = useApi(() => getExpiring(7));
  const lowStock = useApi(getLowStock);
  const [message, setMessage] = useState<string | null>(null);

  const reloadAll = (msg: string) => {
    setMessage(msg);
    void summary.reload();
    void expiring.reload();
    void lowStock.reload();
  };

  const s = summary.data;
  // The endpoint returns everything expiring within 7 days, including already-expired batches;
  // expired stock has its own card and the Dispose button, so this table shows only upcoming ones.
  const upcoming = (expiring.data ?? []).filter((b) => b.daysUntilExpiration >= 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={user ? `Signed in as ${user.fullName}.` : "Pick a user (top right) to record sales or receive stock."}
        actions={
          <>
            <SellButton onDone={reloadAll} />
            <ReceiveButton onDone={reloadAll} />
            <DisposeExpiredButton expiredCount={s?.expiredWithStock} onDone={reloadAll} />
          </>
        }
      />

      <SuccessNotice onClose={() => setMessage(null)}>{message}</SuccessNotice>
      <ErrorNotice>{summary.error}</ErrorNotice>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Products" value={s ? formatInt(s.productCount) : "…"} hint="In the catalog" />
        <StatCard
          label="Low stock"
          value={s ? formatInt(s.lowStockCount) : "…"}
          hint="At or below minimum level"
          tone={s && s.lowStockCount > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Expiring in 7 days"
          value={s ? formatInt(s.expiringIn7Days) : "…"}
          hint="Batches with stock"
          tone={s && s.expiringIn7Days > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Expired with stock"
          value={s ? formatInt(s.expiredWithStock) : "…"}
          hint="Batches to dispose"
          tone={s && s.expiredWithStock > 0 ? "danger" : "default"}
        />
        <StatCard label="Inventory value" value={s ? formatWholeMoney(s.inventoryValue) : "…"} hint="On hand × unit cost" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="rounded-t-xl border-[#d9c4a5] bg-[#ecdcc6]">
            <CardTitle>Expiring in the next 7 days</CardTitle>
            <Link to="/inventory?status=expiring" className="text-sm text-neutral-700 hover:text-neutral-950">
              View all →
            </Link>
          </CardHeader>
          <div className="max-h-[420px] overflow-y-auto">
            <Table>
              <THead>
                <TR>
                  <TH>Product</TH>
                  <TH>Lot</TH>
                  <TH className="text-right">On hand</TH>
                  <TH>Expires</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {expiring.loading && !expiring.data && <TableMessage colSpan={5}>Loading…</TableMessage>}
                {expiring.error && <TableMessage colSpan={5} error>{expiring.error}</TableMessage>}
                {expiring.data && upcoming.length === 0 && <TableMessage colSpan={5}>Nothing expires in the next 7 days.</TableMessage>}
                {upcoming.map((b) => (
                  <TR key={b.batchId} className="hover:bg-muted/40">
                    <TD>
                      <Link to={`/products/${b.productId}`} className="font-medium hover:underline">
                        {b.productName}
                      </Link>
                    </TD>
                    <TD className="font-mono text-xs text-muted-foreground">{b.lotNumber}</TD>
                    <TD className="text-right tabular-nums">{formatInt(b.quantityOnHand)}</TD>
                    <TD className="whitespace-nowrap">{formatDate(b.expirationDate)}</TD>
                    <TD>
                      <ExpiryBadge days={b.daysUntilExpiration} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </Card>

        <Card>
          <CardHeader className="rounded-t-xl border-[#d9c4a5] bg-[#ecdcc6]">
            <CardTitle>Low stock</CardTitle>
            <Link to="/products?lowStock=true" className="text-sm text-neutral-700 hover:text-neutral-950">
              View all →
            </Link>
          </CardHeader>
          <div className="max-h-[420px] overflow-y-auto">
            <Table>
              <THead>
                <TR>
                  <TH>Product</TH>
                  <TH>Category</TH>
                  <TH className="text-right">On hand</TH>
                  <TH className="text-right">Minimum</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {lowStock.loading && !lowStock.data && <TableMessage colSpan={5}>Loading…</TableMessage>}
                {lowStock.error && <TableMessage colSpan={5} error>{lowStock.error}</TableMessage>}
                {lowStock.data?.length === 0 && <TableMessage colSpan={5}>No product is below its minimum stock level.</TableMessage>}
                {lowStock.data?.map((p) => (
                  <TR key={p.productId} className="hover:bg-muted/40">
                    <TD>
                      <Link to={`/products/${p.productId}`} className="font-medium hover:underline">
                        {p.productName}
                      </Link>
                    </TD>
                    <TD className="text-muted-foreground">{p.categoryName}</TD>
                    <TD className="text-right tabular-nums">{formatInt(p.totalOnHand)}</TD>
                    <TD className="text-right tabular-nums text-muted-foreground">{formatInt(p.minStockLevel)}</TD>
                    <TD>
                      <Badge variant={p.totalOnHand === 0 ? "danger" : "warning"}>{p.totalOnHand === 0 ? "Out of stock" : "Low"}</Badge>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </Card>
      </div>
    </div>
  );
}
