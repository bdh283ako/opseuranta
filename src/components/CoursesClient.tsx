"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, Filter, Lock, Scale } from "lucide-react";

interface CourseItem {
  id: string;
  courseCode: string | null;
  name: string;
  institution: string;
  moduleId: string | null;
  moduleName: string | null;
  status: string;
  plannedYear: number | null;
  deliveryMode: string | null;
  isCreditTransfer: boolean;
  isOutsideHops: boolean;
  enrollmentStatus: string | null;
  credits: string;
  gradeNumeric: number | null;
  gradeLabel: string | null;
  notes: string | null;
  archivedByPeppi?: boolean;
}

interface ModuleOption {
  id: string;
  name: string;
}

const STATUS_LABELS: Record<string, string> = {
  completed: "Suoritettu",
  awaiting_grade: "Odottaa arviointia",
  in_progress: "Käynnissä",
  enrolled: "Ilmoittauduttu",
  planned: "Suunniteltu",
  backlog: "Ajoittamaton (Backlog)",
  dropped: "Keskeytetty",
};

const STATUS_COLORS: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-800",
  awaiting_grade: "bg-sky-100 text-sky-800",
  in_progress: "bg-indigo-100 text-indigo-800",
  enrolled: "bg-amber-100 text-amber-800",
  planned: "bg-slate-100 text-slate-700",
  backlog: "bg-purple-100 text-purple-800",
  dropped: "bg-rose-100 text-rose-800",
};

export function CoursesClient({
  initialCourses,
  modules,
}: {
  initialCourses: CourseItem[];
  modules: ModuleOption[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [instFilter, setInstFilter] = useState("all");
  const [showMoodleHistory, setShowMoodleHistory] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  // Add form state
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newInst, setNewInst] = useState("Haaga-Helia");
  const [newCredits, setNewCredits] = useState(5);
  const [newStatus, setNewStatus] = useState("planned");
  const [newModuleId, setNewModuleId] = useState("");
  const [newYear, setNewYear] = useState("2027");
  const [saving, setSaving] = useState(false);

  const institutions = useMemo(
    () => Array.from(new Set(initialCourses.map((c) => c.institution))).sort(),
    [initialCourses]
  );

  const archivedCount = useMemo(
    () => initialCourses.filter((c) => c.archivedByPeppi).length,
    [initialCourses]
  );

  const filtered = useMemo(() => {
    return initialCourses.filter((c) => {
      if (!showMoodleHistory && c.archivedByPeppi) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (instFilter !== "all" && c.institution !== instFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          c.name.toLowerCase().includes(q) ||
          (c.courseCode ?? "").toLowerCase().includes(q) ||
          (c.moduleName ?? "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [initialCourses, statusFilter, instFilter, search, showMoodleHistory]);

  const totalFilteredCredits = filtered.reduce((sum, c) => sum + Number(c.credits), 0);

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          courseCode: newCode || null,
          institution: newInst,
          credits: Number(newCredits),
          status: newStatus,
          moduleId: newModuleId || null,
          plannedYear: newYear ? Number(newYear) : null,
        }),
      });
      if (res.ok) {
        setNewName("");
        setNewCode("");
        setShowAdd(false);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kurssit ja HOPS</h1>
          <p className="text-sm text-slate-500">
            Näytetään {filtered.length} kurssia ({totalFilteredCredits.toFixed(1)} op)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          aria-expanded={showAdd}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Lisää kurssi
        </button>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          Viralliset tilat ja arvosanat tulevat tietolähteistä (read-only).
        </span>
        <Link
          href="/suunnittelu"
          className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 hover:text-indigo-800"
        >
          <Scale className="h-3.5 w-3.5" />
          Haluatko mallintaa uusintatenttiä tai kurssivalintoja? → Avaa Skenaariot
        </Link>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreateCourse}
          className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 grid grid-cols-1 gap-3 sm:grid-cols-6"
        >
          <label className="text-xs text-slate-700 sm:col-span-2">
            Kurssin nimi *
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-700">
            Kurssikoodi
            <input
              type="text"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-700">
            Oppilaitos
            <input
              type="text"
              value={newInst}
              onChange={(e) => setNewInst(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-700">
            Opintopisteet
            <input
              type="number"
              min={0}
              max={60}
              step={0.5}
              value={newCredits}
              onChange={(e) => setNewCredits(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-700">
            Tila
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-700 sm:col-span-3">
            HOPS-kokonaisuus
            <select
              value={newModuleId}
              onChange={(e) => setNewModuleId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="">– Valitse –</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-700">
            Suunniteltu vuosi
            <input
              type="number"
              value={newYear}
              onChange={(e) => setNewYear(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Tallennetaan..." : "Tallenna kurssi"}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              Peruuta
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Hae kurssia, koodia tai kokonaisuutta..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
          >
            <option value="all">Kaikki tilat</option>
            {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <select
            value={instFilter}
            onChange={(e) => setInstFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
          >
            <option value="all">Kaikki oppilaitokset</option>
            {institutions.map((inst) => (
              <option key={inst} value={inst}>
                {inst}
              </option>
            ))}
          </select>
          {archivedCount > 0 && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showMoodleHistory}
                onChange={(e) => setShowMoodleHistory(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Näytä Moodle-historia ({archivedCount})</span>
            </label>
          )}
        </div>
      </div>

      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {filtered.map((c) => (
          <article
            key={c.id}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-sm text-slate-900">{c.name}</div>
                <div className="text-xs text-slate-500">
                  {c.courseCode ?? "–"} · {c.institution}
                </div>
              </div>
              <span className="shrink-0 font-bold text-sm text-slate-900 tabular-nums">
                {Number(c.credits)} op
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                  STATUS_COLORS[c.status] ?? "bg-slate-100 text-slate-700"
                }`}
              >
                <Lock className="h-3 w-3 opacity-60" />
                {STATUS_LABELS[c.status] ?? c.status}
              </span>
              <span className="text-xs font-semibold text-slate-800 tabular-nums">
                Arvosana: {c.gradeLabel ?? (c.gradeNumeric !== null ? String(c.gradeNumeric) : "–")}
              </span>
            </div>
            {c.enrollmentStatus && (
              <div className="text-xs text-slate-500">{c.enrollmentStatus}</div>
            )}
          </article>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kurssi</th>
                <th className="px-4 py-3">Oppilaitos</th>
                <th className="px-4 py-3">Kokonaisuus</th>
                <th className="px-4 py-3">op</th>
                <th className="px-4 py-3">Tila</th>
                <th className="px-4 py-3">Arvosana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      {c.courseCode ?? "–"}
                      {c.deliveryMode ? ` · ${c.deliveryMode}` : ""}
                      {c.plannedYear ? ` · ${c.plannedYear}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{c.institution}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    {c.moduleName ?? "–"}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">
                    {Number(c.credits)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        STATUS_COLORS[c.status] ?? "bg-slate-100 text-slate-700"
                      }`}
                    >
                      <Lock className="h-3 w-3 opacity-60" />
                      {STATUS_LABELS[c.status] ?? c.status}
                    </span>
                    {c.enrollmentStatus && (
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {c.enrollmentStatus}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-xs font-semibold text-slate-800">
                    {c.gradeLabel ?? (c.gradeNumeric !== null ? String(c.gradeNumeric) : "–")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
