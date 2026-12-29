"use client";

import { useState, type FormEvent } from "react";
import type { CustomerStatusView } from "@/lib/domain/types";

export default function CustomerTrackPage() {
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CustomerStatusView | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, email }),
      });
      const json = (await res.json().catch(() => null)) as {
        order?: CustomerStatusView;
        error?: string;
      } | null;

      if (!res.ok || !json?.order) {
        setError(
          json?.error ??
            "We couldn't find an order matching that reference and email address.",
        );
        return;
      }

      setResult(json.order);
    } catch {
      setError("Something went wrong while checking your order. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6 py-4">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Track Your Document Order
        </h1>
        <p className="text-sm text-slate-600">
          Enter your order reference and the email address used when you placed the order.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <label className="block space-y-1">
          <span className="text-sm font-medium text-slate-700">
            Order reference
          </span>
          <input
            type="text"
            required
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. PT-1003"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase placeholder:normal-case placeholder:font-sans focus:border-slate-900 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-medium text-slate-700">
            Email address
          </span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </label>

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? "Checking status..." : "Check status"}
        </button>
      </form>

      {result && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wide">
                {result.serviceLabel}
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                {result.statusHeadline}
              </h2>
            </div>
            <span className="font-mono text-sm font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded">
              {result.reference}
            </span>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">
            {result.plainExplanation}
          </p>

          {/* Friendly Progress Steps */}
          <ol className="space-y-2.5 pt-2">
            {result.steps.map((step) => {
              const dotClass =
                step.state === "completed"
                  ? "bg-emerald-500 border-emerald-500"
                  : step.state === "paused"
                    ? "bg-orange-400 border-orange-400"
                    : step.state === "current"
                      ? "bg-blue-600 border-blue-600"
                      : "bg-white border-slate-300";

              return (
                <li key={step.key} className="flex items-center gap-3 text-sm">
                  <span
                    className={`h-3 w-3 rounded-full border-2 shrink-0 ${dotClass}`}
                  />
                  <span
                    className={
                      step.state === "current" || step.state === "paused"
                        ? "font-semibold text-slate-900"
                        : step.state === "completed"
                          ? "text-slate-700"
                          : "text-slate-400"
                    }
                  >
                    {step.label}
                    {step.state === "paused" ? " — paused" : ""}
                    {step.state === "current" ? " — current step" : ""}
                  </span>
                </li>
              );
            })}
          </ol>

          <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Last updated</dt>
              <dd className="font-mono text-slate-900 mt-0.5">
                {result.lastUpdatedOn}
              </dd>
            </div>
            {result.estimatedReadyOn && (
              <div>
                <dt className="text-xs text-slate-500">Target completion</dt>
                <dd className="font-mono text-slate-900 mt-0.5">
                  {result.estimatedReadyOn}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      <p className="text-center text-xs text-slate-500">
        Demo tip: try <span className="font-mono">PT-1003</span> with{" "}
        <span className="font-mono">mei.tanaka@example.com</span> (case-insensitive match) or{" "}
        <span className="font-mono">PT-1004</span> with{" "}
        <span className="font-mono">lucas.pereira@example.com</span> (internal hold notes hidden).
      </p>
    </div>
  );
}
