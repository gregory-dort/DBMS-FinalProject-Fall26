/**
 * Shapes of the JSON the API returns. Keep client/src/types.ts in sync by hand.
 */
export type Role = "CLERK" | "MANAGER" | "ADMIN";

export interface User {
  userId: number;
  username: string;
  fullName: string;
  role: Role;
  isActive: boolean;
}

export interface Category {
  categoryId: number;
  name: string;
}

export interface Product {
  productId: number;
  name: string;
  categoryId: number;
  unitPrice: number;
  minStockLevel: number;
  isActive: boolean;
}

export interface ProductStock {
  productId: number;
  productName: string;
  categoryId: number;
  categoryName: string;
  unitPrice: number;
  isActive: boolean;
  totalOnHand: number;
  minStockLevel: number;
  isLowStock: boolean;
  nextExpirationDate: string | null;
}
export interface Batch {
  batchId: number;
  productId: number;
  supplierId: number;
  lotNumber: string;
  quantityReceived: number;
  quantityOnHand: number;
  unitCost: number;
  receivedDate: string;
  expirationDate: string;
  warehouseLocation: string | null;
}

export interface ExpiringBatch {
  batchId: number;
  productId: number;
  productName: string;
  lotNumber: string;
  quantityOnHand: number;
  expirationDate: string;
  daysUntilExpiration: number; // negative number shown if already expired
}

/** GET /api/products/:id: the product's stock summary plus its batches and suppliers. */
export interface ProductDetails extends ProductStock {
  batches: Batch[];
  suppliers: ProductSupplier[];
}

export type SupplierStatus = "Active" | "Backordered" | "Discontinued";

export interface Supplier {
  supplierId: number;
  name: string;
}

export interface ProductSupplier {
  productId: number;
  supplierId: number;
  supplierName: string;
  status: SupplierStatus;
  reorderQuantity: number;
}

export type TransactionType = "RECEIVE" | "SALE" | "ADJUSTMENT" | "DISPOSAL";

export interface Transaction {
  transactionId: number;
  batchId: number;
  userId: number;
  type: TransactionType;
  quantityChange: number;
  createdAt: string;
  note: string | null;
}

export interface DashboardSummary {
  productCount: number;
  lowStockCount: number;
  expiringIn7Days: number;
  expiredWithStock: number;
  inventoryValue: number;
}

export interface ImportIssue {
  issueId: number;
  batchId: number | null;
  issueType: string;
  detail: string;
  productId: number | null;
  productName: string | null;
  lotNumber: string | null;
}

/** One page of a paged list, e.g. Page<ProductStock>. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Query string of GET /api/products. */
export interface ProductFilters {
  search?: string;
  categoryId?: number;
  lowStock?: boolean;
  page?: number;
  pageSize?: number;
}

/** Body of POST /api/products. */
export interface ProductInput {
  name: string;
  categoryId: number;
  unitPrice: number;
  minStockLevel?: number; // defaults to 0
}

/** Body of PATCH /api/products/:id: any subset of these fields. */
export type ProductUpdate = Partial<ProductInput & { isActive: boolean }>;

/** GET /api/suppliers: one row per supplier, with how many products it supplies. */
export interface SupplierSummary extends Supplier {
  productCount: number;
}

/** One product a supplier supplies (product_suppliers joined to products). */
export interface SupplierProduct {
  productId: number;
  productName: string;
  status: SupplierStatus;
  reorderQuantity: number;
}

/** GET /api/suppliers/:id */
export interface SupplierDetails extends Supplier {
  products: SupplierProduct[];
}

/** Body of POST /api/suppliers and PATCH /api/suppliers/:id. */
export interface SupplierInput {
  name: string;
}

/** GET /api/transactions: one audit-log row, joined to its batch, product and user. */
export interface TransactionLogEntry extends Transaction {
  productId: number;
  productName: string;
  lotNumber: string;
  username: string;
  userFullName: string;
}

/** Query string of GET /api/transactions. */
export interface TransactionFilters {
  productId?: number;
  type?: TransactionType;
  page?: number;
  pageSize?: number;
}

/** Body of POST /api/inventory/receive. expirationDate is "YYYY-MM-DD". */
export interface ReceiveStockInput {
  productId: number;
  supplierId: number;
  lotNumber: string;
  quantity: number;
  unitCost: number;
  expirationDate: string;
  warehouseLocation?: string | null;
}

/** Body of POST /api/inventory/sell. Stock is taken first-expired-first-out. */
export interface SellInput {
  productId: number;
  quantity: number;
}

/** Body of POST /api/inventory/adjust. quantityChange may be negative; note is required. */
export interface AdjustInput {
  batchId: number;
  quantityChange: number;
  note: string;
}

export interface ReceiveResult {
  batchId: number;
}
export interface SellResult {
  quantitySold: number;
  batchesUsed: number;
}
export interface AdjustResult {
  batchId: number;
  quantityOnHand: number;
}
export interface DisposeResult {
  batchesDisposed: number;
  unitsDisposed: number;
}

/** GET /api/inventory/batches: one batch joined to its product and supplier. */
export interface BatchListEntry extends Batch {
  productName: string;
  supplierName: string;
  daysUntilExpiration: number;
}

export type BatchStatus = "all" | "in-stock" | "expiring" | "expired";

/** Query string of GET /api/inventory/batches. */
export interface BatchFilters {
  search?: string;
  supplierId?: number;
  status?: BatchStatus;
  days?: number; // window for status=expiring, default 7
  page?: number;
  pageSize?: number;
}
