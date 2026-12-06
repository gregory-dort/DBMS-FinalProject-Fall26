import { Router } from "express";
import { requireRole } from "../middleware/currentUser.ts";
import { HttpError } from "../middleware/errors.ts";
import * as productsRepo from "../repositories/products.repo.ts";
import type { ProductInput, ProductUpdate } from "../types/api.ts";

export const productsRouter = Router();

// OWNER: Greg. See "API contract" in docs/PROJECT_PLAN.md.

// ---------- input helpers (the repo trusts what these return) ----------

/** One optional query-string value; ?x=a&x=b (an array) is rejected. */
function queryValue(value: unknown, name: string): string | undefined {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string") throw new HttpError(400, `${name} must be a single value`);
  return value;
}

/** An optional positive integer from the query string or a URL param. */
function positiveInt(value: string | undefined, name: string): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${name} must be a positive integer`);
  return n;
}

/** The :id URL param as a positive integer. */
function idParam(value: unknown): number {
  const id = positiveInt(queryValue(value, "id"), "id");
  if (id === undefined) throw new HttpError(400, "id is required");
  return id;
}

/**
 * Checks a product JSON body. With partial = false (POST), name, categoryId and unitPrice are required.
 * With partial = true (PATCH), any subset is allowed, plus isActive, but at least one field.
 */
function readProductBody(body: unknown, partial: boolean): ProductUpdate {
  if (typeof body !== "object" || body === null) {
    throw new HttpError(400, "Request body must be a JSON object");
  }
  const b = body as Record<string, unknown>;
  const out: ProductUpdate = {};

  if (b.name !== undefined) {
    if (typeof b.name !== "string" || b.name.trim() === "" || b.name.trim().length > 150) {
      throw new HttpError(400, "name must be a non-empty string of at most 150 characters");
    }
    out.name = b.name.trim();
  }
  if (b.categoryId !== undefined) {
    if (typeof b.categoryId !== "number" || !Number.isInteger(b.categoryId) || b.categoryId <= 0) {
      throw new HttpError(400, "categoryId must be a positive integer");
    }
    out.categoryId = b.categoryId;
  }
  if (b.unitPrice !== undefined) {
    // DECIMAL(10,2): up to 99,999,999.99
    if (typeof b.unitPrice !== "number" || !Number.isFinite(b.unitPrice) || b.unitPrice < 0 || b.unitPrice >= 1e8) {
      throw new HttpError(400, "unitPrice must be a number from 0 to 99999999.99");
    }
    out.unitPrice = b.unitPrice;
  }
  if (b.minStockLevel !== undefined) {
    if (typeof b.minStockLevel !== "number" || !Number.isInteger(b.minStockLevel) || b.minStockLevel < 0) {
      throw new HttpError(400, "minStockLevel must be a non-negative integer");
    }
    out.minStockLevel = b.minStockLevel;
  }
  if (b.isActive !== undefined) {
    if (!partial) throw new HttpError(400, "isActive can only be changed when editing a product");
    if (typeof b.isActive !== "boolean") throw new HttpError(400, "isActive must be true or false");
    out.isActive = b.isActive;
  }

  if (!partial) {
    const missing = (["name", "categoryId", "unitPrice"] as const).filter((f) => out[f] === undefined);
    if (missing.length) throw new HttpError(400, `Missing required field(s): ${missing.join(", ")}`);
  } else if (Object.keys(out).length === 0) {
    throw new HttpError(400, "Nothing to update");
  }
  return out;
}

// ---------- routes ----------

// GET /api/products?search=&categoryId=&lowStock=true&page=1&pageSize=25   (any user)
productsRouter.get("/", async (req, res) => {
  const lowStock = queryValue(req.query.lowStock, "lowStock");
  if (lowStock !== undefined && lowStock !== "true" && lowStock !== "false") {
    throw new HttpError(400, "lowStock must be true or false");
  }
  const pageSize = positiveInt(queryValue(req.query.pageSize, "pageSize"), "pageSize") ?? 25;
  if (pageSize > 100) throw new HttpError(400, "pageSize can be at most 100");

  res.json(
    await productsRepo.listProducts({
      search: queryValue(req.query.search, "search")?.trim() || undefined,
      categoryId: positiveInt(queryValue(req.query.categoryId, "categoryId"), "categoryId"),
      lowStock: lowStock === "true",
      page: positiveInt(queryValue(req.query.page, "page"), "page") ?? 1,
      pageSize,
    }),
  );
});

// GET /api/products/:id   (any user): includes batches + suppliers
productsRouter.get("/:id", async (req, res) => {
  const id = idParam(req.params.id);
  const product = await productsRepo.getProduct(id);
  if (!product) throw new HttpError(404, `Not found: product ${id}`);
  res.json(product);
});

// POST /api/products   (MANAGER, ADMIN): responds 201 with the new product's details
productsRouter.post("/", requireRole("MANAGER", "ADMIN"), async (req, res) => {
  const input = readProductBody(req.body, false) as ProductInput;
  const id = await productsRepo.createProduct(input);
  res.status(201).json(await productsRepo.getProduct(id));
});

// PATCH /api/products/:id   (MANAGER, ADMIN): any subset of name, categoryId, unitPrice, minStockLevel, isActive
productsRouter.patch("/:id", requireRole("MANAGER", "ADMIN"), async (req, res) => {
  const id = idParam(req.params.id);
  const changes = readProductBody(req.body, true);
  await productsRepo.updateProduct(id, changes);
  const product = await productsRepo.getProduct(id);
  if (!product) throw new HttpError(404, `Not found: product ${id}`);
  res.json(product);
});
