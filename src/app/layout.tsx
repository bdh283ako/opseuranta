import type { Metadata } from "next";
import "./globals.css";
import { PrivacyProvider } from "@/components/PrivacyContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Opseuranta – AMK-opintojen seuranta ja suunnittelu",
  description: "Yhtenäinen opintojen seuranta, ajankäyttöanalyysi ja ennustetyökalu.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fi">
      <body>
        <PrivacyProvider>
          <AppShell>{children}</AppShell>
        </PrivacyProvider>
      </body>
    </html>
  );
}
