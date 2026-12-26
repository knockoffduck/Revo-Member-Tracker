import { createSignal, For, onCleanup, Show } from "solid-js";
import { cn } from "../../lib/utils";

export function JsonViewer(props: { data: unknown; maxHeight?: string; class?: string }) {
  const [copied, setCopied] = createSignal(false);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(copiedTimer));
  const text = () =>
    typeof props.data === "string" ? props.data : JSON.stringify(props.data, null, 2);
  const isJson = () => typeof props.data !== "string";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const parts = () => {
    const json = text();
    const out: { text: string; cls: string }[] = [];
    const regex = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;
    let lastIdx = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(json)) !== null) {
      if (m.index > lastIdx) out.push({ text: json.slice(lastIdx, m.index), cls: "" });
      if (m[1] !== undefined) out.push({ text: m[1], cls: m[2] ? "text-sky-400" : "text-emerald-400" });
      else if (m[3] !== undefined) out.push({ text: m[3], cls: "text-amber-400" });
      else if (m[4] !== undefined) out.push({ text: m[4], cls: "text-violet-400" });
      lastIdx = m.index + m[0].length;
    }
    if (lastIdx < json.length) out.push({ text: json.slice(lastIdx), cls: "" });
    return out;
  };

  return (
    <div class={cn("relative rounded-md border bg-muted/30", props.class)}>
      <button
        type="button"
        onClick={copy}
        class="absolute right-2 top-2 rounded border bg-background/80 px-2 py-0.5 font-mono text-[10px] hover:bg-background"
      >
        {copied() ? "Copied" : "Copy"}
      </button>
      <pre
        class={cn(
          "overflow-auto p-3 font-mono text-[11px] leading-snug",
          isJson() ? "text-foreground" : "whitespace-pre-wrap break-all text-foreground",
        )}
        style={{ "max-height": props.maxHeight ?? "320px" }}
      >
        <Show when={isJson()} fallback={text()}>
          <For each={parts()}>{(part) => <span class={part.cls}>{part.text}</span>}</For>
        </Show>
      </pre>
    </div>
  );
}
