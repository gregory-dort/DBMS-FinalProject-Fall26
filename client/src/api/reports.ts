import type { DashboardSummary, ExpiringBatch, ImportIssue, ProductStock } from "../types";
import { http } from "./http";

export const getDashboard = () => http.get<DashboardSummary>("/reports/dashboard").then((r) => r.data);

export const getExpiring = (days = 7) => http.get<ExpiringBatch[]>("/reports/expiring", { params: {days} }).then((r) => r.data);

export const getLowStock = () => http.get<ProductStock[]>("/reports/low-stock").then((r) => r.data);

export const getImportIssues = (type?: string) => http.get<ImportIssue[]>("/reports/import-issues", { params: { type } }).then((r) => r.data);