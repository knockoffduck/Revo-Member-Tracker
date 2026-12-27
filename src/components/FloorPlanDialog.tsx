import { createSignal, onMount } from "solid-js";
import { ExternalLink, X, ZoomIn, ZoomOut } from "lucide-solid";
import OfficialGymLink from "./OfficialGymLink";

export default function FloorPlanDialog(props: {
  gymName: string;
  src: string;
  onClose: () => void;
}) {
  let dialog!: HTMLDialogElement;
  const [status, setStatus] = createSignal<"loading" | "ready" | "error">(
    "loading",
  );
  const [zoomed, setZoomed] = createSignal(false);

  onMount(() => {
    dialog.showModal();
  });

  return (
    <dialog
      ref={dialog}
      aria-labelledby="floor-plan-title"
      class="m-auto max-h-[94dvh] w-[96%] max-w-6xl rounded-xl border bg-background p-0 text-foreground backdrop:bg-foreground/50 open:flex open:flex-col"
      onClose={props.onClose}
    >
      <div class="flex items-center justify-between gap-3 border-b px-4 py-2">
        <h2 id="floor-plan-title" class="text-left text-lg font-semibold">
          {props.gymName} floor plan
        </h2>
        <button
          class="grid h-11 w-11 shrink-0 place-items-center rounded-md hover:bg-accent"
          aria-label="Close floor plan"
          onClick={() => dialog?.close()}
        >
          <X class="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      {status() === "error" ? (
        <div class="p-6 text-center">
          <p role="alert" class="text-sm">
            The floor plan couldn’t load. Check the official gym page.
          </p>
          <OfficialGymLink gymName={props.gymName} />
        </div>
      ) : (
        <>
          <div
            class="min-h-0 overflow-auto overscroll-contain"
            tabindex={zoomed() ? 0 : undefined}
          >
            {status() === "loading" && (
              <p role="status" class="p-6 text-center text-sm">
                Loading floor plan…
              </p>
            )}
            <div class={zoomed() ? "w-[220%] min-w-[80rem]" : "w-full"}>
              <img
                src={props.src}
                alt={`Revo Fitness ${props.gymName} gym floor layout`}
                width={2560}
                height={1440}
                loading="eager"
                class={
                  zoomed()
                    ? "h-auto w-full"
                    : "h-auto max-h-[68dvh] w-full object-contain"
                }
                onLoad={() => setStatus("ready")}
                onError={() => setStatus("error")}
              />
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between border-t px-3 py-2">
            <button
              class="inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
              disabled={status() !== "ready"}
              onClick={() => setZoomed(!zoomed())}
            >
              {zoomed() ? (
                <ZoomOut aria-hidden="true" />
              ) : (
                <ZoomIn aria-hidden="true" />
              )}
              {zoomed() ? "Fit to screen" : "Zoom in"}
            </button>
            <a
              class="inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
              href={props.src}
              target="_blank"
              rel="noopener noreferrer"
            >
              Full size <ExternalLink aria-hidden="true" />
            </a>
          </div>
        </>
      )}
    </dialog>
  );
}
