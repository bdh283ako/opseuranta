"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Plus, Clock } from "lucide-react";
import type {
  EstimatedMonthlyWorkloadPoint,
  MonthlyTimePoint,
  UpcomingWeekPoint,
  WeeklyTimePoint,
} from "@/lib/analytics/study-metrics";

interface SessionRow {
  id: string;
  studyDate: string;
  startedAt: string | null;
  endedAt: string | null;
  durationMinutes: number;
  courseId: string | null;
  courseName: string | null;
  topic: string | null;
  countsAsStudy: boolean;
  exclusionReason: string | null;
}

interface CourseOption {
  id: string;
  name: string;
}

interface TimeTrackingClientProps {
  monthlySeries: MonthlyTimePoint[];
  weeklySeries: WeeklyTimePoint[];
  estimatedMonthlyWorkload: EstimatedMonthlyWorkloadPoint[];
  upcomingWeeklySchedule: UpcomingWeekPoint[];
  recentSessions: SessionRow[];
  courseOptions: CourseOption[];
  totalStudyHours: number;
  activeStudyDays: number;
  avgHoursPerActiveDay: number;
}

export function TimeTrackingClient({
  monthlySeries,
  weeklySeries,
  estimatedMonthlyWorkload,
  upcomingWeeklySchedule,
  recentSessions,
  courseOptions,
  totalStudyHours,
  activeStudyDays,
  avgHoursPerActiveDay,
}: TimeTrackingClientProps) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<"monthly" | "weekly">("monthly");

  const todayISO = new Date().toISOString().slice(0, 10);
  const [studyDate, setStudyDate] = useState(todayISO);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [startedAt, setStartedAt] = useState("");
  const [endedAt, setEndedAt] = useState("");
  const [topic, setTopic] = useState("");
  const [courseId, setCourseId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleAddSession(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studyDate,
          durationMinutes: Number(durationMinutes),
          startedAt: startedAt || null,
          endedAt: endedAt || null,
          topic: topic || null,
          courseId: courseId || null,
          countsAsStudy: true,
        }),
      });
      if (res.ok) {
        setTopic("");
        setFeedback("Opiskelusessio kirjattu.");
        router.refresh();
      } else {
        setFeedback("Kirjaus epäonnistui.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Opiskelun ajankäyttö</h1>
          <p className="text-sm text-slate-500">
            Yhteensä <strong>{totalStudyHours} h</strong> · {activeStudyDays} opiskelupäivää · keskiarvo{" "}
            <strong>{avgHoursPerActiveDay} h/pv</strong>
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setViewMode("monthly")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === "monthly" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Kuukausittain
          </button>
          <button
            type="button"
            onClick={() => setViewMode("weekly")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === "weekly" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Viikoittain
          </button>
        </div>
      </div>

      {/* Chart */}
      <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {viewMode === "monthly"
                ? "Kuukausitunnit ja päivämediaani"
                : "Viikkotunnit ja viikon päivämediaani"}
            </h2>
            <p className="text-xs text-slate-500">
              Pylväät = tunnit yhteensä · Viiva = mediaani h / opiskelupäivä (0-päivät pois)
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> &lt;2 h
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> 2–4,5 h
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> 4,5–7 h
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> &gt;7 h
            </span>
          </div>
        </div>

        {monthlySeries.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
            Peppi, Moodle ja Lukkarikone eivät kerro toteutuneita opiskelutunteja — ne näkyvät
            vasta kun kirjaat sessioita alla olevalla lomakkeella. Alla näet kuitenkin Pepin
            suorituskuorman (laskennallinen 27 h/op) ja tulevien viikkojen kalenterikuorman.
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={viewMode === "monthly" ? monthlySeries : weeklySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 12 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar yAxisId="left" dataKey="hours" name="Opiskelutunnit (h)" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="medianHoursPerDay"
                  name="Mediaani h / opiskelupäivä"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {estimatedMonthlyWorkload.length > 0 && (
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Suorituskuorma kuukausittain (Peppi · laskennallinen 27 h/op)
            </h2>
            <p className="text-xs text-slate-500">
              Arvioitu työmäärä suorituspäivämäärien perusteella (ei korvaa omia tuntikirjauksia).
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={estimatedMonthlyWorkload}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 12 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar
                  yAxisId="left"
                  dataKey="estimatedHours"
                  name="Laskennallinen kuorma (h)"
                  fill="#0ea5e9"
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="credits"
                  name="Suoritetut op"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {upcomingWeeklySchedule.length > 0 && (
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Tulevien viikkojen kalenterikuorma (Lukkarikone + Moodle)
            </h2>
            <p className="text-xs text-slate-500">
              Seuraavat 12 viikkoa: tulevat opetuskerrat ja määräajat lähteittäin.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={upcomingWeeklySchedule}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="lukkarikone" name="Lukkarikone (tulevat)" stackId="u" fill="#4f46e5" />
                <Bar dataKey="moodle" name="Moodle (määräajat)" stackId="u" fill="#0d9488" />
                <Bar dataKey="other" name="Muut" stackId="u" fill="#94a3b8" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Quick Add Session */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Plus className="h-4 w-4 text-indigo-600" />
          Kirjaa uusi opiskelusessio
        </h2>
        <form onSubmit={handleAddSession} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-6">
          <label className="text-xs text-slate-600">
            Päivämäärä
            <input
              type="date"
              required
              value={studyDate}
              onChange={(e) => setStudyDate(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600">
            Kesto (min)
            <input
              type="number"
              required
              min={1}
              max={1440}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600">
            Alkoi (valinn.)
            <input
              type="time"
              value={startedAt}
              onChange={(e) => setStartedAt(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600">
            Loppui (valinn.)
            <input
              type="time"
              value={endedAt}
              onChange={(e) => setEndedAt(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 sm:col-span-2">
            Kurssi (valinnainen)
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            >
              <option value="">– Ei linkitettyä kurssia –</option>
              {courseOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-600 sm:col-span-5">
            Aihe / kuvaus
            <input
              type="text"
              placeholder="esim. Tekoälyagentit harjoitustyö"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? "Tallennetaan..." : "Lisää"}
            </button>
          </div>
        </form>
        {feedback && <p className="mt-2 text-xs text-emerald-700">{feedback}</p>}
      </section>

      {/* Recent Sessions Table */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Clock className="h-4 w-4 text-slate-500" />
            Viimeisimmät kirjaukset ({recentSessions.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Pvm</th>
                <th className="px-4 py-2.5">Aika</th>
                <th className="px-4 py-2.5">Kesto</th>
                <th className="px-4 py-2.5">Aihe / Kurssi</th>
                <th className="px-4 py-2.5">Huomio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentSessions.map((s) => (
                <tr key={s.id} className={s.countsAsStudy ? "" : "bg-slate-50 text-slate-400"}>
                  <td className="px-4 py-2 font-mono text-xs">{s.studyDate}</td>
                  <td className="px-4 py-2 text-xs text-slate-500">
                    {s.startedAt && s.endedAt
                      ? `${s.startedAt.slice(0, 5)}–${s.endedAt.slice(0, 5)}`
                      : "Vain kesto"}
                  </td>
                  <td className="px-4 py-2 font-medium">{s.durationMinutes} min</td>
                  <td className="px-4 py-2">
                    <div>{s.topic ?? "–"}</div>
                    {s.courseName && (
                      <div className="text-xs text-indigo-600">{s.courseName}</div>
                    )}
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {!s.countsAsStudy && (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800">
                        {s.exclusionReason ?? "Ei lasketa opiskeluksi"}
                      </span>
                    )}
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
