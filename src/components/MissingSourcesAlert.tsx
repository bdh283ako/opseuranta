"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, ArrowRight } from "lucide-react";

export function MissingSourcesAlert() {
  const pathname = usePathname();
  const [missingSources, setMissingSources] = useState<string[]>([]);

  useEffect(() => {
    if (pathname === "/login" || pathname === "/tooling") {
      setMissingSources([]);
      return;
    }
    let active = true;
    fetch("/api/sources/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.missingSources)) {
          setMissingSources(data.missingSources);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  if (missingSources.length === 0) return null;

  return (
    <div
      role="alert"
      className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:px-6"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
          <span className="font-semibold">Puuttuvat datalähteet:</span>
          {missingSources.map((src) => (
            <span
              key={src}
              className="rounded-full border border-amber-300 bg-amber-100/80 px-2 py-0.5 text-[11px] font-medium text-amber-900"
            >
              {src}
            </span>
          ))}
        </div>
        {pathname !== "/aloitus" && (
          <Link
            href="/aloitus"
            className="inline-flex items-center gap-1 font-semibold text-amber-900 underline hover:text-amber-700"
          >
            Kytke lähteet <ArrowRight className="h-3 w-3" />
          </Link>
        )}
      </div>
    </div>
  );
}
