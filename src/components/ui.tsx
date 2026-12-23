import type { JSX } from "solid-js";
import { splitProps } from "solid-js";
import { cn } from "../lib/utils";

type Variant = "default" | "outline" | "ghost" | "destructive" | "secondary";
type Size = "default" | "sm" | "icon";

const buttonVariants: Record<Variant, string> = {
  default: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
  outline: "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
  ghost: "hover:bg-accent hover:text-accent-foreground",
  destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
  secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
};
const buttonSizes: Record<Size, string> = {
  default: "h-9 px-4 py-2 text-sm",
  sm: "h-8 rounded-md px-3 text-xs",
  icon: "h-9 w-9",
};

export function Button(
  props: JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: Variant;
    size?: Size;
  },
) {
  const [local, rest] = splitProps(props, ["class", "variant", "size"]);
  return (
    <button
      {...rest}
      class={cn(
        "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
        buttonVariants[local.variant ?? "default"],
        buttonSizes[local.size ?? "default"],
        local.class,
      )}
    />
  );
}

export function Input(props: JSX.InputHTMLAttributes<HTMLInputElement>) {
  const [local, rest] = splitProps(props, ["class"]);
  return (
    <input
      {...rest}
      class={cn(
        "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        local.class,
      )}
    />
  );
}

export function Textarea(props: JSX.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const [local, rest] = splitProps(props, ["class"]);
  return (
    <textarea
      {...rest}
      class={cn(
        "flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        local.class,
      )}
    />
  );
}

export function Label(props: JSX.LabelHTMLAttributes<HTMLLabelElement>) {
  const [local, rest] = splitProps(props, ["class"]);
  return (
    <label
      {...rest}
      class={cn("text-sm font-medium leading-none", local.class)}
    />
  );
}

export function Badge(
  props: JSX.HTMLAttributes<HTMLSpanElement> & {
    variant?: "default" | "secondary" | "destructive" | "outline";
  },
) {
  const [local, rest] = splitProps(props, ["class", "variant"]);
  const variants = {
    default: "border-transparent bg-primary text-primary-foreground",
    secondary: "border-transparent bg-secondary text-secondary-foreground",
    destructive: "border-transparent bg-destructive text-destructive-foreground",
    outline: "text-foreground",
  };
  return (
    <span
      {...rest}
      class={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold",
        variants[local.variant ?? "default"],
        local.class,
      )}
    />
  );
}

export function Switch(
  props: JSX.InputHTMLAttributes<HTMLInputElement> & {
    onCheckedChange?: (checked: boolean) => void;
  },
) {
  const [local, rest] = splitProps(props, [
    "class",
    "checked",
    "onCheckedChange",
    "onChange",
    "type",
  ]);
  return (
    <input
      {...rest}
      type="checkbox"
      role="switch"
      checked={local.checked}
      onChange={(event) => local.onCheckedChange?.(event.currentTarget.checked)}
      class={cn(
        "inline-flex h-5 w-9 cursor-pointer appearance-none rounded-full border border-transparent bg-input p-0.5 transition-colors checked:bg-primary disabled:cursor-not-allowed disabled:opacity-50",
        local.class,
      )}
    />
  );
}

export function Card(props: { class?: string; children?: JSX.Element }) {
  return (
    <div
      class={cn(
        "rounded-xl border bg-card text-card-foreground shadow-sm",
        props.class,
      )}
    >
      {props.children}
    </div>
  );
}
