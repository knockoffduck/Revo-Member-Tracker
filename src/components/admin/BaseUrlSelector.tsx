import { createEffect, createSignal, onCleanup } from "solid-js";
import { RotateCcw, Save, Server } from "lucide-solid";
import { Button, Input, Label } from "../ui";
import { baseUrl, resetBaseUrl, setBaseUrl } from "./base";

export function BaseUrlSelector() {
  const [draft, setDraft] = createSignal(baseUrl());
  const [saved, setSaved] = createSignal(false);
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  createEffect(() => setDraft(baseUrl()));
  onCleanup(() => clearTimeout(savedTimer));
  const validUrl = () => {
    try {
      const url = new URL(draft());
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  };
  function save() {
    if (!validUrl()) return;
    setBaseUrl(draft());
    setDraft(baseUrl());
    setSaved(true);
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => setSaved(false), 1500);
  }
  function reset() {
    resetBaseUrl();
    setDraft(baseUrl());
  }

  return (
    <div class="space-y-3 rounded-lg border bg-card p-4">
      <div class="flex items-center gap-2 text-sm font-medium">
        <Server class="h-4 w-4" />
        Backend Connection
      </div>
      <div class="space-y-2">
        <Label for="base-url" class="text-xs text-muted-foreground">
          This browser remembers the selected API URL.
        </Label>
        <div class="flex gap-2">
          <Input
            id="base-url"
            value={draft()}
            onInput={(e) => setDraft(e.currentTarget.value)}
            placeholder="http://localhost:3001"
            class="font-mono text-sm"
          />
          <Button onClick={save} size="sm" variant={saved() ? "secondary" : "default"} disabled={!validUrl()}>
            <Save class="h-3.5 w-3.5" />
            {saved() ? "Saved" : "Save"}
          </Button>
          <Button onClick={reset} size="sm" variant="ghost" title="Reset to default">
            <RotateCcw class="h-3.5 w-3.5" />
          </Button>
        </div>
        <p class="text-xs text-muted-foreground">
          Current URL: <span class="font-mono text-foreground">{baseUrl()}</span>
        </p>
      </div>
    </div>
  );
}
