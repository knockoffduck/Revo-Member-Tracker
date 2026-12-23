import { createSignal } from "solid-js";
import { Button, Input, Label, Textarea } from "./ui";
import { renderMarkdown } from "../lib/markdown";

export default function CreateUpdateForm() {
  const [title, setTitle] = createSignal("");
  const [category, setCategory] = createSignal<"feature" | "fix" | "update" | "event">("feature");
  const [content, setContent] = createSignal("");
  const [loading, setLoading] = createSignal(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await fetch("/api/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title(),
          category: category(),
          content: content(),
          status: "published",
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (result.success) {
        location.assign("/updates");
        return;
      }
      alert(`Failed to create update: ${result.error ?? "Unknown error"}`);
    } catch (error) {
      console.error(error);
      alert("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div class="container mx-auto max-w-2xl px-4 py-8">
      <h1 class="mb-6 text-3xl font-bold">Create New Update</h1>
      <form onSubmit={submit} class="space-y-6">
        <div class="space-y-2">
          <Label for="update-title">Title</Label>
          <Input
            id="update-title"
            required
            maxLength={120}
            value={title()}
            onInput={(e) => setTitle(e.currentTarget.value)}
          />
        </div>
        <div class="space-y-2">
          <Label for="update-category">Category</Label>
          <select
            id="update-category"
            class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
            value={category()}
            onChange={(e) => setCategory(e.currentTarget.value as "feature" | "fix" | "update" | "event")}
          >
            <option value="feature">Feature</option>
            <option value="fix">Fix</option>
            <option value="update">Update</option>
            <option value="event">Event</option>
          </select>
        </div>
        <div class="space-y-2">
          <Label for="update-content">Content (Markdown)</Label>
          <Textarea
            id="update-content"
            required
            maxLength={10000}
            class="min-h-[200px] font-mono"
            value={content()}
            onInput={(e) => setContent(e.currentTarget.value)}
            placeholder="# Heading&#10;&#10;Explain the update here..."
          />
        </div>
        <div class="space-y-2 rounded-md border bg-muted/50 p-4">
          <Label>Preview</Label>
          <div class="prose mt-2 max-w-none dark:prose-invert">
            {content() ? (
              <div innerHTML={renderMarkdown(content())} />
            ) : (
              <p class="italic text-muted-foreground">Nothing to preview</p>
            )}
          </div>
        </div>
        <div class="flex justify-end gap-4">
          <Button type="button" variant="outline" onClick={() => history.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading()}>
            {loading() ? "Publishing..." : "Publish Update"}
          </Button>
        </div>
      </form>
    </div>
  );
}
