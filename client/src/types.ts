/** Mirror of server/src/types/api.ts — keep the two in sync by hand. */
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
  description: string;
  unitPrice: number;
}
export interface Batch {
  batchId: number;
  productId: number;
  quantity: number;
}


export interface ProductDetails extends Product {
  batches: Batch[];
}

export interface Supplier {
  supplierId: number;
  name: string;
  email: string;
  phone: string;
}

export interface Transaction {
  transactionId: number;
}

export interface DashboardSummary {
  totalProducts: number;
  totalCategories: number;
  totalSuppliers: number;
}

export interface ImportIssue {
  issueId: number;
  description: string;
}

// TODO (Greg): Product, Batch, Supplier, Transaction, DashboardSummary, ImportIssue
