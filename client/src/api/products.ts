// OWNER: Greg. One function per /api/products endpoint.
import type { Page, ProductDetails, ProductFilters, ProductInput, ProductStock, ProductUpdate } from "../types";
import { http } from "./http";

/** GET /api/products: Axios turns the filters into the query string and leaves out undefined ones. */
export const getProducts = (filters: ProductFilters = {}) =>
  http.get<Page<ProductStock>>("/products", { params: filters }).then((r) => r.data);

export const getProduct = (productId: number) =>
  http.get<ProductDetails>(`/products/${productId}`).then((r) => r.data);

/** MANAGER/ADMIN only. Returns the new product's details. */
export const createProduct = (input: ProductInput) =>
  http.post<ProductDetails>("/products", input).then((r) => r.data);

/** MANAGER/ADMIN only. Send only the fields that changed. */
export const updateProduct = (productId: number, changes: ProductUpdate) =>
  http.patch<ProductDetails>(`/products/${productId}`, changes).then((r) => r.data);

/** Every product (all pages), sorted by name. For pickers in forms. */
export async function getAllProducts() {
  const pageSize = 100;
  const first = await getProducts({ page: 1, pageSize });
  const rest = await Promise.all(
    Array.from({ length: Math.ceil(first.total / pageSize) - 1 }, (_, i) => getProducts({ page: i + 2, pageSize })),
  );
  return [first, ...rest].flatMap((p) => p.items);
}
