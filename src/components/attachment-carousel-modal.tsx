import { ChevronLeft, ChevronRight, Download, FileText, Image as ImageIcon, Paperclip, X } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Attachment, MailboxAttachment } from "@/types/crm";

export type CarouselAttachmentItem = {
  id?: string;
  name: string;
  mimeType?: string;
  size?: number;
  src: string;
  downloadUrl?: string;
};

export function toCarouselItemsFromDocument(attachments: Attachment[] = []): CarouselAttachmentItem[] {
  return attachments.map((attachment, index) => ({
    id: attachment.id ?? `${attachment.name}-${index}`,
    name: attachment.name || `Attachment ${index + 1}`,
    mimeType: attachment.mimeType,
    size: attachment.size,
    src: attachment.dataUrl
  }));
}

export function toCarouselItemsFromMailbox(
  messageId: string,
  attachments: MailboxAttachment[] = [],
  buildUrl: (messageId: string, attachmentId: string) => string
): CarouselAttachmentItem[] {
  return attachments.map((attachment) => {
    const url = buildUrl(messageId, attachment.id);
    return {
      id: attachment.id,
      name: attachment.name,
      mimeType: attachment.mimeType,
      size: attachment.size,
      src: url,
      downloadUrl: url
    };
  });
}

type AttachmentCarouselModalProps = {
  open: boolean;
  items: CarouselAttachmentItem[];
  initialIndex?: number;
  title?: string;
  onClose: () => void;
};

export function AttachmentCarouselModal({
  open,
  items,
  initialIndex = 0,
  title = "Document Attachments",
  onClose
}: AttachmentCarouselModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const prevBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const safeInitial = items.length ? Math.min(Math.max(0, initialIndex), items.length - 1) : 0;

  const [activeIndex, setActiveIndex] = useState(safeInitial);
  const [liveStatus, setLiveStatus] = useState("");
  const activeIndexRef = useRef(safeInitial);
  const settledIndexRef = useRef(safeInitial);
  const pendingTargetRef = useRef<number | null>(null);
  const pendingPositionRef = useRef<number | null>(null);
  const scrollTokenRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);
  const rafScrollRef = useRef<number | null>(null);
  const isInitialMountOpenRef = useRef(false);

  const count = items.length;
  const isLooping = count >= 3;
  const hasMultiple = count > 1;
  const activeItem = items[activeIndex] ?? items[0];

  const getVisualSlides = useCallback((track: HTMLDivElement) => {
    const children = Array.from(track.children) as HTMLElement[];
    return children
      .map((el, domIndex) => ({
        el,
        domIndex,
        order: Number(getComputedStyle(el).order || 0)
      }))
      .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.domIndex - b.domIndex));
  }, []);

  const nearestDomIndex = useCallback((track: HTMLDivElement) => {
    const center = track.scrollLeft + track.clientWidth / 2;
    const children = Array.from(track.children) as HTMLElement[];
    let bestIndex = activeIndexRef.current;
    let bestDistance = Infinity;
    children.forEach((slide, index) => {
      const slideCenter = slide.offsetLeft + slide.clientWidth / 2;
      const dist = Math.abs(slideCenter - center);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIndex = index;
      }
    });
    return bestIndex;
  }, []);

  const applyParkingWithCompensation = useCallback(
    (anchorDomIndex: number, nextCurrent: string, lockOverflow: boolean) => {
      const track = trackRef.current;
      if (!track || !isLooping) return;
      const slide = track.children[anchorDomIndex] as HTMLElement | undefined;
      if (!slide) return;

      const beforeLeft = slide.offsetLeft;
      const prevSnap = track.style.scrollSnapType;
      track.style.scrollSnapType = "none";
      if (lockOverflow) {
        track.style.overflowX = "hidden";
      }

      if (nextCurrent === "initial") {
        track.style.removeProperty("--current");
      } else {
        track.style.setProperty("--current", nextCurrent);
      }

      const afterLeft = slide.offsetLeft;
      if (afterLeft !== beforeLeft) {
        track.scrollTo({ left: track.scrollLeft + (afterLeft - beforeLeft), behavior: "instant" as ScrollBehavior });
      }
      track.style.scrollSnapType = prevSnap;

      if (lockOverflow) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (trackRef.current) trackRef.current.style.overflowX = "";
          });
        });
      }
    },
    [isLooping]
  );

  const jumpInstantToIndex = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track || !track.children.length) return;
      const clamped = Math.min(Math.max(0, index), track.children.length - 1);
      if (isLooping) {
        if (!CSS.supports("order: sibling-count()")) {
          track.style.setProperty("--children-count", String(track.children.length));
        }
        track.style.setProperty("--current", String(clamped));
      } else {
        track.style.removeProperty("--current");
      }

      const targetSlide = track.children[clamped] as HTMLElement | undefined;
      if (!targetSlide) return;
      const prevSnap = track.style.scrollSnapType;
      track.style.scrollSnapType = "none";
      track.scrollTo({ left: targetSlide.offsetLeft, behavior: "instant" as ScrollBehavior });
      track.style.scrollSnapType = prevSnap;

      activeIndexRef.current = clamped;
      settledIndexRef.current = clamped;
      pendingTargetRef.current = null;
      pendingPositionRef.current = null;
      setActiveIndex(clamped);
    },
    [isLooping]
  );

  // Sync dialog open/close state with native modal API
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && count > 0) {
      if (!dialog.open) {
        isInitialMountOpenRef.current = true;
        setLiveStatus("");
        dialog.showModal();
        jumpInstantToIndex(safeInitial);
        requestAnimationFrame(() => {
          const track = trackRef.current;
          if (track && track.clientWidth > 0) {
            jumpInstantToIndex(safeInitial);
          }
        });
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, count, safeInitial, jumpInstantToIndex]);

  // Keep --children-count updated if items length changes dynamically while open
  useEffect(() => {
    const track = trackRef.current;
    if (!track || !isLooping) return;
    if (!CSS.supports("order: sibling-count()")) {
      track.style.setProperty("--children-count", String(track.children.length));
    }
  }, [count, isLooping]);

  // Safari fallback for <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  // Move focus to opposite navigation button if focused boundary control becomes disabled (count === 2)
  useEffect(() => {
    if (!open || isLooping || count !== 2) return;
    if (activeIndex === 0 && document.activeElement === prevBtnRef.current) {
      nextBtnRef.current?.focus();
    } else if (activeIndex === count - 1 && document.activeElement === nextBtnRef.current) {
      prevBtnRef.current?.focus();
    }
  }, [activeIndex, count, isLooping, open]);

  const handleSettle = useCallback(
    (tokenAtRequest?: number) => {
      const track = trackRef.current;
      if (!track || !open) return;
      if (tokenAtRequest !== undefined && tokenAtRequest !== scrollTokenRef.current) return;

      if (
        pendingPositionRef.current !== null &&
        Math.abs(track.scrollLeft - pendingPositionRef.current) < 2 &&
        pendingTargetRef.current !== null &&
        pendingTargetRef.current !== settledIndexRef.current
      ) {
        return;
      }

      const settled = nearestDomIndex(track);
      pendingTargetRef.current = null;
      pendingPositionRef.current = null;

      if (isLooping && track.style.getPropertyValue("--current") !== String(settled)) {
        applyParkingWithCompensation(settled, String(settled), true);
      }

      if (settled !== settledIndexRef.current) {
        settledIndexRef.current = settled;
        const item = items[settled];
        if (item && !isInitialMountOpenRef.current) {
          setLiveStatus(`Slide ${settled + 1} of ${count}: ${item.name}`);
        }
      }
      isInitialMountOpenRef.current = false;

      if (settled !== activeIndexRef.current) {
        activeIndexRef.current = settled;
        setActiveIndex(settled);
      }
    },
    [applyParkingWithCompensation, count, isLooping, items, nearestDomIndex, open]
  );

  const stepCarousel = useCallback(
    (delta: -1 | 1) => {
      const track = trackRef.current;
      if (!track || !hasMultiple) return;
      const visualSlides = getVisualSlides(track);
      if (!visualSlides.length) return;

      const baseDomIndex = pendingTargetRef.current ?? nearestDomIndex(track);
      const currentVisualPos = visualSlides.findIndex((slide) => slide.domIndex === baseDomIndex);
      if (currentVisualPos === -1) return;

      const nextVisualPos = isLooping
        ? (currentVisualPos + delta + visualSlides.length) % visualSlides.length
        : Math.min(Math.max(0, currentVisualPos + delta), visualSlides.length - 1);

      if (!isLooping && nextVisualPos === currentVisualPos) return;

      const targetSlide = visualSlides[nextVisualPos];
      const deltaPx = targetSlide.el.offsetLeft - track.scrollLeft;

      isInitialMountOpenRef.current = false;
      pendingTargetRef.current = targetSlide.domIndex;
      pendingPositionRef.current = track.scrollLeft;
      scrollTokenRef.current += 1;

      activeIndexRef.current = targetSlide.domIndex;
      setActiveIndex(targetSlide.domIndex);

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      track.scrollBy({ left: deltaPx, behavior: reduced ? "auto" : "smooth" });
    },
    [getVisualSlides, hasMultiple, isLooping, nearestDomIndex]
  );

  const jumpToMarker = useCallback(
    (targetDomIndex: number) => {
      const track = trackRef.current;
      if (!track || targetDomIndex < 0 || targetDomIndex >= count) return;
      if (targetDomIndex === activeIndexRef.current && pendingTargetRef.current === null) return;

      isInitialMountOpenRef.current = false;
      const currentDomIndex = nearestDomIndex(track);

      if (isLooping && targetDomIndex !== currentDomIndex) {
        applyParkingWithCompensation(currentDomIndex, "initial", false);
      }

      const targetEl = track.children[targetDomIndex] as HTMLElement | undefined;
      if (!targetEl) return;

      pendingTargetRef.current = targetDomIndex;
      pendingPositionRef.current = track.scrollLeft;
      scrollTokenRef.current += 1;

      activeIndexRef.current = targetDomIndex;
      setActiveIndex(targetDomIndex);

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      track.scrollTo({ left: targetEl.offsetLeft, behavior: reduced ? "auto" : "smooth" });
    },
    [applyParkingWithCompensation, count, isLooping, nearestDomIndex]
  );

  // Scroll & scrollend listeners (single settled handler using scrollend or debounced fallback)
  useEffect(() => {
    const track = trackRef.current;
    if (!track || !open) return;

    const supportsScrollEnd = "onscrollend" in window;

    const onScroll = () => {
      isInitialMountOpenRef.current = false;
      if (pendingTargetRef.current === null) {
        if (rafScrollRef.current !== null) cancelAnimationFrame(rafScrollRef.current);
        rafScrollRef.current = requestAnimationFrame(() => {
          const nearest = nearestDomIndex(track);
          if (nearest !== activeIndexRef.current) {
            activeIndexRef.current = nearest;
            setActiveIndex(nearest);
          }
        });
      }

      if (!supportsScrollEnd) {
        if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
        const token = scrollTokenRef.current;
        settleTimerRef.current = window.setTimeout(() => handleSettle(token), 120);
      }
    };

    const onScrollEnd = () => {
      const token = scrollTokenRef.current;
      handleSettle(token);
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    if (supportsScrollEnd) {
      track.addEventListener("scrollend", onScrollEnd);
    }
    return () => {
      track.removeEventListener("scroll", onScroll);
      if (supportsScrollEnd) {
        track.removeEventListener("scrollend", onScrollEnd);
      }
      if (rafScrollRef.current !== null) cancelAnimationFrame(rafScrollRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, [handleSettle, nearestDomIndex, open]);

  // Keyboard ArrowLeft / ArrowRight when modal is open without hijacking interactive child inputs
  useEffect(() => {
    if (!open || !hasMultiple) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        stepCarousel(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepCarousel(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasMultiple, open, stepCarousel]);

  const handleDownloadActive = useCallback(async () => {
    if (!activeItem) return;
    try {
      const source = activeItem.downloadUrl || activeItem.src;
      let href = source;
      let revokeUrl: string | null = null;
      if (source.startsWith("data:")) {
        const res = await fetch(source);
        const blob = await res.blob();
        href = URL.createObjectURL(blob);
        revokeUrl = href;
      }
      const link = document.createElement("a");
      link.href = href;
      link.download = activeItem.name || "attachment";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (revokeUrl) {
        window.setTimeout(() => URL.revokeObjectURL(revokeUrl!), 2000);
      }
    } catch {
      toast.error("Unable to download file");
    }
  }, [activeItem]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto h-[min(92dvh,820px)] max-h-[92dvh] w-[calc(100vw-1rem)] max-w-5xl flex-col overflow-hidden rounded-2xl border border-border/70 bg-card p-0 text-foreground shadow-2xl open:flex sm:w-[calc(100vw-2rem)] sm:rounded-3xl"
    >
      {/* Modal Header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-card/95 px-4 py-3 backdrop-blur-xl sm:px-6 sm:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {activeItem && detectMediaKind(activeItem) === "pdf" ? (
              <FileText className="h-5 w-5" />
            ) : activeItem && detectMediaKind(activeItem) === "image" ? (
              <ImageIcon className="h-5 w-5" />
            ) : (
              <Paperclip className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0">
            <h1 id={titleId} className="truncate text-sm font-bold text-foreground sm:text-base">
              {activeItem?.name ?? title}
            </h1>
            <p className="truncate text-xs text-muted-foreground">
              {title}
              {activeItem?.mimeType ? ` · ${activeItem.mimeType}` : ""}
              {activeItem?.size ? ` · ${formatBytes(activeItem.size)}` : ""}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasMultiple ? (
            <div className="hidden items-center gap-1 rounded-xl border border-border/70 bg-secondary/60 px-2 py-1 sm:flex">
              <button
                type="button"
                aria-label="Previous document"
                onClick={() => stepCarousel(-1)}
                disabled={!isLooping && activeIndex === 0}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground transition hover:bg-background disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-11 text-center text-xs font-bold tabular-nums text-foreground">
                {activeIndex + 1} / {count}
              </span>
              <button
                type="button"
                aria-label="Next document"
                onClick={() => stepCarousel(1)}
                disabled={!isLooping && activeIndex === count - 1}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground transition hover:bg-background disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadActive}
            disabled={!activeItem}
            className="h-9 rounded-xl border-border/70 bg-background px-3 text-xs font-semibold text-foreground hover:bg-secondary"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Download</span>
          </Button>

          <button
            ref={(node) => {
              if (node && !node.hasAttribute("autofocus")) {
                node.setAttribute("autofocus", "");
              }
            }}
            type="button"
            aria-label="Close modal"
            onClick={() => dialogRef.current?.close()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-background text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Carousel Viewport */}
      <section
        aria-roledescription="carousel"
        aria-label={title}
        className="relative min-h-0 flex-1 bg-slate-100/80 dark:bg-slate-950/75"
      >
        {/* Previous / Next Controls placed before track in DOM order */}
        {hasMultiple ? (
          <div className="pointer-events-none absolute inset-y-0 left-0 right-0 z-10 flex items-center justify-between px-2.5 sm:px-4">
            <button
              ref={prevBtnRef}
              type="button"
              data-direction="previous"
              aria-label="Previous slide"
              disabled={!isLooping && activeIndex === 0}
              onClick={() => stepCarousel(-1)}
              className="pointer-events-auto flex h-11 w-11 touch-manipulation items-center justify-center rounded-full border border-border/80 bg-card/90 text-foreground shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-30 sm:h-12 sm:w-12"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              ref={nextBtnRef}
              type="button"
              data-direction="next"
              aria-label="Next slide"
              disabled={!isLooping && activeIndex === count - 1}
              onClick={() => stepCarousel(1)}
              className="pointer-events-auto flex h-11 w-11 touch-manipulation items-center justify-center rounded-full border border-border/80 bg-card/90 text-foreground shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-30 sm:h-12 sm:w-12"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>
        ) : null}

        {/* Mobile slide pill counter */}
        {hasMultiple ? (
          <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-full border border-border/60 bg-card/90 px-2.5 py-1 text-xs font-bold tabular-nums text-foreground shadow-sm backdrop-blur-md sm:hidden">
            {activeIndex + 1} / {count}
          </div>
        ) : null}

        <div
          ref={trackRef}
          tabIndex={0}
          role="group"
          aria-label="Attached document slides"
          data-looping={isLooping ? "true" : undefined}
          className="attachment-carousel-track h-full w-full focus:outline-none"
        >
          {items.map((item, index) => (
            <div
              key={item.id ?? `${item.name}-${index}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${count}`}
              data-marker-name={`Go to slide ${index + 1}: ${item.name}`}
              className="flex h-full w-full items-center justify-center p-4 sm:px-16 sm:py-6"
            >
              <CarouselSlideContent item={item} onDownload={handleDownloadActive} />
            </div>
          ))}
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {liveStatus}
        </p>
      </section>

      {/* Bottom Thumbnail / Marker Navigation (only when > 1 slide) */}
      {hasMultiple ? (
        <nav
          aria-label="Choose attachment"
          className="flex shrink-0 items-center gap-2 overflow-x-auto border-t border-border/60 bg-card/95 px-4 py-2.5 backdrop-blur-xl sm:justify-center sm:px-6"
        >
          {items.map((item, index) => {
            const isCurrent = index === activeIndex;
            const kind = detectMediaKind(item);
            return (
              <button
                key={item.id ?? `${item.name}-marker-${index}`}
                type="button"
                aria-label={`View ${item.name} (${index + 1} of ${count})`}
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => jumpToMarker(index)}
                className={cn(
                  "group relative flex h-12 min-w-12 max-w-28 shrink-0 touch-manipulation items-center justify-center overflow-hidden rounded-xl border p-0.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  isCurrent
                    ? "scale-105 border-primary ring-2 ring-primary/35 shadow-sm"
                    : "border-border/70 bg-secondary/40 opacity-75 hover:opacity-100"
                )}
              >
                {kind === "image" ? (
                  <img src={item.src} alt="" className="h-full w-14 rounded-[10px] object-cover" />
                ) : (
                  <span className="flex h-full items-center gap-1.5 px-2 text-xs font-semibold text-foreground">
                    {kind === "pdf" ? <FileText className="h-3.5 w-3.5 shrink-0 text-primary" /> : <Paperclip className="h-3.5 w-3.5 shrink-0 text-primary" />}
                    <span className="truncate">{item.name}</span>
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      ) : null}
    </dialog>
  );
}

function CarouselSlideContent({ item, onDownload }: { item: CarouselAttachmentItem; onDownload: () => void }) {
  const kind = detectMediaKind(item);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (kind !== "pdf" || !item.src.startsWith("data:")) {
      setPdfBlobUrl(null);
      return;
    }
    let revoked = false;
    let createdUrl: string | null = null;
    fetch(item.src)
      .then((res) => res.blob())
      .then((blob) => {
        if (revoked) return;
        createdUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(createdUrl);
      })
      .catch(() => setPdfBlobUrl(null));

    return () => {
      revoked = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [item.src, kind]);

  if (kind === "image") {
    return (
      <div className="flex h-full w-full items-center justify-center overflow-hidden">
        <img
          src={item.src}
          alt={item.name}
          className="max-h-full max-w-full select-none rounded-2xl border border-border/50 bg-background object-contain shadow-md"
        />
      </div>
    );
  }

  if (kind === "pdf") {
    const iframeSrc = item.src.startsWith("data:") ? pdfBlobUrl : item.src;
    if (!iframeSrc) {
      return <div className="text-sm text-muted-foreground">Loading PDF document...</div>;
    }
    return (
      <iframe
        title={item.name}
        src={iframeSrc}
        className="h-full w-full max-w-4xl rounded-2xl border border-border/70 bg-white shadow-lg"
      />
    );
  }

  return (
    <div className="flex max-w-md flex-col items-center rounded-3xl border border-border/60 bg-card p-8 text-center shadow-lg">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Paperclip className="h-7 w-7" />
      </span>
      <div className="break-all text-base font-bold text-foreground">{item.name}</div>
      <p className="mt-1 text-xs text-muted-foreground">
        {item.mimeType || "Attachment"}
        {item.size ? ` · ${formatBytes(item.size)}` : ""}
      </p>
      <Button type="button" className="mt-5 h-10 rounded-xl px-5" onClick={onDownload}>
        <Download className="h-4 w-4" /> Download file
      </Button>
    </div>
  );
}

function detectMediaKind(item: CarouselAttachmentItem): "image" | "pdf" | "file" {
  const mime = (item.mimeType || "").toLowerCase();
  const src = (item.src || "").toLowerCase();
  const name = (item.name || "").toLowerCase();
  if (mime.startsWith("image/") || src.startsWith("data:image/") || /\.(png|jpe?g|webp|gif|svg|bmp|avif|heic|heif)$/i.test(name)) {
    return "image";
  }
  if (mime === "application/pdf" || src.startsWith("data:application/pdf") || /\.pdf$/i.test(name)) {
    return "pdf";
  }
  return "file";
}

function formatBytes(bytes?: number) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
