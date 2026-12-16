import { GraduationCap, ShieldCheck, AlertCircle } from "lucide-react";

const ERROR_MESSAGES: Record<string, string> = {
  forbidden:
    "Tällä Google-tilillä ei ole pääsyoikeutta. Tarkista AUTH_ALLOWED_EMAILS-asetus.",
  not_configured:
    "Google OAuth -ympäristömuuttujat (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, AUTH_SECRET, AUTH_ALLOWED_EMAILS) puuttuvat palvelimelta.",
  oauth_failed:
    "Google-kirjautuminen epäonnistui tai istunto vanheni. Yritä uudelleen.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const errKey = params.error;
  const errText = errKey ? ERROR_MESSAGES[errKey] ?? "Kirjautuminen epäonnistui." : null;

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Opseuranta</h1>
          <p className="mt-1 text-sm text-slate-500">
            Kirjaudu sisään Google-tililläsi jatkaaksesi opintojen seurantaan.
          </p>
        </div>

        {errText && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errText}</span>
          </div>
        )}

        <a
          href="/api/auth/google"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
        >
          Kirjaudu Google-tilillä
        </a>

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
