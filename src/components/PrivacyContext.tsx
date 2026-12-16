"use client";

import React, { createContext, useContext, useState } from "react";

interface PrivacyContextValue {
  isWellbeingUnlocked: boolean;
  unlockWellbeing: () => void;
  lockWellbeing: () => void;
  toggleWellbeing: () => void;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  // Always starts locked by default (GDPR privacy by default)
  const [isWellbeingUnlocked, setIsWellbeingUnlocked] = useState(false);

  return (
    <PrivacyContext.Provider
      value={{
        isWellbeingUnlocked,
        unlockWellbeing: () => setIsWellbeingUnlocked(true),
        lockWellbeing: () => setIsWellbeingUnlocked(false),
        toggleWellbeing: () => setIsWellbeingUnlocked((v) => !v),
      }}
    >
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy() {
  const ctx = useContext(PrivacyContext);
  if (!ctx) throw new Error("usePrivacy must be used inside PrivacyProvider");
  return ctx;
}
