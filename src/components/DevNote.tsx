import { ExternalLink } from "lucide-solid";

import { cn } from "@/lib/utils";

interface DevNoteProps {
  className?: string;
  variant?: "compact" | "full";
}

export function DevNote({ className, variant = "full" }: DevNoteProps) {
  return (
    <div class={cn("flex flex-col items-center gap-2", className)}>
      <div class="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
        <span class="h-[1px] w-4 bg-border/50" />
        Dev Note
        <span class="h-[1px] w-4 bg-border/50" />
      </div>
      <p
        class={cn(
          "text-muted-foreground leading-relaxed text-center font-medium",
          variant === "compact" ? "text-xs max-w-xs" : "text-sm max-w-md",
        )}
      >
        This app is 100% ad-free and maintained by{" "}
        <a
          href="https://dvcklab.com"
          target="_blank"
          class="text-foreground hover:text-primary transition-colors underline underline-offset-4 decoration-border hover:decoration-primary"
        >
          Dvcklab
        </a>
        . We build high-performance tools for the Perth community. Need
        something custom?{" "}
        <a
          href="https://dvcklab.com"
          target="_blank"
          class="inline-flex items-center gap-1 text-primary underline underline-offset-4 decoration-primary/40 hover:decoration-primary group"
        >
          Let&apos;s chat
          <ExternalLink class="w-3 h-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </a>
      </p>
    </div>
  );
}
