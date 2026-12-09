import { Link, useSearchParams } from "react-router-dom";
import { getAllProducts } from "../api/products";
import { getTransactions } from "../api/transactions";
import { PageHeader, Pagination } from "../components/common";
import { TransactionTypeBadge } from "../components/TransactionTypeBadge";
import { Card } from "../components/ui/card";
import { Select } from "../components/ui/input";
import { Table, TableMessage, TBody, TD, TH, THead, TR } from "../components/ui/table";
import { useApi } from "../hooks/useApi";
import { formatDateTime, formatInt } from "../lib/format";
import type { TransactionType } from "../types";

const PAGE_SIZE = 50;
const TYPES: TransactionType[] = ["RECEIVE", "SALE", "ADJUSTMENT", "DISPOSAL"];

export function TransactionsPage() {
  const [params, setParams] = useSearchParams();
  const productId = params.get("productId") ?? "";
  const type = (params.get("type") ?? "") as TransactionType | "";
  const page = Number(params.get("page") ?? 1);

  const { data: products } = useApi(getAllProducts);
  const { data, loading, error } = useApi(
    () =>
      getTransactions({
        productId: productId ? Number(productId) : undefined,
        type: type || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
    [productId, type, page],
  );

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in changes)) next.delete("page");
    setParams(next, { replace: true });
  }

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="The audit log: every stock change, written by the stored procedures (and the CSV import). Newest first."
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <Select className="max-w-[200px]" value={type} onChange={(e) => update({ type: e.target.value || null })}>
            <option value="">All types</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <Select className="max-w-xs" value={productId} onChange={(e) => update({ productId: e.target.value || null })}>
            <option value="">All products</option>
            {products?.map((p) => (
              <option key={p.productId} value={p.productId}>
                {p.productName}
              </option>
            ))}
          </Select>
        </div>
        <Table>
          <THead>
            <TR>
              <TH>#</TH>
              <TH>When</TH>
              <TH>Type</TH>
              <TH>Product</TH>
              <TH>Lot</TH>
              <TH className="text-right">Change</TH>
              <TH>User</TH>
              <TH>Note</TH>
            </TR>
          </THead>
          <TBody>
            {loading && !data && <TableMessage colSpan={8}>Loading…</TableMessage>}
            {error && <TableMessage colSpan={8} error>{error}</TableMessage>}
            {data?.items.length === 0 && <TableMessage colSpan={8}>No transactions match these filters.</TableMessage>}
            {data?.items.map((t) => (
              <TR key={t.transactionId} className="hover:bg-muted/40">
                <TD className="tabular-nums text-muted-foreground">{t.transactionId}</TD>
                <TD className="whitespace-nowrap">{formatDateTime(t.createdAt)}</TD>
                <TD>
                  <TransactionTypeBadge type={t.type} />
                </TD>
                <TD>
                  <Link to={`/products/${t.productId}`} className="font-medium hover:underline">
                    {t.productName}
                  </Link>
                </TD>
                <TD className="font-mono text-xs whitespace-nowrap">{t.lotNumber}</TD>
                <TD className={`text-right font-medium tabular-nums ${t.quantityChange > 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {t.quantityChange > 0 ? "+" : ""}
                  {formatInt(t.quantityChange)}
                </TD>
                <TD className="whitespace-nowrap">{t.userFullName}</TD>
                <TD className="max-w-xs truncate text-muted-foreground" title={t.note ?? undefined}>
                  {t.note ?? "—"}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
        {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(n) => update({ page: String(n) })} />}
      </Card>
    </div>
  );
}
