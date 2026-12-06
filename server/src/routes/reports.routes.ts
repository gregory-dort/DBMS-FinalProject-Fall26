import { Router } from "express";
import * as reportsRepo from "../repositories/reports.repo.ts";
import {HttpError} from "../middleware/errors.ts";

export const reportsRouter = Router();

// OWNER: Greg. TODO:
//   GET /api/reports/dashboard          → v_dashboard_summary
reportsRouter.get("/dashboard", async (_req, res) => {
    res.json(await reportsRepo.getDashboardSummary());
});

//   GET /api/reports/expiring?days=7    → v_expiring_batches
reportsRouter.get("/expiring", async (req, res) => {
    const days = req.query.days === undefined ? 7 : Number(req.query.days);
    if (!Number.isInteger(days) || days < 0) {
        throw new HttpError(400, "days must be a non-negative integer");
    }
    res.json(await reportsRepo.listExpiringBatches(days));
});

//   GET /api/reports/low-stock          → v_product_stock WHERE is_low_stock
reportsRouter.get("/low-stock", async (_req, res) => {
    res.json(await reportsRepo.listLowStock());
});

//   GET /api/reports/import-issues      → import_issues (data-quality panel)
reportsRouter.get("/import-issues", async (req, res) => {
    const { type } = req.query;
    if (type !== undefined && typeof type !== "string") {
        throw new HttpError(400, "type must be a single value");
    }
    res.json(await reportsRepo.listImportIssues({ type }));
});
