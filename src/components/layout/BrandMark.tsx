import { cn } from "@/lib/utils";

/** 2D three-tine crown — ornament only, not a 3D render. */
function CrownMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      className={className}
      width={28}
      height={28}
      aria-hidden
    >
      <path
        d="M5.2 18.4 8.4 8.2l5.6 7.1 5.6-7.1 3.2 10.2"
        fill="none"
        stroke="#F5D76A"
        strokeWidth="1.35"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M5 18.6h18v2.1c0 .7-.5 1.2-1.2 1.2H6.2C5.5 21.9 5 21.4 5 20.7v-2.1z"
        fill="#1A1408"
        fillOpacity="0.28"
        stroke="#1A1408"
        strokeWidth="0.85"
      />
      <path
        d="M6 18.3h16"
        stroke="#1A1408"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <circle cx="8.4" cy="7.3" r="1.3" fill="#F5D76A" />
      <circle cx="14" cy="5.4" r="1.5" fill="#F5D76A" />
      <circle cx="19.6" cy="7.3" r="1.3" fill="#F5D76A" />
    </svg>
  );
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5 min-w-0", compact && "gap-0")}>
      <div
        className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
        style={{
          background:
            "linear-gradient(145deg, #E0B83A 0%, #C9A227 52%, #A67C1A 100%)",
          boxShadow: "0 0 16px -4px rgba(201,162,39,0.5)",
        }}
      >
        <CrownMark className="h-7 w-7" />
      </div>
      {!compact && (
        <div className="hidden sm:flex flex-col leading-none min-w-0">
          <span className="font-sans text-[15px] font-semibold tracking-tight text-foreground">
            Lumina
            <span className="text-gold">NT</span>
          </span>
        </div>
      )}
    </div>
  );
}
