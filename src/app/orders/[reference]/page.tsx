"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { RiskBadge, StageBadge, formatDueCountdown } from "@/components/Badges";
import {
  LINEAR_STAGES,
  STAGE_LABELS,
  isLinearStage,
  isOrderStage,
  type OrderHistoryView,
  type OrderView,
} from "@/lib/domain/types";

interface DetailResponse {
  today: string;
  order: OrderView;
  history: OrderHistoryView[];
}

const ACTOR_STORAGE_KEY = "papertrail_actor_name";

function formatStage(stage: string | null): string {
  if (!stage) return "—";
  return isOrderStage(stage) ? STAGE_LABELS[stage] : stage;
}

function formatActionLabel(action: string): string {
  switch (action) {
    case "IMPORTED":
      return "Imported";
    case "STAGE_ADVANCED":
      return "Stage advanced";
    case "PUT_ON_HOLD":
      return "Put on hold";
    case "RESUMED":
      return "Resumed from hold";
    default:
      return action;
  }
}

export default function OrderDetailPage() {
  const params = useParams<{ reference: string }>();
  const reference = params.reference;

  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actorName, setActorName] = useState("");
  const [actorMissing, setActorMissing] = useState(false);
  const actorInputRef = useRef<HTMLInputElement>(null);
  const [holdReason, setHoldReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ACTOR_STORAGE_KEY);
      if (saved) setActorName(saved);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updateActorName = (val: string) => {
    setActorName(val);
    if (val.trim()) setActorMissing(false);
    try {
      window.localStorage.setItem(ACTOR_STORAGE_KEY, val);
    } catch {
      // Ignore storage errors
    }
  };

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(reference)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Order not found.");
      }
      const json = (await res.json()) as DetailResponse;
      setDetail(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load order.");
    } finally {
      setLoading(false);
    }
  }, [reference]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const callMutation = async (
    endpoint: "transition" | "hold" | "resume",
    payload: Record<string, unknown>,
    successMsg: string,
  ) => {
    if (!actorName.trim()) {
      setActorMissing(true);
      setFeedback({
        type: "error",
        message: "Please enter your name first so this change can be recorded.",
      });
      actorInputRef.current?.focus();
      return;
    }

    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(reference)}/${endpoint}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = (await res.json().catch(() => null)) as
        | (DetailResponse & { error?: string })
        | null;

      if (!res.ok || !json || "error" in json) {
        setFeedback({
          type: "error",
          message: json?.error ?? "Server rejected this action.",
        });
        return;
      }

      setDetail(json);
      if (endpoint === "hold") setHoldReason("");
      setFeedback({ type: "success", message: successMsg });
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while updating the order.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Loading order details...</p>;
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link href="/" className="text-sm text-slate-600 hover:underline">
          ← Back to all orders
        </Link>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error ?? "Order not found."}
        </div>
      </div>
    );
  }

  const { order, history, today } = detail;

  const activeStageForProgress =
    order.stage === "ON_HOLD"
      ? order.heldFrom && isLinearStage(order.heldFrom)
        ? order.heldFrom
        : "RECEIVED"
      : isLinearStage(order.stage)
        ? order.stage
        : "RECEIVED";
  const activeIdx = LINEAR_STAGES.indexOf(activeStageForProgress);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
          ← Back to operations
        </Link>
        <span className="text-xs text-slate-500 font-mono">
          Reference today: {today}
        </span>
      </div>

      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-mono font-bold text-slate-900">
                {order.reference}
              </h1>
              <StageBadge stage={order.stage} label={order.stageLabel} />
              <RiskBadge status={order.riskStatus} />
            </div>
            <p className="text-sm text-slate-600 mt-1">
              {order.customerName} · {order.email}
            </p>
          </div>

          <div className="text-sm sm:text-right">
            <div className="text-xs text-slate-500 uppercase tracking-wide">
              SLA Due Date
            </div>
            <div className="font-mono font-semibold text-slate-900">
              {order.dueDate}
            </div>
            <div className="text-xs text-slate-600">
              {formatDueCountdown(order.riskStatus, order.workingDaysToDue)}
            </div>
          </div>
        </div>

        {/* Warnings for untidy data */}
        {order.possibleDuplicateRefs.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <strong>Possible duplicate:</strong> Matches customer email, service, and received date with{" "}
            {order.possibleDuplicateRefs.map((ref, idx) => (
              <span key={ref}>
                {idx > 0 ? ", " : ""}
                <Link
                  href={`/orders/${ref}`}
                  className="font-mono font-semibold underline hover:text-amber-700"
                >
                  {ref}
                </Link>
              </span>
            ))}
            . Confirm before processing both.
          </div>
        )}
        {order.neededBeforeSla && order.neededBy && (
          <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
            <strong>Tight customer deadline:</strong> Customer requested this by{" "}
            <span className="font-mono font-semibold">{order.neededBy}</span>, which is earlier than the standard SLA due date (
            <span className="font-mono">{order.dueDate}</span>).
          </div>
        )}
        {order.stage === "ON_HOLD" && (
          <div className="rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
            <strong>On hold from {order.heldFromLabel ?? "unknown stage"}:</strong>{" "}
            {order.missingLegacyHoldReason
              ? "No hold reason recorded (legacy imported data)."
              : order.holdReason}
          </div>
        )}

        {/* 5-Stage Progress Strip */}
        <div className="grid grid-cols-5 gap-2 pt-2">
          {LINEAR_STAGES.map((stage, idx) => {
            const isComplete =
              order.stage === "DELIVERED" || idx < activeIdx;
            const isCurrent =
              order.stage !== "DELIVERED" && idx === activeIdx;
            const isPaused = isCurrent && order.stage === "ON_HOLD";

            const barClass = isComplete
              ? "bg-emerald-500"
              : isPaused
                ? "bg-orange-400"
                : isCurrent
                  ? "bg-blue-600"
                  : "bg-slate-200";

            return (
              <div key={stage} className="space-y-1.5">
                <div className={`h-2 rounded-full ${barClass}`} />
                <div
                  className={`text-xs leading-tight ${
                    isCurrent ? "font-semibold text-slate-900" : "text-slate-500"
                  }`}
                >
                  {STAGE_LABELS[stage]}
                  {isPaused ? " (held)" : ""}
                </div>
              </div>
            );
          })}
        </div>

        {/* Metadata */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Service</dt>
            <dd className="font-medium text-slate-900 mt-0.5">
              {order.serviceLabel} ({order.targetWorkingDays} wd)
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Received on</dt>
            <dd className="font-mono text-slate-900 mt-0.5">{order.receivedOn}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">In current stage since</dt>
            <dd className="font-mono text-slate-900 mt-0.5">
              {order.stageSince}{" "}
              <span className="font-sans text-xs text-slate-500">
                ({order.workingDaysInStage} wd)
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Customer needed by</dt>
            <dd className="font-mono text-slate-900 mt-0.5">
              {order.neededBy ?? "Not specified"}
            </dd>
          </div>
        </dl>
      </div>

      {/* Actions + History */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-5 h-fit">
          <h2 className="text-base font-semibold text-slate-900">
            Update Order
          </h2>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">
              Your name (recorded in history){" "}
              <span className="text-red-600">*</span>
            </span>
            <input
              ref={actorInputRef}
              type="text"
              value={actorName}
              onChange={(e) => updateActorName(e.target.value)}
              placeholder="e.g. Aashish"
              aria-invalid={actorMissing}
              className={`w-full rounded-md border px-3 py-2 text-sm focus:outline-none ${
                actorMissing
                  ? "border-red-400 ring-1 ring-red-400 focus:border-red-500"
                  : "border-slate-300 focus:border-slate-900"
              }`}
            />
          </label>

          {feedback && (
            <div
              className={`rounded-md px-3 py-2 text-xs border ${
                feedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {feedback.message}
            </div>
          )}

          {/* Advance or Resume */}
          {order.canAdvance && order.nextStageLabel && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs text-slate-500">
                Moves forward one step at a time.
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void callMutation(
                    "transition",
                    { actorName, targetStage: order.nextStage },
                    `Moved to ${order.nextStageLabel}.`,
                  )
                }
                className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Move to {order.nextStageLabel}
              </button>
            </div>
          )}

          {order.canResume && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs text-slate-500">
                Takes order off hold and returns it to{" "}
                <strong>{order.heldFromLabel}</strong>.
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void callMutation(
                    "resume",
                    { actorName },
                    `Resumed order back to ${order.heldFromLabel}.`,
                  )
                }
                className="w-full rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Take off hold → {order.heldFromLabel}
              </button>
            </div>
          )}

          {/* Put on hold */}
          {order.canHold && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  Put on hold (reason required)
                </span>
                <textarea
                  value={holdReason}
                  onChange={(e) => setHoldReason(e.target.value)}
                  rows={2}
                  placeholder="e.g. Waiting for clearer passport scan"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </label>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void callMutation(
                    "hold",
                    { actorName, reason: holdReason },
                    "Order placed on hold.",
                  )
                }
                className="w-full rounded-md border border-orange-300 bg-orange-50 px-4 py-2 text-sm font-medium text-orange-800 hover:bg-orange-100 disabled:opacity-50"
              >
                Put on hold
              </button>
            </div>
          )}

          {order.stage === "DELIVERED" && (
            <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
              This order is delivered. The server rejects any further stage changes or holds.
            </p>
          )}
        </section>

        {/* Audit History */}
        <section className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Order History
          </h2>

          <ol className="divide-y divide-slate-100">
            {history.map((entry) => (
              <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium text-slate-900">
                    {formatActionLabel(entry.action)}
                    {entry.fromStage ? (
                      <span className="font-normal text-slate-600">
                        : {formatStage(entry.fromStage)} →{" "}
                        <span className="font-medium text-slate-900">
                          {formatStage(entry.toStage)}
                        </span>
                      </span>
                    ) : (
                      <span className="font-normal text-slate-600">
                        : {formatStage(entry.toStage)}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 font-mono">
                    {new Date(entry.changedAt).toLocaleString("en-GB", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
                {entry.reason && (
                  <p className="text-xs text-slate-700 mt-1">
                    Reason: {entry.reason}
                  </p>
                )}
                <p className="text-xs text-slate-500 mt-1">
                  By <span className="font-medium">{entry.actorName}</span>
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
