import type { ReactNode } from "react";
import { FileText } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { pathBasename } from "@/lib/presentation";
import { cn } from "@/lib/utils";

interface FileLinkProps {
  path: string;
  /** Override visible label (defaults to basename). */
  label?: ReactNode;
  className?: string;
  /** Optional click (open/reveal/navigate). */
  onClick?: () => void;
  showIcon?: boolean;
}

/**
 * Primary text = basename; full path only in tooltip.
 * Presentation-only — no automatic FS open unless onClick is provided.
 */
export function FileLink({
  path,
  label,
  className,
  onClick,
  showIcon = true,
}: FileLinkProps) {
  const name = pathBasename(path) || path || "—";
  const content = (
    <>
      {showIcon && (
        <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
      )}
      <span className="truncate font-mono text-xs">{label ?? name}</span>
    </>
  );

  const sharedClass = cn(
    "inline-flex max-w-full items-center gap-1.5 rounded-md px-1 py-0.5",
    "text-foreground/90 hover:text-primary hover:bg-primary/10 transition-colors",
    onClick && "cursor-pointer",
    className
  );

  const trigger = onClick ? (
    <button type="button" className={sharedClass} onClick={onClick}>
      {content}
    </button>
  ) : (
    <span className={sharedClass}>{content}</span>
  );

  if (!path) {
    return trigger;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{trigger}</TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-sm break-all font-mono text-[11px] leading-snug"
      >
        {path}
      </TooltipContent>
    </Tooltip>
  );
}
