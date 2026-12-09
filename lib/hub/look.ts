"use client";

/**
 * Appearance: the user's colour theme, text size, density, corners and motion,
 * compiled into a runtime Astryx theme on top of the built LET Junior one.
 * Lives outside the hub store so the theme root (mounted before the store)
 * can read it, and in localStorage so a reload paints it straight away.
 */
import { useSyncExternalStore } from "react";
import { defineTheme } from "@astryxdesign/core/theme";
import { themePalette } from "@astryxdesign/core/palette";
import { letjuniorTheme } from "@/themes/letjunior/letjunior";

export interface Look {
  preset: string; // PRESETS id
  accent?: string; // custom accent, overrides the preset's
  text: 13 | 14 | 15 | 16 | 17; // body size in px
  density: "compact" | "default" | "roomy";
  corners: "square" | "soft" | "round" | "pill";
  motion: "snappy" | "lively" | "calm" | "off";
}

export const PRESETS = [
  { id: "grape", label: "Grape", accent: "#7B61FF", neutral: "#5E587A", card: "purple" },
  { id: "ocean", label: "Ocean", accent: "#1F7AE0", neutral: "#56677A", card: "blue" },
  { id: "lagoon", label: "Lagoon", accent: "#0F9A9A", neutral: "#53696B", card: "teal" },
  { id: "forest", label: "Forest", accent: "#2E9E5B", neutral: "#5A6B5F", card: "green" },
  { id: "sunset", label: "Sunset", accent: "#E8613A", neutral: "#7A625A", card: "orange" },
  { id: "rose", label: "Rose", accent: "#DB3F7A", neutral: "#7A5A68", card: "pink" },
  { id: "graphite", label: "Graphite", accent: "#5B6472", neutral: "#60656E", card: "gray" },
] as const;

/** The preset in effect (its Card tint dresses the hero cards). */
export const presetOf = (look: Look) => PRESETS.find((x) => x.id === look.preset) ?? PRESETS[0];

export const DEFAULT_LOOK: Look = { preset: "grape", text: 14, density: "default", corners: "round", motion: "lively" };

const CORNERS = { square: 0.25, soft: 1, round: 1.6, pill: 2 };
const MOTION = { snappy: { character: "crisp", tempo: 0.8 }, lively: { character: "expressive", tempo: 1 }, calm: { character: "standard", tempo: 1.3 }, off: { character: "crisp", tempo: 0.75 } } as const;
const DENSITY = { compact: 0.85, default: 1, roomy: 1.15 };
const SPACING = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** The theme for a look: the built LET Junior theme when nothing changed, a runtime one otherwise. */
export function lookTheme(look: Look) {
  if (JSON.stringify({ ...DEFAULT_LOOK, ...look }) === JSON.stringify(DEFAULT_LOOK)) return letjuniorTheme;
  const p = presetOf(look);
  const accent = look.accent ?? p.accent;
  const f = DENSITY[look.density];
  const tokens: Record<string, string | [string, string]> = {
    "--color-accent": [accent, accent],
    "--color-on-accent": ["#ffffff", "#ffffff"],
  };
  if (f !== 1) {
    for (const n of SPACING) tokens[`--spacing-${String(n).replace(".", "-")}`] = `${(n * 0.25 * f).toFixed(4).replace(/\.?0+$/, "")}rem`;
    (["sm", "md", "lg"] as const).forEach((k, i) => (tokens[`--size-element-${k}`] = `${Math.round((28 + i * 4) * f)}px`));
  }
  return defineTheme({
    name: "letjunior-custom",
    extends: letjuniorTheme,
    palette: themePalette({ accent, neutral: p.neutral, success: "#3E9B45", warning: "#E0A200", danger: "#C7205E", info: "#1B62B8", vibrancy: 60, recipe: "astryx-oklch-v2" }),
    typography: { scale: { base: look.text, ratio: 1.2 } },
    radius: { base: 8, multiplier: CORNERS[look.corners] },
    motion: MOTION[look.motion],
    tokens,
  });
}

/* ---------------------------------------------------------------- the shared value */

const KEY = "look";
const listeners = new Set<() => void>();
let cur: Look | null = null;

function read(): Look {
  if (cur) return cur;
  try {
    cur = { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    cur = DEFAULT_LOOK;
  }
  return cur!;
}

/** Called by the Shell whenever settings.look changes (it syncs across devices through the store). */
export function publishLook(look: Partial<Look> | undefined): void {
  const next = { ...DEFAULT_LOOK, ...look };
  // Motion "off" also stills the plain CSS transitions (app/mobile.css).
  document.documentElement.dataset.motion = next.motion;
  if (JSON.stringify(next) === JSON.stringify(read())) return;
  cur = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((l) => l());
}

export function useLook(): Look {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    read,
    () => DEFAULT_LOOK
  );
}
