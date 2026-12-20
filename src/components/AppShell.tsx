"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Clock,
  BookOpen,
  HeartHandshake,
  Database,
  GitCompareArrows,
  Compass,
  MessageCircle,
  Scale,
  Sparkles,
  Lock,
  Unlock,
  GraduationCap,
  LogOut,
} from "lucide-react";
import { usePrivacy } from "./PrivacyContext";
import { MissingSourcesAlert } from "./MissingSourcesAlert";

const NAV_ITEMS = [
  { href: "/", label: "Tilannekuva", icon: LayoutDashboard },
  { href: "/ajankaytto", label: "Ajankäyttö", icon: Clock },
  { href: "/kurssit", label: "Kurssit & HOPS", icon: BookOpen },
  { href: "/suunnittelu", label: "Skenaariot", icon: Scale },
  { href: "/hyvinvointi", label: "Hyvinvointi", icon: HeartHandshake },
  { href: "/comparethetruth", label: "Vertailu", icon: GitCompareArrows },
  { href: "/aloitus", label: "Kytke lähteet", icon: Compass },
  { href: "/apuri", label: "Apuri", icon: MessageCircle },
  { href: "/tooling", label: "Tooling", icon: Sparkles },
  { href: "/integraatiot", label: "Tietolähteet", icon: Database },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isWellbeingUnlocked, toggleWellbeing } = usePrivacy();

  if (pathname === "/login") {
    return (
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        {children}
      </main>
    );
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Siirry sisältöön
      </a>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6 min-w-0">
            <Link href="/" className="flex items-center gap-2.5 font-semibold text-slate-900 shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold leading-tight">Opseuranta</div>
                <div className="text-xs font-normal text-slate-500 hidden sm:block">
                  Haaga-Helia AMK · Prototyyppi
                </div>
              </div>
            </Link>

            <nav aria-label="Päänavigaatio" className="hidden xl:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleWellbeing}
              aria-pressed={isWellbeingUnlocked}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                isWellbeingUnlocked
                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              }`}
              title="Hallitse arkaluontoisen hyvinvointidatan näkyvyyttä (GDPR)"
            >
              {isWellbeingUnlocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Yksityisyystila: Avattu</span>
                  <span className="sm:hidden">Avattu</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Yksityisyystila: Suojattu</span>
                  <span className="sm:hidden">Suojattu</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              title="Kirjaudu ulos"
              aria-label="Kirjaudu ulos"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ulos</span>
            </button>
          </div>
        </div>

        {/* Mobile / tablet nav */}
        <nav
          aria-label="Mobiilinavigaatio"
          className="flex xl:hidden overflow-x-auto border-t border-slate-100 px-2 py-1.5 gap-1 overscroll-x-contain"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs sm:text-sm font-medium ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <MissingSourcesAlert />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        {children}
      </main>
    </div>
  );
}
