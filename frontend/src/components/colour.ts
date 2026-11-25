/** A typed hex colour ("#e8692a", "e8692a", "#e62" or "E62") as a lower-case "#rrggbb", or null when it is not a hex colour. */
export function parseHex(raw: string): string | null {
  const m = raw.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1].toLowerCase();
  if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  return "#" + h;
}
