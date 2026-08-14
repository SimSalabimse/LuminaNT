/** Local cinematic plates — league-tile fallback only, never under a team/player crest. */

export function sportPlate(sport?: string, league?: string): string {
  const s = `${sport || ""} ${league || ""}`.toLowerCase();
  if (/tennis|atp|wta/.test(s)) return "/desk/sport-tennis.jpg";
  if (/basket|nba/.test(s)) return "/desk/sport-basketball.jpg";
  if (/ufc|mma|box|kamp|combat|fight/.test(s)) return "/desk/sport-combat.jpg";
  return "/desk/sport-football.jpg";
}

export function entityKindForSport(
  sport?: string
): "team" | "league" | "player" {
  const s = (sport || "").toLowerCase();
  if (/tennis|atp|wta|ufc|mma|box/.test(s)) return "player";
  return "team";
}
