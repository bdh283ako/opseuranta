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
  { href: "/suunnittelu", label: "Suunnittelu", icon: Scale },
  { href: "/hyvinvointi", label: "Hyvinvointi", icon: HeartHandshake },
  { href: "/comparethetruth", label: "Vertailu", icon: GitCompareArrows },
  { href: "/aloitus", label: "Kytke lähteet", icon: Compass },
  { href: "/apuri", label: "Apuri", icon: MessageCircle },
  { href: "/integraatiot", label: "Tietolähteet", icon: Database },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isWellbeingUnlocked, toggleWellbeing } = usePrivacy();

  if (pathname === "/login") {
    return <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>;
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5 font-semibold text-slate-900">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold leading-tight">Opseuranta</div>
                <div className="text-[11px] font-normal text-slate-500">
                  Haaga-Helia AMK · Prototyyppi
                </div>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleWellbeing}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                isWellbeingUnlocked
                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              }`}
              title="Hallitse arkaluontoisen hyvinvointidatan näkyvyyttä (GDPR)"
            >
              {isWellbeingUnlocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Yksityisyystila: Avattu</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>Yksityisyystila: Suojattu</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              title="Kirjaudu ulos"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ulos</span>
            </button>
          </div>
        </div>

        {/* Mobile nav */}
        <div className="flex md:hidden overflow-x-auto border-t border-slate-100 px-2 py-1.5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      <MissingSourcesAlert />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
