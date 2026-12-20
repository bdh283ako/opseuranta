"use client";

import { useState, useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  GitCompareArrows,
  Search,
  Clock,
  Database,
} from "lucide-react";
import type {
  ComparisonStatus,
  TruthComparisonReport,
} from "@/lib/analytics/truth-comparison";

const STATUS_BADGE: Record<ComparisonStatus, string> = {
  YHTENEVÄ: "bg-emerald-100 text-emerald-800 border-emerald-200",
  EROAVUUS: "bg-rose-100 text-rose-800 border-rose-200",
  "VAIN RAW": "bg-amber-100 text-amber-800 border-amber-200",
  "VAIN RAJAPINTA": "bg-sky-100 text-sky-800 border-sky-200",
};

export function CompareTheTruthClient({
  report,
}: {
  report: TruthComparisonReport;
}) {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showMoodleHistory, setShowMoodleHistory] = useState(false);

  const availableSources = useMemo(
    () => report.sourceStats.map((s) => s.source),
    [report.sourceStats]
  );

  const filteredRows = useMemo(() => {
    return report.rows.filter((r) => {
      if (statusFilter === "credits_mismatch") {
        if (!r.discrepancyTypes.includes("credits_mismatch")) return false;
      } else if (statusFilter === "grade_or_status_mismatch") {
        if (!r.discrepancyTypes.includes("grade_or_status_mismatch")) return false;
      } else if (statusFilter !== "all" && r.comparisonStatus !== statusFilter) {
        return false;
      }
      if (sourceFilter !== "all") {
        const matchesRaw = r.raw?.source === sourceFilter;
        const matchesExt = r.externalSources.includes(sourceFilter);
        if (!matchesRaw && !matchesExt) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          r.displayName.toLowerCase().includes(q) ||
          (r.courseCode ?? "").toLowerCase().includes(q) ||
          r.discrepancyReasons.some((d) => d.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [report.rows, statusFilter, sourceFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <GitCompareArrows className="h-6 w-6 text-indigo-600" />
            Totuusvertailu: RAW vs. Rajapinnat
          </h1>
          <p className="text-sm text-slate-500">
            Vertailee alkuperäistä Excel-aineistoa (<code>EXCEL_RAW</code>) muihin lähteisiin ja rajapintoihin ilman arkaluontoista hyvinvointidataa.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
            Vain luku · tarkastelunäkymä
          </span>
          <div className="text-xs text-slate-500">
            Päivitetty: {new Date(report.generatedAt).toLocaleString("fi-FI")}
          </div>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Vertailtavat kohteet
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {report.summary.totalRows}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Yhteneviä: {report.summary.consistentCount} · OP-ero:{" "}
            {report.summary.totalCreditsDelta > 0
              ? `+${report.summary.totalCreditsDelta}`
              : report.summary.totalCreditsDelta}{" "}
            op
          </div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-medium uppercase tracking-wider text-rose-600">
            Havaitut erot
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {report.summary.conflictCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            OP-, tila-, arvosana- tai pvm-ero
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-medium uppercase tracking-wider text-amber-700">
            Vain RAW-aineistossa
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {report.summary.rawOnlyCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            RAW yhteensä: {report.summary.totalRawCredits} op
          </div>
        </div>

        <div className="rounded-xl border border-sky-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-medium uppercase tracking-wider text-sky-700">
            Vain rajapinnoissa
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {report.summary.externalOnlyCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Rajapinnat yhteensä: {report.summary.totalExternalCredits} op
          </div>
        </div>
      </div>

      {/* Schedule & RAW Quick Check */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Clock className="h-4 w-4 text-indigo-600" />
            Aikataulu- ja tuntivertailu
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">RAW-tunnit</div>
              <div className="mt-0.5 text-base font-bold text-slate-900">
                {report.scheduleSummary.totalRawStudyHours} h
              </div>
              <div className="text-[11px] text-slate-500">
                {report.scheduleSummary.activeStudyDays} pv / {report.scheduleSummary.rawSessionCount} sessiota
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">iCal-tapahtumat</div>
              <div className="mt-0.5 text-base font-bold text-slate-900">
                {report.scheduleSummary.icalEventCount}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">Moodle-tehtävät</div>
              <div className="mt-0.5 text-base font-bold text-slate-900">
                {report.scheduleSummary.moodleAssignmentCount}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">Tulevat deadlinet</div>
              <div className="mt-0.5 text-base font-bold text-indigo-700">
                {report.scheduleSummary.upcomingExternalDeadlines}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            RAW/-kansion pikatarkistus
          </h2>
          <div className="mt-2 text-xs text-slate-600 space-y-1.5">
            {report.rawCheck.xlsxFiles.length > 0 ? (
              report.rawCheck.xlsxFiles.map((f) => (
                <div key={f.name} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                  <span className="font-medium text-slate-800 truncate pr-2">{f.name}</span>
                  <span className="text-slate-500 shrink-0">{f.sizeKb} Kt</span>
                </div>
              ))
            ) : (
              <div className="text-slate-500">Ei .xlsx-tiedostoja RAW/-kansiossa.</div>
            )}

            {report.rawCheck.lastExcelImport && (
              <div className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  Viimeisin tuonti: {report.rawCheck.lastExcelImport.status} (
                  {report.rawCheck.lastExcelImport.recordsImported} riviä)
                </span>
              </div>
            )}

            {report.rawCheck.warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-1.5 text-amber-800 bg-amber-50 rounded px-2.5 py-1.5">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Source Stats */}
      <section className="flex flex-wrap gap-2">
        {report.sourceStats.map((st) => (
          <div
            key={st.source}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-xs"
          >
            <Database className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-semibold text-slate-800">{st.source}</span>
            <span className="text-slate-500">
              {st.courseCount} kurssia · {st.totalCredits} op
            </span>
          </div>
        ))}
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: `Kaikki (${report.rows.length})` },
            { id: "EROAVUUS", label: `Vain ristiriidat (${report.summary.conflictCount})` },
            {
              id: "credits_mismatch",
              label: `Opintopiste-erot (${report.conflictSummary.creditsMismatchCount})`,
            },
            {
              id: "grade_or_status_mismatch",
              label: `Arvosana- ja tilaerot (${report.conflictSummary.gradeStatusMismatchCount})`,
            },
            { id: "VAIN RAW", label: `Vain RAW (${report.summary.rawOnlyCount})` },
            { id: "VAIN RAJAPINTA", label: `Vain rajapinnat (${report.summary.externalOnlyCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab.id
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
          >
            <option value="all">Kaikki lähteet</option>
            {availableSources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Hae kurssia tai koodia..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          {report.summary.historicalMoodleCount > 0 && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showMoodleHistory}
                onChange={(e) => setShowMoodleHistory(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>
                Ristiintarkasta Moodle-historia ({report.summary.historicalMoodleCount})
              </span>
            </label>
          )}
        </div>
      </div>

      {/* Mobile Comparison Cards */}
      <div className="space-y-3 md:hidden">
        {filteredRows.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
            Ei hakuehtoja vastaavia rivejä.
          </div>
        ) : (
          filteredRows.map((row) => (
            <article
              key={row.key}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900">
                    {row.displayName}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {row.courseCode ?? "Ei koodia"}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    STATUS_BADGE[row.comparisonStatus]
                  }`}
                >
                  {row.comparisonStatus}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="font-semibold text-slate-600 mb-0.5">RAW (Excel)</div>
                  {row.raw ? (
                    <div className="text-slate-800 tabular-nums">
                      {row.raw.credits} op · {row.raw.status} · Arvosana:{" "}
                      {row.raw.gradeLabel ?? "–"}
                    </div>
                  ) : (
                    <span className="text-slate-400">–</span>
                  )}
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="font-semibold text-slate-600 mb-0.5">
                    Rajapinta / Muu lähde
                  </div>
                  {row.external ? (
                    <div className="text-slate-800 tabular-nums">
                      {row.external.credits} op · {row.external.status} · Arvosana:{" "}
                      {row.external.gradeLabel ?? "–"} ({row.externalSources.join(", ")})
                    </div>
                  ) : (
                    <span className="text-slate-400">–</span>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-600">
                {row.discrepancyReasons.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-0.5">
                    {row.discrepancyReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-emerald-700">Tiedot täsmäävät.</span>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      {/* Desktop Comparison Table */}
      <div className="hidden md:block rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kurssi</th>
                <th className="px-4 py-3">Tila</th>
                <th className="px-4 py-3">RAW (Excel)</th>
                <th className="px-4 py-3">Rajapinta / Muu lähde</th>
                <th className="px-4 py-3">Selite erosta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    Ei hakuehtoja vastaavia rivejä.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50/70 align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{row.displayName}</div>
                      <div className="text-xs font-mono text-slate-500">
                        {row.courseCode ?? "Ei koodia"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE[row.comparisonStatus]
                        }`}
                      >
                        {row.comparisonStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {row.raw ? (
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-800">
                            {row.raw.credits} op · {row.raw.status}
                          </div>
                          <div className="text-slate-500">
                            Arvosana: {row.raw.gradeLabel ?? "–"}
                            {row.raw.gradedDate || row.raw.endDate
                              ? ` · ${row.raw.gradedDate ?? row.raw.endDate}`
                              : ""}
                            {row.raw.loggedHours > 0 ? ` · ${row.raw.loggedHours} h` : ""}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">–</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {row.external ? (
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-800">
                            {row.external.credits} op · {row.external.status}
                          </div>
                          <div className="text-slate-500">
                            Lähde: {row.externalSources.join(", ")} · Arvosana:{" "}
                            {row.external.gradeLabel ?? "–"}
                            {row.external.gradedDate || row.external.endDate
                              ? ` · ${row.external.gradedDate ?? row.external.endDate}`
                              : ""}
                            {row.external.assessmentCount > 0
                              ? ` · ${row.external.assessmentCount} tapahtumaa`
                              : ""}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">–</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {row.discrepancyReasons.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-0.5">
                          {row.discrepancyReasons.map((reason, idx) => (
                            <li key={idx}>{reason}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-emerald-700">Tiedot täsmäävät.</span>
                      )}
                      {showMoodleHistory && row.hasHistoricalMoodle && row.historicalMoodleNote && (
                        <div className="mt-1.5 rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-700">
                          {row.historicalMoodleNote}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
