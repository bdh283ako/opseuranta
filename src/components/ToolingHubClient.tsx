"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ExternalLink,
  Layers,
  Lock,
  Newspaper,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import {
  OPSEURANTA_STACK,
  SOVEREIGNTY_META,
  STUDENT_PERKS,
  TOOLING_FEED,
  type PerkCategory,
  type PerkStatus,
} from "@/data/vibecoding-tooling";
import { EuSovereigntyMap } from "@/components/EuSovereigntyMap";

interface RenewalRecord {
  active: boolean;
  renewalDate: string; // YYYY-MM-DD
}

const RENEWAL_STORAGE_KEY = "opseuranta_perk_renewals_v1";

const STATUS_META: Record<PerkStatus, { label: string; className: string }> = {
  active: {
    label: "Voimassa",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  limited: {
    label: "Rajoitettu / muuttunut",
    className: "border-amber-300 bg-amber-50 text-amber-900",
  },
  discontinued: {
    label: "Lopetettu",
    className: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

const CATEGORY_LABELS: Record<"all" | PerkCategory, string> = {
  all: "Kaikki",
  ai: "AI & koodaus",
  cloud: "Pilvi & infra",
  ide: "IDE",
  design: "Design",
};

function daysUntil(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate}T00:00:00`);
  return Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function ToolingHubClient({
  isAuthenticated,
}: {
  isAuthenticated: boolean;
}) {
  const [category, setCategory] = useState<"all" | PerkCategory>("all");
  const [renewals, setRenewals] = useState<Record<string, RenewalRecord>>({});

  // AI research state (authenticated only)
  const [aiTopic, setAiTopic] = useState("AMK-opiskelijaedut & EU-suvereniteetti");
  const [aiContext, setAiContext] = useState("");
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    try {
      const raw = localStorage.getItem(RENEWAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, RenewalRecord>;
        if (parsed && typeof parsed === "object") setRenewals(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, [isAuthenticated]);

  function updateRenewal(id: string, patch: Partial<RenewalRecord>) {
    setRenewals((prev) => {
      const next = {
        ...prev,
        [id]: {
          active: prev[id]?.active ?? false,
          renewalDate: prev[id]?.renewalDate ?? "",
          ...patch,
        },
      };
      try {
        localStorage.setItem(RENEWAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  const expiringAlerts = useMemo(() => {
    if (!isAuthenticated) return [];
    const alerts: Array<{ id: string; name: string; days: number }> = [];
    for (const perk of STUDENT_PERKS) {
      const rec = renewals[perk.id];
      if (!rec?.active || !rec.renewalDate) continue;
      const days = daysUntil(rec.renewalDate);
      if (days !== null && days <= 45) {
        alerts.push({ id: perk.id, name: perk.name, days });
      }
    }
    return alerts.toSorted((a, b) => a.days - b.days);
  }, [isAuthenticated, renewals]);

  const filteredPerks = useMemo(() => {
    if (category === "all") return STUDENT_PERKS;
    return STUDENT_PERKS.filter((p) => p.category === category);
  }, [category]);

  async function runAiResearch(topic: string, question: string, context = "") {
    if (!isAuthenticated || !question.trim()) return;
    setAiTopic(topic);
    setAiQuestion(question);
    setAiContext(context);
    setAiBusy(true);
    setAiError(null);
    setAiReply(null);

    try {
      const res = await fetch("/api/ai/tooling-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, question, context }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAiError(data.error ?? "AI-tutkimushaku epäonnistui.");
        return;
      }
      setAiReply(String(data.reply ?? ""));
    } catch {
      setAiError("Yhteysvirhe AI-tutkimushaussa.");
    } finally {
      setAiBusy(false);
    }
  }

  function openAiPreset(topic: string, question: string, context = "") {
    setAiTopic(topic);
    setAiQuestion(question);
    setAiContext(context);
    document
      .getElementById("ai-research-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
            <Sparkles className="h-3.5 w-3.5" />
            Julkinen tietopankki · AMK (UAS)
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Vibekoodaus, opiskelijaedut &amp; EU-suvereniteetti
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl">
            Ajankohtainen kooste AMK-opiskelijoiden AI- ja kehitystyökaluista, EU-konesalien
            todellisista eroista sekä siitä, millä stackilla Opseuranta on rakennettu.
          </p>
        </div>

        <div className="shrink-0">
          {isAuthenticated ? (
            <span className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              Kirjautunut · AI-haku &amp; muistutukset päällä
            </span>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5" />
              Kirjaudu AI-hakuun &amp; uusintavaroituksiin
            </Link>
          )}
        </div>
      </header>

      {/* Renewal & change warnings */}
      {expiringAlerts.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1.5"
        >
          <div className="flex items-center gap-2 font-semibold text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            Uusintavaroitus omista opiskelijaeduista
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {expiringAlerts.map((a) => (
              <li key={a.id}>
                <strong>{a.name}:</strong>{" "}
                {a.days < 0
                  ? `vanhentunut ${Math.abs(a.days)} pv sitten — tarkista uusinta!`
                  : `vanhenee ${a.days} pv kuluttua.`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 1. EU Sovereignty Map */}
      <EuSovereigntyMap
        isAuthenticated={isAuthenticated}
        onAskAi={(topic, q, ctx) => openAiPreset(topic, q, ctx)}
      />

      {/* 2. AMK Student Perks */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              AMK (UAS) -opiskelijaedut &amp; alennukset
            </h2>
            <p className="text-xs text-slate-600">
              Jokaisella edulla on tarkistuspäivä ja EU-suvereniteettitaso. Tarkista aina
              ajankohtaiset ehdot viralliselta sivulta.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "ai", "cloud", "ide", "design"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategory(key)}
                aria-pressed={category === key}
                className={`min-h-10 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  category === key
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {CATEGORY_LABELS[key]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredPerks.map((perk) => {
            const st = STATUS_META[perk.status];
            const sov = SOVEREIGNTY_META[perk.euSovereigntyTier];
            const rec = renewals[perk.id] ?? { active: false, renewalDate: "" };
            const dLeft = rec.active && rec.renewalDate ? daysUntil(rec.renewalDate) : null;

            return (
              <article
                key={perk.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${st.className}`}>
                      {st.label}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${sov.badgeClass}`}>
                      {sov.shortLabel}
                    </span>
                    <span className="ml-auto text-xs text-slate-500 tabular-nums">
                      Tark. {perk.verifiedAt}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-slate-900">{perk.name}</h3>
                    <p className="text-xs text-slate-500">{perk.provider}</p>
                  </div>

                  <p className="text-sm text-slate-700">{perk.benefitSummary}</p>
                  <p className="text-xs text-slate-600">
                    <strong>Varmennus:</strong> {perk.howToVerify}
                  </p>
                  <p className="text-xs text-slate-500">{perk.notes}</p>
                </div>

                <div className="space-y-2.5 border-t border-slate-100 pt-3">
                  {isAuthenticated && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={rec.active}
                          onChange={(e) =>
                            updateRenewal(perk.id, { active: e.target.checked })
                          }
                          className="h-4 w-4"
                        />
                        Käytössä
                      </label>
                      {rec.active && (
                        <label className="ml-auto flex items-center gap-1.5 text-slate-600">
                          <span>Uusinta:</span>
                          <input
                            type="date"
                            value={rec.renewalDate}
                            onChange={(e) =>
                              updateRenewal(perk.id, { renewalDate: e.target.value })
                            }
                            aria-label={`Uusintapäivä: ${perk.name}`}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-base sm:text-xs"
                          />
                        </label>
                      )}
                      {dLeft !== null && dLeft <= 45 && (
                        <span className="w-full font-semibold text-amber-800">
                          {dLeft < 0
                            ? `Vanhentunut ${Math.abs(dLeft)} pv sitten`
                            : `Uusittava ${dLeft} pv sisällä`}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={perk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
                    >
                      Virallinen sivu
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    {isAuthenticated && (
                      <button
                        type="button"
                        onClick={() =>
                          openAiPreset(
                            perk.name,
                            `Mitä kannattaa huomioida edun "${perk.name}" uusinnassa, rajoituksissa ja EU-tietosuojassa AMK-opiskelijana?`,
                            `${perk.benefitSummary} ${perk.notes}`
                          )
                        }
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Kysy AI:lta
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Opseuranta Stack */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Layers className="h-5 w-5 text-indigo-600 shrink-0" />
          Tämän projektin oma stack (Opseuranta)
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {OPSEURANTA_STACK.map((item) => {
            const sov = SOVEREIGNTY_META[item.tier];
            return (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                    <p className="text-xs text-slate-500">{item.role}</p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${sov.badgeClass}`}>
                    {sov.shortLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-700 pt-1">{item.whyUsed}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* 4. Vibecoding Feed */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Newspaper className="h-5 w-5 text-indigo-600 shrink-0" />
          Ajankohtainen vibekoodaus- &amp; työkalufeed
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {TOOLING_FEED.map((post) => (
            <article
              key={post.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <span className="tabular-nums font-medium">{post.date}</span>
                  {post.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded bg-slate-100 px-2 py-0.5 text-slate-700"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
                <h3 className="text-base font-bold text-slate-900">{post.title}</h3>
                <p className="text-sm text-slate-700">{post.summary}</p>
                <p className="rounded-lg bg-indigo-50/70 px-3 py-2 text-xs text-indigo-950">
                  <strong>Oppi:</strong> {post.takeaway}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                {post.sourceUrl ? (
                  <a
                    href={post.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
                  >
                    Lähde
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span />
                )}
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() =>
                      openAiPreset(
                        post.title,
                        `Syvennä tätä aihetta AMK-opiskelijan näkökulmasta ja anna yksi konkreettinen seuraava askel: "${post.title}"`,
                        post.summary
                      )
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                    Syvennä AI:lla
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* AI Research Panel (authenticated only) */}
      <section
        id="ai-research-panel"
        className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 space-y-3"
      >
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Sparkles className="h-5 w-5 text-indigo-600 shrink-0" />
          AI-avustettu lisätietohaku (vain kirjautuneille)
        </h2>

        {isAuthenticated ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAiResearch(aiTopic, aiQuestion, aiContext);
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="Aihe..."
                aria-label="Tutkimusaihe"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
              />
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Kysy opiskelijaeduista, työkaluista tai EU-suvereniteetista..."
                aria-label="Tutkimuskysymys"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm sm:col-span-2"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={aiBusy || aiQuestion.trim().length < 3}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {aiBusy ? "Haetaan..." : "Kysy AI:lta"}
              </button>
              <span className="text-xs text-slate-600">
                PII-suodatus päällä · ei koske <code>wellbeing</code>-skeemaan.
              </span>
            </div>

            {aiError && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                {aiError}
              </div>
            )}

            {aiReply && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800 whitespace-pre-wrap"
              >
                {aiReply}
              </div>
            )}
          </form>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-700">
              Kirjaudu sisään aktivoidaksesi AI-avustetun lisätietohaun sekä omat
              uusintamuistutukset opiskelijaeduille.
            </p>
            <Link
              href="/login"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5" />
              Siirry kirjautumaan
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
