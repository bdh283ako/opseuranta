"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startAuthentication } from "@simplewebauthn/browser";
import { Fingerprint } from "lucide-react";

export function PasskeyLoginButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePasskeyLogin() {
    setBusy(true);
    setError(null);
    try {
      const optRes = await fetch("/api/auth/passkey/login/options", {
        method: "POST",
      });
      const options = await optRes.json();
      if (!optRes.ok) {
        setError(options.error ?? "Passkey-kirjautuminen ei ole vielä käytettävissä.");
        return;
      }

      const authResp = await startAuthentication({ optionsJSON: options });

      const verRes = await fetch("/api/auth/passkey/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: authResp }),
      });
      const verData = await verRes.json();
      if (!verRes.ok) {
        setError(verData.error ?? "Passkey-vahvistus epäonnistui.");
        return;
      }

      router.push(verData.redirectTo ?? "/");
      router.refresh();
    } catch (err) {
      if (err instanceof Error && err.name === "NotAllowedError") {
        setError("Kirjautuminen peruutettiin tai aikakatkaistiin.");
      } else {
        setError("Windows Hello / Passkey -kirjautuminen epäonnistui.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handlePasskeyLogin}
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
      >
        <Fingerprint className="h-4 w-4" />
        {busy ? "Vahvistetaan..." : "Kirjaudu Windows Hello / Passkeyllä"}
      </button>
      {error && <p className="text-xs text-rose-700 text-center">{error}</p>}
    </div>
  );
}
