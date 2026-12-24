import type { StorefrontContent } from './storefront-content'

/** Faces that come with the shop. The names are what the panel stores; backend/accounts/storefront.py lists the same ones. */
const HEADINGS: Record<string, [family: string, weight: number]> = {
  markazi: ["'Markazi Text Variable'", 600], vazirmatn: ["'Heading Vazirmatn'", 800], estedad: ["'Heading Estedad'", 750],
  naskh: ["'Heading Naskh'", 700], kufi: ["'Heading Kufi'", 700], lalezar: ["'Heading Lalezar'", 400],
}
const BODIES: Record<string, string> = { vazirmatn: "'Vazirmatn Variable'", estedad: "'Estedad Variable'" }

type Rgb = [number, number, number]
/** Only the three numbers of a #rrggbb colour ever reach the page, whatever was stored. */
function rgb(hex: string, fallback: Rgb): Rgb {
  const parts = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  return parts ? [parseInt(parts[1], 16), parseInt(parts[2], 16), parseInt(parts[3], 16)] : fallback
}
const blend = (from: Rgb, to: number, share: number) => from.map((part) => Math.round(part + (to - part) * share)) as Rgb

export function themeVariables(theme: StorefrontContent['theme']): Record<string, string> {
  const primary = rgb(theme.primary, [94, 26, 39])
  const dark = rgb(theme.dark, [33, 26, 28])
  const [heading, weight] = HEADINGS[theme.heading_font] ?? HEADINGS.markazi
  return {
    '--c-primary': primary.join(' '), '--c-primary-deep': blend(primary, 0, 0.28).join(' '),
    '--c-accent': rgb(theme.accent, [200, 173, 124]).join(' '), '--c-sale': rgb(theme.sale, [160, 31, 54]).join(' '),
    '--c-dark': dark.join(' '), '--c-dark-soft': blend(dark, 255, 0.28).join(' '),
    '--font-heading': heading, '--heading-weight': String(weight), '--font-body': BODIES[theme.body_font] ?? BODIES.vazirmatn,
  }
}
