import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function GoldCard({
  hero,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { hero?: boolean }) {
  return (
    <div
      className={cn("gold-card", hero && "gold-card-hero", className)}
      {...props}
    />
  );
}
