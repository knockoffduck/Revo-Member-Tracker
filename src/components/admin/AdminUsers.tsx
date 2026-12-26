import { createEffect, createSignal, For, onCleanup, onMount, Show, untrack } from "solid-js";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-solid";
import { Button, Input, Label, Switch } from "../ui";
import { BaseUrlSelector } from "./BaseUrlSelector";
import { toast } from "../Toaster";
import { baseUrl, buildProxyUrl, initBaseUrl } from "./base";

type AdminUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  isAdmin: boolean;
  createdAt: string;
  updatedAt: string;
  gymPreferences: unknown;
};
type Pagination = { limit: number; offset: number; total: number };

function formatDate(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function AdminUsers() {
  onMount(initBaseUrl);
  const [users, setUsers] = createSignal<AdminUser[]>([]);
  const [pagination, setPagination] = createSignal<Pagination>({ limit: 25, offset: 0, total: 0 });
  const [loading, setLoading] = createSignal(false);
  const [q, setQ] = createSignal("");
  const [debouncedQ, setDebouncedQ] = createSignal("");
  const [sort, setSort] = createSignal("createdAt");
  const [order, setOrder] = createSignal<"asc" | "desc">("desc");
  const [editingUser, setEditingUser] = createSignal<AdminUser | null>(null);
  const [savingUser, setSavingUser] = createSignal(false);
  const [deletingUser, setDeletingUser] = createSignal<string | null>(null);
  let editDialog: HTMLDialogElement | undefined;
  let deleteDialog: HTMLDialogElement | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let fetchSequence = 0;

  createEffect(() => {
    const value = q();
    clearTimeout(timer);
    timer = setTimeout(() => {
      setDebouncedQ(value);
      setPagination((p) => ({ ...p, offset: 0 }));
    }, 300);
  });
  onCleanup(() => clearTimeout(timer));

  async function fetchUsers() {
    const sequence = ++fetchSequence;
    const current = untrack(pagination);
    setLoading(true);
    try {
      const url = buildProxyUrl(baseUrl(), "/admin/users", {
        q: debouncedQ() || undefined,
        limit: current.limit,
        offset: current.offset,
        sort: sort(),
        order: order(),
      });
      const res = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: { users: AdminUser[]; pagination: Pagination };
        error?: string;
      };
      if (sequence !== fetchSequence) return;
      if (!res.ok || !json.success) {
        toast.error(json.error || `Failed to load users (HTTP ${res.status})`);
        return;
      }
      setUsers(json.data?.users ?? []);
      const next = json.data?.pagination;
      if (
        next &&
        (next.limit !== current.limit ||
          next.offset !== current.offset ||
          next.total !== current.total)
      ) {
        setPagination(next);
      }
    } catch (err) {
      if (sequence === fetchSequence) {
        toast.error((err as Error).message || "Failed to load users");
      }
    } finally {
      if (sequence === fetchSequence) setLoading(false);
    }
  }
  createEffect(() => {
    debouncedQ();
    pagination();
    sort();
    order();
    baseUrl();
    void fetchUsers();
  });

  async function updateUser(
    id: string,
    body: Partial<Pick<AdminUser, "name" | "email" | "isAdmin">>,
  ) {
    setSavingUser(true);
    try {
      const res = await fetch(buildProxyUrl(baseUrl(), `/admin/users/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: AdminUser;
        error?: string;
      };
      if (!res.ok || !json.success) {
        toast.error(json.error || `Update failed (HTTP ${res.status})`);
        setUsers((prev) => prev.map((u) => (u.id === id ? { ...u } : u)));
        return false;
      }
      setUsers((prev) => prev.map((u) => (u.id === id ? json.data ?? u : u)));
      toast.success("User updated");
      return true;
    } catch (err) {
      toast.error((err as Error).message || "Update failed");
      return false;
    } finally {
      setSavingUser(false);
    }
  }

  async function deleteUser(id: string) {
    setDeletingUser(id);
    try {
      const res = await fetch(buildProxyUrl(baseUrl(), `/admin/users/${id}`), {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        toast.error(json.error || `Delete failed (HTTP ${res.status})`);
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== id));
      setPagination((p) => {
        const total = Math.max(0, p.total - 1);
        const offset =
          p.offset >= total && p.offset > 0 ? Math.max(0, p.offset - p.limit) : p.offset;
        return { ...p, offset, total };
      });
      toast.success("User deleted");
    } catch (err) {
      toast.error((err as Error).message || "Delete failed");
    } finally {
      setDeletingUser(null);
    }
  }

  function toggleSort(field: string, defaultOrder: "asc" | "desc") {
    if (sort() === field) setOrder((o) => (o === "asc" ? "desc" : "asc"));
    else {
      setSort(field);
      setOrder(defaultOrder);
    }
  }
  function openEdit(user: AdminUser) {
    setEditingUser({ ...user });
    editDialog?.showModal();
  }
  function closeEdit() {
    editDialog?.close();
    setEditingUser(null);
  }
  function openDelete(user: AdminUser) {
    setEditingUser(user);
    deleteDialog?.showModal();
  }
  function closeDelete() {
    deleteDialog?.close();
    setEditingUser(null);
  }
  async function saveEdit(event: SubmitEvent) {
    event.preventDefault();
    const current = editingUser();
    if (!current) return;
    const ok = await updateUser(current.id, {
      name: current.name,
      email: current.email,
      isAdmin: current.isAdmin,
    });
    if (ok) closeEdit();
  }
  async function confirmDelete() {
    const current = editingUser();
    if (!current) return;
    await deleteUser(current.id);
    closeDelete();
  }

  const totalPages = () => Math.max(1, Math.ceil(pagination().total / pagination().limit));
  const currentPage = () => Math.floor(pagination().offset / pagination().limit) + 1;

  return (
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Users</h1>
        <p class="text-sm text-muted-foreground">
          View, search, edit and manage accounts. Admin status can be toggled inline.
        </p>
      </div>

      <BaseUrlSelector />

      <section class="rounded-xl border bg-card p-6">
        <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="font-semibold leading-none tracking-tight">User accounts</h2>
            <p class="mt-1 text-sm text-muted-foreground">
              {pagination().total} total user{pagination().total === 1 ? "" : "s"}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <div class="relative">
              <Search class="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search name or email"
                value={q()}
                onInput={(e) => setQ(e.currentTarget.value)}
                class="w-[240px] pl-9"
              />
            </div>
            <Button variant="outline" size="icon" onClick={fetchUsers} disabled={loading()}>
              {loading() ? <Loader2 class="h-4 w-4 animate-spin" /> : <Search class="h-4 w-4" />}
            </Button>
          </div>
        </div>
        <div class="overflow-x-auto rounded-md border">
          <table class="w-full text-sm">
            <thead class="bg-muted/40 text-muted-foreground">
              <tr>
                <th class="cursor-pointer px-4 py-2 text-left font-medium" onClick={() => toggleSort("name", "asc")}>
                  Name {sort() === "name" && (order() === "asc" ? "↑" : "↓")}
                </th>
                <th class="cursor-pointer px-4 py-2 text-left font-medium" onClick={() => toggleSort("email", "asc")}>
                  Email {sort() === "email" && (order() === "asc" ? "↑" : "↓")}
                </th>
                <th class="px-4 py-2 text-left font-medium">Admin</th>
                <th class="cursor-pointer px-4 py-2 text-left font-medium" onClick={() => toggleSort("createdAt", "desc")}>
                  Joined {sort() === "createdAt" && (order() === "asc" ? "↑" : "↓")}
                </th>
                <th class="w-12 px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              <Show when={users().length === 0 && !loading()}>
                <tr>
                  <td colspan={5} class="py-8 text-center text-muted-foreground">No users found.</td>
                </tr>
              </Show>
              <For each={users()}>
                {(user) => (
                  <tr class="border-t">
                    <td class="px-4 py-2 font-medium">
                      <div class="flex items-center gap-2">
                        {user.isAdmin ? <ShieldCheck class="h-4 w-4 text-primary" /> : <UserIcon class="h-4 w-4 text-muted-foreground" />}
                        {user.name}
                      </div>
                    </td>
                    <td class="px-4 py-2">{user.email}</td>
                    <td class="px-4 py-2">
                      <Switch
                        checked={!!user.isAdmin}
                        onCheckedChange={(checked) => void updateUser(user.id, { isAdmin: checked })}
                        disabled={savingUser()}
                        aria-label="Toggle admin"
                      />
                    </td>
                    <td class="px-4 py-2 text-muted-foreground">{user.createdAt ? formatDate(user.createdAt) : "-"}</td>
                    <td class="px-4 py-2">
                      <div class="flex items-center gap-1">
                        <Button variant="ghost" size="icon" aria-label="Edit user" onClick={() => openEdit(user)}>
                          <Pencil class="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label="Delete user" onClick={() => openDelete(user)}>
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
        <Show when={pagination().total > pagination().limit}>
          <div class="flex items-center justify-between border-t px-6 py-4">
            <p class="text-xs text-muted-foreground">Page {currentPage()} of {totalPages()}</p>
            <div class="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={pagination().offset === 0} onClick={() => setPagination((p) => ({ ...p, offset: Math.max(0, p.offset - p.limit) }))}>
                <ChevronLeft class="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" disabled={pagination().offset + pagination().limit >= pagination().total} onClick={() => setPagination((p) => ({ ...p, offset: p.offset + p.limit }))}>
                <ChevronRight class="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Show>
      </section>

      <dialog ref={editDialog} class="w-full max-w-md rounded-xl p-0 shadow-lg backdrop:bg-black/50" onClick={(e) => { if (e.target === editDialog) closeEdit(); }}>
        <form onSubmit={saveEdit} class="space-y-4 p-6">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold">Edit user</h2>
            <Button type="button" variant="ghost" size="icon" onClick={closeEdit}><X class="h-4 w-4" /></Button>
          </div>
          <Show when={editingUser()}>
            {(user) => (
              <>
                <div class="space-y-2">
                  <Label for="edit-name">Name</Label>
                  <Input id="edit-name" value={user().name} onInput={(e) => setEditingUser({ ...user(), name: e.currentTarget.value })} required />
                </div>
                <div class="space-y-2">
                  <Label for="edit-email">Email</Label>
                  <Input id="edit-email" type="email" value={user().email} onInput={(e) => setEditingUser({ ...user(), email: e.currentTarget.value })} required />
                </div>
                <div class="flex items-center gap-2">
                  <Switch id="edit-admin" checked={!!user().isAdmin} onCheckedChange={(checked) => setEditingUser({ ...user(), isAdmin: checked })} />
                  <Label for="edit-admin">Admin access</Label>
                </div>
              </>
            )}
          </Show>
          <div class="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={closeEdit} disabled={savingUser()}>Cancel</Button>
            <Button type="submit" disabled={savingUser()}>
              {savingUser() && <Loader2 class="h-4 w-4 animate-spin" />}
              Save
            </Button>
          </div>
        </form>
      </dialog>

      <dialog ref={deleteDialog} class="w-full max-w-sm rounded-xl p-0 shadow-lg backdrop:bg-black/50" onClick={(e) => { if (e.target === deleteDialog) closeDelete(); }}>
        <div class="space-y-4 p-6">
          <div>
            <h2 class="text-lg font-semibold">Delete user?</h2>
            <p class="text-sm text-muted-foreground">
              This cannot be undone. {editingUser() && <span class="font-medium text-foreground">{editingUser()!.name}</span>} will be permanently removed.
            </p>
          </div>
          <div class="flex justify-end gap-2">
            <Button variant="outline" onClick={closeDelete} disabled={!!deletingUser()}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={!!deletingUser()}>
              {deletingUser() === editingUser()?.id && <Loader2 class="h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
