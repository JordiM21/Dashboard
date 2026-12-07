/**
 * LET Junior theme: the public site's palette (grape accent, mango/sun/grass/sky
 * status hues, lavender-cream ground) and type (Fredoka headings, Figtree body)
 * on top of Astryx neutral. Build after every edit: `npx astryx theme build themes/letjunior/letjuniorTheme.ts`.
 */
import {defineTheme} from '@astryxdesign/core/theme';
import {themePalette} from '@astryxdesign/core/palette';
import {neutralTheme} from '@astryxdesign/theme-neutral';

export const letjuniorTheme = defineTheme({
  name: 'letjunior',
  extends: neutralTheme,
  palette: themePalette({
    accent: '#7B61FF',
    neutral: '#5E587A',
    success: '#3E9B45',
    warning: '#E0A200',
    danger: '#C7205E',
    info: '#1B62B8',
    vibrancy: 60,
    recipe: 'astryx-oklch-v2',
  }),
  typography: {
    scale: {base: 14, ratio: 1.2},
    body: {family: 'var(--font-figtree)', fallbacks: '"Helvetica Neue", Arial, sans-serif'},
    heading: {family: 'var(--font-fredoka)', fallbacks: 'system-ui, sans-serif', weight: '600'},
  },
  radius: {base: 8, multiplier: 1.6},
  motion: {character: 'expressive'},
  tokens: {
    // One grape fill in both modes, white text on it (5.3:1).
    '--color-accent': ['#5A3FE0', '#7B61FF'],
    '--color-on-accent': ['#ffffff', '#ffffff'],
    '--color-background-body': ['#F7F5FF', '#15111C'],
  },
});
