import type { DraftFile } from "@/db/schema";

/* Small repairs of markup an AI writes that many page parsers cannot read. The common one: a favicon written as a data address that holds raw SVG, such as
   href="data:image/svg+xml,<svg ...>". HTML allows a > inside a quoted attribute, but a regular expression that looks for the end of a tag (the editor, a copied
   template, a sanitiser) stops at that first >, and the rest of the address shows up on the page as text: the stray  ">  seen above "Skip to content". The fix is the
   standard one: percent-encode the characters that must not appear raw. */

const encode = (v: string) => v.replace(/</g, "%3C").replace(/>/g, "%3E").replace(/#/g, "%23");

export function safeDataUris(files: DraftFile[]): { files: DraftFile[]; fixed: number } {
  let fixed = 0;
  const fix = (html: string) => {
    const one = (_m: string, attr: string, q: string, value: string) => { if (!/[<>#]/.test(value)) return `${attr}${q}${value}${q}`; fixed++; return `${attr}${q}${encode(value)}${q}`; };
    return html
      .replace(/(\b(?:href|src)=)(")(data:[^"]*)"/gi, (m, a: string, q: string, v: string) => one(m, a, q, v))
      .replace(/(\b(?:href|src)=)(')(data:[^']*)'/gi, (m, a: string, q: string, v: string) => one(m, a, q, v));
  };
  return { files: files.map((f) => (f.b64 || !/\.html?$/i.test(f.path) ? f : (() => { const c = fix(f.content); return c === f.content ? f : { ...f, content: c }; })())), fixed };
}

/** Pages where such an address is still raw (for the final check). */
export const rawDataUris = (files: DraftFile[]): string[] => files.filter((f) => !f.b64 && /\.html?$/i.test(f.path) && /\b(?:href|src)=["']data:[^"']*[<>]/i.test(f.content)).map((f) => f.path);
