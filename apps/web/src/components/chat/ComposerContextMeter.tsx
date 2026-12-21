import type { ContextWindowSnapshot } from "@fidaryn/client-runtime/state/context-window";
import { useGT, useLocale } from "gt-react";

import { formatContextWindowTokens } from "../../lib/contextWindow";
import { cn } from "~/lib/utils";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

function contextMeterTone(used: number | null): "error" | "caution" | "warning" | null {
  if (used === null) return null;
  return used >= 90 ? "error" : used >= 75 ? "caution" : used >= 50 ? "warning" : null;
}

/** Context use beside the model name: a bar, then the percentage. */
export function ComposerContextMeter({ usage }: { usage: ContextWindowSnapshot }) {
  const gt = useGT();
  const locale = useLocale();
  const maxTokens = usage.maxTokens != null && usage.maxTokens > 0 ? usage.maxTokens : null;
  const used =
    maxTokens !== null && usage.usedPercentage !== null
      ? Math.round(Math.max(0, Math.min(100, usage.usedPercentage)))
      : null;
  const tone = contextMeterTone(used);
  const usedTokens = formatContextWindowTokens(usage.usedTokens);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            data-composer-context-meter
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-xs text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/30"
          />
        }
      >
        {used !== null ? (
          <span
            aria-hidden
            className="relative h-[3px] w-10 shrink-0 overflow-hidden rounded-full bg-muted-foreground/25"
          >
            <span
              className={cn(
                "absolute inset-y-0 start-0 rounded-full",
                tone === "error"
                  ? "bg-destructive"
                  : tone === "caution"
                    ? "bg-caution"
                    : tone === "warning"
                      ? "bg-warning"
                      : "bg-muted-foreground/70",
              )}
              style={{ width: `${used}%` }}
            />
          </span>
        ) : null}
        <span
          className={cn(
            "tabular-nums",
            tone === "error" && "text-destructive",
            tone === "caution" && "text-caution",
            tone === "warning" && "text-warning-foreground",
          )}
        >
          {used !== null
            ? gt("Context {used}%", { used })
            : gt("Context {usedTokens}", { usedTokens })}
        </span>
      </TooltipTrigger>
      <TooltipPopup side="top">
        <div className="flex flex-col gap-0.5">
          <span className="text-foreground">{gt("Context window")}</span>
          <span className="text-muted-foreground">
            {maxTokens !== null
              ? gt("{used} of {max} tokens", {
                  used: usage.usedTokens.toLocaleString(locale),
                  max: maxTokens.toLocaleString(locale),
                })
              : gt("{usedTokens} tokens used", { usedTokens })}
          </span>
        </div>
      </TooltipPopup>
    </Tooltip>
  );
}
