const LOCKED_FONT_PROPERTIES =
  /(^|[;{])\s*(?:all|font-family|font|--dashboard-font-ui|--theme-font-(?:sans|display|mono|override-sans)|--font-(?:sans|mono|rules-compressed|rules-expanded|mondwest))\s*:[^;}]*/gim;

/**
 * Custom themes may change palette, spacing, and decoration, but Dashboard
 * typography is a product-level contract. Remove declarations that could
 * replace Noto Sans in UI or the monospace boundary used for source and terminals.
 */
export function sanitizeThemeCustomCSS(css: string): string {
  return css.replace(LOCKED_FONT_PROPERTIES, (_match, boundary: string) => boundary);
}
