"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RiskBadge, StageBadge, formatDueCountdown } from "@/components/Badges";
import type { OrderView, PriorityOrderView } from "@/lib/domain/types";

interface Summary {
  total: number;
  open: number;
  late: number;
  atRisk: number;
  onHold: number;
  delivered: number;
}

interface OrdersResponse {
  today: string;
  summary: Summary;
  orders: (OrderView | PriorityOrderView)[];
}

function isPriorityOrder(
  order: OrderView | PriorityOrderView,
): order is PriorityOrderView {
  return "priorityRank" in order;
}

const STAGE_OPTIONS = [
  { value: "ALL", label: "All stages" },
  { value: "RECEIVED", label: "Received" },
  { value: "DOCS_CHECKED", label: "Documents checked" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "ISSUED", label: "Issued" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "ON_HOLD", label: "On hold" },
];

const RISK_OPTIONS = [
  { value: "ALL", label: "All statuses" },
  { value: "LATE_OR_AT_RISK", label: "Late or At risk" },
  { value: "LATE", label: "Late only" },
  { value: "AT_RISK", label: "At risk only" },
  { value: "ON_TRACK", label: "On track" },
  { value: "DELIVERED", label: "Delivered" },
];

export default function OperationsDashboard() {
  const [viewMode, setViewMode] = useState<"all" | "priority">("all");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [data, setData] = useState<OrdersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (viewMode === "priority") {
        params.set("view", "priority");
      } else {
        if (stageFilter !== "ALL") params.set("stage", stageFilter);
        if (riskFilter !== "ALL") params.set("risk", riskFilter);
        if (searchQuery.trim()) params.set("q", searchQuery.trim());
      }

      const res = await fetch(`/api/orders?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Could not load orders from the server.");
      }
      const json = (await res.json()) as OrdersResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, [viewMode, stageFilter, riskFilter, searchQuery]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Operations Orders
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Working days are Mon–Fri (public holidays ignored). Day 1 is the first working day after receipt.
          </p>
        </div>
        {data?.today && (
          <div className="inline-flex items-center gap-2 rounded-md bg-white border border-slate-200 px-3 py-1.5 text-xs text-slate-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Reference today: <span className="font-mono font-semibold">{data.today}</span>
          </div>
        )}
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <SummaryCard
            label="Open"
            value={summary.open}
            active={viewMode === "all" && stageFilter === "ALL" && riskFilter === "ALL"}
            onClick={() => {
              setViewMode("all");
              setStageFilter("ALL");
              setRiskFilter("ALL");
            }}
          />
          <SummaryCard
            label="Late"
            value={summary.late}
            tone="red"
            active={viewMode === "all" && riskFilter === "LATE"}
            onClick={() => {
              setViewMode("all");
              setStageFilter("ALL");
              setRiskFilter("LATE");
            }}
          />
          <SummaryCard
            label="At risk"
            value={summary.atRisk}
            tone="amber"
            active={viewMode === "all" && riskFilter === "AT_RISK"}
            onClick={() => {
              setViewMode("all");
              setStageFilter("ALL");
              setRiskFilter("AT_RISK");
            }}
          />
          <SummaryCard
            label="On hold"
            value={summary.onHold}
            tone="orange"
            active={viewMode === "all" && stageFilter === "ON_HOLD"}
            onClick={() => {
              setViewMode("all");
              setStageFilter("ON_HOLD");
              setRiskFilter("ALL");
            }}
          />
          <SummaryCard
            label="Delivered"
            value={summary.delivered}
            tone="slate"
            active={viewMode === "all" && stageFilter === "DELIVERED"}
            onClick={() => {
              setViewMode("all");
              setStageFilter("DELIVERED");
              setRiskFilter("ALL");
            }}
          />
        </div>
      )}

      {/* Mode Switch + Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-1 w-fit">
          <button
            type="button"
            onClick={() => setViewMode("all")}
            className={`px-3 py-1.5 text-sm font-medium rounded transition-colors ${
              viewMode === "all"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            All Orders
          </button>
          <button
            type="button"
            onClick={() => setViewMode("priority")}
            className={`px-3 py-1.5 text-sm font-medium rounded transition-colors ${
              viewMode === "priority"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Today&apos;s Top 10
          </button>
        </div>

        {viewMode === "all" ? (
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ref, name, or email..."
              aria-label="Search orders by reference, customer name, or email"
              className="w-56 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />

            <label className="flex items-center gap-2 text-sm text-slate-600">
              <span>Stage</span>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              >
                {STAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-600">
              <span>Status</span>
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              >
                {RISK_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {(stageFilter !== "ALL" || riskFilter !== "ALL" || searchQuery.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setStageFilter("ALL");
                  setRiskFilter("ALL");
                  setSearchQuery("");
                }}
                className="text-sm text-slate-600 underline hover:text-slate-900"
              >
                Reset
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-600 max-w-xl">
            Ranked for the 9 am shift: active orders before held orders, sorted by earliest urgency (SLA overdue, customer <span className="font-mono">neededBy</span>, at-risk SLA), then longest wait in current stage.
          </p>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {error && (
          <div className="p-4 bg-red-50 text-red-700 text-sm border-b border-red-200">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {viewMode === "priority" && <th className="px-4 py-3 w-12">#</th>}
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">SLA Due Date</th>
                <th className="px-4 py-3">Status</th>
                {viewMode === "priority" && <th className="px-4 py-3">Why Picked</th>}
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td
                    colSpan={viewMode === "priority" ? 9 : 8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Loading orders...
                  </td>
                </tr>
              )}

              {!loading && data && data.orders.length === 0 && (
                <tr>
                  <td
                    colSpan={viewMode === "priority" ? 9 : 8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    No orders match the current filter.
                  </td>
                </tr>
              )}

              {!loading &&
                data?.orders.map((order) => (
                  <tr
                    key={order.reference}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    {viewMode === "priority" && (
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-500">
                        {isPriorityOrder(order) ? order.priorityRank : ""}
                      </td>
                    )}
                    <td className="px-4 py-3 align-top">
                      <Link
                        href={`/orders/${order.reference}`}
                        className="font-mono font-semibold text-blue-700 hover:underline"
                      >
                        {order.reference}
                      </Link>
                      {order.possibleDuplicateRefs.length > 0 && (
                        <div className="mt-1">
                          <span className="inline-flex items-center rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                            Possible dupe: {order.possibleDuplicateRefs.join(", ")}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-900">
                        {order.customerName}
                      </div>
                      <div className="text-xs text-slate-500">{order.email}</div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="text-slate-900">{order.serviceLabel}</div>
                      <div className="text-xs text-slate-500">
                        {order.targetWorkingDays} wd target
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StageBadge stage={order.stage} label={order.stageLabel} />
                      {order.stage === "ON_HOLD" && (
                        <div className="text-xs text-slate-500 mt-1">
                          From {order.heldFromLabel ?? "unknown"}
                          {order.missingLegacyHoldReason && (
                            <span className="block text-orange-700">
                              No reason recorded
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono text-slate-900">{order.dueDate}</div>
                      <div className="text-xs text-slate-500">
                        {formatDueCountdown(order.riskStatus, order.workingDaysToDue)}
                      </div>
                      {order.neededBy && (
                        <div
                          className={`text-xs mt-1 ${
                            order.neededBeforeSla
                              ? "text-rose-700 font-medium"
                              : "text-slate-500"
                          }`}
                        >
                          Needed: <span className="font-mono">{order.neededBy}</span>
                          {order.neededBeforeSla ? " (before SLA)" : ""}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <RiskBadge status={order.riskStatus} />
                    </td>
                    {viewMode === "priority" && (
                      <td className="px-4 py-3 align-top text-xs text-slate-700 max-w-xs">
                        {isPriorityOrder(order) ? order.priorityReason : ""}
                      </td>
                    )}
                    <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                      <Link
                        href={`/orders/${order.reference}`}
                        className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors"
                      >
                        {order.stage === "DELIVERED" ? "View →" : "Manage →"}
                      </Link>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {!loading && data && (
          <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
            {viewMode === "priority"
              ? `Showing top ${data.orders.length} of ${data.summary.open} open orders`
              : `Showing ${data.orders.length} of ${data.summary.total} orders`}
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone = "default",
  active,
  onClick,
}: {
  label: string;
  value: number;
  tone?: "default" | "red" | "amber" | "orange" | "slate";
  active?: boolean;
  onClick: () => void;
}) {
  const numColor =
    tone === "red"
      ? "text-red-700"
      : tone === "amber"
        ? "text-amber-700"
        : tone === "orange"
          ? "text-orange-700"
          : tone === "slate"
            ? "text-slate-600"
            : "text-slate-900";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-lg border bg-white p-3.5 transition-colors hover:border-slate-400 ${
        active ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200"
      }`}
    >
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${numColor}`}>{value}</div>
    </button>
  );
}
