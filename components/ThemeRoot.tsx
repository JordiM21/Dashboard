"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Theme } from "@astryxdesign/core/theme";
import { letjuniorTheme } from "@/themes/letjunior/letjunior";

/** The Shell owns light/dark (Settings) and writes it to <html data-theme>; Astryx follows that attribute. */
const subscribe = (f: () => void) => {
  const o = new MutationObserver(f);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => o.disconnect();
};
const read = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export default function ThemeRoot({ children }: { children: ReactNode }) {
  const mode = useSyncExternalStore(subscribe, read, () => "system" as const);
  return (
    <Theme theme={letjuniorTheme} mode={mode}>
      {children}
    </Theme>
  );
}
