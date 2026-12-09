/**
 * The four stock-changing actions, as buttons that open a dialog. Each one calls an
 * /api/inventory endpoint, which calls a stored procedure. Used on the Dashboard,
 * Product detail and Inventory pages. onDone(message) runs after a success, so the
 * page can reload() its data and show the message.
 */
import { useState, type FormEvent } from "react";
import { adjustStock, disposeExpired, receiveStock, sellProduct } from "@/api/inventory";
import { getAllProducts, getProduct } from "@/api/products";
import { getSuppliers } from "@/api/suppliers";
import { ANY_ROLE, MANAGER_ROLES, useCurrentUser } from "@/context/CurrentUserContext";
import { useAction } from "@/hooks/useAction";
import { useApi } from "@/hooks/useApi";
import { daysUntil, formatInt, todayIso } from "@/lib/format";
import type { Batch, ProductStock, ProductSupplier } from "@/types";
import { ErrorNotice } from "../common";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogTrigger } from "../ui/dialog";
import { Field, Input, Label, Select } from "../ui/input";
import { QuantityStepper } from "../ui/quantity-stepper";
import { ProductCombobox } from "./ProductCombobox";

type Size = "default" | "sm";
interface ProductRef {
  productId: number;
  productName: string;
}

/** A searchable product picker that loads every product; hidden when the product is fixed. */
function ProductPicker({
  value,
  onChange,
  disabledReason,
}: {
  value: string;
  onChange: (v: string) => void;
  disabledReason?: (p: ProductStock) => string | null;
}) {
  const { data: products, error } = useApi(getAllProducts);
  if (error) return <ErrorNotice>{error}</ErrorNotice>;
  return (
    <Field label="Product">
      <ProductCombobox products={products} value={value} onChange={onChange} disabledReason={disabledReason} />
    </Field>
  );
}

function FormButtons({
  pending,
  label,
  onCancel,
  disabled,
}: {
  pending: boolean;
  label: string;
  onCancel: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" disabled={pending || disabled}>
        {pending ? "Saving…" : label}
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sell (FEFO)
// ---------------------------------------------------------------------------

/** Units that can be sold today: stock in batches that have not expired. */
function sellableUnits(batches: Batch[]) {
  return batches.filter((b) => b.quantityOnHand > 0 && daysUntil(b.expirationDate) >= 0).reduce((sum, b) => sum + b.quantityOnHand, 0);
}

const notSellable = (p: ProductStock) => (!p.isActive ? "Inactive" : p.totalOnHand === 0 ? "Out of stock" : null);

/** Mounted only while the dialog is open, so it loads fresh stock each time. */
function SellForm({ product, onCancel, onSold }: { product?: ProductRef; onCancel: () => void; onSold: (message: string) => void }) {
  const [productId, setProductId] = useState(product ? String(product.productId) : "");
  const [quantity, setQuantity] = useState("1");
  const sell = useAction(sellProduct);

  const id = Number(productId) || 0;
  const details = useApi(() => (id ? getProduct(id) : Promise.resolve(null)), [id]);
  const current = details.data?.productId === id ? details.data : null;
  const sellable = current ? sellableUnits(current.batches) : null;
  const qty = Number(quantity);
  const qtyOk = Number.isInteger(qty) && qty >= 1 && (sellable === null || qty <= sellable);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!id || !qtyOk) return;
    const result = await sell.run({ productId: id, quantity: qty });
    if (result) {
      onSold(
        `Sold ${formatInt(result.quantitySold)} unit(s)${current ? ` of ${current.productName}` : ""} from ${result.batchesUsed} batch(es), soonest-expiring first.`,
      );
    }
  }

  let hint: { text: string; error?: boolean } | null = null;
  if (id && sellable === null && !details.error) hint = { text: "Checking stock…" };
  else if (sellable === 0) hint = { text: "Nothing to sell: every batch is empty or expired.", error: true };
  else if (sellable !== null && qty > sellable) hint = { text: `Only ${formatInt(sellable)} sellable.`, error: true };
  else if (sellable !== null && qtyOk) hint = { text: `${formatInt(sellable)} sellable · ${formatInt(sellable - qty)} left after this sale` };

  return (
    <form onSubmit={submit} className="grid gap-4">
      {!product && (
        <ProductPicker value={productId} onChange={(v) => (setProductId(v), setQuantity("1"))} disabledReason={notSellable} />
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="sell-quantity">Quantity</Label>
        <QuantityStepper
          id="sell-quantity"
          value={quantity}
          onChange={setQuantity}
          max={sellable ?? undefined}
          disabled={!id || sellable === 0}
          invalid={hint?.error}
        />
        {hint && <p className={hint.error ? "text-xs text-red-600" : "text-xs text-muted-foreground"}>{hint.text}</p>}
      </div>
      <ErrorNotice>{details.error}</ErrorNotice>
      <ErrorNotice>{sell.error}</ErrorNotice>
      <FormButtons pending={sell.pending} label="Sell" onCancel={onCancel} disabled={!id || !qtyOk} />
    </form>
  );
}

export function SellButton({
  product,
  onDone,
  size = "default",
}: {
  product?: ProductRef;
  onDone: (message: string) => void;
  size?: Size;
}) {
  const { hasRole } = useCurrentUser();
  const [open, setOpen] = useState(false);

  if (!hasRole(...ANY_ROLE)) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size={size}>Record sale</Button>
      </DialogTrigger>
      <DialogContent
        title={product ? `Sell ${product.productName}` : "Record a sale"}
        description="Stock is taken first-expired-first-out. Expired batches are never sold."
      >
        <SellForm product={product} onCancel={() => setOpen(false)} onSold={(message) => (setOpen(false), onDone(message))} />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Receive
// ---------------------------------------------------------------------------
function newLotNumber() {
  return `LOT-${todayIso().replaceAll("-", "")}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function ReceiveButton({
  product,
  productSuppliers,
  onDone,
  size = "default",
  variant = "outline",
}: {
  product?: ProductRef;
  productSuppliers?: ProductSupplier[];
  onDone: (message: string) => void;
  size?: Size;
  variant?: "default" | "outline";
}) {
  const { hasRole } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const blank = () => ({
    productId: "",
    supplierId: productSuppliers?.find((s) => s.status === "Active")?.supplierId.toString() ?? "",
    lotNumber: newLotNumber(),
    quantity: "",
    unitCost: "",
    expirationDate: todayIso(14),
    warehouseLocation: "",
  });
  const [form, setForm] = useState(blank);
  const set = (field: keyof ReturnType<typeof blank>) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));
  const { data: suppliers } = useApi(getSuppliers);
  const receive = useAction(receiveStock);

  if (!hasRole(...ANY_ROLE)) return null;

  const preferred = new Set(productSuppliers?.map((s) => s.supplierId));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const result = await receive.run({
      productId: product?.productId ?? Number(form.productId),
      supplierId: Number(form.supplierId),
      lotNumber: form.lotNumber.trim(),
      quantity: Number(form.quantity),
      unitCost: Number(form.unitCost),
      expirationDate: form.expirationDate,
      warehouseLocation: form.warehouseLocation.trim() || null,
    });
    if (result) {
      setOpen(false);
      onDone(`Received ${form.quantity} unit(s) as lot ${form.lotNumber} (batch #${result.batchId}).`);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        receive.setError(null);
        if (o) setForm(blank());
      }}
    >
      <DialogTrigger asChild>
        <Button size={size} variant={variant}>
          Receive stock
        </Button>
      </DialogTrigger>
      <DialogContent title={product ? `Receive ${product.productName}` : "Receive stock"} description="Creates a new batch and a RECEIVE entry in the audit log.">
        <form onSubmit={submit} className="grid gap-4">
          {!product && <ProductPicker value={form.productId} onChange={(v) => setForm((f) => ({ ...f, productId: v }))} />}
          <Field label="Supplier">
            <Select required value={form.supplierId} onChange={set("supplierId")}>
              <option value="">{suppliers ? "Choose a supplier…" : "Loading…"}</option>
              {productSuppliers && productSuppliers.length > 0 && (
                <optgroup label="Supplies this product">
                  {productSuppliers.map((s) => (
                    <option key={s.supplierId} value={s.supplierId}>
                      {s.supplierName} ({s.status})
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="All suppliers">
                {suppliers
                  ?.filter((s) => !preferred.has(s.supplierId))
                  .map((s) => (
                    <option key={s.supplierId} value={s.supplierId}>
                      {s.name}
                    </option>
                  ))}
              </optgroup>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Quantity">
              <Input type="number" min={1} step={1} required value={form.quantity} onChange={set("quantity")} />
            </Field>
            <Field label="Unit cost ($)">
              <Input type="number" min={0} step={0.01} required value={form.unitCost} onChange={set("unitCost")} />
            </Field>
            <Field label="Lot number">
              <Input required maxLength={100} value={form.lotNumber} onChange={set("lotNumber")} />
            </Field>
            <Field label="Expiration date">
              <Input type="date" min={todayIso()} required value={form.expirationDate} onChange={set("expirationDate")} />
            </Field>
          </div>
          <Field label="Warehouse location (optional)">
            <Input maxLength={100} value={form.warehouseLocation} onChange={set("warehouseLocation")} placeholder="e.g. Aisle 4, Cooler B" />
          </Field>
          <ErrorNotice>{receive.error}</ErrorNotice>
          <FormButtons pending={receive.pending} label="Receive" onCancel={() => setOpen(false)} disabled={!product && !form.productId} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Adjust one batch (MANAGER/ADMIN)
// ---------------------------------------------------------------------------
export function AdjustButton({
  batch,
  onDone,
}: {
  batch: { batchId: number; lotNumber: string; quantityOnHand: number; quantityReceived: number };
  onDone: (message: string) => void;
}) {
  const { hasRole } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const [newCount, setNewCount] = useState(String(batch.quantityOnHand));
  const [note, setNote] = useState("");
  const adjust = useAction(adjustStock);

  if (!hasRole(...MANAGER_ROLES)) return null;

  const change = Number(newCount) - batch.quantityOnHand;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (change === 0) {
      adjust.setError("The new count is the same as the current one.");
      return;
    }
    const result = await adjust.run({ batchId: batch.batchId, quantityChange: change, note: note.trim() });
    if (result) {
      setOpen(false);
      setNote("");
      onDone(`Lot ${batch.lotNumber} adjusted by ${change > 0 ? "+" : ""}${change}: now ${result.quantityOnHand} on hand.`);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        adjust.setError(null);
        if (o) setNewCount(String(batch.quantityOnHand));
      }}
    >
      <DialogTrigger asChild>
        <Button size="xs" variant="outline">
          Adjust
        </Button>
      </DialogTrigger>
      <DialogContent title={`Adjust lot ${batch.lotNumber}`} description="For cycle counts and damage. Writes an ADJUSTMENT entry to the audit log.">
        <form onSubmit={submit} className="grid gap-4">
          <p className="text-sm">
            Currently <strong>{batch.quantityOnHand}</strong> on hand of {batch.quantityReceived} received.
          </p>
          <Field label="Counted on hand" hint={`Change: ${change > 0 ? "+" : ""}${Number.isFinite(change) ? change : 0}. Must stay between 0 and ${batch.quantityReceived}.`}>
            <Input type="number" min={0} max={batch.quantityReceived} step={1} required value={newCount} onChange={(e) => setNewCount(e.target.value)} />
          </Field>
          <Field label="Reason">
            <Input required maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Damaged packaging, cycle count" />
          </Field>
          <ErrorNotice>{adjust.error}</ErrorNotice>
          <FormButtons pending={adjust.pending} label="Save adjustment" onCancel={() => setOpen(false)} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Dispose expired (MANAGER/ADMIN)
// ---------------------------------------------------------------------------
export function DisposeExpiredButton({
  expiredCount,
  onDone,
  size = "default",
}: {
  expiredCount?: number;
  onDone: (message: string) => void;
  size?: Size;
}) {
  const { hasRole } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const dispose = useAction(disposeExpired);

  if (!hasRole(...MANAGER_ROLES)) return null;

  async function confirm() {
    const result = await dispose.run();
    if (result) {
      setOpen(false);
      onDone(
        result.batchesDisposed === 0
          ? "Nothing to dispose: no expired batch has stock."
          : `Disposed ${formatInt(result.unitsDisposed)} unit(s) from ${formatInt(result.batchesDisposed)} expired batch(es).`,
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), dispose.setError(null))}>
      <DialogTrigger asChild>
        <Button variant="destructive" size={size} disabled={expiredCount === 0}>
          Dispose expired{expiredCount ? ` (${formatInt(expiredCount)})` : ""}
        </Button>
      </DialogTrigger>
      <DialogContent title="Dispose expired stock?" description="Every batch past its expiration date is set to 0 on hand, with a DISPOSAL entry in the audit log. This can't be undone.">
        <ErrorNotice>{dispose.error}</ErrorNotice>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={dispose.pending} onClick={confirm}>
            {dispose.pending ? "Disposing…" : "Dispose"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
