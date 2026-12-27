export function showToast(
  container: HTMLElement,
  variant: "default" | "destructive",
  title: string,
  description?: string,
) {
  const item = document.createElement("div");
  item.setAttribute("role", "status");
  item.className =
    "rounded-lg border p-4 shadow-lg " +
    (variant === "destructive"
      ? "border-destructive/40 bg-destructive text-destructive-foreground"
      : "border-border bg-card text-card-foreground");
  const heading = document.createElement("div");
  heading.className = "font-semibold text-sm";
  heading.textContent = title;
  item.append(heading);
  if (description) {
    const body = document.createElement("div");
    body.className = "mt-1 text-sm opacity-80";
    body.textContent = description;
    item.append(body);
  }
  container.append(item);
  while (container.children.length > 4) container.firstElementChild?.remove();
  setTimeout(() => item.remove(), 4200);
}
