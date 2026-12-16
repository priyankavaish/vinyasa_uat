"use client";

import { Children, useEffect, useId, useRef, useState, type ReactNode } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { Icon } from "@/components/ui/icon";

const PER_PAGE = 3;
const INTERVAL_MS = 5000;

/** Shows the cards three at a time and slides smoothly to the next three on its own. */
export default function ResidentArtistsCarousel({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const viewportId = useId();
  const container = useRef<HTMLDivElement>(null);
  const cards = Children.toArray(children);
  const pages = Array.from({ length: Math.ceil(cards.length / PER_PAGE) }, (_, index) => cards.slice(index * PER_PAGE, index * PER_PAGE + PER_PAGE));
  const paged = pages.length > 1;
  const [reducedMotion, setReducedMotion] = useState(false);
  const [viewport, api] = useEmblaCarousel({ loop: paged, duration: 45, watchDrag: paged });
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!api) return;
    const sync = () => setCurrent(api.selectedScrollSnap());
    sync();
    api.on("select", sync).on("reInit", sync);
    return () => { api.off("select", sync).off("reInit", sync); };
  }, [api]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(preference.matches);
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!api || !paged || reducedMotion) return;
    let dragging = false;
    const startDrag = () => { dragging = true; };
    const endDrag = () => { dragging = false; };
    api.on("pointerDown", startDrag).on("pointerUp", endDrag);
    const timer = window.setInterval(() => {
      const region = container.current;
      const hovered = window.matchMedia("(hover: hover)").matches && region?.matches(":hover");
      if (dragging || document.hidden || hovered || region?.contains(document.activeElement)) return;
      api.scrollNext();
    }, INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      api.off("pointerDown", startDrag).off("pointerUp", endDrag);
    };
  }, [api, paged, reducedMotion]);

  const buttonClass = "grid size-9 place-items-center rounded-full border border-line bg-surface text-accent hover:bg-line/40";

  return (
    <div ref={container} className="mt-5" role="group" aria-roledescription="carousel" aria-labelledby={labelledBy}>
      <div ref={viewport} id={viewportId} className="overflow-hidden">
        <ul className="flex list-none touch-pan-y">
          {pages.map((page, index) => (
            <li key={index} className="min-w-0 shrink-0 grow-0 basis-full" aria-roledescription="slide" aria-label={`${index + 1} of ${pages.length}`} aria-hidden={paged && index !== current ? true : undefined} inert={paged && index !== current ? true : undefined}>
              <div className="grid gap-4">{page}</div>
            </li>
          ))}
        </ul>
      </div>
      {paged && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex gap-1.5" aria-hidden="true">
            {pages.map((_, index) => <span key={index} className={"h-1.5 rounded-full transition-all duration-500 " + (index === current ? "w-5 bg-accent" : "w-1.5 bg-line")} />)}
          </div>
          <div className="flex gap-2">
            <button type="button" className={buttonClass} aria-label="Previous artists" aria-controls={viewportId} onClick={() => api?.scrollPrev()}>
              <Icon name="arrow-forward-outline" size={14} className="rotate-180" />
            </button>
            <button type="button" className={buttonClass} aria-label="Next artists" aria-controls={viewportId} onClick={() => api?.scrollNext()}>
              <Icon name="arrow-forward-outline" size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
