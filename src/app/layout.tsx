import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { AppToaster } from "@/lib/notify";
import { PwaInstallProvider } from "@/context/pwa-install-context";
import { PwaManager } from "@/components/pwa/pwa-manager";
import { ThemeProvider } from "@/components/theme-provider";
import { StaleActionGuard } from "@/components/stale-action-guard";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dashboard | Puri Donuts Operations Portal",
  description: "Operations, POS, and management portal for Puri Donuts.",
  icons: {
    apple: "/icons/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Puri Donuts POS",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f8f6" },
    { media: "(prefers-color-scheme: dark)", color: "#121211" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-bg text-ink font-sans flex flex-col">
        <ThemeProvider>
          <PwaInstallProvider>
            <StaleActionGuard>{children}</StaleActionGuard>
            <PwaManager />
            <AppToaster />
          </PwaInstallProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
