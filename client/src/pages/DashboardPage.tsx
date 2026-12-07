import { Link } from "react-router-dom";
import { getDashboard, getExpiring, getLowStock } from "../api/reports";
import { Async } from "../components/Async";
import { PageHeader } from "../components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApi } from "../hooks/useApi";
import { expiresText, formatCurrency, formatDate, formatNumber } from "../lib/format";
import { cn } from "@/lib/utils";

/** The tables show at most this many rows; the rest are counted underneath. */
const MAX_ROWS = 10;

export function DashboardPage() {
  const summary = useApi(getDashboard);
  // Already-expired batches are counted in the stat card (and handled by "Dispose expired"),
  // so this table only lists batches that haven't expired yet.
  const expiring = useApi(
    () => getExpiring(7).then((rows) => rows.filter((b) => b.daysUntilExpiration >= 0)),
    [],
  );
  const lowStock = useApi(getLowStock);

  // TODO (step 8): "Dispose expired" button (MANAGER/ADMIN) in PageHeader actions → POST /api/inventory/dispose-expired
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Stock levels and expiration dates at a glance." />

      <Async state={summary}>
        {(s) => (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Products" value={formatNumber(s.productCount)} />
            <StatCard label="Low stock" value={formatNumber(s.lowStockCount)} alert={s.lowStockCount > 0} />
            <StatCard
              label="Expiring in 7 days"
              value={formatNumber(s.expiringIn7Days)}
              alert={s.expiringIn7Days > 0}
            />
            <StatCard
              label="Expired, still in stock"
              value={formatNumber(s.expiredWithStock)}
              alert={s.expiredWithStock > 0}
            />
            <StatCard label="Inventory value" value={formatCurrency(s.inventoryValue)} />
          </div>
        )}
      </Async>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Expiring soon</CardTitle>
            <CardDescription>Batches with stock that expire in the next 7 days</CardDescription>
          </CardHeader>
          <CardContent>
            <Async
              state={expiring}
              isEmpty={(rows) => rows.length === 0}
              emptyText="Nothing expires in the next 7 days."
            >
              {(rows) => (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Lot</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead>Expires</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.slice(0, MAX_ROWS).map((b) => (
                        <TableRow key={b.batchId}>
                          <TableCell>
                            <Link to={`/products/${b.productId}`} className="hover:underline">
                              {b.productName}
                            </Link>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{b.lotNumber}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatNumber(b.quantityOnHand)}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {formatDate(b.expirationDate)}
                              <Badge variant={b.daysUntilExpiration <= 2 ? "destructive" : "secondary"}>
                                {expiresText(b.daysUntilExpiration)}
                              </Badge>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <MoreRows total={rows.length} />
                </>
              )}
            </Async>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Low stock</CardTitle>
            <CardDescription>Active products at or below their minimum stock level</CardDescription>
          </CardHeader>
          <CardContent>
            <Async
              state={lowStock}
              isEmpty={(rows) => rows.length === 0}
              emptyText="Every product is above its minimum."
            >
              {(rows) => (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead className="text-right">On hand / Min</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.slice(0, MAX_ROWS).map((p) => (
                        <TableRow key={p.productId}>
                          <TableCell>
                            <Link to={`/products/${p.productId}`} className="hover:underline">
                              {p.productName}
                            </Link>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{p.categoryName}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {p.totalOnHand === 0 ? (
                              <Badge variant="destructive">Out of stock</Badge>
                            ) : (
                              `${formatNumber(p.totalOnHand)} / ${formatNumber(p.minStockLevel)}`
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <MoreRows total={rows.length} />
                </>
              )}
            </Async>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** One number with a label. `alert` turns the number red when it needs attention. */
function StatCard({ label, value, alert = false }: { label: string; value: string; alert?: boolean }) {
  return (
    <Card className="gap-1 py-4">
      <CardHeader className="px-4">
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent className="px-4">
        <p className={cn("text-2xl font-semibold tabular-nums", alert && "text-destructive")}>{value}</p>
      </CardContent>
    </Card>
  );
}

/** "Showing 10 of 37" under a table that was cut off. */
function MoreRows({ total }: { total: number }) {
  if (total <= MAX_ROWS) return null;
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      Showing {MAX_ROWS} of {formatNumber(total)}
    </p>
  );
}
