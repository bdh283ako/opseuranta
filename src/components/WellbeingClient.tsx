"use client";

import { useEffect, useState, useCallback } from "react";
import { Lock, Unlock, ShieldCheck, Plus } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { usePrivacy } from "./PrivacyContext";

interface CheckinRow {
  checkinDate: string;
  sleepHours: string | null;
  sleepNote: string | null;
  studyNote: string | null;
  exerciseOutdoor: string | null;
  exerciseGym: string | null;
  eventsNote: string | null;
  sourceSheet: string | null;
}

interface MoodRow {
  id: string;
  checkinDate: string;
  moodScore: number;
  timeOfDay: string | null;
  note: string | null;
}

export function WellbeingClient() {
  const { isWellbeingUnlocked, unlockWellbeing, lockWellbeing } = usePrivacy();
  const [loading, setLoading] = useState(false);
  const [checkins, setCheckins] = useState<CheckinRow[]>([]);
  const [moods, setMoods] = useState<MoodRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Quick form
  const todayISO = new Date().toISOString().slice(0, 10);
  const [checkinDate, setCheckinDate] = useState(todayISO);
  const [moodScore, setMoodScore] = useState(1);
  const [timeOfDay, setTimeOfDay] = useState("ilta");
  const [moodNote, setMoodNote] = useState("");
  const [sleepHours, setSleepHours] = useState("");
  const [eventsNote, setEventsNote] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!isWellbeingUnlocked) {
      setCheckins([]);
      setMoods([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/wellbeing", {
        headers: { "X-Wellbeing-Access": "unlocked" },
        cache: "no-store",
      });
      if (!res.ok) {
        setError("Hyvinvointidatan lataus estetty.");
        return;
      }
      const data = await res.json();
      setCheckins(data.checkins ?? []);
      setMoods(data.moods ?? []);
    } finally {
      setLoading(false);
    }
  }, [isWellbeingUnlocked]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isWellbeingUnlocked) return;
    setSaving(true);
    try {
      const res = await fetch("/api/wellbeing", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Wellbeing-Access": "unlocked",
        },
        body: JSON.stringify({
          checkinDate,
          moodScore: Number(moodScore),
          timeOfDay: timeOfDay || null,
          moodNote: moodNote || null,
          sleepHours: sleepHours ? Number(sleepHours) : null,
          eventsNote: eventsNote || null,
        }),
      });
      if (res.ok) {
        setMoodNote("");
        setEventsNote("");
        await loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  if (!isWellbeingUnlocked) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs mt-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          Hyvinvointi- ja vireysdata on suojattu
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Henkilökohtainen mielialapäiväkirja (GDPR Art. 9) on eristetty omaan{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">wellbeing</code>
          -tietokantaskeemaan eikä sitä ladata tai näytetä oletuksena.
        </p>
        <button
          type="button"
          onClick={unlockWellbeing}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Unlock className="h-4 w-4" />
          Avaa yksityisyystila tähän istuntoon
        </button>
      </div>
    );
  }

  // Daily average mood for chart
  const moodByDate = new Map<string, number[]>();
  for (const m of moods) {
    const arr = moodByDate.get(m.checkinDate) ?? [];
    arr.push(m.moodScore);
    moodByDate.set(m.checkinDate, arr);
  }
  const chartData = Array.from(moodByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, scores]) => ({
      date,
      keskiarvo: Number(
        (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)
      ),
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hyvinvointi ja vireys</h1>
          <p className="text-sm text-slate-500">
            Eristetty <code className="text-xs">wellbeing</code>-skeema ·{" "}
            {checkins.length} päiväkirjausta · {moods.length} mielialamerkintää
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 border border-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Cache-Control: no-store
          </span>
          <button
            type="button"
            onClick={lockWellbeing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Lock className="h-3.5 w-3.5" />
            Lukitse näkymä
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Mood chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          Mielialan kehitys (-5 … +5)
        </h2>
        <div className="mt-4 h-64 w-full">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              Ladataan...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={[-5, 5]} ticks={[-5, -3, 0, 3, 5]} tick={{ fontSize: 12 }} />
                <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="keskiarvo"
                  name="Päivän vireys (ka)"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Quick Check-in */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Plus className="h-4 w-4 text-indigo-600" />
          Uusi vireys- / päivämerkintä
        </h2>
        <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-6">
          <label className="text-xs text-slate-600">
            Päivämäärä
            <input
              type="date"
              required
              value={checkinDate}
              onChange={(e) => setCheckinDate(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600">
            Mieliala (-5…+5)
            <input
              type="number"
              min={-5}
              max={5}
              required
              value={moodScore}
              onChange={(e) => setMoodScore(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600">
            Vuorokaudenaika
            <input
              type="text"
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600">
            Uni (h)
            <input
              type="number"
              step="0.25"
              min={0}
              max={24}
              value={sleepHours}
              onChange={(e) => setSleepHours(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 sm:col-span-2">
            Mielialahuomio
            <input
              type="text"
              value={moodNote}
              onChange={(e) => setMoodNote(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 sm:col-span-5">
            Päivän tapahtumat / muistiinpano
            <input
              type="text"
              value={eventsNote}
              onChange={(e) => setEventsNote(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Tallennetaan..." : "Tallenna"}
            </button>
          </div>
        </form>
      </section>

      {/* Recent entries */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Viimeisimmät merkinnät</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Pvm</th>
                <th className="px-4 py-2.5">Pisteet</th>
                <th className="px-4 py-2.5">Kuvaus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {moods.slice(0, 40).map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2 font-mono text-xs">{m.checkinDate}</td>
                  <td className="px-4 py-2 font-semibold">
                    {m.moodScore > 0 ? `+${m.moodScore}` : m.moodScore}
                  </td>
                  <td className="px-4 py-2 text-slate-700">{m.note ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
