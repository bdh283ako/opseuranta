"use client";

import { AlertTriangle, Check, X } from "lucide-react";
import type { SourceImportPreview } from "@/lib/connectors/peppi-export";

interface ImportPreviewWarningCardProps {
  preview: SourceImportPreview;
  busy: boolean;
  onConfirmReplace: () => void;
  onCancel: () => void;
}

export function ImportPreviewWarningCard({
  preview,
  busy,
  onConfirmReplace,
  onCancel,
}: ImportPreviewWarningCardProps) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3 text-xs text-amber-950">
      <div className="flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
        <div>
          <p className="font-semibold text-sm text-amber-900">
            Varoitus: {preview.sourceLabel} sisältää jo {preview.existingCount} riviä kannassa
          </p>
          <p className="text-amber-800 mt-0.5">
            Uuden aineiston vahvistaminen päivittää muuttuneet rivit ja poistaa vanhat{" "}
            {preview.sourceLabel} -rivit, jotka puuttuvat uudesta syötteestä. Muut tietolähteet
            pysyvät koskemattomina.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
          +{preview.added.length} uutta
        </span>
        <span className="rounded-full bg-amber-200 px-2.5 py-0.5 font-semibold text-amber-900">
          ~{preview.changed.length} muuttuu
        </span>
        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-800">
          -{preview.removed.length} poistuu
        </span>
        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-medium text-slate-700">
          {preview.unchangedCount} ennallaan
        </span>
      </div>

      {preview.changed.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-white/80 p-2.5 space-y-1">
          <p className="font-semibold text-amber-900">Muuttuvat rivit:</p>
          <ul className="space-y-1">
            {preview.changed.slice(0, 8).map((item, idx) => (
              <li key={idx} className="text-slate-700">
                <span className="font-medium text-slate-900">
                  {item.code ? `${item.code} ` : ""}
                  {item.name}:
                </span>{" "}
                {item.changes.join(" · ")}
              </li>
            ))}
            {preview.changed.length > 8 && (
              <li className="text-slate-500">
                ...ja {preview.changed.length - 8} muuta muuttuvaa riviä
              </li>
            )}
          </ul>
        </div>
      )}

      {preview.added.length > 0 && (
        <div className="rounded-lg border border-emerald-200 bg-white/80 p-2.5 space-y-1">
          <p className="font-semibold text-emerald-900">Uudet rivit:</p>
          <ul className="space-y-0.5">
            {preview.added.slice(0, 8).map((item, idx) => (
              <li key={idx} className="text-slate-700">
                <span className="font-medium text-slate-900">
                  {item.code ? `${item.code} ` : ""}
                  {item.name}
                </span>{" "}
                ({item.detail})
              </li>
            ))}
            {preview.added.length > 8 && (
              <li className="text-slate-500">
                ...ja {preview.added.length - 8} muuta uutta riviä
              </li>
            )}
          </ul>
        </div>
      )}

      {preview.removed.length > 0 && (
        <div className="rounded-lg border border-rose-200 bg-white/80 p-2.5 space-y-1">
          <p className="font-semibold text-rose-900">Poistuvat rivit:</p>
          <ul className="space-y-0.5">
            {preview.removed.slice(0, 8).map((item, idx) => (
              <li key={idx} className="text-slate-700">
                <span className="font-medium text-slate-900">
                  {item.code ? `${item.code} ` : ""}
                  {item.name}
                </span>{" "}
                ({item.detail})
              </li>
            ))}
            {preview.removed.length > 8 && (
              <li className="text-slate-500">
                ...ja {preview.removed.length - 8} muuta poistuvaa riviä
              </li>
            )}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onConfirmReplace}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" />
          {busy ? "Tallennetaan..." : "Vahvista ja korvaa lähteen data"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          Peruuta
        </button>
      </div>
    </div>
  );
}
