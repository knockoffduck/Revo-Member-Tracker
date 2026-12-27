import type { JSX } from "solid-js";
import { splitProps } from "solid-js";

const buttonBase =
  "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50";
const buttonVariants = {
  default: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
  outline:
    "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
  destructive:
    "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
};
const buttonSizes = {
  default: "h-9 px-4 py-2 text-sm",
  lg: "h-11 px-4 py-2 text-sm",
};

export function AuthButton(
  props: JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: keyof typeof buttonVariants;
    size?: keyof typeof buttonSizes;
  },
) {
  const [local, rest] = splitProps(props, ["class", "variant", "size"]);
  const variant = buttonVariants[local.variant ?? "default"];
  const size = buttonSizes[local.size ?? "default"];
  return (
    <button
      {...rest}
      class={`${buttonBase} ${variant} ${size}${local.class ? ` ${local.class}` : ""}`}
    />
  );
}

export function AuthInput(props: JSX.InputHTMLAttributes<HTMLInputElement>) {
  const [local, rest] = splitProps(props, ["class"]);
  return (
    <input
      {...rest}
      class={`flex h-9 w-full max-w-md rounded-md border border-input bg-background/50 px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50${local.class ? ` ${local.class}` : ""}`}
    />
  );
}

export function AuthLabel(props: JSX.LabelHTMLAttributes<HTMLLabelElement>) {
  const [local, rest] = splitProps(props, ["class"]);
  return (
    <label
      {...rest}
      class={
        local.class
          ? `font-medium leading-none ${local.class}`
          : "text-sm font-medium leading-none"
      }
    />
  );
}
