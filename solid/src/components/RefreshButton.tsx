import { RefreshCw } from "lucide-solid";
import { createSignal, onCleanup } from "solid-js";
import { requestRefresh } from "./live";
import { cn } from "../lib/utils";

export default function RefreshButton(props: {
  class?: string;
  reload?: boolean;
}) {
  const [text, setText] = createSignal("Refresh");
  const busy = () => text() === "Refreshing";
  let timer: ReturnType<typeof setTimeout>;
  let active = true;
  onCleanup(() => {
    active = false;
    clearTimeout(timer);
  });
  async function refresh() {
    if (busy()) return;
    clearTimeout(timer);
    if (props.reload) {
      // The directory is server-rendered and has no live subscription.
      location.reload();
      return;
    }
    setText("Refreshing");
    const [ok] = await Promise.all([
      requestRefresh(),
      new Promise((r) => setTimeout(r, 550)),
    ]);
    if (!active) return;
    setText(ok ? "Updated" : "Retry");
    timer = setTimeout(() => setText("Refresh"), 1600);
  }
  return (
    <>
      <button
        type="button"
        onClick={refresh}
        disabled={busy()}
        class={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default disabled:opacity-80",
          props.class,
        )}
        aria-label={busy() ? "Refreshing data" : "Refresh data"}
      >
        <RefreshCw
          class={cn("h-3.5 w-3.5", busy() && "animate-spin")}
          aria-hidden="true"
        />
        <span>{text()}</span>
      </button>
      <span role="status" aria-live="polite" class="sr-only">
        {text() === "Refresh" ? "" : text()}
      </span>
    </>
  );
}
