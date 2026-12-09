import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { createSupplier, getSupplier, getSuppliers, updateSupplier } from "../api/suppliers";
import { ErrorNotice, PageHeader, SuccessNotice } from "../components/common";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardHeader, CardTitle } from "../components/ui/card";
import { Dialog, DialogContent, DialogTrigger } from "../components/ui/dialog";
import { Field, Input } from "../components/ui/input";
import { Table, TableMessage, TBody, TD, TH, THead, TR } from "../components/ui/table";
import { MANAGER_ROLES, useCurrentUser } from "../context/CurrentUserContext";
import { useAction } from "../hooks/useAction";
import { useApi } from "../hooks/useApi";
import { cn } from "../lib/utils";
import { formatInt, supplierStatusVariant } from "../lib/format";
import type { SupplierDetails } from "../types";

/** Add (no supplier) or rename (supplier given). MANAGER/ADMIN only. */
function SupplierFormDialog({
  supplier,
  trigger,
  onSaved,
}: {
  supplier?: { supplierId: number; name: string };
  trigger: ReactNode;
  onSaved: (s: SupplierDetails) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const save = useAction(() =>
    supplier ? updateSupplier(supplier.supplierId, { name: name.trim() }) : createSupplier({ name: name.trim() }),
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const saved = await save.run();
    if (saved) {
      setOpen(false);
      onSaved(saved);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        save.setError(null);
        if (o) setName(supplier?.name ?? "");
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={supplier ? `Rename ${supplier.name}` : "Add supplier"}>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Name">
            <Input required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <ErrorNotice>{save.error}</ErrorNotice>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SuppliersPage() {
  const { hasRole } = useCurrentUser();
  const canEdit = hasRole(...MANAGER_ROLES);
  const [params, setParams] = useSearchParams();
  const selectedId = Number(params.get("selected")) || null;
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const list = useApi(getSuppliers);
  const detail = useApi(() => (selectedId ? getSupplier(selectedId) : Promise.resolve(null)), [selectedId]);

  const select = (id: number) => setParams({ selected: String(id) }, { replace: true });
  const onSaved = (s: SupplierDetails, verb: string) => {
    setMessage(`Supplier "${s.name}" ${verb}.`);
    void list.reload();
    if (s.supplierId === selectedId) void detail.reload();
    else select(s.supplierId);
  };

  const q = search.trim().toLowerCase();
  const suppliers = (list.data ?? []).filter((s) => !q || s.name.toLowerCase().includes(q));

  return (
    <div>
      <PageHeader
        title="Suppliers"
        description={list.data ? `${formatInt(list.data.length)} suppliers. Select one to see the products it supplies.` : undefined}
        actions={canEdit && <SupplierFormDialog trigger={<Button>Add supplier</Button>} onSaved={(s) => onSaved(s, "added")} />}
      />
      <div className="mb-4">
        <SuccessNotice onClose={() => setMessage(null)}>{message}</SuccessNotice>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="flex max-h-[calc(100vh-14rem)] flex-col">
          <div className="border-b p-4">
            <Input placeholder="Search suppliers…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="overflow-y-auto">
            <Table>
              <THead>
                <TR>
                  <TH>Supplier</TH>
                  <TH className="text-right">Products</TH>
                </TR>
              </THead>
              <TBody>
                {list.loading && !list.data && <TableMessage colSpan={2}>Loading…</TableMessage>}
                {list.error && <TableMessage colSpan={2} error>{list.error}</TableMessage>}
                {list.data && suppliers.length === 0 && <TableMessage colSpan={2}>No suppliers match.</TableMessage>}
                {suppliers.map((s) => (
                  <TR
                    key={s.supplierId}
                    onClick={() => select(s.supplierId)}
                    className={cn("cursor-pointer hover:bg-muted/40", s.supplierId === selectedId && "bg-muted")}
                  >
                    <TD className="font-medium">{s.name}</TD>
                    <TD className="text-right tabular-nums">{formatInt(s.productCount)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </Card>

        <Card className="self-start">
          {!selectedId && <p className="p-8 text-center text-sm text-muted-foreground">Select a supplier on the left.</p>}
          {selectedId && detail.error && (
            <div className="p-5">
              <ErrorNotice>{detail.error}</ErrorNotice>
            </div>
          )}
          {selectedId && !detail.data && !detail.error && <p className="p-8 text-center text-sm text-muted-foreground">Loading…</p>}
          {detail.data && (
            <>
              <CardHeader>
                <CardTitle className="text-lg">{detail.data.name}</CardTitle>
                {canEdit && (
                  <SupplierFormDialog
                    supplier={detail.data}
                    trigger={
                      <Button variant="outline" size="sm">
                        Rename
                      </Button>
                    }
                    onSaved={(s) => onSaved(s, "renamed")}
                  />
                )}
              </CardHeader>
              <Table>
                <THead>
                  <TR>
                    <TH>Product</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Reorder qty</TH>
                  </TR>
                </THead>
                <TBody>
                  {detail.data.products.length === 0 && <TableMessage colSpan={3}>This supplier supplies no products yet.</TableMessage>}
                  {detail.data.products.map((p) => (
                    <TR key={p.productId}>
                      <TD>
                        <Link to={`/products/${p.productId}`} className="font-medium hover:underline">
                          {p.productName}
                        </Link>
                      </TD>
                      <TD>
                        <Badge variant={supplierStatusVariant(p.status)}>{p.status}</Badge>
                      </TD>
                      <TD className="text-right tabular-nums">{formatInt(p.reorderQuantity)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
