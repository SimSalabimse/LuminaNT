/**
 * Resolve team / league / player artwork.
 * Wikipedia (CORS + origin=*) is the free path. Cache in memory + localStorage.
 * Never invent a crest — miss → null (caller draws a monogram).
 */

const LS_KEY = "luminant.teamArt.v2";
const memory = new Map<string, string | null>();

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

function norm(s: string): string {
  return (s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function cacheKey(kind: string, name: string): string {
  return `${kind}:${norm(name)}`;
}

function loadLs(): void {
  if (memory.size) return;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, string | null>;
    for (const [k, v] of Object.entries(obj)) memory.set(k, v);
  } catch {
    /* ignore */
  }
}

function saveLs(): void {
  try {
    const obj: Record<string, string | null> = {};
    for (const [k, v] of memory.entries()) obj[k] = v;
    localStorage.setItem(LS_KEY, JSON.stringify(obj));
  } catch {
    /* quota */
  }
}

export function wikiSearchQuery(
  kind: "team" | "league" | "player",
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

type WikiQuery = {
  query?: {
    pages?: Record<
      string,
      { thumbnail?: { source?: string }; title?: string }
    >;
  };
};

export function thumbnailFromWiki(json: WikiQuery): string | null {
  const pages = json.query?.pages;
  if (!pages) return null;
  for (const p of Object.values(pages)) {
    const src = p.thumbnail?.source;
    if (src && /^https:\/\//.test(src)) return src;
  }
  return null;
}

export async function fetchWikiThumb(search: string): Promise<string | null> {
  const q = search.trim();
  if (!q) return null;
  const url =
    "https://en.wikipedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: q,
      gsrlimit: "1",
      prop: "pageimages",
      piprop: "thumbnail",
      pithumbsize: "256",
      pilicense: "any",
      format: "json",
      origin: "*",
    }).toString();
  const res = await fetch(url);
  if (!res.ok) return null;
  const json = (await res.json()) as WikiQuery;
  return thumbnailFromWiki(json);
}

export async function resolveEntityArt(
  name: string,
  kind: "team" | "league" | "player",
  sport?: string
): Promise<string | null> {
  const key = cacheKey(kind, `${name}|${sport || ""}`);
  loadLs();
  if (memory.has(key)) return memory.get(key) ?? null;
  if (!name.trim()) {
    memory.set(key, null);
    return null;
  }
  try {
    const url = await fetchWikiThumb(wikiSearchQuery(kind, name, sport));
    memory.set(key, url);
    saveLs();
    return url;
  } catch {
    memory.set(key, null);
    return null;
  }
}

const inflight = new Map<string, Promise<string | null>>();

export function resolveEntityArtShared(
  name: string,
  kind: "team" | "league" | "player",
  sport?: string
): Promise<string | null> {
  const key = cacheKey(kind, `${name}|${sport || ""}`);
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = resolveEntityArt(name, kind, sport).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
