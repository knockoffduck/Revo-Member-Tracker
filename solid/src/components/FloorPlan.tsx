import { createSignal } from "solid-js";
import { ExternalLink, Map, X, ZoomIn, ZoomOut } from "lucide-solid";
import OfficialGymLink from "./OfficialGymLink";

export default function GymFloorPlan({
  gymName,
  src,
}: {
  gymName: string;
  src: string;
}) {
  let dialog!: HTMLDialogElement;
  const [status, setStatus] = createSignal<
    "closed" | "loading" | "ready" | "error"
  >("closed");
  const [zoomed, setZoomed] = createSignal(false);

  return (
    <>
      <a
        class="inline-flex h-11 items-center gap-2 rounded-md border px-3 text-sm"
        href={src}
        aria-haspopup="dialog"
        onClick={(event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            !dialog?.showModal
          )
            return;
          event.preventDefault();
          setStatus("loading");
          dialog.showModal();
        }}
      >
        <Map class="h-4 w-4" aria-hidden="true" />
        Floor plan
      </a>
      <dialog
        ref={dialog}
        aria-labelledby="floor-plan-title"
        class="m-auto max-h-[94dvh] w-[96%] max-w-6xl rounded-xl border bg-background p-0 text-foreground backdrop:bg-foreground/50 open:flex open:flex-col"
        onClose={() => {
          setStatus("closed");
          setZoomed(false);
        }}
      >
        <div class="flex items-center justify-between gap-3 border-b px-4 py-2">
          <h2 id="floor-plan-title" class="text-left text-lg font-semibold">
            {gymName} floor plan
          </h2>
          <button
            class="h-11 w-11 shrink-0"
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
            <OfficialGymLink gymName={gymName} />
          </div>
        ) : (
          status() !== "closed" && (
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
                    src={src}
                    alt={`Revo Fitness ${gymName} gym floor layout`}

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
                  class="h-11 gap-2"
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
                  class="inline-flex h-11 items-center gap-2 rounded-md border px-3 text-sm"
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Full size <ExternalLink aria-hidden="true" />
                </a>
              </div>
            </>
          )
        )}
      </dialog>
    </>
  );
}
