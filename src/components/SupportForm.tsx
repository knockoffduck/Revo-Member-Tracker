import { createSignal, onMount, Show } from "solid-js";
import { ArrowUpRight, CheckCircle2 } from "lucide-solid";

const inputStyles =
  "w-full rounded-xl border border-border/50 bg-background/50 px-4 py-3 text-base text-foreground shadow-sm backdrop-blur-sm transition-all duration-300 placeholder:text-muted-foreground focus:border-primary/50 focus:bg-background/80 focus:outline-none focus:ring-4 focus:ring-primary/10 disabled:opacity-60";

const SUPPORT_EMAIL = "support@revotracker.dvcklab.com";
type Status = "idle" | "sending" | "sent" | "error";

export default function SupportForm(props: { initialStatus?: Status }) {
  const [status, setStatus] = createSignal<Status>(props.initialStatus ?? "idle");
  const [error, setError] = createSignal(
    props.initialStatus === "error"
      ? `We could not send your message. Please email ${SUPPORT_EMAIL}.`
      : "",
  );
  let openedAt = Date.now();
  let formRef: HTMLFormElement | undefined;
  let successRef: HTMLDivElement | undefined;

  onMount(() => {
    openedAt = Date.now();
    if (status() === "sent") successRef?.focus();
  });

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!formRef?.checkValidity()) {
      formRef?.reportValidity();
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const body = Object.fromEntries(new FormData(formRef).entries());
      body._elapsed = String(Date.now() - openedAt);
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!response.ok || !data.success) {
        throw new Error(data.error ?? "Something went wrong. Please try again.");
      }
      formRef.reset();
      setStatus("sent");
      queueMicrotask(() => successRef?.focus());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStatus("error");
    }
  }

  return (
    <Show
      when={status() !== "sent"}
      fallback={
        <div
          ref={successRef}
          tabIndex={-1}
          class="flex h-full flex-col justify-center rounded-[22px] bg-background/50 p-8 focus:outline-none sm:p-10"
        >
          <div class="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <CheckCircle2 class="h-6 w-6" />
          </div>
          <h3 class="mb-3 text-2xl font-semibold tracking-tight">Message sent</h3>
          <p class="mb-8 leading-relaxed text-muted-foreground">
            Thanks, it landed. You&apos;ll get a reply from a real person, usually
            within a day. If it&apos;s urgent, email{" "}
            <a class="text-primary hover:underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </p>
          <button
            type="button"
            onClick={() => setStatus("idle")}
            class="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border/50 bg-background/50 px-8 py-3.5 text-sm font-medium transition-all hover:bg-background sm:w-auto"
          >
            Send another message
          </button>
        </div>
      }
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        class="flex h-full flex-col rounded-[22px] bg-background/50 p-8 sm:p-10"
      >
        <div class="hidden" aria-hidden="true">
          <label for="_honey">Leave this field empty</label>
          <input type="text" id="_honey" name="_honey" tabIndex={-1} autocomplete="off" />
        </div>
        <input type="hidden" name="_elapsed" value="0" />
        <div class="mb-8">
          <h3 class="mb-2 text-2xl font-semibold tracking-tight">Send a message</h3>
          <p class="text-sm text-muted-foreground">
            Goes straight to the person who builds this, no ticket queue in between.
          </p>
        </div>
        <div class="mb-6 grid gap-6 sm:grid-cols-2">
          <label class="group flex flex-col gap-2">
            <span class="text-sm font-medium text-foreground/80">Name</span>
            <input type="text" name="name" autocomplete="name" maxlength={100} placeholder="John Doe" required disabled={status() === "sending"} class={inputStyles} />
          </label>
          <label class="group flex flex-col gap-2">
            <span class="text-sm font-medium text-foreground/80">Email</span>
            <input type="email" name="email" autocomplete="email" maxlength={254} placeholder="john@example.com" required disabled={status() === "sending"} class={inputStyles} />
          </label>
        </div>
        <label class="group mb-6 flex flex-col gap-2">
          <span class="text-sm font-medium text-foreground/80">Subject</span>
          <input type="text" name="subject" maxlength={200} placeholder="What can I help you with?" required disabled={status() === "sending"} class={inputStyles} />
        </label>
        <label class="group mb-8 flex flex-grow flex-col gap-2">
          <span class="text-sm font-medium text-foreground/80">Message</span>
          <textarea name="message" maxlength={5000} placeholder="Describe your issue in detail..." required disabled={status() === "sending"} class={`${inputStyles} min-h-[160px] flex-grow resize-y`} />
        </label>
        <p role="status" aria-live="polite" class={`mb-4 text-sm ${status() === "error" ? "text-destructive" : "text-muted-foreground"}`}>
          {status() === "sending" ? "Sending…" : status() === "error" ? error() : ""}
        </p>
        <div class="mt-auto flex flex-col-reverse items-center justify-between gap-6 border-t border-border/50 pt-6 sm:flex-row">
          <a href="/gyms" class="text-sm text-muted-foreground transition-colors hover:text-foreground">
            ← Back to tracker
          </a>
          <button
            type="submit"
            disabled={status() === "sending"}
            class="group relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-foreground px-8 py-3.5 text-sm font-medium text-background transition-all hover:scale-[1.02] hover:bg-primary hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <span class="relative z-10 flex items-center gap-2">
              {status() === "sending" ? "Sending…" : "Send Message"}
              <ArrowUpRight class="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </span>
          </button>
        </div>
      </form>
    </Show>
  );
}
