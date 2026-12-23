import { For, onCleanup, onMount, createSignal } from "solid-js";

type ToastItem = {
  id: number;
  title: string;
  description?: string;
  variant: "default" | "destructive";
};

function emit(detail: Omit<ToastItem, "id" | "variant"> & { variant?: ToastItem["variant"] }) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("app:toast", { detail }));
}

export const toast = {
  success(title: string, description?: string) {
    emit({ title, description });
  },
  error(title: string, description?: string) {
    emit({ title, description, variant: "destructive" });
  },
};

export default function Toaster() {
  const [items, setItems] = createSignal<ToastItem[]>([]);
  let nextId = 1;
  const onToast = (event: Event) => {
    const detail = (event as CustomEvent).detail as {
      title: string;
      description?: string;
      variant?: ToastItem["variant"];
    };
    const item: ToastItem = {
      id: nextId++,
      title: detail.title,
      description: detail.description,
      variant: detail.variant ?? "default",
    };
    setItems((current) => [...current, item].slice(-4));
    setTimeout(() => {
      setItems((current) => current.filter((t) => t.id !== item.id));
    }, 4200);
  };
  onMount(() => {
    window.addEventListener("app:toast", onToast);
    onCleanup(() => window.removeEventListener("app:toast", onToast));
  });
  return (
    <div class="fixed top-4 right-4 z-[2000] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2">
      <For each={items()}>
        {(item) => (
          <div
            role="status"
            class={
              "rounded-lg border p-4 shadow-lg " +
              (item.variant === "destructive"
                ? "border-destructive/40 bg-destructive text-destructive-foreground"
                : "border-border bg-card text-card-foreground")
            }
          >
            <div class="font-semibold text-sm">{item.title}</div>
            {item.description && (
              <div class="mt-1 text-sm opacity-80">{item.description}</div>
            )}
          </div>
        )}
      </For>
    </div>
  );
}
