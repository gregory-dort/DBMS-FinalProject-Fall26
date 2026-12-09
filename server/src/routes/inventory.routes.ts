import { Router } from "express";
import { requireRole } from "../middleware/currentUser.ts";
import { HttpError } from "../middleware/errors.ts";
import * as batchesRepo from "../repositories/batches.repo.ts";
import * as inventoryService from "../services/inventory.service.ts";
import type { BatchStatus } from "../types/api.ts";
import { jsonBody, pageParams, positiveInt, queryValue, requiredName } from "./input.ts";

export const inventoryRouter = Router();

// OWNER: Greg. Every write calls a stored procedure via services/inventory.service.ts.
// requireRole gives a quick 401/403; the procedures re-check the role themselves.

const MAX_INT = 2_147_483_647;
const BATCH_STATUSES: BatchStatus[] = ["all", "in-stock", "expiring", "expired"];

/** A required integer field in a JSON body, within [min, max]. */
function intField(value: unknown, name: string, min: number, max = MAX_INT): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, `${name} must be an integer from ${min} to ${max}`);
  }
  return value;
}

/** A required "YYYY-MM-DD" date that really exists. */
function dateField(value: unknown, name: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${name} must be a date in YYYY-MM-DD format`);
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${name} is not a valid date`);
  }
  return value;
}

// GET /api/inventory/batches?search=&supplierId=&status=in-stock|expiring|expired|all&days=7&page=   (any user)
inventoryRouter.get("/batches", async (req, res) => {
  const status = (queryValue(req.query.status, "status") ?? "in-stock") as BatchStatus;
  if (!BATCH_STATUSES.includes(status)) {
    throw new HttpError(400, `status must be one of ${BATCH_STATUSES.join(", ")}`);
  }
  const days = positiveInt(queryValue(req.query.days, "days"), "days");
  if (days !== undefined && days > 3650) throw new HttpError(400, "days can be at most 3650");

  res.json(
    await batchesRepo.listBatches({
      search: queryValue(req.query.search, "search")?.trim() || undefined,
      supplierId: positiveInt(queryValue(req.query.supplierId, "supplierId"), "supplierId"),
      status,
      days,
      ...pageParams(req.query),
    }),
  );
});

// POST /api/inventory/receive   (CLERK, MANAGER, ADMIN) → receive_stock
inventoryRouter.post("/receive", requireRole("CLERK", "MANAGER", "ADMIN"), async (req, res) => {
  const b = jsonBody(req.body);
  if (typeof b.unitCost !== "number" || !Number.isFinite(b.unitCost) || b.unitCost < 0 || b.unitCost >= 1e8) {
    throw new HttpError(400, "unitCost must be a number from 0 to 99999999.99");
  }
  let warehouseLocation: string | null = null;
  if (b.warehouseLocation !== undefined && b.warehouseLocation !== null && b.warehouseLocation !== "") {
    warehouseLocation = requiredName(b.warehouseLocation, "warehouseLocation", 100);
  }

  const result = await inventoryService.receiveStock(req.user!, {
    productId: intField(b.productId, "productId", 1),
    supplierId: intField(b.supplierId, "supplierId", 1),
    lotNumber: requiredName(b.lotNumber, "lotNumber", 100),
    quantity: intField(b.quantity, "quantity", 1),
    unitCost: b.unitCost,
    expirationDate: dateField(b.expirationDate, "expirationDate"),
    warehouseLocation,
  });
  res.status(201).json(result);
});

// POST /api/inventory/sell   (CLERK, MANAGER, ADMIN) → sell_product (FEFO)
inventoryRouter.post("/sell", requireRole("CLERK", "MANAGER", "ADMIN"), async (req, res) => {
  const b = jsonBody(req.body);
  res.json(
    await inventoryService.sellProduct(req.user!, {
      productId: intField(b.productId, "productId", 1),
      quantity: intField(b.quantity, "quantity", 1),
    }),
  );
});

// POST /api/inventory/adjust   (MANAGER, ADMIN) → adjust_stock
inventoryRouter.post("/adjust", requireRole("MANAGER", "ADMIN"), async (req, res) => {
  const b = jsonBody(req.body);
  const quantityChange = intField(b.quantityChange, "quantityChange", -MAX_INT);
  if (quantityChange === 0) throw new HttpError(400, "quantityChange cannot be zero");

  res.json(
    await inventoryService.adjustStock(req.user!, {
      batchId: intField(b.batchId, "batchId", 1),
      quantityChange,
      note: requiredName(b.note, "note", 255),
    }),
  );
});

// POST /api/inventory/dispose-expired   (MANAGER, ADMIN) → dispose_expired
inventoryRouter.post("/dispose-expired", requireRole("MANAGER", "ADMIN"), async (req, res) => {
  res.json(await inventoryService.disposeExpired(req.user!));
});
