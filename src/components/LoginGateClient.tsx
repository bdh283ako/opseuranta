"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { PasskeyLoginButton } from "@/components/PasskeyLoginButton";

type TurnstileWidgetId = string;
type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    }
  ) => TurnstileWidgetId;
  reset: (widgetId: TurnstileWidgetId) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

interface LoginGateClientProps {
  siteKey: string;
  initialVerified: boolean;
  googleReady: boolean;
  entraReady: boolean;
  showBoth: boolean;
}

export function LoginGateClient({
  siteKey,
  initialVerified,
  googleReady,
  entraReady,
  showBoth,
}: LoginGateClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<TurnstileWidgetId | null>(null);
  const [verified, setVerified] = useState(initialVerified || !siteKey);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleToken = useCallback(async (token: string) => {
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch("/api/turnstile/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || data.ok !== true) {
        setError(data.error ?? "Inhimillinen vahvistus epäonnistui.");
        if (widgetIdRef.current !== null && window.turnstile) {
          window.turnstile.reset(widgetIdRef.current);
        }
        return;
      }
      setVerified(true);
    } catch {
      setError("Verkkovirhe vahvistuksessa. Yritä uudelleen.");
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    } finally {
      setVerifying(false);
    }
  }, []);

  const renderTurnstile = useCallback(() => {
    if (
      !siteKey ||
      verified ||
      !containerRef.current ||
      widgetIdRef.current !== null ||
      !window.turnstile
    ) {
      return;
    }
    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      action: "service_gate",
      callback: handleToken,
      "expired-callback": () => {
        setVerified(false);
        setError("Vahvistus vanheni. Suorita tarkistus uudelleen.");
      },
      "error-callback": () => {
        setVerified(false);
        setError("Turnstile-tarkistus epäonnistui. Yritä uudelleen.");
      },
    });
  }, [siteKey, verified, handleToken]);

  useEffect(() => {
    if (window.turnstile) {
      renderTurnstile();
    }
  }, [renderTurnstile]);

  const locked = Boolean(siteKey) && !verified;

  return (
    <div className="space-y-4">
      {siteKey && !verified && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onReady={renderTurnstile}
        />
      )}

      {siteKey && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          {verified ? (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Inhimillinen vahvistus suoritettu — voit jatkaa kirjautumiseen.</span>
            </div>
          ) : (
            <>
              <p className="text-xs font-medium text-slate-700">
                1. Vahvista ihmisyys ennen palveluun jatkamista
              </p>
              <div ref={containerRef} className="min-h-[65px] flex items-center" />
              {verifying && (
                <p className="text-[11px] text-slate-500">Vahvistetaan...</p>
              )}
              {error && (
                <div className="flex items-start gap-1.5 text-xs text-rose-700">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div
        className={
          locked
            ? "space-y-3 opacity-50 pointer-events-none select-none"
            : "space-y-3"
        }
        aria-disabled={locked}
      >
        <PasskeyLoginButton />
        {(googleReady || showBoth) && (
          <a
            href="/api/auth/google"
            tabIndex={locked ? -1 : undefined}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Kirjaudu Google-tilillä
          </a>
        )}
        {(entraReady || showBoth) && (
          <a
            href="/api/auth/entra"
            tabIndex={locked ? -1 : undefined}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
          >
            Kirjaudu Microsoft / Entra ID -tilillä
          </a>
        )}
      </div>

      {locked && (
        <p className="text-center text-[11px] text-slate-500">
          Vahvista ensin ihmisyys yllä jatkaaksesi palveluun.
        </p>
      )}
    </div>
  );
}
