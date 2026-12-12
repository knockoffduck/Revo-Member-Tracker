"use client";

import Image from "next/image";
import { ExternalLink, Map, X, ZoomIn, ZoomOut } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import OfficialGymLink from "./OfficialGymLink";

export default function GymFloorPlan({ gymName, src }: { gymName: string; src: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<"closed" | "loading" | "ready" | "error">("closed");
  const [zoomed, setZoomed] = useState(false);

  return (
    <>
      <Button asChild variant="outline" className="h-11 gap-2">
        <a
          href={src}
          aria-haspopup="dialog"
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || !dialog.current?.showModal) return;
            event.preventDefault();
            setStatus("loading");
            dialog.current.showModal();
          }}
        >
          <Map className="h-4 w-4" aria-hidden="true" />
          Floor plan
        </a>
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="floor-plan-title"
        className="m-auto max-h-[94dvh] w-[96%] max-w-6xl rounded-xl border bg-background p-0 text-foreground backdrop:bg-foreground/50 open:flex open:flex-col"
        onClose={() => {
          setStatus("closed");
          setZoomed(false);
        }}
      >
        <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
          <h2 id="floor-plan-title" className="text-left text-lg font-semibold">
            {gymName} floor plan
          </h2>
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 shrink-0"
            aria-label="Close floor plan"
            onClick={() => dialog.current?.close()}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
        {status === "error" ? (
          <div className="p-6 text-center">
            <p role="alert" className="text-sm">
              The floor plan couldn’t load. Check the official gym page.
            </p>
            <OfficialGymLink gymName={gymName} />
          </div>
        ) : (
          status !== "closed" && (
            <>
              <div className="min-h-0 overflow-auto overscroll-contain" tabIndex={zoomed ? 0 : undefined}>
                {status === "loading" && (
                  <p role="status" className="p-6 text-center text-sm">
                    Loading floor plan…
                  </p>
                )}
                <div className={zoomed ? "w-[220%] min-w-[80rem]" : "w-full"}>
                  <Image
                    src={src}
                    alt={`Revo Fitness ${gymName} gym floor layout`}
                    unoptimized
                    width={2560}
                    height={1440}
                    loading="eager"
                    className={zoomed ? "h-auto w-full" : "h-auto max-h-[68dvh] w-full object-contain"}
                    onLoad={() => setStatus("ready")}
                    onError={() => setStatus("error")}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between border-t px-3 py-2">
                <Button
                  className="h-11 gap-2"
                  variant="ghost"
                  disabled={status !== "ready"}
                  onClick={() => setZoomed(!zoomed)}
                >
                  {zoomed ? <ZoomOut aria-hidden="true" /> : <ZoomIn aria-hidden="true" />}
                  {zoomed ? "Fit to screen" : "Zoom in"}
                </Button>
                <Button asChild variant="ghost" className="h-11 gap-2">
                  <a href={src} target="_blank" rel="noopener noreferrer">
                    Full size <ExternalLink aria-hidden="true" />
                  </a>
                </Button>
              </div>
            </>
          )
        )}
      </dialog>
    </>
  );
}
