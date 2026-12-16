import { GraduationCap, ShieldCheck, AlertCircle } from "lucide-react";
import {
  isEntraAuthConfigured,
  isGoogleAuthConfigured,
} from "@/lib/auth/session";
import { PasskeyLoginButton } from "@/components/PasskeyLoginButton";

const ERROR_MESSAGES: Record<string, string> = {
  forbidden:
    "Tällä tilillä ei ole vielä pääsyoikeutta. Pyydä testauspääsy ylläpitäjältä (AUTH_ALLOWED_EMAILS).",
  not_configured:
    "Kirjautumisen ympäristömuuttujat (GOOGLE_CLIENT_ID / ENTRA_CLIENT_ID, AUTH_SECRET, AUTH_ALLOWED_EMAILS) puuttuvat palvelimelta.",
  oauth_failed:
    "Kirjautuminen epäonnistui tai istunto vanheni. Yritä uudelleen.",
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

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4">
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

        <div className="space-y-3">
          <PasskeyLoginButton />
          {(googleReady || showBoth) && (
            <a
              href="/api/auth/google"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
            >
              Kirjaudu Google-tilillä
            </a>
          )}
          {(entraReady || showBoth) && (
            <a
              href="/api/auth/entra"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
            >
              Kirjaudu Microsoft / Entra ID -tilillä
            </a>
          )}
        </div>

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
