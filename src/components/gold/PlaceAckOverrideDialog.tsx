import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ShortlistCard } from "@/lib/capital";
import {
  hasAtMost2Dp,
  isOverrideDirty,
  isValidOdds,
  isValidStake,
  parseInvariantNumber,
  placeAckConfirmCopy,
} from "@/lib/placeAckArgv";
import { cn } from "@/lib/utils";

const HOST_NO_FLAGS = "Export host does not accept --odds/--stake";

export type PlaceAckOverrideDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: ShortlistCard | null;
  overridesEnabled: boolean;
  mutatorsOff: boolean;
  unit: number;
  remaining: number | null;
  busy?: boolean;
  onConfirm: (odds: number | null, stake: number | null) => void | Promise<void>;
  onCancelled?: () => void;
};

function seedText(n: number): string {
  if (!Number.isFinite(n)) return "";
  return n.toFixed(2).replace(/\.?0+$/, "");
}

function loggedStakeOf(card: ShortlistCard, unit: number): number {
  if (Number.isFinite(card.stake)) return card.stake;
  return Number.isFinite(unit) && unit > 0 ? unit : 10;
}

export function PlaceAckOverrideDialog({
  open,
  onOpenChange,
  card,
  overridesEnabled,
  mutatorsOff,
  unit,
  remaining,
  busy,
  onConfirm,
  onCancelled,
}: PlaceAckOverrideDialogProps) {
  const loggedOdds = card && Number.isFinite(card.odds) ? card.odds : 0;
  const loggedStake = card ? loggedStakeOf(card, unit) : 10;
  const [oddsText, setOddsText] = useState("");
  const [stakeText, setStakeText] = useState("");

  useEffect(() => {
    if (!open || !card) return;
    setOddsText(seedText(Number.isFinite(card.odds) ? card.odds : 0));
    setStakeText(seedText(loggedStakeOf(card, unit)));
  }, [open, card, unit]);

  const parsed = useMemo(() => {
    const oddsRawOk = hasAtMost2Dp(oddsText);
    const odds = oddsRawOk ? parseInvariantNumber(oddsText) : null;
    const stake = parseInvariantNumber(stakeText);
    const oddsOk = odds != null && isValidOdds(odds);
    const stakeOk =
      stake != null && isValidStake(stake, unit, loggedStake, remaining);
    const oddsDirty = oddsOk && isOverrideDirty(odds, loggedOdds);
    const stakeDirty = stakeOk && isOverrideDirty(stake, loggedStake);
    return { odds, stake, oddsOk, stakeOk, oddsDirty, stakeDirty };
  }, [oddsText, stakeText, unit, loggedOdds, loggedStake, remaining]);

  if (!card) return null;

  const id = card.betId || "";
  const canSubmit =
    !mutatorsOff &&
    !busy &&
    Boolean(id) &&
    (overridesEnabled ? parsed.oddsOk && parsed.stakeOk : true);

  const submit = () => {
    if (!canSubmit) return;
    const ntOdds = parsed.oddsOk && parsed.odds != null ? parsed.odds : loggedOdds;
    const ntStake =
      parsed.stakeOk && parsed.stake != null ? parsed.stake : loggedStake;
    const ok = window.confirm(
      placeAckConfirmCopy({
        id,
        match: card.match,
        selection: card.selection,
        loggedOdds,
        loggedStake,
        ntOdds,
        ntStake,
      })
    );
    if (!ok) {
      onOpenChange(false);
      onCancelled?.();
      return;
    }
    onOpenChange(false);
    void onConfirm(
      overridesEnabled && parsed.oddsDirty ? parsed.odds : null,
      overridesEnabled && parsed.stakeDirty ? parsed.stake : null
    );
  };

  const fields = (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="place-ack-nt-odds" className="text-[12px] text-match-ink">
          NT odds
        </Label>
        <input
          id="place-ack-nt-odds"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          aria-label="NT odds"
          disabled={!overridesEnabled}
          value={oddsText}
          onChange={(e) => setOddsText(e.target.value)}
          className={cn(
            "h-9 w-full rounded-lg border bg-void px-2 font-mono text-[13px] tabular-nums text-match-ink outline-none",
            parsed.oddsDirty ? "border-gold-hot" : "border-hairline",
            !overridesEnabled && "cursor-not-allowed opacity-50"
          )}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="place-ack-nt-stake" className="text-[12px] text-match-ink">
          NT stake NOK
        </Label>
        <input
          id="place-ack-nt-stake"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          aria-label="NT stake NOK"
          disabled={!overridesEnabled}
          value={stakeText}
          onChange={(e) => setStakeText(e.target.value)}
          className={cn(
            "h-9 w-full rounded-lg border bg-void px-2 font-mono text-[13px] tabular-nums text-match-ink outline-none",
            parsed.stakeDirty ? "border-gold-hot" : "border-hairline",
            !overridesEnabled && "cursor-not-allowed opacity-50"
          )}
        />
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-md gap-4 p-5"
        data-testid="place-ack-override-dialog"
      >
        <DialogHeader>
          <DialogTitle>Place-ack</DialogTitle>
          <DialogDescription className="sr-only">
            Optional NT odds and stake on the same Pending row
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-[13px] font-medium text-match-ink">
            {card.match} · {card.selection}
          </div>
          <div className="font-mono text-[12px] tabular-nums text-muted-foreground">
            Logged {seedText(loggedOdds)} / {seedText(loggedStake)} NOK
          </div>
          {overridesEnabled ? (
            fields
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <div>{fields}</div>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">{HOST_NO_FLAGS}</TooltipContent>
            </Tooltip>
          )}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="gold"
            size="sm"
            disabled={!canSubmit}
            onClick={submit}
          >
            Place-ack
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
