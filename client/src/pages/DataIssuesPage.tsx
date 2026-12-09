import { useState } from "react";
import { Link } from "react-router-dom";
import { getImportIssues } from "../api/reports";
import { PageHeader } from "../components/common";
import { Badge } from "../components/ui/badge";
import { Card } from "../components/ui/card";
import { Table, TableMessage, TBody, TD, TH, THead, TR } from "../components/ui/table";
import { useApi } from "../hooks/useApi";
import { cn } from "../lib/utils";
import { formatInt } from "../lib/format";

/** What each flag means, for the presentation. The rules live in db/import/03_flag_issues.sql. */
const ISSUE_INFO: Record<string, string> = {
  EXPIRES_BEFORE_RECEIVED: "Expiration date is earlier than the received date.",
  MISSING_CATEGORY: "Category was blank; the product's usual category was used.",
  CATEGORY_MISMATCH: "Category differs from the product's most common category.",
  PRICE_OUTLIER: "Price is more than 3× (or under ⅓ of) the product's median price.",
};

const ROW_LIMIT = 200;

export function DataIssuesPage() {
  const { data, loading, error } = useApi(() => getImportIssues());
  const [type, setType] = useState<string | null>(null);

  const counts = new Map<string, number>();
  for (const i of data ?? []) counts.set(i.issueType, (counts.get(i.issueType) ?? 0) + 1);
  const types = [...new Set([...Object.keys(ISSUE_INFO), ...counts.keys()])];

  const rows = (data ?? []).filter((i) => !type || i.issueType === type);

  return (
    <div>
      <PageHeader
        title="Data issues"
        description="Problems found in the Kaggle CSV during import. The rows were kept as-is and flagged here; new data is protected by triggers."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {types.map((t) => (
          <button
            key={t}
            onClick={() => setType(type === t ? null : t)}
            className={cn(
              "rounded-xl border bg-white p-5 text-left shadow-xs transition hover:border-neutral-400",
              type === t && "border-neutral-900 ring-1 ring-neutral-900",
            )}
          >
            <p className="font-mono text-xs text-muted-foreground">{t}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{data ? formatInt(counts.get(t) ?? 0) : "…"}</p>
            <p className="mt-1 text-xs text-muted-foreground">{ISSUE_INFO[t] ?? ""}</p>
          </button>
        ))}
      </div>

      <Card>
        <div className="flex items-center justify-between border-b px-4 py-3 text-sm text-muted-foreground">
          <span>
            {type ? (
              <>
                Showing <Badge variant="outline">{type}</Badge> ·{" "}
                <button className="underline hover:text-foreground" onClick={() => setType(null)}>
                  show all
                </button>
              </>
            ) : (
              "Click a card to filter by issue type."
            )}
          </span>
          {data && (
            <span>
              {rows.length > ROW_LIMIT ? `First ${ROW_LIMIT} of ${formatInt(rows.length)}` : `${formatInt(rows.length)} issue(s)`}
            </span>
          )}
        </div>
        <Table>
          <THead>
            <TR>
              <TH>Issue</TH>
              <TH>Product</TH>
              <TH>Lot</TH>
              <TH>Detail</TH>
            </TR>
          </THead>
          <TBody>
            {loading && !data && <TableMessage colSpan={4}>Loading…</TableMessage>}
            {error && <TableMessage colSpan={4} error>{error}</TableMessage>}
            {data && rows.length === 0 && <TableMessage colSpan={4}>No issues.</TableMessage>}
            {rows.slice(0, ROW_LIMIT).map((i) => (
              <TR key={i.issueId} className="hover:bg-muted/40">
                <TD>
                  <Badge variant="outline" className="font-mono">
                    {i.issueType}
                  </Badge>
                </TD>
                <TD>
                  {i.productId ? (
                    <Link to={`/products/${i.productId}`} className="font-medium hover:underline">
                      {i.productName}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TD>
                <TD className="font-mono text-xs whitespace-nowrap">{i.lotNumber ?? "—"}</TD>
                <TD className="text-muted-foreground">{i.detail}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
