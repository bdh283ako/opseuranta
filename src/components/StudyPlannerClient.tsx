"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Plus, RotateCcw, Scale } from "lucide-react";
import {
  computeTrackAlignment,
  type StudyTrack,
  type TrackCourseInput,
} from "@/lib/analytics/track-alignment";

interface StudyPlannerClientProps {
  initialCourses: TrackCourseInput[];
}

type TrackFilter = "all" | StudyTrack;

const TRACK_LABELS: Record<StudyTrack, string> = {
  software: "Ohjelmistokehitys",
  digital: "Digitaaliset palvelut",
  shared: "Yhteinen silta",
  other: "Muu / luokittelematon",
};

const TRACK_BADGE_CLASSES: Record<StudyTrack, string> = {
  software: "bg-indigo-50 text-indigo-700 border-indigo-200",
  digital: "bg-teal-50 text-teal-700 border-teal-200",
  shared: "bg-amber-50 text-amber-800 border-amber-200",
  other: "bg-slate-100 text-slate-600 border-slate-200",
};

function ProgressBar({
  value,
  max,
  colorClass,
}: {
  value: number;
  max: number;
  colorClass: string;
}) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
      <div
        className={`h-full rounded-full transition-all ${colorClass}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function StudyPlannerClient({
  initialCourses,
}: StudyPlannerClientProps) {
  const [overrides, setOverrides] = useState<Record<string, StudyTrack>>({});
  const [hypotheticals, setHypotheticals] = useState<TrackCourseInput[]>([]);
  const [filter, setFilter] = useState<TrackFilter>("all");

  const mergedCourses = useMemo(() => {
    const base = initialCourses.map((c) =>
      overrides[c.id] ? { ...c, trackOverride: overrides[c.id] } : c
    );
    return [...base, ...hypotheticals];
  }, [initialCourses, overrides, hypotheticals]);

  const report = useMemo(
    () => computeTrackAlignment(mergedCourses),
    [mergedCourses]
  );

  const filteredCourses = useMemo(() => {
    if (filter === "all") return report.courses;
    return report.courses.filter((c) => c.track === filter);
  }, [report.courses, filter]);

  function addHypothetical(track: "software" | "digital" | "shared") {
    const idx = hypotheticals.length + 1;
    const names: Record<"software" | "digital" | "shared", string> = {
      software: `Simuloitu ydinkurssi: Ohjelmistokehitys #${idx}`,
      digital: `Simuloitu ydinkurssi: Digipalvelut #${idx}`,
      shared: `Simuloitu siltakurssi: Front End / Web #${idx}`,
    };
    setHypotheticals((prev) => [
      ...prev,
      {
        id: `sim-${Date.now()}-${idx}`,
        courseCode: "SIM-5OP",
        name: names[track],
        credits: 5,
        status: "planned",
        moduleName: "Simulaatio",
        externalSource: "SIMULATION",
        trackOverride: track,
      },
    ]);
  }

  function resetSimulation() {
    setOverrides({});
    setHypotheticals([]);
  }

  const hasSimulation =
    Object.keys(overrides).length > 0 || hypotheticals.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Scale className="h-6 w-6 text-indigo-600" />
            Suuntautumissuunnittelu & Arkkitehtuurihaasto
          </h1>
          <p className="text-sm text-slate-600">
            Digitaaliset palvelut vs. Ohjelmistokehitys — kumman profiilin
            oikeasti rakennat nykyisillä ja suunnitelluilla kursseillasi?
          </p>
        </div>

        {hasSimulation && (
          <button
            type="button"
            onClick={resetSimulation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Nollaa simulaatio
          </button>
        )}
      </div>

      {/* Haastebanneri */}
      <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>Suora arvio nykyisestä suunnitelmasta</span>
        </div>
        <ul className="list-disc pl-5 space-y-1 text-xs text-amber-950">
          {report.challenges.map((ch, i) => (
            <li key={i}>{ch}</li>
          ))}
        </ul>
      </div>

      {/* Rinnakkaiset suuntautumiskortit */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Ohjelmistokehitys */}
        <div className="rounded-xl border border-indigo-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Ohjelmistokehitys
              </h2>
              <p className="text-xs text-slate-500">
                Backend, tietokannat, DevOps, arkkitehtuuri + silta
              </p>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
              {report.software.totalWithPlanned} op
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">Ydin (tehty)</div>
              <div className="text-sm font-bold text-slate-900">
                {report.software.coreCompleted} op
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">Ydin (suunn.)</div>
              <div className="text-sm font-bold text-indigo-700">
                +{report.software.corePlanned} op
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">Silta (yht.)</div>
              <div className="text-sm font-bold text-amber-700">
                {report.software.sharedCompleted + report.software.sharedPlanned}{" "}
                op
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">
                30 op suuntautumisraja (suunnitelmalla)
              </span>
              <span className="font-medium text-slate-900">
                {report.software.missingFor30Planned === 0
                  ? "Täyttyy"
                  : `Puuttuu ${report.software.missingFor30Planned} op`}
              </span>
            </div>
            <ProgressBar
              value={report.software.totalWithPlanned}
              max={30}
              colorClass="bg-indigo-600"
            />
            <div className="flex justify-between pt-1">
              <span className="text-slate-600">
                60 op syvä profiili (suunnitelmalla)
              </span>
              <span className="font-medium text-slate-900">
                {report.software.missingFor60Planned === 0
                  ? "Täyttyy"
                  : `Puuttuu ${report.software.missingFor60Planned} op`}
              </span>
            </div>
            <ProgressBar
              value={report.software.totalWithPlanned}
              max={60}
              colorClass="bg-indigo-400"
            />
          </div>
        </div>

        {/* Digitaaliset palvelut */}
        <div className="rounded-xl border border-teal-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Digitaaliset palvelut
              </h2>
              <p className="text-xs text-slate-500">
                Palvelumuotoilu, UX/UI, konseptointi, analytiikka + silta
              </p>
            </div>
            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700">
              {report.digital.totalWithPlanned} op
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">Ydin (tehty)</div>
              <div className="text-sm font-bold text-slate-900">
                {report.digital.coreCompleted} op
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">Ydin (suunn.)</div>
              <div className="text-sm font-bold text-teal-700">
                +{report.digital.corePlanned} op
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">Silta (yht.)</div>
              <div className="text-sm font-bold text-amber-700">
                {report.digital.sharedCompleted + report.digital.sharedPlanned}{" "}
                op
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">
                30 op suuntautumisraja (suunnitelmalla)
              </span>
              <span className="font-medium text-slate-900">
                {report.digital.missingFor30Planned === 0
                  ? "Täyttyy"
                  : `Puuttuu ${report.digital.missingFor30Planned} op`}
              </span>
            </div>
            <ProgressBar
              value={report.digital.totalWithPlanned}
              max={30}
              colorClass="bg-teal-600"
            />
            <div className="flex justify-between pt-1">
              <span className="text-slate-600">
                60 op syvä profiili (suunnitelmalla)
              </span>
              <span className="font-medium text-slate-900">
                {report.digital.missingFor60Planned === 0
                  ? "Täyttyy"
                  : `Puuttuu ${report.digital.missingFor60Planned} op`}
              </span>
            </div>
            <ProgressBar
              value={report.digital.totalWithPlanned}
              max={60}
              colorClass="bg-teal-400"
            />
          </div>
        </div>
      </div>

      {/* Mikä polut oikeasti erottaa */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            Mikä nämä kaksi polkua oikeasti erottaa?
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Ulottuvuus</th>
                <th className="px-4 py-2.5 font-semibold text-indigo-700">
                  Ohjelmistokehitys
                </th>
                <th className="px-4 py-2.5 font-semibold text-teal-700">
                  Digitaaliset palvelut
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.differenceMatrix.map((row) => (
                <tr key={row.dimension}>
                  <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                    {row.dimension}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{row.software}</td>
                  <td className="px-4 py-2.5 text-slate-600">{row.digital}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Entä jos -simulaattori */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              &quot;Entä jos?&quot; -simulaattori (selaimessa, ei muokkaa kantaa)
            </h2>
            <p className="text-xs text-slate-500">
              Lisää kuvitteellisia 5 op kursseja tai vaihda alla olevan taulukon
              kurssien polkua nähdäksesi, miten vaaka kääntyy.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => addHypothetical("software")}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              +5 op Ohjelmistokehitys
            </button>
            <button
              type="button"
              onClick={() => addHypothetical("digital")}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
            >
              <Plus className="h-3.5 w-3.5" />
              +5 op Digipalvelut
            </button>
            <button
              type="button"
              onClick={() => addHypothetical("shared")}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
            >
              <Plus className="h-3.5 w-3.5" />
              +5 op Yhteinen silta
            </button>
          </div>
        </div>
      </div>

      {/* Läpinäkyvä kurssitaulukko */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Kurssien luokittelu ({filteredCourses.length} kpl)
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "Kaikki"],
                ["software", "Ohjelmistokehitys"],
                ["digital", "Digipalvelut"],
                ["shared", "Silta"],
                ["other", "Luokittelematon"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter === key
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Koodi</th>
                <th className="px-4 py-2.5 font-semibold">Kurssi</th>
                <th className="px-4 py-2.5 font-semibold">OP</th>
                <th className="px-4 py-2.5 font-semibold">Tila</th>
                <th className="px-4 py-2.5 font-semibold">Luokittelu & syy</th>
                <th className="px-4 py-2.5 font-semibold">Simuloi polku</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCourses.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2 font-mono text-slate-600 whitespace-nowrap">
                    {c.courseCode || "—"}
                  </td>
                  <td className="px-4 py-2 font-medium text-slate-900">
                    {c.name}
                  </td>
                  <td className="px-4 py-2 text-slate-700 whitespace-nowrap">
                    {c.credits} op
                  </td>
                  <td className="px-4 py-2 text-slate-600 whitespace-nowrap">
                    {c.status}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${TRACK_BADGE_CLASSES[c.track]}`}
                    >
                      {TRACK_LABELS[c.track]}
                    </span>
                    <span className="ml-2 text-[11px] text-slate-500">
                      {c.reason}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <select
                      value={overrides[c.id] ?? c.track}
                      onChange={(e) =>
                        setOverrides((prev) => ({
                          ...prev,
                          [c.id]: e.target.value as StudyTrack,
                        }))
                      }
                      aria-label={`Simuloi kurssin ${c.name} polku`}
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                    >
                      <option value="software">Ohjelmistokehitys</option>
                      <option value="digital">Digitaaliset palvelut</option>
                      <option value="shared">Yhteinen silta</option>
                      <option value="other">Muu / luokittelematon</option>
                    </select>
                  </td>
                </tr>
              ))}
              {filteredCourses.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Ei kursseja valitulla suodattimella.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
