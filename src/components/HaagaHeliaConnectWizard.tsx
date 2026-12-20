"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  BookOpen,
  FileText,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Compass,
  ArrowRight,
} from "lucide-react";
import type { SourceImportPreview } from "@/lib/connectors/peppi-export";
import { ImportPreviewWarningCard } from "@/components/ImportPreviewWarningCard";

export interface SourceStatusCounts {
  lukkarikoneEventsCount: number;
  moodleEventsCount: number;
  peppiCoursesCount: number;
  totalCoursesCount: number;
}

export function HaagaHeliaConnectWizard({
  sourceStatus,
}: {
  sourceStatus: SourceStatusCounts;
}) {
  const router = useRouter();

  const [lukkariUrl, setLukkariUrl] = useState("");
  const [moodleIcalUrl, setMoodleIcalUrl] = useState("");
  const [peppiText, setPeppiText] = useState("");
  const [peppiPdfFile, setPeppiPdfFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<
    | {
        kind: "ical";
        target: "lukkarikone" | "moodle_ical";
        url: string;
        preview: SourceImportPreview;
      }
    | {
        kind: "peppi";
        file: File | null;
        text: string;
        preview: SourceImportPreview;
      }
    | null
  >(null);

  async function applyIcal(
    target: "lukkarikone" | "moodle_ical",
    url: string,
    replaceExisting: boolean
  ) {
    setBusy(target);
    setStatus(null);
    try {
      const res = await fetch("/api/sync/ical", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          feedUrl: url.trim(),
          mode: "apply",
          replaceExisting,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", text: data.error ?? "Kalenterisyötteen tuonti epäonnistui." });
        return;
      }
      if (target === "lukkarikone") setLukkariUrl("");
      else setMoodleIcalUrl("");
      setPendingImport(null);

      setStatus({
        type: "ok",
        text: `${
          target === "lukkarikone" ? "Lukkarikone" : "Moodle-kalenteri"
        } tuotu: ${data.result?.eventsUpserted ?? 0} tapahtumaa (${
          data.result?.matchedToCourses ?? 0
        } yhdistetty kurssiin${
          data.result?.eventsRemoved ? `, ${data.result.eventsRemoved} vanhaa poistettu` : ""
        }).`,
      });
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "Yhteysvirhe kalenterituonnissa." });
    } finally {
      setBusy(null);
    }
  }

  async function submitIcal(target: "lukkarikone" | "moodle_ical", url: string) {
    if (!url.trim()) return;
    setBusy(target);
    setStatus(null);
    setPendingImport(null);
    try {
      const res = await fetch("/api/sync/ical", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, feedUrl: url.trim(), mode: "preview" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", text: data.error ?? "Kalenterisyötteen esikatselu epäonnistui." });
        return;
      }
      const preview = data.preview as SourceImportPreview;
      if (preview.hasExistingData) {
        setPendingImport({ kind: "ical", target, url: url.trim(), preview });
        setBusy(null);
        return;
      }
      await applyIcal(target, url.trim(), false);
    } catch {
      setStatus({ type: "err", text: "Yhteysvirhe kalenterituonnissa." });
      setBusy(null);
    }
  }

  async function applyPeppi(
    file: File | null,
    text: string,
    replaceExisting: boolean
  ) {
    setBusy("peppi");
    setStatus(null);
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
        setStatus({ type: "err", text: data.error ?? "Peppi-tuonti epäonnistui." });
        return;
      }
      setPeppiText("");
      setPeppiPdfFile(null);
      setPendingImport(null);
      setStatus({
        type: "ok",
        text: `Peppi-suoritusote tuotu: ${data.result?.coursesParsed ?? 0} kurssia (${
          data.result?.coursesInserted ?? 0
        } uutta, ${data.result?.coursesUpdated ?? 0} päivitetty${
          data.result?.coursesRemoved ? `, ${data.result.coursesRemoved} vanhaa poistettu` : ""
        }).`,
      });
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "Yhteysvirhe Peppi-tuonnissa." });
    } finally {
      setBusy(null);
    }
  }

  async function submitPeppi(e: React.FormEvent) {
    e.preventDefault();
    if (!peppiPdfFile && !peppiText.trim()) return;
    setBusy("peppi");
    setStatus(null);
    setPendingImport(null);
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
        setStatus({ type: "err", text: data.error ?? "Peppi-esikatselu epäonnistui." });
        setBusy(null);
        return;
      }
      const preview = data.preview as SourceImportPreview;
      if (preview.hasExistingData) {
        setPendingImport({
          kind: "peppi",
          file: peppiPdfFile,
          text: peppiText,
          preview,
        });
        setBusy(null);
        return;
      }
      await applyPeppi(peppiPdfFile, peppiText, false);
    } catch {
      setStatus({ type: "err", text: "Yhteysvirhe Peppi-tuonnissa." });
      setBusy(null);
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
      setPeppiText(await file.text());
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Compass className="h-6 w-6 text-indigo-600" />
            Kytke Haaga-Helian datalähteet
          </h1>
          <p className="text-sm text-slate-500">
            Ohjattu käyttöönotto julkisille ja opiskelijakohtaisille syötteille ilman salasanan tallennusta.
            Kaikki kolme lähdettä ovat valinnaisia — riittää, että kytket aluksi vaikka vain yhden.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={
              sourceStatus.totalCoursesCount > 0 ||
              sourceStatus.lukkarikoneEventsCount > 0 ||
              sourceStatus.moodleEventsCount > 0 ||
              sourceStatus.peppiCoursesCount > 0
                ? "/"
                : "/?skipOnboarding=1"
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Siirry tilannekuvaan <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/integraatiot"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Tietolähteet & lokit <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Privacy Guarantee */}
      <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-700 shrink-0" />
          <div>
            <div className="font-semibold text-sm">Tietosuojatakuu</div>
            <p className="mt-0.5">
              Syöttämiäsi iCal-osoitteita tai raakoja suoritusotetekstejä <strong>ei tallenneta</strong>{" "}
              tietokantaan eikä palvelinlokeihin. Henkilötunnukset, osoitteet, sähköpostit ja muiden
              osallistujien nimet suodatetaan pois ennen tallennusta, ja{" "}
              <code>wellbeing</code>-skeema pysyy täysin erillään.
            </p>
          </div>
        </div>
      </section>

      {status && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${
            status.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {status.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      {pendingImport && (
        <ImportPreviewWarningCard
          preview={pendingImport.preview}
          busy={busy !== null}
          onCancel={() => setPendingImport(null)}
          onConfirmReplace={() => {
            if (pendingImport.kind === "ical") {
              void applyIcal(pendingImport.target, pendingImport.url, true);
            } else {
              void applyPeppi(pendingImport.file, pendingImport.text, true);
            }
          }}
        />
      )}

      {/* 3 Main Sources: 1. Peppi (Suoritukset), 2. Moodle (Nykytilanne), 3. Lukkarikone (Tulevat) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 1. Peppi Transcript */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <FileText className="h-5 w-5 text-emerald-600" />
                1. Peppi – Suoritukset
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  sourceStatus.peppiCoursesCount > 0
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {sourceStatus.peppiCoursesCount > 0
                  ? `Kytketty (${sourceStatus.peppiCoursesCount} kurssia)`
                  : "Odottaa kytkentää"}
              </span>
            </div>
            <div className="flex justify-end">
              <a
                href="https://mynet.haaga-helia.fi/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
              >
                Avaa Peppi (MyNet) <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="text-xs text-slate-600">
              Viralliset opintopisteet, arvosanat ja hyväksiluvut (suora PDF-suoritusote tai CSV/TSV/teksti).
              PDF puretaan vain muistissa, ja HETU sekä osoitetiedot poistetaan automaattisesti ennen tallennusta.
            </p>
          </div>

          <form onSubmit={submitPeppi} className="mt-4 space-y-2 border-t border-slate-100 pt-3">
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
                rows={2}
                placeholder="Liitä Peppi-suoritusote tai valitse PDF alta..."
                value={peppiText}
                onChange={(e) => setPeppiText(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            )}
            <div className="flex items-center justify-between gap-2">
              <input
                type="file"
                accept=".pdf,.csv,.tsv,.txt"
                onChange={handlePeppiFile}
                className="text-[11px] text-slate-600 max-w-[160px]"
              />
              <button
                type="submit"
                disabled={busy !== null || (!peppiPdfFile && !peppiText.trim())}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy === "peppi" ? "animate-spin" : ""}`} />
                {busy === "peppi" ? "Tuodaan..." : "Tuo suoritukset"}
              </button>
            </div>
          </form>
        </section>

        {/* 2. Moodle iCal */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <BookOpen className="h-5 w-5 text-amber-600" />
                2. Moodle – Nykytilanne
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  sourceStatus.moodleEventsCount > 0
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {sourceStatus.moodleEventsCount > 0
                  ? `Kytketty (${sourceStatus.moodleEventsCount} kpl)`
                  : "Odottaa kytkentää"}
              </span>
            </div>
            <div className="flex justify-end">
              <a
                href="https://hhmoodle.haaga-helia.fi/calendar/export.php"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
              >
                Avaa Moodle-kalenteri <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-600">
              <li>Avaa Moodlen <strong>Kalenteri → Vie kalenteri</strong> (käynnissä olevat kurssit &amp; tehtävät).</li>
              <li>Valitse <strong>Kaikki tapahtumat</strong> ja haluttu aikaväli.</li>
              <li>Valitse <strong>Hae URL-osoite</strong> (Get URL address) ja liitä alle.</li>
            </ol>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitIcal("moodle_ical", moodleIcalUrl);
            }}
            className="mt-4 space-y-2 border-t border-slate-100 pt-3"
          >
            <input
              type="url"
              required
              placeholder="https://hhmoodle.haaga-helia.fi/calendar/export_execute.php?..."
              value={moodleIcalUrl}
              onChange={(e) => setMoodleIcalUrl(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={busy !== null || !moodleIcalUrl.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy === "moodle_ical" ? "animate-spin" : ""}`} />
              {busy === "moodle_ical" ? "Tuodaan..." : "Tuo Moodlen tilanne"}
            </button>
          </form>
        </section>

        {/* 3. Lukkarikone (Upcoming only) */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Calendar className="h-5 w-5 text-indigo-600" />
                3. Lukkarikone – Tulevat
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  sourceStatus.lukkarikoneEventsCount > 0
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {sourceStatus.lukkarikoneEventsCount > 0
                  ? `Kytketty (${sourceStatus.lukkarikoneEventsCount} kpl)`
                  : "Odottaa kytkentää"}
              </span>
            </div>
            <div className="flex justify-end">
              <a
                href="https://lukkarit.haaga-helia.fi/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
              >
                Avaa Lukkarikone <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-600">
              <li>Kirjaudu Lukkarikoneeseen ja valitse lukujärjestysversio.</li>
              <li>Valitse <strong>Sisältölistaus → Jaa kalenteri</strong> ja kopioi <code>https://</code>-linkki.</li>
              <li>Tuodaan vain <strong>tulevat</strong> luennot ja kontaktikerrat (menneet ohitetaan).</li>
            </ol>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitIcal("lukkarikone", lukkariUrl);
            }}
            className="mt-4 space-y-2 border-t border-slate-100 pt-3"
          >
            <input
              type="url"
              required
              placeholder="https://lukkarit.haaga-helia.fi/..."
              value={lukkariUrl}
              onChange={(e) => setLukkariUrl(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={busy !== null || !lukkariUrl.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy === "lukkarikone" ? "animate-spin" : ""}`} />
              {busy === "lukkarikone" ? "Tuodaan..." : "Tuo tuleva lukujärjestys"}
            </button>
          </form>
        </section>
      </div>

      {/* Public Haaga-Helia Catalog Links */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-slate-900">
          Julkiset opintokatalogit ja järjestelmät
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <a
            href="https://opinto-opas.haaga-helia.fi/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
          >
            <div>
              <div className="font-semibold text-slate-800">Haaga-Helia Opinto-opas</div>
              <div className="text-slate-500">Tutkintorakenteet ja kurssikuvaukset</div>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400" />
          </a>
          <a
            href="https://opin.fi/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
          >
            <div>
              <div className="font-semibold text-slate-800">Opin.fi / Ripa</div>
              <div className="text-slate-500">Ristiinopiskelu ja avoin tarjonta</div>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400" />
          </a>
          <a
            href="https://wihi.haaga-helia.fi/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
          >
            <div>
              <div className="font-semibold text-slate-800">Wihi</div>
              <div className="text-slate-500">Opinnäytetyön ohjaus ja vaiheet</div>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400" />
          </a>
        </div>
      </section>
    </div>
  );
}
