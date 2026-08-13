/** Cinematic light only — no floating shapes competing with data. */
export function AmbientOrbs() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden
    >
      <div className="absolute -top-48 -left-32 h-[42rem] w-[42rem] rounded-full bg-[hsl(42_70%_42%/0.16)] blur-[140px] animate-aurora" />
      <div className="absolute top-[18%] right-[-12%] h-[36rem] w-[36rem] rounded-full bg-[hsl(230_55%_48%/0.12)] blur-[150px]" />
      <div className="absolute bottom-[-20%] left-[28%] h-[28rem] w-[28rem] rounded-full bg-[hsl(154_50%_30%/0.07)] blur-[130px]" />
      <div className="atmosphere-noise" />
      <div className="atmosphere-vignette" />
    </div>
  );
}
