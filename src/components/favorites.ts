import { createSignal, onMount } from "solid-js";
export function favorites() {
  const [names, set] = createSignal<string[]>([]);
  let busy = false;
  onMount(() => {
    try {
      const saved = JSON.parse(
        document.body.dataset.account ??
          localStorage.getItem("gymFavorites") ??
          "[]",
      );
      if (Array.isArray(saved) && saved.every((x) => typeof x === "string"))
        set(saved);
    } catch {
      /* Storage disabled */
    }
  });
  const has = (name: string) => names().includes(name);
  async function toggle(name: string) {
    if (busy) return;
    const previous = names();
    const account = document.body.dataset.account;
    const next = has(name)
      ? previous.filter((n) => n !== name)
      : [...previous, name];
    busy = true;
    let optimistic = false;
    try {
      if (account === undefined) {
        localStorage.setItem("gymFavorites", JSON.stringify(next));
        set(next);
      } else {
        if (next.length > 20) throw Error();
        set(next);
        optimistic = true;
        const response = await fetch("/api/account/gym-preferences", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
          signal: AbortSignal.timeout(6000),
        });
        if (!response.ok) throw Error();
      }
    } catch {
      if (optimistic) set(previous);
      alert(
        next.length > 20
          ? "You can save up to 20 gyms."
          : "Could not save favourites. Please try again.",
      );
    } finally {
      busy = false;
    }
  }
  return { has, toggle, names };
}
