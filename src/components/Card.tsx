import type { JSX } from "solid-js";
const card =
  (base: string) => (props: { class?: string; children?: JSX.Element }) => (
    <div class={[base, props.class].filter(Boolean).join(" ")}>
      {props.children}
    </div>
  );
export const Card = card(
  "rounded-xl border bg-card text-card-foreground shadow",
);
export const CardHeader = card("flex flex-col space-y-1.5");
export const CardTitle = card("font-semibold leading-none tracking-tight");
export const CardDescription = card("text-sm text-muted-foreground");
export const CardContent = card("");
