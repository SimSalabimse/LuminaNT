import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface CollapsibleSectionProps {
  title: string;
  /** One-line summary shown while collapsed. */
  preview?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  className?: string;
  /** Extra controls on the header row (right side). */
  actions?: ReactNode;
}

/**
 * Progressive disclosure block: title + collapsed preview + expand body.
 * For Research / Ops / Plan surfaces.
 */
export function CollapsibleSection({
  title,
  preview,
  defaultOpen = false,
  open: openControlled,
  onOpenChange,
  children,
  className,
  actions,
}: CollapsibleSectionProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const controlled = openControlled !== undefined;
  const open = controlled ? openControlled : internalOpen;

  const setOpen = (next: boolean) => {
    if (!controlled) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <div
      className={cn(
        "rounded-xl border border-white/[0.06] bg-white/[0.02] overflow-hidden",
        className
      )}
    >
      <button
        type="button"
        className="w-full flex items-start gap-2 px-3.5 py-3 text-left hover:bg-white/[0.03] transition-colors"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2">
            <h4 className="section-label">{title}</h4>
            {actions && (
              <span
                className="ml-auto shrink-0"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                {actions}
              </span>
            )}
          </div>
          {!open && preview != null && preview !== false && (
            <div className="text-xs text-muted-foreground leading-snug truncate">
              {preview}
            </div>
          )}
        </div>
        <span className="shrink-0 mt-0.5 text-muted-foreground">
          {open ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </span>
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 pt-0 border-t border-white/[0.04]">
          <div className="pt-3">{children}</div>
        </div>
      )}
    </div>
  );
}
