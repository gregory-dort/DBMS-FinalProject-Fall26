import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getCategories } from "../api/categories";
import { getProducts } from "../api/products";
import { ExpiryBadge, PageHeader, Pagination } from "../components/common";
import { ProductFormDialog } from "../components/ProductFormDialog";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Table, TableMessage, TBody, TD, TH, THead, TR } from "../components/ui/table";
import { MANAGER_ROLES, useCurrentUser } from "../context/CurrentUserContext";
import { useApi } from "../hooks/useApi";
import { daysUntil, formatDate, formatInt, formatMoney } from "../lib/format";

const PAGE_SIZE = 25;

export function ProductsPage() {
  const navigate = useNavigate();
  const { hasRole } = useCurrentUser();
  // Filters live in the URL, so links like /products?lowStock=true work and Back keeps them.
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const categoryId = params.get("categoryId") ?? "";
  const lowStock = params.get("lowStock") === "true";
  const page = Number(params.get("page") ?? 1);

  const [searchInput, setSearchInput] = useState(search);
  const { data: categories } = useApi(getCategories);
  const { data, loading, error } = useApi(
    () =>
      getProducts({
        search: search || undefined,
        categoryId: categoryId ? Number(categoryId) : undefined,
        lowStock: lowStock || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
    [search, categoryId, lowStock, page],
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

  // Search as you type, 300 ms after the last keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== search) update({ search: searchInput.trim() || null });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  return (
    <div>
      <PageHeader
        title="Products"
        description="Stock on hand is the sum of every batch, from the v_product_stock view."
        actions={
          hasRole(...MANAGER_ROLES) && (
            <ProductFormDialog trigger={<Button>Add product</Button>} onSaved={(p) => navigate(`/products/${p.productId}`)} />
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <Input className="max-w-xs" placeholder="Search products…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          <Select className="max-w-[220px]" value={categoryId} onChange={(e) => update({ categoryId: e.target.value || null })}>
            <option value="">All categories</option>
            {categories?.map((c) => (
              <option key={c.categoryId} value={c.categoryId}>
                {c.name}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={lowStock} onChange={(e) => update({ lowStock: e.target.checked ? "true" : null })} />
            Low stock only
          </label>
        </div>

        <Table>
          <THead>
            <TR>
              <TH>Product</TH>
              <TH>Category</TH>
              <TH className="text-right">Price</TH>
              <TH className="text-right">On hand</TH>
              <TH className="text-right">Minimum</TH>
              <TH>Next expiration</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            {loading && !data && <TableMessage colSpan={7}>Loading…</TableMessage>}
            {error && <TableMessage colSpan={7} error>{error}</TableMessage>}
            {data?.items.length === 0 && <TableMessage colSpan={7}>No products match these filters.</TableMessage>}
            {data?.items.map((p) => (
              <TR key={p.productId} className="cursor-pointer hover:bg-muted/40" onClick={() => navigate(`/products/${p.productId}`)}>
                <TD className="font-medium">{p.productName}</TD>
                <TD className="text-muted-foreground">{p.categoryName}</TD>
                <TD className="text-right tabular-nums">{formatMoney(p.unitPrice)}</TD>
                <TD className="text-right tabular-nums">{formatInt(p.totalOnHand)}</TD>
                <TD className="text-right tabular-nums text-muted-foreground">{formatInt(p.minStockLevel)}</TD>
                <TD className="whitespace-nowrap">
                  {p.nextExpirationDate ? (
                    <span className="flex items-center gap-2">
                      {formatDate(p.nextExpirationDate)} <ExpiryBadge days={daysUntil(p.nextExpirationDate)} />
                    </span>
                  ) : (
                    "—"
                  )}
                </TD>
                <TD className="space-x-1">
                  {!p.isActive && <Badge variant="secondary">Inactive</Badge>}
                  {p.isLowStock && <Badge variant={p.totalOnHand === 0 ? "danger" : "warning"}>{p.totalOnHand === 0 ? "Out of stock" : "Low stock"}</Badge>}
                  {p.isActive && !p.isLowStock && <Badge variant="success">OK</Badge>}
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
