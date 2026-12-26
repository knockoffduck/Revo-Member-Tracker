import { createSignal, For, Show, createMemo } from "solid-js";
import { AlertCircle, ArrowRight, Loader2, Lock, LogOut, Save, Trash2, User, UserCircle } from "lucide-solid";
import { Button, Input, Label } from "./ui";
import { toast } from "./Toaster";

const fieldClass =
  "flex h-11 w-full rounded-md border border-input bg-background/70 pl-9 pr-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

function safeNext(raw: string | null | undefined) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/gyms";
  }
  try {
    const url = new URL(raw, location.origin);
    return url.origin === location.origin
      ? `${url.pathname}${url.search}${url.hash}`
      : "/gyms";
  } catch {
    return "/gyms";
  }
}

export function SignInForm(props: { next?: string }) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = Object.fromEntries(new FormData(form).entries());
    setError(null);
    setPending(true);
    try {
      const response = await fetch("/api/account/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!response.ok) {
        setError(json.message || "Invalid credentials or server error");
        return;
      }
      toast.success("Signed in successfully");
      location.assign(safeNext(props.next));
    } catch {
      setError("We couldn't reach the account service. Please try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div class="flex min-h-[calc(100vh-400px)] w-full items-center justify-center px-4 py-12">
      <div class="w-full max-w-md rounded-xl border bg-card p-6 text-card-foreground shadow">
        <div class="space-y-2 pb-8 text-center">
          <h1 class="text-3xl font-bold tracking-tight">Welcome back</h1>
          <p class="text-sm text-muted-foreground">
            Sign in to sync your favourite gyms across devices. Without an account
            they stay on this device.
          </p>
        </div>
        <form class="flex flex-col gap-6" onSubmit={submit}>
          <div class="space-y-2">
            <Label for="signin-email" class="text-xs uppercase tracking-wider text-muted-foreground">
              Email or Username
            </Label>
            <div class="relative">
              <User class="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
              <input
                id="signin-email"
                name="email"
                class={fieldClass}
                placeholder="Enter your email or username"
                autocomplete="username"
                autocapitalize="none"
                spellcheck={false}
                required
              />
            </div>
          </div>
          <div class="space-y-2">
            <Label for="signin-password" class="text-xs uppercase tracking-wider text-muted-foreground">
              Password
            </Label>
            <div class="relative">
              <Lock class="pointer-events-none absolute left-3 top-3.5 z-10 h-4 w-4 text-muted-foreground" />
              <input
                id="signin-password"
                name="password"
                type="password"
                class={fieldClass}
                placeholder="Enter your password"
                autocomplete="current-password"
                required
              />
            </div>
          </div>
          <Show when={error()}>
            <p role="alert" class="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error()}</span>
            </p>
          </Show>
          <Button type="submit" class="h-11 w-full" disabled={pending()}>
            {pending() ? (
              <Loader2 class="h-5 w-5 animate-spin" />
            ) : (
              <>Sign In <ArrowRight class="h-4 w-4" /></>
            )}
          </Button>
        </form>
        <div class="mt-6 text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <a
            href={props.next ? `/auth/sign-up?next=${encodeURIComponent(props.next)}` : "/auth/sign-up"}
            class="font-medium text-primary underline underline-offset-4"
          >
            Create one for free
          </a>
        </div>
      </div>
    </div>
  );
}

export function SignUpForm(props: { next?: string }) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = Object.fromEntries(new FormData(form).entries());
    setError(null);
    setPending(true);
    try {
      const response = await fetch("/api/account/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!response.ok) {
        setError(json.message || "We couldn't create that account.");
        return;
      }
      toast.success("Account created successfully");
      location.assign(safeNext(props.next));
    } catch {
      setError("We couldn't reach the account service. Please try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div class="flex min-h-[calc(100vh-400px)] w-full items-center justify-center px-4 py-12">
      <div class="w-full max-w-md rounded-xl border bg-card p-6 text-card-foreground shadow">
        <div class="space-y-2 pb-8 text-center">
          <h1 class="text-3xl font-bold tracking-tight">Create account</h1>
          <p class="text-sm text-muted-foreground">
            Sync your favourite gyms across devices.
          </p>
        </div>
        <form class="flex flex-col gap-6" onSubmit={submit}>
          <div class="space-y-2">
            <Label for="signup-name" class="text-xs uppercase tracking-wider text-muted-foreground">
              Name
            </Label>
            <div class="relative">
              <UserCircle class="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
              <input id="signup-name" name="name" class={fieldClass} placeholder="What should we call you?" autocomplete="name" required />
            </div>
          </div>
          <div class="space-y-2">
            <Label for="signup-email" class="text-xs uppercase tracking-wider text-muted-foreground">
              Email or username
            </Label>
            <div class="relative">
              <User class="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
              <input id="signup-email" name="email" class={fieldClass} placeholder="user@example.com or cooluser123" autocomplete="username" autocapitalize="none" spellcheck={false} required />
            </div>
            <p class="text-xs text-muted-foreground">
              A real email is optional. Pick something you&apos;ll remember.
            </p>
          </div>
          <div class="space-y-2">
            <Label for="signup-password" class="text-xs uppercase tracking-wider text-muted-foreground">
              Password
            </Label>
            <div class="relative">
              <Lock class="pointer-events-none absolute left-3 top-3.5 z-10 h-4 w-4 text-muted-foreground" />
              <input id="signup-password" name="password" type="password" class={fieldClass} placeholder="At least 10 characters" autocomplete="new-password" required />
            </div>
            <p class="text-xs text-muted-foreground">
              At least 10 characters with upper and lower case letters and a number.
            </p>
          </div>
          <Show when={error()}>
            <p role="alert" class="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error()}</span>
            </p>
          </Show>
          <Button type="submit" class="h-11 w-full" disabled={pending()}>
            {pending() ? <Loader2 class="h-5 w-5 animate-spin" /> : <>Create Account <ArrowRight class="h-4 w-4" /></>}
          </Button>
        </form>
        <div class="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <a href="/auth/sign-in" class="font-medium text-primary underline underline-offset-4">
            Sign in
          </a>
        </div>
      </div>
    </div>
  );
}

export function AccountContent(props: { user: { id: string; email: string; name: string } }) {
  const [email, setEmail] = createSignal(props.user.email.replace("@revo.local", ""));
  const [pendingEmail, setPendingEmail] = createSignal(false);
  const [pendingPassword, setPendingPassword] = createSignal(false);
  const [pendingDelete, setPendingDelete] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);

  async function updateEmail(event: SubmitEvent) {
    event.preventDefault();
    setPendingEmail(true);
    try {
      const response = await fetch("/api/account/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email() }),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await response.json().catch(() => ({}))) as { success?: boolean; message?: string };
      if (response.ok && json.success) {
        toast.success("Success", json.message);
        setEmail((value) => value.trim());
      } else {
        toast.error("Error", json.message || "Failed to update email");
      }
    } catch (error) {
      toast.error("Error", error instanceof Error ? error.message : "Failed to update email");
    } finally {
      setPendingEmail(false);
    }
  }

  async function updatePassword(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = Object.fromEntries(new FormData(form).entries());
    setPendingPassword(true);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await response.json().catch(() => ({}))) as { success?: boolean; message?: string };
      if (response.ok && json.success) {
        toast.success("Success", json.message);
        form.reset();
      } else {
        const message = json.message || "Failed to update password";
        toast.error("Error", message);
        if (/fresh|session/i.test(message)) {
          location.assign("/auth/sign-in?next=/account");
        }
      }
    } catch (error) {
      toast.error("Error", error instanceof Error ? error.message : "Failed to update password");
    } finally {
      setPendingPassword(false);
    }
  }

  async function deleteAccount() {
    setPendingDelete(true);
    try {
      const response = await fetch("/api/auth/delete-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        const json = (await response.json().catch(() => ({}))) as { message?: string };
        const message = json.message || "Failed to delete account";
        toast.error("Error", message);
        if (/fresh|session/i.test(message)) {
          location.assign("/auth/sign-in?next=/account");
        }
        return;
      }
      toast.success("Success", "Account deleted successfully");
      location.assign("/");
    } catch (error) {
      toast.error("Error", error instanceof Error ? error.message : "Failed to delete account");
    } finally {
      setPendingDelete(false);
    }
  }

  async function signOut() {
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        toast.error("Error", "Failed to sign out");
        return;
      }
      location.assign("/auth/sign-in");
    } catch (error) {
      toast.error("Error", error instanceof Error ? error.message : "Failed to sign out");
    }
  }

  return (
    <div class="flex min-h-[calc(100vh-160px)] w-full justify-center px-4 py-8 md:py-10">
      <div class="w-full max-w-4xl space-y-8">
        <div class="flex items-center justify-between border-b border-border/40 pb-6">
          <div>
            <h1 class="text-4xl font-bold tracking-tight">My account</h1>
            <p class="mt-1 text-muted-foreground">Manage your account settings and preferences.</p>
          </div>
          <Button variant="outline" onClick={signOut}>
            <LogOut class="h-4 w-4" /> Sign Out
          </Button>
        </div>

        <div class="grid gap-8 md:grid-cols-[1fr_2fr]">
          <div class="space-y-2">
            <h2 class="flex items-center gap-2 text-lg font-semibold"><User class="h-4 w-4" /> Profile Information</h2>
            <p class="text-sm text-muted-foreground">Update your account identifier (email or username).</p>
            <a href="/account/gympreferences" class="text-sm text-primary underline underline-offset-4">Gym preferences</a>
          </div>
          <div class="rounded-xl border bg-card shadow-sm">
            <form onSubmit={updateEmail}>
              <div class="flex flex-col space-y-1.5 p-6">
                <div class="font-semibold leading-none tracking-tight">Contact Info</div>
                <div class="text-sm text-muted-foreground">This will be used for signing in.</div>
              </div>
              <div class="space-y-2 p-6 pt-0">
                <Label for="account-email">Email or Username</Label>
                <input id="account-email" value={email()} onInput={(e) => setEmail(e.currentTarget.value)} required class="flex h-9 w-full max-w-md rounded-md border border-input bg-background/50 px-3 py-1 text-sm shadow-sm" />
              </div>
              <div class="flex items-center border-t border-border/40 bg-muted/20 px-6 py-4">
                <Button type="submit" disabled={pendingEmail()}>
                  {pendingEmail() ? <Loader2 class="h-4 w-4 animate-spin" /> : <Save class="h-4 w-4" />}
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>

        <div class="grid gap-8 border-t border-border/40 pt-8 md:grid-cols-[1fr_2fr]">
          <div class="space-y-2">
            <h2 class="flex items-center gap-2 text-lg font-semibold"><Lock class="h-4 w-4" /> Security</h2>
            <p class="text-sm text-muted-foreground">Ensure your account is secure by using a strong password.</p>
          </div>
          <div class="rounded-xl border bg-card shadow-sm">
            <form onSubmit={updatePassword}>
              <div class="flex flex-col space-y-1.5 p-6">
                <div class="font-semibold leading-none tracking-tight">Change Password</div>
                <div class="text-sm text-muted-foreground">Update your password associated with this account.</div>
              </div>
              <div class="space-y-4 p-6 pt-0">
                <div class="space-y-2">
                  <Label for="current-password">Current Password</Label>
                  <Input id="current-password" name="currentPassword" type="password" required class="max-w-md bg-background/50" />
                </div>
                <div class="space-y-2">
                  <Label for="new-password">New Password</Label>
                  <Input id="new-password" name="newPassword" type="password" required class="max-w-md bg-background/50" />
                </div>
              </div>
              <div class="flex items-center border-t border-border/40 bg-muted/20 px-6 py-4">
                <Button type="submit" disabled={pendingPassword()}>
                  {pendingPassword() ? <Loader2 class="h-4 w-4 animate-spin" /> : <Save class="h-4 w-4" />}
                  Update Password
                </Button>
              </div>
            </form>
          </div>
        </div>

        <div class="grid gap-8 border-t border-border/40 pt-8 md:grid-cols-[1fr_2fr]">
          <div class="space-y-2">
            <h2 class="flex items-center gap-2 text-lg font-semibold text-destructive"><AlertCircle class="h-4 w-4" /> Danger Zone</h2>
            <p class="text-sm text-muted-foreground">Irreversible actions for your account.</p>
          </div>
          <div class="overflow-hidden rounded-xl border border-destructive/30 bg-destructive/5 shadow-sm">
            <div class="flex flex-col space-y-1.5 p-6">
              <div class="font-semibold leading-none tracking-tight text-destructive">Delete Account</div>
              <div class="text-sm text-destructive/80">Permanently delete your account and all of your content.</div>
            </div>
            <div class="p-6 pt-0">
              <p class="text-sm text-muted-foreground">This action is not reversible. Please be certain.</p>
            </div>
            <div class="flex items-center gap-3 border-t border-destructive/20 bg-destructive/10 px-6 py-4">
              <Show
                when={confirmDelete()}
                fallback={
                  <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
                    <Trash2 class="h-4 w-4" /> Delete Account
                  </Button>
                }
              >
                <span class="text-sm font-medium text-destructive">Are you sure?</span>
                <Button variant="destructive" onClick={deleteAccount} disabled={pendingDelete()}>
                  {pendingDelete() ? <Loader2 class="h-4 w-4 animate-spin" /> : <Trash2 class="h-4 w-4" />}
                  Yes, delete
                </Button>
              </Show>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GymPreferences(props: {
  gyms: { name: string; state: string }[];
  initial: string[];
}) {
  const [selected, setSelected] = createSignal<string[]>([...props.initial]);
  const [pending, setPending] = createSignal(false);
  const grouped = createMemo(() => {
    const map = new Map<string, { name: string; state: string }[]>();
    for (const gym of props.gyms) {
      const list = map.get(gym.state) ?? [];
      list.push(gym);
      map.set(gym.state, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  });
  function toggle(name: string, checked: boolean) {
    setSelected((current) =>
      checked
        ? current.includes(name) ? current : [...current, name]
        : current.filter((value) => value !== name),
    );
  }
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const response = await fetch("/api/account/gym-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selected()),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        toast.error("Error", "Failed to save gym preferences");
        return;
      }
      toast.success("Preferences saved", `${selected().length} gym(s) selected`);
    } catch (error) {
      toast.error("Error", error instanceof Error ? error.message : "Failed to save gym preferences");
    } finally {
      setPending(false);
    }
  }
  return (
    <div class="flex w-full justify-center px-4 pt-6 sm:px-8">
      <div class="w-full max-w-4xl rounded-xl border bg-card text-card-foreground shadow">
        <div class="flex flex-col space-y-1.5 p-6">
          <div class="text-2xl font-semibold leading-none tracking-tight">Gym Preferences</div>
          <div class="text-sm text-muted-foreground">Select the gyms you would like to be displayed</div>
        </div>
        <form onSubmit={submit} class="space-y-8 p-6 pt-0">
          <For each={grouped()}>
            {([state, gyms]) => (
              <fieldset class="space-y-3">
                <legend class="text-lg font-semibold">
                  {state === "WA" ? "Western Australia" : state === "VIC" ? "Victoria" : state === "NSW" ? "New South Wales" : state === "SA" ? "South Australia" : state === "QLD" ? "Queensland" : state}
                </legend>
                <div class="grid gap-2 sm:grid-cols-2">
                  <For each={gyms}>
                    {(gym) => (
                      <label class="flex items-center gap-2 text-sm font-normal">
                        <input
                          type="checkbox"
                          class="h-4 w-4 rounded border-input"
                          checked={selected().includes(gym.name)}
                          onChange={(e) => toggle(gym.name, e.currentTarget.checked)}
                        />
                        {gym.name}
                      </label>
                    )}
                  </For>
                </div>
              </fieldset>
            )}
          </For>
          <Button type="submit" disabled={pending()}>
            {pending() ? <Loader2 class="h-4 w-4 animate-spin" /> : null}
            Submit
          </Button>
        </form>
      </div>
    </div>
  );
}
