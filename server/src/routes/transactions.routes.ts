import { Router } from "express";
import { HttpError } from "../middleware/errors.ts";
import * as transactionsRepo from "../repositories/transactions.repo.ts";
import type { TransactionType } from "../types/api.ts";
import { pageParams, positiveInt, queryValue } from "./input.ts";

export const transactionsRouter = Router();

// OWNER: Greg. See "API contract" in docs/PROJECT_PLAN.md.

const TRANSACTION_TYPES: TransactionType[] = ["RECEIVE", "SALE", "ADJUSTMENT", "DISPOSAL"];

// GET /api/transactions?productId=&type=SALE&page=1&pageSize=25   (any user): the audit log, newest first
transactionsRouter.get("/", async (req, res) => {
  const type = queryValue(req.query.type, "type");
  if (type !== undefined && !TRANSACTION_TYPES.includes(type as TransactionType)) {
    throw new HttpError(400, `type must be one of ${TRANSACTION_TYPES.join(", ")}`);
  }

  res.json(
    await transactionsRepo.listTransactions({
      productId: positiveInt(queryValue(req.query.productId, "productId"), "productId"),
      type: type as TransactionType | undefined,
      ...pageParams(req.query),
    }),
  );
});
