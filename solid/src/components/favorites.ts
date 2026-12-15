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
    const next = has(name)
      ? names().filter((n) => n !== name)
      : [...names(), name];
    busy = true;
    try {
      const account = document.body.dataset.account;
      if (account === undefined)
        localStorage.setItem("gymFavorites", JSON.stringify(next));
      else {
        if (account === "null" || next.length > 20) throw Error();
        const response = await fetch("/api/account/gym-preferences", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
          signal: AbortSignal.timeout(6000),
        });
        if (!response.ok) throw Error();
      }
      set(next);
    } catch {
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
