import { RefreshCw } from "lucide-solid";
export default function RefreshButton(props: { class?: string }) {
  return (
    <button
      onClick={() => location.reload()}
      class={
        "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground " +
        props.class
      }
      aria-label="Refresh data"
    >
      <RefreshCw class="size-3.5" />
      Refresh
    </button>
  );
}
