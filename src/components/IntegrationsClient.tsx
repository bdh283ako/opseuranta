"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RefreshCw,
  Shield,
  Plug,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
} from "lucide-react";
import type {
  ConnectorConfigFlags,
  SchoolSystemConnector,
} from "@/lib/connectors/types";
import type { ConflictSummary } from "@/lib/analytics/truth-comparison";
import type { SourceImportPreview } from "@/lib/connectors/peppi-export";
import { ImportPreviewWarningCard } from "@/components/ImportPreviewWarningCard";
import { PasskeyRegisterCard } from "@/components/PasskeyRegisterCard";

interface SyncRun {
  id: string;
  sourceSystem: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  recordsImported: number;
}

export function IntegrationsClient({
  connectors,
  configFlags,
  syncRuns,
  conflictSummary,
  passkeyCount,
}: {
  connectors: SchoolSystemConnector[];
  configFlags: ConnectorConfigFlags;
  syncRuns: SyncRun[];
  conflictSummary: ConflictSummary;
  passkeyCount: number;
}) {
  const router = useRouter();
  const [runningId, setRunningId] = useState<string | null>(null);
  const [peppiText, setPeppiText] = useState("");
  const [peppiPdfFile, setPeppiPdfFile] = useState<File | null>(null);
  const [pendingPeppi, setPendingPeppi] = useState<{
    file: File | null;
    text: string;
    preview: SourceImportPreview;
  } | null>(null);
  const [rawExcelFile, setRawExcelFile] = useState<File | null>(null);
  const [rawExcelInputKey, setRawExcelInputKey] = useState(0);
  const [pendingRawOverwrite, setPendingRawOverwrite] = useState<{
    file: File;
    coursesCount: number;
    sessionsCount: number;
    assessmentsCount: number;
  } | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function applyRawExcelImport(file: File) {
    setRunningId("excel_import");
    setMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "apply");
      const res = await fetch("/api/import/raw", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data.error ?? "RAW Excel -tuonti epäonnistui." });
        return;
      }
      setRawExcelFile(null);
      setRawExcelInputKey((k) => k + 1);
      setPendingRawOverwrite(null);
      setMsg({
        type: "ok",
        text: `RAW Excel -tuonti onnistui: ${data.result?.counts?.courses ?? 0} kurssia, ${data.result?.counts?.studySessions ?? 0} sessiota.`,
      });
      router.refresh();
    } catch {
      setMsg({ type: "err", text: "Yhteysvirhe RAW Excel -tuonnissa." });
    } finally {
      setRunningId(null);
    }
  }

  async function handleRawExcelSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rawExcelFile) return;
    setRunningId("excel_import");
    setMsg(null);
    setPendingRawOverwrite(null);
    try {
      const formData = new FormData();
      formData.append("file", rawExcelFile);
      formData.append("mode", "preview");
      const res = await fetch("/api/import/raw", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data.error ?? "RAW Excel -esikatselu epäonnistui." });
        setRunningId(null);
        return;
      }
      if (data.preview?.hasExistingData) {
        setPendingRawOverwrite({
          file: rawExcelFile,
          coursesCount: data.preview.coursesCount ?? 0,
          sessionsCount: data.preview.sessionsCount ?? 0,
          assessmentsCount: data.preview.assessmentsCount ?? 0,
        });
        setRunningId(null);
        return;
      }
      await applyRawExcelImport(rawExcelFile);
    } catch {
      setMsg({ type: "err", text: "Yhteysvirhe RAW Excel -tuonnissa." });
      setRunningId(null);
    }
  }

  async function triggerSync(connectorId: string) {
    setRunningId(connectorId);
    setMsg(null);
    try {
      const endpoint =
        connectorId === "excel_import"
          ? "/api/import/raw"
          : connectorId === "ical_feed"
          ? "/api/sync/ical"
          : "/api/sync/moodle";

      const res = await fetch(endpoint, { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        setMsg({
          type: "err",
          text: data.error ?? "Synkronointi epäonnistui.",
        });
        return;
      }

      if (connectorId === "excel_import") {
        setMsg({
          type: "ok",
          text: `RAW Excel -tuonti onnistui: ${data.result?.counts?.courses ?? 0} kurssia, ${data.result?.counts?.studySessions ?? 0} sessiota.`,
        });
      } else if (connectorId === "ical_feed") {
        setMsg({
          type: "ok",
          text: `iCal-synkronointi onnistui: ${data.result?.eventsUpserted ?? 0} tapahtumaa (${data.result?.matchedToCourses ?? 0} yhdistetty kurssiin).`,
        });
      } else {
        setMsg({
          type: "ok",
          text: `Moodle-synkronointi onnistui: ${data.result?.coursesSynced ?? 0} kurssia, ${data.result?.assignmentsSynced ?? 0} tehtävää.`,
        });
      }
      router.refresh();
    } catch {
      setMsg({ type: "err", text: "Yhteysvirhe synkronoinnissa." });
    } finally {
      setRunningId(null);
    }
  }

  async function handlePeppiImport(e: React.FormEvent) {
    e.preventDefault();
    if (!peppiText.trim()) return;
    setRunningId("peppi_transcript");
    setMsg(null);
    try {
      const res = await fetch("/api/sync/peppi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: peppiText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data.error ?? "Peppi-tuonti epäonnistui." });
        return;
      }
      setPeppiText("");
      setMsg({
        type: "ok",
        text: `Peppi-suoritusote tuotu: ${data.result?.coursesParsed ?? 0} kurssia (${data.result?.coursesInserted ?? 0} uutta, ${data.result?.coursesUpdated ?? 0} päivitetty).`,
      });
      router.refresh();
    } catch {
      setMsg({ type: "err", text: "Yhteysvirhe Peppi-tuonnissa." });
    } finally {
      setRunningId(null);
    }
  }

  async function handlePeppiFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPeppiText(text);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tietolähteet ja rajapinnat</h1>
          <p className="text-sm text-slate-500">
            Modulaarinen arkkitehtuuri: paikallinen kanta toimii lähteenä ja liittimet tuovat datan turvallisesti.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/aloitus"
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-800 hover:bg-indigo-100"
          >
            Ohjattu Haaga-Helia-kytkentä
          </Link>
          <button
            type="button"
            onClick={() => triggerSync("excel_import")}
            disabled={runningId !== null}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${runningId === "excel_import" ? "animate-spin" : ""}`} />
            {runningId === "excel_import" ? "Tuodaan..." : "Aja RAW Excel -tuonti"}
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {conflictSummary.hasConflicts && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-700 shrink-0" />
              <div>
                <h2 className="font-semibold">
                  Havaittu {conflictSummary.conflictCount} ristiriitaa RAW- ja rajapintadatan välillä
                </h2>
                <p className="mt-0.5 text-xs text-amber-900">
                  Opintopiste-eroja: {conflictSummary.creditsMismatchCount} · Arvosana-/tilaeroja:{" "}
                  {conflictSummary.gradeStatusMismatchCount}. Tarkastelu on vain luku -tilassa.
                </p>
              </div>
            </div>
            <Link
              href="/comparethetruth"
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-amber-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-800"
            >
              Tarkastele ristiriitoja (/comparethetruth)
            </Link>
          </div>
        </section>
      )}

      {/* Privacy Architecture Banner */}
      <PasskeyRegisterCard passkeyCount={passkeyCount} />
      <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-emerald-900">
        <div className="flex items-start gap-3">
          <Shield className="mt-0.5 h-5 w-5 text-emerald-700 shrink-0" />
          <div>
            <h2 className="font-semibold">Tietosuoja-arkkitehtuuri (GDPR Art. 9)</h2>
            <p className="mt-1 text-xs text-emerald-800">
              Kaikki ulkoiset koulujärjestelmäliittimet kirjoittavat vain{" "}
              <code>public</code>-skeeman opintotauluihin (<code>touchesWellbeingSchema: false</code>).
              iCal-URL-osoitteita, Moodle-tokeneita, muiden opiskelijoiden nimiä tai vapaita palautetekstejä ei koskaan tallenneta tai lokiteta.
            </p>
          </div>
        </div>
      </section>

      {/* Connectors Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {connectors.map((c) => {
          const isIcal = c.id === "ical_feed";
          const isMoodle = c.id === "moodle";
          const isPeppi = c.id === "peppi_transcript";
          const isConfigured = isIcal
            ? configFlags.icalConfigured
            : isMoodle
            ? configFlags.moodleConfigured
            : c.status === "active";

          async function applyPeppiImport(
    file: File | null,
    text: string,
    replaceExisting: boolean
  ) {
    setRunningId("peppi_transcript");
    setMsg(null);
    try {
      let res: Response;
      if (file) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("mode", "apply");
        formData.append("replaceExisting", String(replaceExisting));
        res = await fetch("/api/sync/peppi", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/sync/peppi", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: text, mode: "apply", replaceExisting }),
        });
      }
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data.error ?? "Peppi-tuonti epäonnistui." });
        return;
      }
      setPeppiText("");
      setPeppiPdfFile(null);
      setPendingPeppi(null);
      setMsg({
        type: "ok",
        text: `Peppi-suoritusote tuotu: ${data.result?.coursesParsed ?? 0} kurssia (${data.result?.coursesInserted ?? 0} uutta, ${data.result?.coursesUpdated ?? 0} päivitetty${data.result?.coursesRemoved ? `, ${data.result.coursesRemoved} vanhaa poistettu` : ""}).`,
      });
      router.refresh();
    } catch {
      setMsg({ type: "err", text: "Yhteysvirhe Peppi-tuonnissa." });
    } finally {
      setRunningId(null);
    }
  }

  async function handlePeppiImport(e: React.FormEvent) {
    e.preventDefault();
    if (!peppiPdfFile && !peppiText.trim()) return;
    setRunningId("peppi_transcript");
    setMsg(null);
    setPendingPeppi(null);
    try {
      let res: Response;
      if (peppiPdfFile) {
        const formData = new FormData();
        formData.append("file", peppiPdfFile);
        formData.append("mode", "preview");
        res = await fetch("/api/sync/peppi", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/sync/peppi", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: peppiText, mode: "preview" }),
        });
      }
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data.error ?? "Peppi-esikatselu epäonnistui." });
        setRunningId(null);
        return;
      }
      const preview = data.preview as SourceImportPreview;
      if (preview.hasExistingData) {
        setPendingPeppi({ file: peppiPdfFile, text: peppiText, preview });
        setRunningId(null);
        return;
      }
      await applyPeppiImport(peppiPdfFile, peppiText, false);
    } catch {
      setMsg({ type: "err", text: "Yhteysvirhe Peppi-tuonnissa." });
      setRunningId(null);
    }
  }

  async function handlePeppiFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
      setPeppiPdfFile(file);
      setPeppiText("");
    } else {
      setPeppiPdfFile(null);
      const text = await file.text();
      setPeppiText(text);
    }
  }

  return (
            <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Plug className="h-5 w-5 text-indigo-600" />
                    <div>
                      <h3 className="font-semibold text-slate-900">{c.name}</h3>
                      <div className="text-xs text-slate-500">{c.institution}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      c.status === "active"
                        ? isConfigured
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                        : c.status === "investigating"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {c.status === "active"
                      ? isConfigured
                        ? "Konfiguroitu"
                        : "Puuttuu asetus"
                      : c.status === "investigating"
                      ? "Selvityksessä"
                      : "Suunniteltu"}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-600">{c.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.dataDomains.map((d) => (
                    <span key={d} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                      {d}
                    </span>
                  ))}
                  <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700">
                    auth: {c.authMethod}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-500">{c.notes}</p>
              </div>

              {isPeppi && (
                <div className="mt-4 border-t border-slate-100 pt-3 space-y-3">
                  {pendingPeppi && (
                    <ImportPreviewWarningCard
                      preview={pendingPeppi.preview}
                      busy={runningId === "peppi_transcript"}
                      onCancel={() => setPendingPeppi(null)}
                      onConfirmReplace={() =>
                        void applyPeppiImport(
                          pendingPeppi.file,
                          pendingPeppi.text,
                          true
                        )
                      }
                    />
                  )}
                  <form onSubmit={handlePeppiImport} className="space-y-2">
                  {peppiPdfFile ? (
                    <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs text-emerald-900">
                      <span className="truncate font-medium">{peppiPdfFile.name}</span>
                      <button
                        type="button"
                        onClick={() => setPeppiPdfFile(null)}
                        className="ml-2 text-[11px] font-medium text-emerald-700 hover:underline"
                      >
                        Poista
                      </button>
                    </div>
                  ) : (
                    <textarea
                      rows={3}
                      placeholder="Liitä Peppi-suoritusotteen rivit (CSV, TSV, teksti) tai valitse PDF alta..."
                      value={peppiText}
                      onChange={(e) => setPeppiText(e.target.value)}
                      className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="file"
                      accept=".pdf,.csv,.txt,.tsv"
                      onChange={handlePeppiFile}
                      className="text-[11px] text-slate-600"
                    />
                    <button
                      type="submit"
                      disabled={runningId !== null || (!peppiPdfFile && !peppiText.trim())}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${runningId === "peppi_transcript" ? "animate-spin" : ""}`}
                      />
                      {runningId === "peppi_transcript" ? "Tuodaan..." : "Tuo suoritusote"}
                    </button>
                  </div>
                </form>
                </div>
              )}

              {c.id === "excel_import" && (
                <div className="mt-4 border-t border-slate-100 pt-3 space-y-3">
                  {pendingRawOverwrite && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                        <p>
                          <strong>Varoitus:</strong> RAW Excel -tuonti tyhjentää ja korvaa kannan
                          nykyiset kurssit ({pendingRawOverwrite.coursesCount}), sessiot (
                          {pendingRawOverwrite.sessionsCount}) ja tapahtumat (
                          {pendingRawOverwrite.assessmentsCount}). Haluatko jatkaa?
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void applyRawExcelImport(pendingRawOverwrite.file)}
                          disabled={runningId === "excel_import"}
                          className="rounded-md bg-amber-700 px-3 py-1 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-50"
                        >
                          Vahvista ja korvaa
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingRawOverwrite(null)}
                          disabled={runningId === "excel_import"}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Peruuta
                        </button>
                      </div>
                    </div>
                  )}
                  <form onSubmit={handleRawExcelSubmit} className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      key={rawExcelInputKey}
                      type="file"
                      accept=".xlsx"
                      onChange={(e) => setRawExcelFile(e.target.files?.[0] ?? null)}
                      className="text-[11px] text-slate-600"
                    />
                    <button
                      type="submit"
                      disabled={runningId !== null || !rawExcelFile}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${runningId === "excel_import" ? "animate-spin" : ""}`}
                      />
                      {runningId === "excel_import" ? "Tuodaan..." : "Tuo valittu Excel (.xlsx)"}
                    </button>
                  </form>
                </div>
              )}

              {(isIcal || isMoodle) && (
                <div className="mt-4 border-t border-slate-100 pt-3 space-y-2">
                  {isIcal && (
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span
                        className={`rounded px-2 py-0.5 ${
                          configFlags.lukkarikoneIcalConfigured
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        Lukkarikone: {configFlags.lukkarikoneIcalConfigured ? "OK" : "ei asetettu"}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 ${
                          configFlags.moodleIcalConfigured
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        Moodle iCal: {configFlags.moodleIcalConfigured ? "OK" : "ei asetettu"}
                      </span>
                    </div>
                  )}
                  {isConfigured ? (
                    <button
                      type="button"
                      onClick={() => triggerSync(c.id)}
                      disabled={runningId !== null}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${runningId === c.id ? "animate-spin" : ""}`}
                      />
                      {runningId === c.id ? "Synkronoidaan..." : "Synkronoi nyt"}
                    </button>
                  ) : (
                    <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      {isIcal
                        ? "Lisää LUKKARIKONE_ICAL_URL, MOODLE_ICAL_URL tai ICAL_FEED_URL .env.local-tiedostoon aktivoidaksesi."
                        : "Lisää MOODLE_BASE_URL ja MOODLE_WS_TOKEN .env.local-tiedostoon aktivoidaksesi."}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Sync Runs */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Clock className="h-4 w-4 text-slate-500" />
            Synkronointi- ja tuontihistoria
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Lähde</th>
                <th className="px-4 py-2.5">Tila</th>
                <th className="px-4 py-2.5">Rivejä</th>
                <th className="px-4 py-2.5">Aloitettu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {syncRuns.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2 font-medium">{r.sourceSystem}</td>
                  <td className="px-4 py-2 text-xs">{r.status}</td>
                  <td className="px-4 py-2">{r.recordsImported}</td>
                  <td className="px-4 py-2 text-xs text-slate-500">
                    {new Date(r.startedAt).toLocaleString("fi-FI")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
