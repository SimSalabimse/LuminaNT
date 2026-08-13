import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { resolveEntityArtShared } from "@/lib/teamArt";
import { sportPlate } from "@/lib/sportPlates";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function TeamMark({
  name,
  kind = "team",
  size = 28,
  sport,
  fallbackPlate,
  className,
}: {
  name: string;
  kind?: "team" | "league" | "player";
  size?: number;
  sport?: string;
  /** When Wikipedia misses, show a sport plate instead of initials. */
  fallbackPlate?: boolean;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setSrc(null);
    if (!name.trim()) return;
    void resolveEntityArtShared(name, kind, sport).then((url) => {
      if (alive) setSrc(url);
    });
    return () => {
      alive = false;
    };
  }, [name, kind, sport]);

  const plate = fallbackPlate ? sportPlate(sport, name) : null;

  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden bg-[#F3EAD4] p-0.5 ring-1 ring-[rgba(201,162,39,0.42)]",
        size >= 40 ? "rounded-lg" : "rounded-md",
        className
      )}
      style={{ width: size, height: size }}
      title={name}
    >
      {src ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-contain bg-[#F3EAD4]"
          onError={() => setSrc(null)}
        />
      ) : plate ? (
        <img src={plate} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-[Outfit] text-[10px] font-semibold tracking-wide text-[#E0B83A]">
          {initials(name)}
        </div>
      )}
    </div>
  );
}
