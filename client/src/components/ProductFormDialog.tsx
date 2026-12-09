/** Add or edit a product (MANAGER/ADMIN). Catalog edits are plain INSERT/UPDATE, not stock changes. */
import { useState, type FormEvent, type ReactNode } from "react";
import { getCategories } from "@/api/categories";
import { createProduct, updateProduct } from "@/api/products";
import { useAction } from "@/hooks/useAction";
import { useApi } from "@/hooks/useApi";
import type { ProductDetails, ProductStock } from "@/types";
import { ErrorNotice } from "./common";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTrigger } from "./ui/dialog";
import { Field, Input, Select } from "./ui/input";

export function ProductFormDialog({
  product,
  trigger,
  onSaved,
}: {
  /** Omit to create a new product. */
  product?: ProductStock;
  trigger: ReactNode;
  onSaved: (saved: ProductDetails) => void;
}) {
  const initial = () => ({
    name: product?.productName ?? "",
    categoryId: product ? String(product.categoryId) : "",
    unitPrice: product ? String(product.unitPrice) : "",
    minStockLevel: product ? String(product.minStockLevel) : "0",
    isActive: product?.isActive ?? true,
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initial);
  const { data: categories } = useApi(getCategories);
  const save = useAction(async () => {
    const body = {
      name: form.name.trim(),
      categoryId: Number(form.categoryId),
      unitPrice: Number(form.unitPrice),
      minStockLevel: Number(form.minStockLevel),
    };
    return product ? updateProduct(product.productId, { ...body, isActive: form.isActive }) : createProduct(body);
  });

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
        if (o) setForm(initial());
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={product ? `Edit ${product.productName}` : "Add product"}>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Name">
            <Input required maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Category">
            <Select required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">Choose a category…</option>
              {categories?.map((c) => (
                <option key={c.categoryId} value={c.categoryId}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Unit price ($)">
              <Input type="number" min={0} step={0.01} required value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} />
            </Field>
            <Field label="Minimum stock level" hint="Low-stock alert at or below this">
              <Input type="number" min={0} step={1} required value={form.minStockLevel} onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })} />
            </Field>
          </div>
          {product && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              Active (inactive products can't be sold or received)
            </label>
          )}
          <ErrorNotice>{save.error}</ErrorNotice>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : product ? "Save changes" : "Add product"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
