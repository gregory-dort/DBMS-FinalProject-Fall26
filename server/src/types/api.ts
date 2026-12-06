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
  lotNumber: string;
  quantityOnHand: number;
  expirationDate: string;
  daysUntilExpiration: number; // negative number shown if already expired
}

export interface ProductDetails extends Product {
  batches: Batch[];
  suppliers: ProductSupplier[];
}

export type SupplierStatus = "Active" | "Backordered" | "Discontinued";

export interface Supplier {
  supplierId: number;
  name: string;
}

export interface ProductSupplier {
  supplierId: number;
  productId:number;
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
}