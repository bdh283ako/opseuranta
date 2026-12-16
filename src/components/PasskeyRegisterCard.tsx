"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startRegistration } from "@simplewebauthn/browser";
import { Fingerprint, CheckCircle2, AlertCircle } from "lucide-react";

export function PasskeyRegisterCard({ passkeyCount }: { passkeyCount: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleRegister() {
    setBusy(true);
    setMsg(null);
    try {
      const optRes = await fetch("/api/auth/passkey/register/options", {
        method: "POST",
      });
      const options = await optRes.json();
      if (!optRes.ok) {
        setMsg({ type: "err", text: options.error ?? "Rekisteröinnin aloitus epäonnistui." });
        return;
      }

      const attResp = await startRegistration({ optionsJSON: options });

      const verRes = await fetch("/api/auth/passkey/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          response: attResp,
          deviceName: "Windows Hello / Passkey",
        }),
      });
      const verData = await verRes.json();
      if (!verRes.ok) {
        setMsg({ type: "err", text: verData.error ?? "Passkeyn tallennus epäonnistui." });
        return;
      }

      setMsg({
        type: "ok",
        text: "Laite rekisteröity! Voit jatkossa kirjautua suoraan Windows Hellolla / Passkeyllä.",
      });
      router.refresh();
    } catch (err) {
      if (err instanceof Error && err.name === "NotAllowedError") {
        setMsg({ type: "err", text: "Rekisteröinti peruutettiin." });
      } else {
        setMsg({ type: "err", text: "Passkey-rekisteröinti epäonnistui." });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Fingerprint className="mt-0.5 h-5 w-5 text-indigo-600 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Windows Hello / Passkey -kirjautuminen
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Rekisteröityjä laitteita: <strong>{passkeyCount}</strong>. Voit kirjautua
              sormenjäljellä, kasvojentunnistuksella tai PIN-koodilla ilman salasanaa.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRegister}
          disabled={busy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Fingerprint className="h-4 w-4" />
          {busy ? "Rekisteröidään..." : "Rekisteröi tämä laite (Windows Hello / Passkey)"}
        </button>
      </div>
      {msg && (
        <div
          className={`mt-3 flex items-center gap-2 rounded-lg border p-2.5 text-xs ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}
    </section>
  );
}
