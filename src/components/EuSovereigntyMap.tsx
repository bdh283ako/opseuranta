"use client";

import { useMemo, useState } from "react";
import { Globe, ShieldCheck, Sparkles } from "lucide-react";
import {
  SOVEREIGNTY_META,
  SOVEREIGNTY_REGIONS,
  type SovereigntyRegion,
  type SovereigntyTier,
} from "@/data/vibecoding-tooling";

interface EuSovereigntyMapProps {
  isAuthenticated: boolean;
  onAskAi: (topic: string, question: string, context: string) => void;
}

type TierFilter = "all" | SovereigntyTier;

export function EuSovereigntyMap({
  isAuthenticated,
  onAskAi,
}: EuSovereigntyMapProps) {
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const [selectedId, setSelectedId] = useState<string>(SOVEREIGNTY_REGIONS[0].id);

  const visibleRegions = useMemo(() => {
    if (tierFilter === "all") return SOVEREIGNTY_REGIONS;
    return SOVEREIGNTY_REGIONS.filter((r) => r.tier === tierFilter);
  }, [tierFilter]);

  const selected: SovereigntyRegion =
    visibleRegions.find((r) => r.id === selectedId) ??
    visibleRegions[0] ??
    SOVEREIGNTY_REGIONS[0];

  const meta = SOVEREIGNTY_META[selected.tier];

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Globe className="h-5 w-5 text-indigo-600 shrink-0" />
            EU-suvereniteettikartta: konesalit &amp; lainsäädäntö
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            EU-konesali ei automaattisesti tarkoita EU-suvereeniutta. Valitse piste nähdäksesi
            omistajuuden, CLOUD Act -riskin ja AI-koulutuskäyttöehdot.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", "Kaikki alueet"],
              ["eu_sovereign", "EU-suvereeni"],
              ["us_eu_region", "US · EU-sali"],
              ["us_default", "US-oletus"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTierFilter(key)}
              aria-pressed={tierFilter === key}
              className={`min-h-10 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                tierFilter === key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Stylized SVG Map */}
        <div className="min-w-0 lg:col-span-7 rounded-xl border border-slate-200 bg-slate-950 p-3 relative overflow-hidden">
          <svg
            viewBox="0 0 860 360"
            className="w-full h-auto block"
            role="img"
            aria-label="Euroopan ja Atlantin pilvi- ja AI-alueiden suvereniteettikartta"
          >
            {/* Subtle ocean grid */}
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="0.7"
                />
              </pattern>
            </defs>
            <rect width="860" height="360" fill="url(#grid)" />

            {/* Stylized North America East Coast */}
            <path
              d="M 40 120 L 180 110 L 220 180 L 195 290 L 90 320 L 35 240 Z"
              fill="#1e293b"
              stroke="#334155"
              strokeWidth="1.2"
            />
            <text x="86" y="210" fill="#94a3b8" fontSize="13" fontWeight="600">
              US (East / West)
            </text>

            {/* Stylized Europe landmass */}
            <path
              d="M 320 210 L 385 170 L 460 190 L 520 110 L 610 60 L 725 55 L 775 135 L 760 220 L 700 285 L 610 305 L 525 320 L 430 315 L 355 275 Z"
              fill="#1e293b"
              stroke="#475569"
              strokeWidth="1.4"
            />
            <text x="515" y="295" fill="#64748b" fontSize="13" fontWeight="600">
              EU / ETA
            </text>

            {/* Data transfer dashed arc (US <-> EU) */}
            <path
              d="M 155 270 Q 320 120 478 282"
              fill="none"
              stroke="#d97706"
              strokeWidth="1.4"
              strokeDasharray="5 5"
              opacity="0.55"
            />

            {/* Region nodes */}
            {visibleRegions.map((r) => {
              const isSelected = r.id === selected.id;
              const nodeMeta = SOVEREIGNTY_META[r.tier];
              return (
                <g
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`${r.name} (${r.city}, ${nodeMeta.label})`}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(r.id);
                    }
                  }}
                >
                  {isSelected && (
                    <circle
                      cx={r.x}
                      cy={r.y}
                      r="16"
                      fill={nodeMeta.dotColor}
                      opacity="0.28"
                    />
                  )}
                  <circle
                    cx={r.x}
                    cy={r.y}
                    r={isSelected ? "8" : "6"}
                    fill={nodeMeta.dotColor}
                    stroke="#ffffff"
                    strokeWidth={isSelected ? "2.4" : "1.5"}
                  />
                </g>
              );
            })}
          </svg>

          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> EU-suvereeni
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" /> US-yhtiö EU-salissa
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> US-oletus
            </span>
          </div>
        </div>

        {/* Selected region detail card */}
        <div className="min-w-0 lg:col-span-5 flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
                {meta.label}
              </span>
              {selected.usedInOpseuranta && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-medium text-white">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Käytössä Opseurannassa
                </span>
              )}
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900">{selected.name}</h3>
              <p className="text-xs text-slate-600">
                {selected.provider} · {selected.city}, {selected.country}
              </p>
            </div>

            <p className="text-sm text-slate-700">{selected.summary}</p>

            <dl className="space-y-2 text-xs border-t border-slate-200 pt-3">
              <div>
                <dt className="font-semibold text-slate-600">Lainsäädäntö &amp; sijainti</dt>
                <dd className="text-slate-900">{selected.jurisdiction}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-600">CLOUD Act -ulottuvuus</dt>
                <dd className="text-slate-900">{selected.cloudActExposure}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-600">AI-koulutuskäyttö</dt>
                <dd className="text-slate-900">{selected.aiTrainingPolicy}</dd>
              </div>
            </dl>
          </div>

          {isAuthenticated && (
            <button
              type="button"
              onClick={() =>
                onAskAi(
                  `EU-suvereniteetti: ${selected.name}`,
                  `Vertaile aluetta ${selected.name} (${selected.provider}) muihin EU-vaihtoehtoihin AMK-opiskelijan projektissa: mitä riskejä tai etuja siinä on GDPR:n ja CLOUD Actin kannalta?`,
                  `${selected.summary} Lainsäädäntö: ${selected.jurisdiction}. CLOUD Act: ${selected.cloudActExposure}.`
                )
              }
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Sparkles className="h-4 w-4" />
              Kysy AI:lta tästä alueesta
            </button>
          )}
        </div>
      </div>

      {/* Accessible region selector pills */}
      <div className="flex flex-wrap gap-1.5 pt-1">
        {visibleRegions.map((r) => {
          const isSelected = r.id === selected.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              aria-pressed={isSelected}
              className={`min-h-10 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isSelected
                  ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span
                className="mr-1.5 inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: SOVEREIGNTY_META[r.tier].dotColor }}
              />
              {r.city} ({r.name.split(" ")[0]})
            </button>
          );
        })}
      </div>
    </section>
  );
}
