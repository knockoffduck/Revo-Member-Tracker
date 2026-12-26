import { Badge } from "./ui";
import { renderMarkdown } from "../lib/markdown";

type Category = "feature" | "fix" | "update" | "event" | null;

function categoryColor(category: Category) {
  switch (category) {
    case "feature":
      return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300";
    case "fix":
      return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300";
    case "event":
      return "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300";
    default:
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
}

function parseTimestamp(value?: string | null) {
  if (!value || !value.trim()) return null;
  const trimmed = value.trim();
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const normalized = trimmed.includes("T")
    ? trimmed
    : trimmed.includes(" ")
      ? trimmed.replace(" ", "T")
      : `${trimmed}T00:00:00`;
  const date = new Date(hasZone ? normalized : normalized + "Z");
  if (!Number.isFinite(date.getTime())) return null;
  return date;
}

export function UpdateCard(props: {
  title: string;
  date: string;
  category: Category;
  content: string;
}) {
  const publishedAt = () => parseTimestamp(props.date);
  const formatted = () =>
    publishedAt()?.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Australia/Perth",
    });
  return (
    <div class="mb-6 w-full rounded-xl border bg-card text-card-foreground shadow-sm">
      <div class="flex flex-col space-y-1.5 p-6">
        <div class="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
          <div class="flex flex-col gap-1">
            <h2 class="text-2xl font-bold">{props.title}</h2>
            {publishedAt() && (
              <time
                dateTime={publishedAt()!.toISOString()}
                class="text-sm text-muted-foreground"
              >
                {formatted()}
              </time>
            )}
          </div>
          {props.category && (
            <Badge variant="outline" class={categoryColor(props.category)}>
              {props.category.charAt(0).toUpperCase() + props.category.slice(1)}
            </Badge>
          )}
        </div>
      </div>
      <div class="p-6 pt-0">
        <div
          class="prose dark:prose-invert max-w-none"
          innerHTML={renderMarkdown(props.content)}
        />
      </div>
    </div>
  );
}
