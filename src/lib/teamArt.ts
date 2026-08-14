/**
 * Resolve team / league / player artwork.
 * Wikipedia is fetch-only (CSP). Compose to a PNG data URL; never paint upload.wikimedia.org.
 * Miss → null (caller draws a monogram). League tiles may then use a sport plate.
 */

export type TeamArtKind = "team" | "league" | "player";

export type WikiHit = {
  title: string;
  thumbUrl: string;
  index: number;
};

export const MIN_REMAIN_OPAQUE = 0.2;
const MAX_CREST_EDGE = 128;
const LS_KEY = "luminant.teamArt.v3";
const MISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RING_L_MAX = 0.18;
const GOLD_RING = { r: 0xc9, g: 0xa2, b: 0x27 };
const RING_BLEND = 0.42;

type MissEntry = { miss: true; utc: number };
type CacheVal = string | MissEntry;

const memory = new Map<string, CacheVal>();
const inflight = new Map<string, Promise<string | null>>();
let hydrated = false;

const TEAM_ALIASES: Record<string, string> = {
  viking: "Viking FK",
  "viking fk": "Viking FK",
  sandefjord: "Sandefjord Fotball",
  brann: "SK Brann",
  rosenborg: "Rosenborg BK",
  molde: "Molde FK",
  "bodø/glimt": "FK Bodø/Glimt",
  "bodo/glimt": "FK Bodø/Glimt",
  "bodø glimt": "FK Bodø/Glimt",
  odd: "Odds BK",
  lillestrøm: "Lillestrøm SK",
  lillestrom: "Lillestrøm SK",
  strømsgodset: "Strømsgodset IF",
  stromsgodset: "Strømsgodset IF",
  haugesund: "FK Haugesund",
  tromsø: "Tromsø IL",
  tromso: "Tromsø IL",
  kristiansund: "Kristiansund BK",
  sarpsborg: "Sarpsborg 08 FF",
  "sarpsborg 08": "Sarpsborg 08 FF",
  fredrikstad: "Fredrikstad FK",
  hamkam: "Hamarkameratene",
  kfum: "KFUM-Kameratene Oslo",
  "bayern munich": "FC Bayern Munich",
  "real madrid": "Real Madrid CF",
  "manchester city": "Manchester City F.C.",
  "man city": "Manchester City F.C.",
  arsenal: "Arsenal F.C.",
  liverpool: "Liverpool F.C.",
  barcelona: "FC Barcelona",
};

const LEAGUE_HINTS: Record<string, string> = {
  "champions league": "UEFA Champions League",
  ucl: "UEFA Champions League",
  "premier league": "Premier League",
  epl: "Premier League",
  "la liga": "La Liga",
  bundesliga: "Bundesliga",
  "serie a": "Serie A",
  "ligue 1": "Ligue 1",
  eliteserien: "Eliteserien",
  nba: "National Basketball Association",
  nfl: "National Football League",
  mlb: "Major League Baseball",
  nhl: "National Hockey League",
  atp: "ATP Tour",
  wta: "WTA Tour",
  ufc: "Ultimate Fighting Championship",
  "norge - eliteserien": "Eliteserien",
  allsvenskan: "Allsvenskan",
  "sverige - allsvenskan": "Allsvenskan",
  "conference league": "UEFA Europa Conference League",
  "europa conference league": "UEFA Europa Conference League",
  "uefa europa conference league": "UEFA Europa Conference League",
  "league of legends": "League of Legends",
  lol: "League of Legends",
  cs2: "Counter-Strike 2",
  csgo: "Counter-Strike",
};

const LEAGUE_HINT_TITLES = new Set(
  Object.values(LEAGUE_HINTS).map((t) => norm(t))
);

function norm(s: string): string {
  return (s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function teamArtCacheKey(
  kind: TeamArtKind,
  name: string,
  sport?: string,
  ring: 0 | 1 = 0
): string {
  return `v3:${kind}:${norm(name)}|${sport || ""}|${ring}`;
}

function isPngDataUrl(v: string): boolean {
  return /^data:image\/png/i.test(v);
}

function isMiss(v: CacheVal): v is MissEntry {
  return typeof v === "object" && v !== null && v.miss === true;
}

function loadLs(): void {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) {
      if (!k.startsWith("v3:")) continue;
      if (typeof v === "string" && isPngDataUrl(v)) memory.set(k, v);
      else if (
        v &&
        typeof v === "object" &&
        (v as MissEntry).miss === true &&
        typeof (v as MissEntry).utc === "number"
      ) {
        memory.set(k, { miss: true, utc: (v as MissEntry).utc });
      }
    }
  } catch {
    /* ignore */
  }
}

function evictOldest(): boolean {
  const first = memory.keys().next().value;
  if (first === undefined) return false;
  memory.delete(first);
  return true;
}

function saveLs(): void {
  for (;;) {
    try {
      const obj: Record<string, CacheVal> = {};
      for (const [k, v] of memory.entries()) obj[k] = v;
      localStorage.setItem(LS_KEY, JSON.stringify(obj));
      return;
    } catch {
      if (!evictOldest()) return;
    }
  }
}

function readCache(key: string): string | null | undefined {
  const v = memory.get(key);
  if (v === undefined) return undefined;
  if (typeof v === "string") return isPngDataUrl(v) ? v : undefined;
  if (isMiss(v)) {
    if (Date.now() - v.utc > MISS_TTL_MS) {
      memory.delete(key);
      return undefined;
    }
    return null;
  }
  return undefined;
}

function writeHit(key: string, dataUrl: string): void {
  memory.delete(key);
  memory.set(key, dataUrl);
  saveLs();
}

function writeMiss(key: string): void {
  memory.delete(key);
  memory.set(key, { miss: true, utc: Date.now() });
  saveLs();
}

export function wikiSearchQuery(
  kind: TeamArtKind,
  name: string,
  sport?: string
): string {
  const n = name.trim();
  if (kind === "league") {
    const key = norm(n);
    if (LEAGUE_HINTS[key]) return LEAGUE_HINTS[key];
    for (const [hint, title] of Object.entries(LEAGUE_HINTS)) {
      if (key.includes(hint)) return title;
    }
    const tail = n.split(/\s+-\s+/).pop()?.trim();
    if (tail && LEAGUE_HINTS[norm(tail)]) return LEAGUE_HINTS[norm(tail)];
    return tail || n;
  }
  if (kind === "player") return n;
  const alias = TEAM_ALIASES[norm(n)];
  if (alias) return alias;
  const sp = (sport || "").toLowerCase();
  if (/basket|nba/.test(sp)) return `${n} basketball`;
  if (/hockey|nhl|ishockey/.test(sp)) return `${n} hockey`;
  if (/tennis|atp|wta|ufc|mma|box/.test(sp)) return n;
  if (/\b(fk|if|bk|sk|fc|cf|il|ff)\b/i.test(n)) return n;
  return `${n} football`;
}

export function wikiCandidates(
  kind: TeamArtKind,
  name: string,
  sport?: string
): string[] {
  const n = name.trim();
  const seen = new Set<string>();
  const add = (q: string) => {
    const t = q.trim();
    if (t) seen.add(t);
  };
  const primary = wikiSearchQuery(kind, n, sport);
  add(primary);
  if (kind === "team" && primary.endsWith(" football")) {
    add(`${n} F.C.`);
    add(`${n} FK`);
    add(n);
  }
  if (kind === "player") {
    const sp = (sport || "").toLowerCase();
    if (/tennis|atp|wta/.test(sp)) add(`${n} tennis`);
    if (/ufc|mma|box/.test(sp)) add(`${n} UFC`);
  }
  return [...seen];
}

export function wikiApiUrl(search: string): string {
  return (
    "https://en.wikipedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: search.trim(),
      gsrlimit: "3",
      prop: "pageimages",
      piprop: "thumbnail",
      pithumbsize: "320",
      pilicense: "any",
      format: "json",
      origin: "*",
    }).toString()
  );
}

type WikiPage = {
  pageid?: number;
  index?: number;
  title?: string;
  thumbnail?: { source?: string };
};

type WikiQuery = {
  query?: {
    pages?: Record<string, WikiPage>;
  };
};

export function parseWikiHits(json: unknown): WikiHit[] {
  const pages = (json as WikiQuery | null)?.query?.pages;
  if (!pages) return [];
  const rows: Array<WikiHit & { pageId: number }> = [];
  for (const [id, p] of Object.entries(pages)) {
    const thumbUrl = p?.thumbnail?.source;
    if (!thumbUrl || !/^https:\/\//i.test(thumbUrl)) continue;
    const pageId =
      typeof p.pageid === "number" && Number.isFinite(p.pageid)
        ? p.pageid
        : Number.parseInt(id, 10) || 0;
    rows.push({
      title: p.title ?? "",
      thumbUrl,
      index: typeof p.index === "number" ? p.index : Number.POSITIVE_INFINITY,
      pageId,
    });
  }
  rows.sort((a, b) => a.index - b.index || a.pageId - b.pageId);
  return rows.map(({ title, thumbUrl, index }) => ({ title, thumbUrl, index }));
}

/** First https thumb (legacy helper). */
export function thumbnailFromWiki(json: WikiQuery): string | null {
  return parseWikiHits(json)[0]?.thumbUrl ?? null;
}

export function isRefusedWikiTitle(title: string, kind: TeamArtKind): boolean {
  const t = title.trim();
  if (kind === "league" && LEAGUE_HINT_TITLES.has(norm(t))) return false;
  return /(flag of|^list of|national flag|coat of arms)/i.test(t);
}

export function isRefusedWikiThumb(url: string): boolean {
  try {
    return /\/Flag_of_/i.test(new URL(url).pathname);
  } catch {
    return /\/Flag_of_/i.test(url);
  }
}

/** HSV sat so warm JPEG whites punch out (HSL sat reads them as color). */
function lumSat(r: number, g: number, b: number): { L: number; sat: number } {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const sat = max === 0 ? 0 : (max - min) / max;
  return { L, sat };
}

export type ComposeCrestResult = {
  dataUrl: string;
  opaqueFraction: number;
  width: number;
  height: number;
};

export function composeCrestRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number
): ComposeCrestResult | null {
  if (width < 1 || height < 1) return null;
  const px = new Uint8ClampedArray(src);
  for (let i = 0; i < px.length; i += 4) {
    const { L, sat } = lumSat(px[i], px[i + 1], px[i + 2]);
    if (L > 0.9 && sat <= 0.22) px[i + 3] = 0;
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3] === 0) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;

  const x0 = Math.max(0, minX - 1);
  const y0 = Math.max(0, minY - 1);
  const x1 = Math.min(width - 1, maxX + 1);
  const y1 = Math.min(height - 1, maxY + 1);
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const cropped = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const srcOff = ((y0 + y) * width + x0) * 4;
    cropped.set(px.subarray(srcOff, srcOff + cw * 4), y * cw * 4);
  }

  let opaque = 0;
  let lumSum = 0;
  for (let i = 0; i < cropped.length; i += 4) {
    if (cropped[i + 3] === 0) continue;
    opaque += 1;
    lumSum += lumSat(cropped[i], cropped[i + 1], cropped[i + 2]).L;
  }
  const opaqueFraction = opaque / (cw * ch);
  if (opaqueFraction < MIN_REMAIN_OPAQUE) return null;

  let out: Uint8ClampedArray = cropped;
  let ow = cw;
  let oh = ch;
  const edge = Math.max(cw, ch);
  if (edge > MAX_CREST_EDGE) {
    const s = MAX_CREST_EDGE / edge;
    ow = Math.max(1, Math.round(cw * s));
    oh = Math.max(1, Math.round(ch * s));
    out = scaleNearest(cropped, cw, ch, ow, oh);
  }

  const meanL = lumSum / opaque;
  if (meanL < RING_L_MAX) applyMarkRing(out, ow, oh);

  return {
    dataUrl: encodePng(out, ow, oh),
    opaqueFraction,
    width: ow,
    height: oh,
  };
}

function scaleNearest(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / dh));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / dw));
      const si = (sy * sw + sx) * 4;
      dst.set(src.subarray(si, si + 4), (y * dw + x) * 4);
    }
  }
  return dst;
}

function applyMarkRing(px: Uint8ClampedArray, w: number, h: number): void {
  const edge = new Uint8Array(w * h);
  const at = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return px[(y * w + x) * 4 + 3];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (px[i * 4 + 3] === 0) continue;
      if (
        at(x - 1, y) === 0 ||
        at(x + 1, y) === 0 ||
        at(x, y - 1) === 0 ||
        at(x, y + 1) === 0
      ) {
        edge[i] = 1;
      }
    }
  }
  const t = RING_BLEND;
  const u = 1 - t;
  for (let i = 0; i < edge.length; i++) {
    if (!edge[i]) continue;
    const o = i * 4;
    px[o] = px[o] * u + GOLD_RING.r * t;
    px[o + 1] = px[o + 1] * u + GOLD_RING.g * t;
    px[o + 2] = px[o + 2] * u + GOLD_RING.b * t;
  }
}

function rasterizeBitmap(
  bitmap: ImageBitmap
): { data: Uint8ClampedArray; width: number; height: number } | null {
  const w = bitmap.width;
  const h = bitmap.height;
  if (w < 1 || h < 1) return null;
  try {
    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(bitmap, 0, 0);
      const img = ctx.getImageData(0, 0, w, h);
      return { data: img.data, width: w, height: h };
    }
  } catch {
    /* fall through */
  }
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  return { data: img.data, width: w, height: h };
}

export function composeCrest(bitmap: ImageBitmap): string | null {
  const raster = rasterizeBitmap(bitmap);
  if (!raster) return null;
  return composeCrestRgba(raster.data, raster.width, raster.height)?.dataUrl ?? null;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a += data[i];
    if (a >= 65521) a -= 65521;
    b += a;
    if (b >= 65521) b -= 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function u32(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const tag = new TextEncoder().encode(type);
  const body = concat([tag, data]);
  return concat([u32(data.length), body, u32(crc32(body))]);
}

function zlibStore(raw: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  let off = 0;
  while (off < raw.length) {
    const n = Math.min(65535, raw.length - off);
    const last = off + n >= raw.length ? 1 : 0;
    const block = new Uint8Array(5 + n);
    block[0] = last;
    block[1] = n & 0xff;
    block[2] = (n >>> 8) & 0xff;
    const inv = ~n & 0xffff;
    block[3] = inv & 0xff;
    block[4] = (inv >>> 8) & 0xff;
    block.set(raw.subarray(off, off + n), 5);
    chunks.push(block);
    off += n;
  }
  chunks.push(u32(adler32(raw)));
  return concat(chunks);
}

function encodePng(rgba: Uint8ClampedArray, w: number, h: number): string {
  if (typeof document !== "undefined") {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const img = new ImageData(w, h);
        img.data.set(rgba);
        ctx.putImageData(img, 0, 0);
        const url = canvas.toDataURL("image/png");
        if (/^data:image\/png/i.test(url)) return url;
      }
    } catch {
      /* node / missing canvas */
    }
  }
  return pngDataUrl(rgba, w, h);
}

function pngDataUrl(rgba: Uint8ClampedArray, w: number, h: number): string {
  const raw = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1);
    raw[row] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), row + 1);
  }
  const ihdr = new Uint8Array(13);
  ihdr.set(u32(w), 0);
  ihdr.set(u32(h), 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const bytes = concat([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlibStore(raw)),
    pngChunk("IEND", new Uint8Array(0)),
  ]);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 =
    typeof btoa === "function"
      ? btoa(bin)
      : Buffer.from(bytes).toString("base64");
  return `data:image/png;base64,${b64}`;
}

async function fetchWikiHits(search: string): Promise<WikiHit[]> {
  const q = search.trim();
  if (!q) return [];
  const res = await fetch(wikiApiUrl(q));
  if (!res.ok) return [];
  return parseWikiHits(await res.json());
}

async function downloadAndCompose(thumbUrl: string): Promise<string | null> {
  const res = await fetch(thumbUrl);
  if (!res.ok) return null;
  const blob = await res.blob();
  if (typeof createImageBitmap !== "function") return null;
  try {
    const bitmap = await createImageBitmap(blob);
    try {
      return composeCrest(bitmap);
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

export async function resolveEntityArt(
  name: string,
  kind: TeamArtKind,
  sport?: string
): Promise<string | null> {
  const key = teamArtCacheKey(kind, name, sport);
  loadLs();
  const cached = readCache(key);
  if (cached !== undefined) return cached;
  if (!name.trim()) {
    writeMiss(key);
    return null;
  }
  let ioError = false;
  for (const q of wikiCandidates(kind, name, sport)) {
    let hits: WikiHit[];
    try {
      hits = await fetchWikiHits(q);
    } catch {
      ioError = true;
      continue;
    }
    for (const hit of hits) {
      if (isRefusedWikiTitle(hit.title, kind)) continue;
      if (isRefusedWikiThumb(hit.thumbUrl)) continue;
      try {
        const dataUrl = await downloadAndCompose(hit.thumbUrl);
        if (dataUrl) {
          writeHit(key, dataUrl);
          return dataUrl;
        }
      } catch {
        ioError = true;
      }
    }
  }
  if (!ioError) writeMiss(key);
  return null;
}

export function resolveEntityArtShared(
  name: string,
  kind: TeamArtKind,
  sport?: string
): Promise<string | null> {
  const key = teamArtCacheKey(kind, name, sport);
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = resolveEntityArt(name, kind, sport).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
