import { cookies } from "next/headers";
import { GraduationCap, ShieldCheck, AlertCircle } from "lucide-react";
import {
  isEntraAuthConfigured,
  isGoogleAuthConfigured,
} from "@/lib/auth/session";
import {
  HUMAN_COOKIE_NAME,
  getTurnstileSiteKey,
  verifyHumanToken,
} from "@/lib/auth/turnstile";
import { LoginGateClient } from "@/components/LoginGateClient";

const ERROR_MESSAGES: Record<string, string> = {
  forbidden:
    "Tällä tilillä ei ole vielä pääsyoikeutta. Pyydä testauspääsy ylläpitäjältä (AUTH_ALLOWED_EMAILS).",
  not_configured:
    "Kirjautumisen ympäristömuuttujat (GOOGLE_CLIENT_ID / ENTRA_CLIENT_ID, AUTH_SECRET, AUTH_ALLOWED_EMAILS) puuttuvat palvelimelta.",
  oauth_failed:
    "Kirjautuminen epäonnistui tai istunto vanheni. Yritä uudelleen.",
  turnstile_required:
    "Vahvista ensin ihmisyys (Cloudflare Turnstile) ennen palveluun jatkamista.",
};

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const errKey = params.error;
  const errText = errKey ? ERROR_MESSAGES[errKey] ?? "Kirjautuminen epäonnistui." : null;

  const googleReady = isGoogleAuthConfigured();
  const entraReady = isEntraAuthConfigured();
  const showBoth = !googleReady && !entraReady;

  const siteKey = getTurnstileSiteKey();
  const cookieStore = await cookies();
  const humanCookie = cookieStore.get(HUMAN_COOKIE_NAME)?.value;
  const initialVerified = humanCookie
    ? await verifyHumanToken(humanCookie)
    : false;

  return (
    <div className="min-h-[80dvh] flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Opseuranta</h1>
          <p className="mt-1 text-sm text-slate-500">
            Kirjaudu sisään jatkaaksesi opintojen seurantaan.
          </p>
        </div>

        {errText && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errText}</span>
          </div>
        )}

        <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-600 space-y-1">
          <p className="font-medium text-slate-800">Alustava tutustuminen</p>
          <p>
            Opseuranta kokoaa Haaga-Helian opintodatan (Peppi, Moodle, Lukkarikone)
            yhteen näkymään. Hyvinvointitiedot pysyvät eristetyssä{" "}
            <code>wellbeing</code>-skeemassa, ja pääsy on rajattu kutsutuille testaajille.
          </p>
          <p className="pt-1">
            <a
              href="/tooling"
              className="font-semibold text-indigo-700 hover:text-indigo-800 hover:underline"
            >
              Tutustu julkiseen Vibekoodaus, AMK-edut &amp; EU-suvereniteetti -osioon →
            </a>
          </p>
        </div>

        <LoginGateClient
          siteKey={siteKey}
          initialVerified={initialVerified}
          googleReady={googleReady}
          entraReady={entraReady}
          showBoth={showBoth}
        />

        <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-600">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            Pääsy on rajattu sallittuun sähköpostilistaan (<code>AUTH_ALLOWED_EMAILS</code>).
            Hyvinvointidata pysyy eristetyssä <code>wellbeing</code>-skeemassa.
          </span>
        </div>
      </div>
    </div>
  );
}
