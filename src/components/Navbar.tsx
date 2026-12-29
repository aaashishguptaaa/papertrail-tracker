"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Navbar() {
  const pathname = usePathname();
  const isTrack = pathname.startsWith("/track");

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white text-xs font-bold">
            PT
          </span>
          <span>PaperTrail</span>
          <span className="text-xs font-normal text-slate-500 hidden sm:inline">
            Order Tracker
          </span>
        </Link>

        <nav className="flex items-center gap-1 text-sm">
          <Link
            href="/"
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              !isTrack
                ? "bg-slate-100 text-slate-900"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            Operations
          </Link>
          <Link
            href="/track"
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              isTrack
                ? "bg-slate-100 text-slate-900"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            Customer Status
          </Link>
        </nav>
      </div>
    </header>
  );
}
