import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Figtree, Fredoka } from "next/font/google";
import "@/app/layers.css";
import "@/app/globals.css";
import "@/app/mobile.css";
import ThemeRoot from "@/components/ThemeRoot";
import { AuthProvider } from "@/lib/firebase/AuthContext";
import { LiveProvider } from "@/lib/hub/live";
import Gate from "@/components/hub/Gate";

// The LET Junior pair: Figtree for text, Fredoka for headings (read by the Astryx theme).
const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-figtree", display: "swap" });
const fredoka = Fredoka({ subsets: ["latin", "latin-ext"], weight: ["500", "600"], variable: "--font-fredoka", display: "swap" });

export const metadata: Metadata = {
  title: "Hub",
  description: "Personal operating system",
  // "default" keeps the iOS status bar text dark on the light canvas (black-translucent would draw white text over it).
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Hub" },
  formatDetection: { telephone: false },
  icons: { icon: "/icons/icon-192.png?v=2", apple: "/icons/icon-192.png?v=2" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Draw under the iOS status bar / home indicator; the shell pads itself back with env(safe-area-inset-*).
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F5FF" },
    { media: "(prefers-color-scheme: dark)", color: "#15111C" },
  ],
};

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem("theme");
    var theme = stored || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
  } catch (e) {}
})();
`;

// Production only: a service worker in dev would serve stale bundles over hot reload.
const SW_SCRIPT = `if ("serviceWorker" in navigator) addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${figtree.variable} ${fredoka.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {process.env.NODE_ENV === "production" && <script dangerouslySetInnerHTML={{ __html: SW_SCRIPT }} />}
      </head>
      <body>
        <ThemeRoot>
        <AuthProvider>
          <LiveProvider>
            <Gate>{children}</Gate>
          </LiveProvider>
        </AuthProvider>
        </ThemeRoot>
      </body>
    </html>
  );
}
