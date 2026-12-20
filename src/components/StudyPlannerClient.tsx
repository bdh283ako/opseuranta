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

function calcGpaAndCredits(
  list: TrackCourseInput[]
): { gpa: number | null; completedCredits: number } {
  let completedCredits = 0;
  const grades: number[] = [];

  for (const c of list) {
    if (c.status === "dropped" || c.archivedByPeppi) continue;
    const isDone = c.status === "completed" || c.status === "awaiting_grade";
    if (!isDone) continue;
    completedCredits += Number(c.credits) || 0;
    if (c.gradeNumeric !== null && c.gradeNumeric !== undefined) {
      grades.push(c.gradeNumeric);
    }
  }

  const gpa =
    grades.length > 0
      ? Number((grades.reduce((a, b) => a + b, 0) / grades.length).toFixed(2))
      : null;

  return {
    gpa,
    completedCredits: Math.round(completedCredits * 10) / 10,
  };
}

export function StudyPlannerClient({
  initialCourses,
}: StudyPlannerClientProps) {
  const [overrides, setOverrides] = useState<Record<string, StudyTrack>>({});
  const [gradeOverrides, setGradeOverrides] = useState<Record<string, string>>({});
  const [excludedIds, setExcludedIds] = useState<Record<string, boolean>>({});
  const [hypotheticals, setHypotheticals] = useState<TrackCourseInput[]>([]);
  const [filter, setFilter] = useState<TrackFilter>("all");

  // Custom scenario course form
  const [customName, setCustomName] = useState("");
  const [customCredits, setCustomCredits] = useState(5);
  const [customTrack, setCustomTrack] = useState<"software" | "digital" | "shared">("software");
  const [customGrade, setCustomGrade] = useState("5");

  const baselineStats = useMemo(
    () => calcGpaAndCredits(initialCourses),
    [initialCourses]
  );

  const mergedCourses = useMemo(() => {
    const combined = [...initialCourses, ...hypotheticals].filter(
      (c) => !excludedIds[c.id]
    );
    return combined.map((c) => {
      const nextTrack = overrides[c.id] ?? c.trackOverride;
      const gradeVal = gradeOverrides[c.id];
      if (!gradeVal) {
        return nextTrack ? { ...c, trackOverride: nextTrack } : c;
      }
      const num = /^[1-5]$/.test(gradeVal) ? Number(gradeVal) : null;
      return {
        ...c,
        trackOverride: nextTrack,
        status: "completed",
        gradeNumeric: num,
        gradeLabel: gradeVal,
      };
    });
  }, [initialCourses, hypotheticals, excludedIds, overrides, gradeOverrides]);

  const scenarioStats = useMemo(
    () => calcGpaAndCredits(mergedCourses),
    [mergedCourses]
  );

  const report = useMemo(
    () => computeTrackAlignment(mergedCourses),
    [mergedCourses]
  );

  const filteredCourses = useMemo(() => {
    const visibleAll = [...initialCourses, ...hypotheticals].filter(
      (c) => c.status !== "dropped" && !c.archivedByPeppi
    );
    const reportById = new Map(report.courses.map((c) => [c.id, c]));

    return visibleAll
      .map((c) => {
        const classified = reportById.get(c.id);
        if (classified) return { ...classified, excluded: false };
        return {
          ...c,
          track: (overrides[c.id] ?? c.trackOverride ?? "other") as StudyTrack,
          reason: "Poistettu skenaariosta",
          isCompleted: false,
          isPlanned: false,
          excluded: true,
        };
      })
      .filter((c) => filter === "all" || c.track === filter);
  }, [initialCourses, hypotheticals, report.courses, filter, overrides]);

  function addHypothetical(
    track: "software" | "digital" | "shared",
    name?: string,
    credits = 5,
    grade = ""
  ) {
    const idx = hypotheticals.length + 1;
    const defaultNames: Record<"software" | "digital" | "shared", string> = {
      software: `Skenaariokurssi: Ohjelmistokehitys #${idx}`,
      digital: `Skenaariokurssi: Digipalvelut #${idx}`,
      shared: `Skenaariokurssi: Front End / Web #${idx}`,
    };
    const num = /^[1-5]$/.test(grade) ? Number(grade) : null;
    setHypotheticals((prev) => [
      ...prev,
      {
        id: `sim-${Date.now()}-${idx}`,
        courseCode: `SIM-${credits}OP`,
        name: name?.trim() || defaultNames[track],
        credits,
        status: grade ? "completed" : "planned",
        moduleName: "Skenaario",
        externalSource: "SIMULATION",
        trackOverride: track,
        gradeNumeric: num,
        gradeLabel: grade || null,
      },
    ]);
  }

  function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    addHypothetical(customTrack, customName, Number(customCredits) || 5, customGrade);
    setCustomName("");
  }

  function resetSimulation() {
    setOverrides({});
    setGradeOverrides({});
    setExcludedIds({});
    setHypotheticals([]);
  }

  const gradeChangeCount = Object.values(gradeOverrides).filter(Boolean).length;
  const hasSimulation =
    Object.keys(overrides).length > 0 ||
    gradeChangeCount > 0 ||
    Object.values(excludedIds).some(Boolean) ||
    hypotheticals.length > 0;

  const gpaDelta =
    baselineStats.gpa !== null && scenarioStats.gpa !== null
      ? Number((scenarioStats.gpa - baselineStats.gpa).toFixed(2))
      : null;
  const creditsDelta = Number(
    (scenarioStats.completedCredits - baselineStats.completedCredits).toFixed(1)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Scale className="h-6 w-6 text-indigo-600" />
            Skenaariot & Suuntautumismallinnus
          </h1>
          <p className="text-sm text-slate-600">
            Mallinna uusintatenttejä, arvosanakorotuksia ja kurssivalintoja selaimessa
            koskematta viralliseen tietokantaan.
          </p>
        </div>

        {hasSimulation && (
          <button
            type="button"
            onClick={resetSimulation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Nollaa skenaario
          </button>
        )}
      </div>

      {/* Skenaariovaikutus-KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Keskiarvo (KA · 1–5)</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {scenarioStats.gpa !== null ? scenarioStats.gpa.toFixed(2) : "—"}
            </span>
            {gpaDelta !== null && gpaDelta !== 0 && (
              <span
                className={`text-xs font-semibold ${
                  gpaDelta > 0 ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {gpaDelta > 0 ? `+${gpaDelta.toFixed(2)}` : gpaDelta.toFixed(2)} (nykyinen{" "}
                {baselineStats.gpa?.toFixed(2)})
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Suoritetut opintopisteet</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {scenarioStats.completedCredits} op
            </span>
            {creditsDelta !== 0 && (
              <span className="text-xs font-semibold text-indigo-700">
                {creditsDelta > 0 ? `+${creditsDelta}` : creditsDelta} op
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Skenaariomuutokset</div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {gradeChangeCount} arvosanamuutosta · {hypotheticals.length} lisättyä kurssia
          </div>
        </div>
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
        <div className="rounded-xl border border-indigo-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Ohjelmistokehitys</h2>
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
                {report.software.sharedCompleted + report.software.sharedPlanned} op
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">30 op suuntautumisraja</span>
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
              <span className="text-slate-600">60 op syvä profiili</span>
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

        <div className="rounded-xl border border-teal-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Digitaaliset palvelut</h2>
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
                {report.digital.sharedCompleted + report.digital.sharedPlanned} op
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">30 op suuntautumisraja</span>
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
              <span className="text-slate-600">60 op syvä profiili</span>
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

      {/* Lisää skenaariokurssi */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Lisää kuvitteellinen kurssi skenaarioon (ei muokkaa kantaa)
            </h2>
            <p className="text-xs text-slate-500">
              Kokeile nopeasti +5 op kursseilla tai lisää oma kurssi arvosanatavoitteineen.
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

        <form onSubmit={handleAddCustom} className="grid grid-cols-1 gap-2 sm:grid-cols-6 pt-2 border-t border-slate-100">
          <input
            type="text"
            placeholder="Kurssin nimi skenaariossa..."
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-2"
          />
          <input
            type="number"
            min={1}
            max={30}
            value={customCredits}
            onChange={(e) => setCustomCredits(Number(e.target.value) || 5)}
            aria-label="Opintopisteet"
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          <select
            value={customTrack}
            onChange={(e) =>
              setCustomTrack(e.target.value as "software" | "digital" | "shared")
            }
            aria-label="Suuntautuminen"
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
          >
            <option value="software">Ohjelmistokehitys</option>
            <option value="digital">Digitaaliset palvelut</option>
            <option value="shared">Yhteinen silta</option>
          </select>
          <select
            value={customGrade}
            onChange={(e) => setCustomGrade(e.target.value)}
            aria-label="Arvosana"
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
          >
            <option value="">Suunniteltu (ei arvosanaa)</option>
            <option value="5">Arvosana 5</option>
            <option value="4">Arvosana 4</option>
            <option value="3">Arvosana 3</option>
            <option value="2">Arvosana 2</option>
            <option value="1">Arvosana 1</option>
            <option value="H">Hyväksytty (H)</option>
          </select>
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Lisää skenaarioon
          </button>
        </form>
      </div>

      {/* Kurssitaulukko */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Kurssit & uusintatenttimallinnus ({filteredCourses.length} kpl)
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

        <div className="divide-y divide-slate-100 md:hidden">
          {filteredCourses.map((c) => {
            const origGrade =
              c.gradeLabel ??
              (c.gradeNumeric !== null && c.gradeNumeric !== undefined
                ? String(c.gradeNumeric)
                : "—");
            return (
              <div
                key={c.id}
                className={`p-4 space-y-2.5 ${c.excluded ? "bg-slate-50/50 opacity-50" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={!excludedIds[c.id]}
                    onChange={(e) =>
                      setExcludedIds((prev) => ({
                        ...prev,
                        [c.id]: !e.target.checked,
                      }))
                    }
                    aria-label={`Sisällytä ${c.name} skenaarioon`}
                    className="mt-1 h-4 w-4 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {c.courseCode || "—"} · {c.credits} op · Nykyinen: {origGrade}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={gradeOverrides[c.id] ?? ""}
                    onChange={(e) =>
                      setGradeOverrides((prev) => ({
                        ...prev,
                        [c.id]: e.target.value,
                      }))
                    }
                    aria-label={`Skenaarioarvosana kurssille ${c.name}`}
                    className="min-h-10 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-base sm:text-xs text-slate-700"
                  >
                    <option value="">Uusinta: Ennallaan</option>
                    <option value="5">Arvosana 5</option>
                    <option value="4">Arvosana 4</option>
                    <option value="3">Arvosana 3</option>
                    <option value="2">Arvosana 2</option>
                    <option value="1">Arvosana 1</option>
                    <option value="H">H</option>
                  </select>
                  <select
                    value={overrides[c.id] ?? c.track}
                    onChange={(e) =>
                      setOverrides((prev) => ({
                        ...prev,
                        [c.id]: e.target.value as StudyTrack,
                      }))
                    }
                    aria-label={`Simuloi kurssin ${c.name} polku`}
                    className="min-h-10 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-base sm:text-xs text-slate-700"
                  >
                    <option value="software">Ohjelmistokehitys</option>
                    <option value="digital">Digitaaliset palvelut</option>
                    <option value="shared">Yhteinen silta</option>
                    <option value="other">Muu</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Mukana</th>
                <th className="px-3 py-2.5 font-semibold">Koodi</th>
                <th className="px-3 py-2.5 font-semibold">Kurssi</th>
                <th className="px-3 py-2.5 font-semibold">OP</th>
                <th className="px-3 py-2.5 font-semibold">Nykyinen</th>
                <th className="px-3 py-2.5 font-semibold">Skenaario / Uusinta</th>
                <th className="px-3 py-2.5 font-semibold">Polku & syy</th>
                <th className="px-3 py-2.5 font-semibold">Simuloi polku</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCourses.map((c) => {
                const isSimGrade = Boolean(gradeOverrides[c.id]);
                const origGrade =
                  c.gradeLabel ??
                  (c.gradeNumeric !== null && c.gradeNumeric !== undefined
                    ? String(c.gradeNumeric)
                    : "—");

                return (
                  <tr
                    key={c.id}
                    className={
                      c.excluded
                        ? "bg-slate-50/50 opacity-50"
                        : "hover:bg-slate-50/70"
                    }
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={!excludedIds[c.id]}
                        onChange={(e) =>
                          setExcludedIds((prev) => ({
                            ...prev,
                            [c.id]: !e.target.checked,
                          }))
                        }
                        aria-label={`Sisällytä ${c.name} skenaarioon`}
                      />
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">
                      {c.courseCode || "—"}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {c.name}
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {c.credits} op
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">
                      {origGrade}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={gradeOverrides[c.id] ?? ""}
                        onChange={(e) =>
                          setGradeOverrides((prev) => ({
                            ...prev,
                            [c.id]: e.target.value,
                          }))
                        }
                        aria-label={`Skenaarioarvosana kurssille ${c.name}`}
                        className={`rounded border px-2 py-1 text-[11px] ${
                          isSimGrade
                            ? "border-indigo-400 bg-indigo-50 font-semibold text-indigo-800"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        <option value="">Ennallaan</option>
                        <option value="5">5</option>
                        <option value="4">4</option>
                        <option value="3">3</option>
                        <option value="2">2</option>
                        <option value="1">1</option>
                        <option value="H">H</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${TRACK_BADGE_CLASSES[c.track]}`}
                      >
                        {TRACK_LABELS[c.track]}
                      </span>
                      <span className="ml-2 text-[11px] text-slate-500">
                        {c.reason}
                      </span>
                    </td>
                    <td className="px-3 py-2">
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
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
