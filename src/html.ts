const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escape text before it goes into an HTML string. */
export function esc(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

export const COLORS = [
  '#2da44e',
  '#1f6feb',
  '#8250df',
  '#e16f24',
  '#d6336c',
  '#cf222e',
  '#0e9f9a',
  '#d4a72c',
];

/** Keep only valid #rrggbb colours, so a colour can't inject CSS. */
export function safeColor(color: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : COLORS[0];
}
