import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-solid";
import { Badge, Button, Input, Label, Switch } from "../ui";
import { toast } from "../Toaster";

export type SortKey = "name" | "state" | "areaSize" | "postcode" | "squatRacks" | "active" | "lastUpdated";
export type GymAdminRow = {
  id: string;
  name: string;
  state: string;
  areaSize: number;
  lastUpdated: string;
  address: string;
  postcode: number;
  active: number;
  timezone: string;
  longitude: number | null;
  latitude: number | null;
  squatRacks: number;
};
type Pagination = { limit: number; offset: number; total: number };
type Search = { q: string; sort: SortKey; order: "asc" | "desc" };
type GymFormValues = {
  name: string;
  state: string;
  areaSize: string;
  address: string;
  postcode: string;
  squatRacks: string;
  timezone: string;
  latitude: string;
  longitude: string;
  active: boolean;
};
const EMPTY_FORM: GymFormValues = {
  name: "",
  state: "WA",
  areaSize: "",
  address: "",
  postcode: "",
  squatRacks: "0",
  timezone: "Australia/Perth",
  latitude: "",
  longitude: "",
  active: true,
};
const DEFAULT_ORDER: Record<SortKey, "asc" | "desc"> = {
  name: "asc",
  state: "asc",
  areaSize: "desc",
  postcode: "asc",
  squatRacks: "desc",
  active: "desc",
  lastUpdated: "desc",
};

function rowToForm(r: GymAdminRow): GymFormValues {
  return {
    name: r.name,
    state: r.state,
    areaSize: String(r.areaSize),
    address: r.address,
    postcode: String(r.postcode),
    squatRacks: String(r.squatRacks),
    timezone: r.timezone,
    latitude: r.latitude == null ? "" : String(r.latitude),
    longitude: r.longitude == null ? "" : String(r.longitude),
    active: !!r.active,
  };
}
function parseForm(v: GymFormValues) {
  return {
    name: v.name.trim(),
    state: v.state.trim(),
    areaSize: Number(v.areaSize),
    address: v.address.trim(),
    postcode: Number(v.postcode),
    squatRacks: Number(v.squatRacks),
    timezone: v.timezone.trim(),
    latitude: v.latitude.trim() === "" ? null : Number(v.latitude),
    longitude: v.longitude.trim() === "" ? null : Number(v.longitude),
    active: (v.active ? 1 : 0) as 0 | 1,
  };
}
function formatDate(iso: string) {
  const normalized = iso.includes("T") ? iso : iso.replace(" ", "T");
  const d = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(normalized) ? normalized : `${normalized}Z`);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function AdminGyms(props: {
  gyms: GymAdminRow[];
  pagination: Pagination;
  search: Search;
}) {
  const [rows, setRows] = createSignal(props.gyms);
  createEffect(() => setRows(props.gyms));
  const [inputQ, setInputQ] = createSignal(props.search.q);
  const [saving, setSaving] = createSignal(false);
  const [deletingId, setDeletingId] = createSignal<string | null>(null);
  const [createForm, setCreateForm] = createSignal<GymFormValues>({ ...EMPTY_FORM });
  const [editing, setEditing] = createSignal<GymAdminRow | null>(null);
  const [editForm, setEditForm] = createSignal<GymFormValues>({ ...EMPTY_FORM });
  const [deletingGym, setDeletingGym] = createSignal<GymAdminRow | null>(null);
  let createDialog: HTMLDialogElement | undefined;
  let editDialog: HTMLDialogElement | undefined;
  let deleteDialog: HTMLDialogElement | undefined;
  let searchTimer: ReturnType<typeof setTimeout>;

  onCleanup(() => clearTimeout(searchTimer));
  createEffect(() => {
    const value = inputQ();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (value !== props.search.q) {
        navigateAndReload({ q: value || undefined, offset: 0 });
      }
    }, 300);
  });
  // Reload once the URL changes so the server component provides new rows.
  function navigateAndReload(overrides: Record<string, string | number | undefined>) {
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined || value === null || value === "") params.delete(key);
      else params.set(key, String(value));
    }
    const qs = params.toString();
    window.location.assign(window.location.pathname + (qs ? `?${qs}` : ""));
  }

  function onSort(key: SortKey) {
    const nextOrder = props.search.sort === key ? (props.search.order === "asc" ? "desc" : "asc") : DEFAULT_ORDER[key];
    navigateAndReload({ sort: key, order: nextOrder, offset: 0 });
  }

  async function createGym(event: SubmitEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/gyms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parseForm(createForm())),
        signal: AbortSignal.timeout(15000),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        toast.success(json.message);
        createDialog?.close();
        location.reload();
      } else toast.error(json.message || "Failed to create gym");
    } catch (err) {
      toast.error((err as Error).message || "Failed to create gym");
    } finally {
      setSaving(false);
    }
  }
  async function updateGym(id: string, body: unknown) {
    const res = await fetch(`/api/admin/gyms/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    return (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
  }
  async function submitEdit(event: SubmitEvent) {
    event.preventDefault();
    const current = editing();
    if (!current) return;
    setSaving(true);
    try {
      const json = await updateGym(current.id, parseForm(editForm()));
      if (json.success) {
        toast.success(json.message || "Gym updated");
        editDialog?.close();
        setEditing(null);
        location.reload();
      } else toast.error(json.message || "Failed to update gym");
    } catch (err) {
      toast.error((err as Error).message || "Failed to update gym");
    } finally {
      setSaving(false);
    }
  }
  async function confirmDelete() {
    const current = deletingGym();
    if (!current) return;
    setDeletingId(current.id);
    try {
      const res = await fetch(`/api/admin/gyms/${encodeURIComponent(current.id)}`, {
        method: "DELETE",
        signal: AbortSignal.timeout(15000),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setRows((prev) => prev.filter((r) => r.id !== current.id));
        toast.success(json.message || "Gym deleted");
        deleteDialog?.close();
        setDeletingGym(null);
        location.reload();
      } else toast.error(json.message || "Failed to delete gym");
    } catch (err) {
      toast.error((err as Error).message || "Failed to delete gym");
    } finally {
      setDeletingId(null);
    }
  }
  async function toggleActive(row: GymAdminRow) {
    if (saving()) return;
    const next = row.active ? 0 : 1;
    setSaving(true);
    setRows((prev) => prev.map((g) => (g.id === row.id ? { ...g, active: next } : g)));
    try {
      const json = await updateGym(row.id, { active: next });
      if (json.success) {
        toast.success(next ? "Gym activated" : "Gym deactivated");
        location.reload();
      } else {
        toast.error(json.message || "Update failed");
        setRows((prev) => prev.map((g) => (g.id === row.id ? { ...g, active: row.active } : g)));
      }
    } catch (err) {
      toast.error((err as Error).message || "Update failed");
      setRows((prev) => prev.map((g) => (g.id === row.id ? { ...g, active: row.active } : g)));
    } finally {
      setSaving(false);
    }
  }

  const totalPages = () => Math.max(1, Math.ceil(props.pagination.total / props.pagination.limit));
  const currentPage = () => Math.floor(props.pagination.offset / props.pagination.limit) + 1;

  return (
    <div class="space-y-6">
      <section class="rounded-xl border bg-card p-6">
        <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="font-semibold leading-none tracking-tight">Gym locations</h2>
            <p class="mt-1 text-sm text-muted-foreground">
              {props.pagination.total} gym{props.pagination.total === 1 ? "" : "s"} · {rows().filter((g) => g.active).length} active on this page
            </p>
          </div>
          <div class="flex items-center gap-2">
            <div class="relative">
              <Search class="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search name, state or address"
                value={inputQ()}
                onInput={(e) => setInputQ(e.currentTarget.value)}
                onKeyDown={(e) => { if (e.key === "Enter") navigateAndReload({ q: inputQ() || undefined, offset: 0 }); }}
                class="w-[260px] pl-9"
              />
            </div>
            <Button size="sm" onClick={() => { setCreateForm({ ...EMPTY_FORM }); createDialog?.showModal(); }}>
              <Plus class="h-4 w-4" /> Add gym
            </Button>
          </div>
        </div>
        <div class="overflow-x-auto rounded-md border">
          <table class="w-full text-sm">
            <thead class="bg-muted/40 text-muted-foreground">
              <tr>
                {[
                  ["name", "Name"],
                  ["state", "State"],
                  ["postcode", "Postcode"],
                  ["areaSize", "Area"],
                  ["squatRacks", "Racks"],
                ].map(([key, label]) => (
                  <th class="cursor-pointer px-4 py-2 text-left font-medium" onClick={() => onSort(key as SortKey)}>
                    {label} {props.search.sort === key && (props.search.order === "asc" ? "↑" : "↓")}
                  </th>
                ))}
                <th class="px-4 py-2 text-left font-medium">Active</th>
                <th class="cursor-pointer px-4 py-2 text-left font-medium" onClick={() => onSort("lastUpdated")}>
                  Updated {props.search.sort === "lastUpdated" && (props.search.order === "asc" ? "↑" : "↓")}
                </th>
                <th class="w-24 px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              <Show when={rows().length === 0 && !saving()}>
                <tr><td colspan={8} class="py-8 text-center text-muted-foreground">No gyms found.</td></tr>
              </Show>
              <For each={rows()}>
                {(gym) => (
                  <tr class="border-t">
                    <td class="px-4 py-2 font-medium">
                      <div class="flex items-center gap-2"><Dumbbell class="h-4 w-4 text-muted-foreground" />{gym.name}</div>
                    </td>
                    <td class="px-4 py-2"><Badge variant="outline">{gym.state}</Badge></td>
                    <td class="px-4 py-2 font-mono text-muted-foreground">{gym.postcode}</td>
                    <td class="px-4 py-2 font-mono">{gym.areaSize}</td>
                    <td class="px-4 py-2 font-mono">{gym.squatRacks}</td>
                    <td class="px-4 py-2">
                      <Switch checked={!!gym.active} onCheckedChange={() => void toggleActive(gym)} disabled={saving()} aria-label="Toggle active" />
                    </td>
                    <td class="px-4 py-2 text-muted-foreground">{gym.lastUpdated ? formatDate(gym.lastUpdated) : "-"}</td>
                    <td class="px-4 py-2">
                      <div class="flex items-center gap-1">
                        <Button variant="ghost" size="icon" aria-label="Edit gym" onClick={() => { setEditing(gym); setEditForm(rowToForm(gym)); editDialog?.showModal(); }}>
                          <Pencil class="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label="Delete gym" onClick={() => { setDeletingGym(gym); deleteDialog?.showModal(); }}>
                          <Trash2 class="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
        <Show when={props.pagination.total > props.pagination.limit}>
          <div class="flex items-center justify-between border-t px-6 py-4">
            <p class="text-xs text-muted-foreground">Page {currentPage()} of {totalPages()}</p>
            <div class="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={props.pagination.offset === 0} onClick={() => navigateAndReload({ offset: Math.max(0, props.pagination.offset - props.pagination.limit) })}>
                <ChevronLeft class="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" disabled={props.pagination.offset + props.pagination.limit >= props.pagination.total} onClick={() => navigateAndReload({ offset: props.pagination.offset + props.pagination.limit })}>
                <ChevronRight class="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Show>
      </section>

      <dialog ref={createDialog} class="w-full max-w-md rounded-xl p-0 shadow-lg backdrop:bg-black/50" onClick={(e) => { if (e.target === createDialog) createDialog?.close(); }}>
        <form onSubmit={createGym} class="space-y-4 p-6">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold">Add gym</h2>
            <Button type="button" variant="ghost" size="icon" onClick={() => createDialog?.close()}><X class="h-4 w-4" /></Button>
          </div>
          <GymFormFields idPrefix="create" values={createForm()} onChange={(k, v) => setCreateForm((f) => ({ ...f, [k]: v }))} />
          <div class="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => createDialog?.close()} disabled={saving()}>Cancel</Button>
            <Button type="submit" disabled={saving()}>
              {saving() && <Loader2 class="h-4 w-4 animate-spin" />}
              Create
            </Button>
          </div>
        </form>
      </dialog>

      <dialog ref={editDialog} class="w-full max-w-md rounded-xl p-0 shadow-lg backdrop:bg-black/50" onClick={(e) => { if (e.target === editDialog) { editDialog?.close(); setEditing(null); } }}>
        <form onSubmit={submitEdit} class="space-y-4 p-6">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold">Edit gym</h2>
            <Button type="button" variant="ghost" size="icon" onClick={() => { editDialog?.close(); setEditing(null); }}><X class="h-4 w-4" /></Button>
          </div>
          <Show when={editing()}>
            <GymFormFields idPrefix="edit" values={editForm()} onChange={(k, v) => setEditForm((f) => ({ ...f, [k]: v }))} />
          </Show>
          <div class="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => { editDialog?.close(); setEditing(null); }} disabled={saving()}>Cancel</Button>
            <Button type="submit" disabled={saving()}>
              {saving() && <Loader2 class="h-4 w-4 animate-spin" />}
              Save
            </Button>
          </div>
        </form>
      </dialog>

      <dialog ref={deleteDialog} class="w-full max-w-sm rounded-xl p-0 shadow-lg backdrop:bg-black/50" onClick={(e) => { if (e.target === deleteDialog) { deleteDialog?.close(); setDeletingGym(null); } }}>
        <div class="space-y-4 p-6">
          <div class="flex items-start gap-3">
            <AlertTriangle class="mt-0.5 h-5 w-5 text-destructive" />
            <div>
              <h2 class="text-lg font-semibold">Delete gym?</h2>
              <p class="text-sm text-muted-foreground">
                This permanently removes <span class="font-medium text-foreground">{deletingGym()?.name}</span> from the registry. If historical count records exist, deletion will be blocked — deactivate instead.
              </p>
            </div>
          </div>
          <div class="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { deleteDialog?.close(); setDeletingGym(null); }} disabled={!!deletingId()}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={!!deletingId()}>
              {deletingId() === deletingGym()?.id && <Loader2 class="h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

function GymFormFields(props: {
  idPrefix: string;
  values: GymFormValues;
  onChange: <K extends keyof GymFormValues>(key: K, value: GymFormValues[K]) => void;
}) {
  return (
    <>
      <div class="space-y-2">
        <Label for={`${props.idPrefix}-gym-name`}>Name</Label>
        <Input id={`${props.idPrefix}-gym-name`} value={props.values.name} onInput={(e) => props.onChange("name", e.currentTarget.value)} placeholder="e.g. Revo Athletic Malaga" required />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-2">
          <Label for={`${props.idPrefix}-gym-state`}>State</Label>
          <Input id={`${props.idPrefix}-gym-state`} value={props.values.state} onInput={(e) => props.onChange("state", e.currentTarget.value)} placeholder="WA" required />
        </div>
        <div class="space-y-2">
          <Label for={`${props.idPrefix}-gym-postcode`}>Postcode</Label>
          <Input id={`${props.idPrefix}-gym-postcode`} type="number" value={props.values.postcode} onInput={(e) => props.onChange("postcode", e.currentTarget.value)} placeholder="6090" required />
        </div>
      </div>
      <div class="space-y-2">
        <Label for={`${props.idPrefix}-gym-address`}>Address</Label>
        <Input id={`${props.idPrefix}-gym-address`} value={props.values.address} onInput={(e) => props.onChange("address", e.currentTarget.value)} placeholder="123 Example St, Suburb" required />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-2">
          <Label for={`${props.idPrefix}-gym-area`}>Area size (m²)</Label>
          <Input id={`${props.idPrefix}-gym-area`} type="number" value={props.values.areaSize} onInput={(e) => props.onChange("areaSize", e.currentTarget.value)} placeholder="1800" required />
        </div>
        <div class="space-y-2">
          <Label for={`${props.idPrefix}-gym-racks`}>Squat racks</Label>
          <Input id={`${props.idPrefix}-gym-racks`} type="number" value={props.values.squatRacks} onInput={(e) => props.onChange("squatRacks", e.currentTarget.value)} min={0} />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-2">
          <Label for={`${props.idPrefix}-gym-lat`}>Latitude</Label>
          <Input id={`${props.idPrefix}-gym-lat`} type="number" step="any" value={props.values.latitude} onInput={(e) => props.onChange("latitude", e.currentTarget.value)} placeholder="-31.84" />
        </div>
        <div class="space-y-2">
          <Label for={`${props.idPrefix}-gym-lng`}>Longitude</Label>
          <Input id={`${props.idPrefix}-gym-lng`} type="number" step="any" value={props.values.longitude} onInput={(e) => props.onChange("longitude", e.currentTarget.value)} placeholder="115.85" />
        </div>
      </div>
      <div class="space-y-2">
        <Label for={`${props.idPrefix}-gym-tz`}>Timezone</Label>
        <Input id={`${props.idPrefix}-gym-tz`} value={props.values.timezone} onInput={(e) => props.onChange("timezone", e.currentTarget.value)} placeholder="Australia/Perth" required />
      </div>
      <div class="flex items-center gap-2">
        <Switch id={`${props.idPrefix}-gym-active`} checked={props.values.active} onCheckedChange={(checked) => props.onChange("active", checked)} />
        <Label for={`${props.idPrefix}-gym-active`}>Active (visible on public site)</Label>
      </div>
    </>
  );
}
