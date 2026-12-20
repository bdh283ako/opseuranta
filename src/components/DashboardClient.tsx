"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
} from "recharts";
import { Award, BookCheck, Clock, Target, TrendingUp, CheckCircle2 } from "lucide-react";
import type {
  ModuleProgressItem,
  PaceForecast,
  PeriodCreditPoint,
  UpcomingWeekPoint,
} from "@/lib/analytics/study-metrics";

interface DashboardClientProps {
  degreeName: string;
  degreeTargetCredits: number;
  gpa: number | null;
  gradedCourseCount: number;
  moduleProgress: ModuleProgressItem[];
  periodStats: PeriodCreditPoint[];
  upcomingWeeklySchedule: UpcomingWeekPoint[];
  paceForecast: PaceForecast;
  thesisModel: string;
}

export function DashboardClient({
  degreeName,
  degreeTargetCredits,
  gpa,
  gradedCourseCount,
  moduleProgress,
  periodStats,
  upcomingWeeklySchedule,
  paceForecast,
  thesisModel: initialThesisModel,
}: DashboardClientProps) {
  const [bufferPct, setBufferPct] = useState(paceForecast.bufferPct);
  const [targetDate, setTargetDate] = useState(paceForecast.targetGraduationDate);
  const [thesisModel, setThesisModel] = useState(initialThesisModel);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Recalculate forecast dynamically when user adjusts buffer or target date
  const now = new Date();
  const targetDt = new Date(`${targetDate}T00:00:00Z`);
  const diffDays = Math.max(
    7,
    Math.ceil((targetDt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  );
  const weeksRemaining = Math.max(1, Math.round(diffDays / 7));
  const ownRemainingWithBuffer = Math.round(
    paceForecast.ownRemainingHoursBase * (1 + bufferPct / 100)
  );
  const ownWeeklyHours = Number((ownRemainingWithBuffer / weeksRemaining).toFixed(1));
  const officialWeeklyHours = Number(
    (paceForecast.officialRemainingHours / weeksRemaining).toFixed(1)
  );

  const hopsModules = moduleProgress.filter(
    (m) => m.includeInHops && m.parentId === null
  );
  const subModules = moduleProgress.filter(
    (m) => m.includeInHops && m.parentId !== null
  );
  const outsideHops = moduleProgress.find((m) => !m.includeInHops);

  const completionPct = Math.min(
    100,
    Math.round((paceForecast.completedHopsCredits / degreeTargetCredits) * 100)
  );

  const comparisonChartData = [
    {
      name: `Oma tahti`,
      Tunnit: ownRemainingWithBuffer,
      Viikkotahti: ownWeeklyHours,
    },
    {
      name: `Virallinen 27 h/op`,
      Tunnit: paceForecast.officialRemainingHours,
      Viikkotahti: officialWeeklyHours,
    },
  ];

  async function saveGoals() {
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/goals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personalBufferPct: bufferPct,
          targetGraduationDate: targetDate,
          thesisModel,
        }),
      });
      if (res.ok) {
        setSavedMsg("Tavoitteet tallennettu tietokantaan.");
      } else {
        setSavedMsg("Tallennus epäonnistui.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Opintojen tilannekuva</h1>
          <p className="text-sm text-slate-500">
            {degreeName} · Tavoite {degreeTargetCredits} op · Valmistuminen {targetDate}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800">
          <Target className="h-4 w-4" />
          <span>Valmiusaste {completionPct} % ({paceForecast.completedHopsCredits} / {degreeTargetCredits} op)</span>
        </div>
      </div>

      {paceForecast.completedHopsCredits === 0 &&
        paceForecast.totalStudyHours === 0 &&
        upcomingWeeklySchedule.length === 0 &&
        periodStats.length === 0 && (
        <section className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-indigo-950">
                Tervetuloa Opseurantaan! Aloita kytkemällä Haaga-Helian datalähteet
              </h2>
              <p className="mt-1 text-xs text-indigo-900">
                Tietokanta on vielä tyhjä. Voit tuoda Lukkarikoneen lukujärjestyksen, Moodlen
                määräajat tai Peppi-suoritusotteen turvallisesti ilman salasanojen tallennusta.
              </p>
            </div>
            <Link
              href="/aloitus"
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Avaa ohjattu kytkentä (/aloitus)
            </Link>
          </div>
        </section>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Suoritetut HOPS-op</span>
            <BookCheck className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {paceForecast.completedHopsCredits}
            </span>
            <span className="text-sm text-slate-500">/ {degreeTargetCredits} op</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Jäljellä {paceForecast.remainingHopsCredits} op (+ {outsideHops?.completedCredits ?? 0} op HOPS:n ulkop.)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Keskiarvo</span>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {gpa !== null ? gpa.toFixed(2).replace(".", ",") : "–"}
            </span>
            <span className="text-sm text-slate-500">/ 5,00</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Laskettu {gradedCourseCount} arvostellusta kurssista (H pois)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Kirjattu opiskeluaika</span>
            <Clock className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {paceForecast.totalStudyHours} h
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {paceForecast.activeStudyDays} opiskelupäivää · ka {paceForecast.avgHoursPerActiveDay} h/pv
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Oma tahti (h/op)</span>
            <TrendingUp className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {paceForecast.ownHoursPerCredit}
            </span>
            <span className="text-sm text-slate-500">h / op</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Jakaja {paceForecast.paceDenominatorCredits} op (ilman hyväksilukuja & harjoittelua)
          </div>
        </div>
      </div>

      {/* Interactive Pace Forecast + HOPS Modules */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tahdin ennuste: Oma vs. Virallinen (27 h/op)
              </h2>
              <p className="text-xs text-slate-500">
                Jäljellä {paceForecast.remainingHopsCredits} op · Aikaa {weeksRemaining} viikkoa
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
            <label className="text-xs text-slate-600">
              Lisävara (%)
              <input
                type="number"
                min={0}
                max={100}
                value={bufferPct}
                onChange={(e) => setBufferPct(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-sm font-medium text-slate-900 tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-600">
              Valmistumispäivä
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-sm font-medium text-slate-900 tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-600">
              Opinnäytetyömalli
              <select
                value={thesisModel}
                onChange={(e) => setThesisModel(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-base sm:text-sm font-medium text-slate-900"
              >
                <option value="new_10_plus_5op">Uusi 10 + 5 op</option>
                <option value="legacy_15op">Nykyinen 15 op</option>
                <option value="undecided">Avoin</option>
              </select>
            </label>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <div className="text-xs text-slate-600">
              Oma arvio:{" "}
              <strong className="text-indigo-700">
                {ownRemainingWithBuffer} h ({ownWeeklyHours} h/vko)
              </strong>{" "}
              vs. Virallinen:{" "}
              <strong className="text-slate-800">
                {paceForecast.officialRemainingHours} h ({officialWeeklyHours} h/vko)
              </strong>
            </div>
            <button
              type="button"
              onClick={saveGoals}
              disabled={saving}
              className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Tallennetaan..." : "Tallenna tavoite"}
            </button>
          </div>
          {savedMsg && (
            <p role="status" aria-live="polite" className="mt-1.5 flex items-center gap-1 text-xs text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> {savedMsg}
            </p>
          )}

          <div className="mt-4 h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonChartData} layout="vertical" margin={{ left: 4, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 12 }} />
                <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="Tunnit" fill="#4f46e5" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* HOPS Modules */}
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">HOPS-opintokokonaisuudet</h2>
          <p className="text-xs text-slate-500">
            Suoritettu (tummempi) + suunniteltu (vaaleampi) suhteessa tavoitteeseen
          </p>

          <div className="mt-4 space-y-4">
            {hopsModules.map((mod) => {
              const target = mod.targetCredits ?? 0;
              const donePct = target > 0 ? Math.min(100, (mod.completedCredits / target) * 100) : 0;
              const planPct =
                target > 0
                  ? Math.min(100 - donePct, (mod.plannedCredits / target) * 100)
                  : 0;
              const children = subModules.filter((s) => s.parentId === mod.id);

              return (
                <div key={mod.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800">{mod.name}</span>
                    <span className="text-xs font-medium text-slate-600">
                      {mod.completedCredits} / {target} op
                      {mod.plannedCredits > 0 && (
                        <span className="text-indigo-600"> (+{mod.plannedCredits} op suunn.)</span>
                      )}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 flex">
                    <div
                      className="bg-indigo-600 transition-all"
                      style={{ width: `${donePct}%` }}
                    />
                    <div
                      className="bg-indigo-200 transition-all"
                      style={{ width: `${planPct}%` }}
                    />
                  </div>
                  {children.length > 0 && (
                    <div className="grid grid-cols-1 gap-1 pl-3 pt-1 sm:grid-cols-2">
                      {children.map((ch) => (
                        <div key={ch.id} className="text-[11px] text-slate-500 flex justify-between">
                          <span className="truncate pr-2">{ch.name}</span>
                          <span className="font-medium text-slate-700 shrink-0">
                            {ch.completedCredits}/{ch.targetCredits ?? "–"} op
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {outsideHops && (
              <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600 flex justify-between">
                <span>{outsideHops.name}</span>
                <span className="font-semibold text-slate-800">
                  {outsideHops.completedCredits} op suoritettu · {outsideHops.plannedCredits} op suunniteltu
                </span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Period Credits & GPA Combo Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Opintopisteet ja arvosanakeskiarvo periodeittain
          </h2>
          <p className="text-xs text-slate-500">
            Kahden periodin kurssit (P5–6, P7–8) jaettu puoliksi (`credit_share = 0.5`). Keskiarvo vain numeroarvosanoista (1–5).
          </p>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={periodStats}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="code" tick={{ fontSize: 12 }} />
              <YAxis yAxisId="left" tick={{ fontSize: 12 }} label={{ value: "op", angle: -90, position: "insideLeft" }} />
              <YAxis yAxisId="right" orientation="right" domain={[1, 5]} tick={{ fontSize: 12 }} label={{ value: "KA", angle: 90, position: "insideRight" }} />
              <Tooltip />
              <Legend />
              <Bar yAxisId="left" dataKey="completedCredits" name="Suoritetut op" stackId="a" fill="#4f46e5" />
              <Bar yAxisId="left" dataKey="splitCredits" name="Jaetut 2-periodin op" stackId="a" fill="#0ea5e9" />
              <Bar yAxisId="left" dataKey="plannedCredits" name="Suunnitellut op" stackId="a" fill="#cbd5e1" />
              <Line yAxisId="right" type="monotone" dataKey="gpa" name="Keskiarvo (KA)" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {upcomingWeeklySchedule.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Tulevien viikkojen aikataulu & määräajat (Lukkarikone + Moodle)
            </h2>
            <p className="text-xs text-slate-500">
              Seuraavat 12 viikkoa: tulevat opetuskerrat ja palautukset lähteittäin.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={upcomingWeeklySchedule}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="lukkarikone"
                  name="Lukkarikone (tulevat)"
                  stackId="u"
                  fill="#4f46e5"
                />
                <Bar
                  dataKey="moodle"
                  name="Moodle (määräajat)"
                  stackId="u"
                  fill="#0d9488"
                />
                <Bar
                  dataKey="other"
                  name="Muut"
                  stackId="u"
                  fill="#94a3b8"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
}
