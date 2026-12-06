// OWNER: Greg. One function per /api/suppliers endpoint.
import type { SupplierDetails, SupplierInput, SupplierSummary } from "../types";
import { http } from "./http";

export const getSuppliers = () => http.get<SupplierSummary[]>("/suppliers").then((r) => r.data);

export const getSupplier = (supplierId: number) =>
  http.get<SupplierDetails>(`/suppliers/${supplierId}`).then((r) => r.data);

/** MANAGER/ADMIN only. Returns the new supplier's details. */
export const createSupplier = (input: SupplierInput) =>
  http.post<SupplierDetails>("/suppliers", input).then((r) => r.data);

/** MANAGER/ADMIN only. */
export const updateSupplier = (supplierId: number, input: SupplierInput) =>
  http.patch<SupplierDetails>(`/suppliers/${supplierId}`, input).then((r) => r.data);
