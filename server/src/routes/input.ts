/**
 * Shared input checks for route handlers. Each one throws HttpError(400) on bad input,
 * so the repositories can trust the values they receive.
 */
import { HttpError } from "../middleware/errors.ts";

/** One optional query-string value; ?x=a&x=b (an array) is rejected. "" counts as absent. */
export function queryValue(value: unknown, name: string): string | undefined {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string") throw new HttpError(400, `${name} must be a single value`);
  return value;
}

/** An optional positive integer from a query-string value. */
export function positiveInt(value: string | undefined, name: string): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${name} must be a positive integer`);
  return n;
}

/** The :id URL param as a positive integer. */
export function idParam(value: unknown): number {
  const id = positiveInt(queryValue(value, "id"), "id");
  if (id === undefined) throw new HttpError(400, "id is required");
  return id;
}

/** ?page= and ?pageSize= with defaults (1 and 25) and a pageSize cap of 100. */
export function pageParams(query: Record<string, unknown>): { page: number; pageSize: number } {
  const page = positiveInt(queryValue(query.page, "page"), "page") ?? 1;
  const pageSize = positiveInt(queryValue(query.pageSize, "pageSize"), "pageSize") ?? 25;
  if (pageSize > 100) throw new HttpError(400, "pageSize can be at most 100");
  return { page, pageSize };
}

/** The request body as a plain object. */
export function jsonBody(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Request body must be a JSON object");
  }
  return body as Record<string, unknown>;
}

/** A required, trimmed, non-empty string field of at most maxLength characters. */
export function requiredName(value: unknown, name: string, maxLength: number): string {
  if (typeof value !== "string" || value.trim() === "" || value.trim().length > maxLength) {
    throw new HttpError(400, `${name} must be a non-empty string of at most ${maxLength} characters`);
  }
  return value.trim();
}
