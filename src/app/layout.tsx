import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PrivacyProvider } from "@/components/PrivacyContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Opseuranta – AMK-opintojen seuranta ja suunnittelu",
  description: "Yhtenäinen opintojen seuranta, ajankäyttöanalyysi ja ennustetyökalu.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#4f46e5",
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
