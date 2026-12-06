import { Router } from "express";
import { requireRole } from "../middleware/currentUser.ts";
import { HttpError } from "../middleware/errors.ts";
import * as suppliersRepo from "../repositories/suppliers.repo.ts";
import type { SupplierInput } from "../types/api.ts";
import { idParam, jsonBody, requiredName } from "./input.ts";

export const suppliersRouter = Router();

// OWNER: Greg. See "API contract" in docs/PROJECT_PLAN.md.

/** Body of POST and PATCH: { name } (suppliers.name is VARCHAR(150)). */
function readSupplierBody(body: unknown): SupplierInput {
  return { name: requiredName(jsonBody(body).name, "name", 150) };
}

// GET /api/suppliers   (any user)
suppliersRouter.get("/", async (_req, res) => {
  res.json(await suppliersRepo.listSuppliers());
});

// GET /api/suppliers/:id   (any user): includes the products it supplies
suppliersRouter.get("/:id", async (req, res) => {
  const id = idParam(req.params.id);
  const supplier = await suppliersRepo.getSupplier(id);
  if (!supplier) throw new HttpError(404, `Not found: supplier ${id}`);
  res.json(supplier);
});

// POST /api/suppliers   (MANAGER, ADMIN): responds 201 with the new supplier's details
suppliersRouter.post("/", requireRole("MANAGER", "ADMIN"), async (req, res) => {
  const id = await suppliersRepo.createSupplier(readSupplierBody(req.body));
  res.status(201).json(await suppliersRepo.getSupplier(id));
});

// PATCH /api/suppliers/:id   (MANAGER, ADMIN): rename
suppliersRouter.patch("/:id", requireRole("MANAGER", "ADMIN"), async (req, res) => {
  const id = idParam(req.params.id);
  await suppliersRepo.updateSupplier(id, readSupplierBody(req.body));
  const supplier = await suppliersRepo.getSupplier(id);
  if (!supplier) throw new HttpError(404, `Not found: supplier ${id}`);
  res.json(supplier);
});
