import { Show, Suspense, createSignal, lazy } from "solid-js";
import { Map } from "lucide-solid";

const loadDialog = () => import("./FloorPlanDialog");
const FloorPlanDialog = lazy(loadDialog);

export default function GymFloorPlan(props: {
  gymName: string;
  src: string;
}) {
  const [open, setOpen] = createSignal(false);
  let warmed = false;
  const warm = () => {
    if (warmed) return;
    warmed = true;
    const image = new Image();
    image.src = props.src;
    void loadDialog();
  };

  return (
    <>
      <a
        class="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-sm hover:bg-accent hover:text-accent-foreground"
        href={props.src}
        aria-haspopup="dialog"
        onPointerEnter={warm}
        onPointerDown={warm}
        onFocus={warm}
        onClick={(event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            typeof HTMLDialogElement === "undefined" ||
            !("showModal" in HTMLDialogElement.prototype)
          )
            return;
          event.preventDefault();
          warm();
          setOpen(true);
        }}
      >
        <Map class="h-4 w-4" aria-hidden="true" />
        Floor plan
      </a>
      <Show when={open()}>
        <Suspense fallback={null}>
          <FloorPlanDialog
            gymName={props.gymName}
            src={props.src}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      </Show>
    </>
  );
}
