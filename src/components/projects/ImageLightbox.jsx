import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import ProjectImage from "../ProjectImage";
import { usePreferences } from "../../context/usePreferences";

export default function ImageLightbox({
  images = [],
  initialIndex = 0,
  title = "",
  onClose,
}) {
  const { t, isRtl } = usePreferences();
  const safeImages = Array.isArray(images) ? images.filter(Boolean) : [];
  const total = safeImages.length;
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, total - 1))
  );

  useEffect(() => {
    if (total === 0) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose?.();
      } else if (total > 1 && event.key === "ArrowLeft") {
        setCurrentIndex((prev) =>
          isRtl ? (prev + 1) % total : (prev - 1 + total) % total
        );
      } else if (total > 1 && event.key === "ArrowRight") {
        setCurrentIndex((prev) =>
          isRtl ? (prev - 1 + total) % total : (prev + 1) % total
        );
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [total, isRtl, onClose]);

  if (total === 0) {
    return null;
  }

  const safeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, total - 1));
  const activeImage = safeImages[safeIndex] || safeImages[0];

  function handlePrev() {
    setCurrentIndex((safeIndex - 1 + total) % total);
  }

  function handleNext() {
    setCurrentIndex((safeIndex + 1) % total);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title ? `${title} — ${t.projects.viewScreenshot}` : t.projects.viewScreenshot}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#05010a]/90 p-4 sm:p-8 backdrop-blur-md"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="relative flex max-h-full max-w-5xl flex-col items-center gap-4"
      >
        <div className="flex w-full items-center justify-between gap-4">
          <div className="min-w-0">
            {title && (
              <p className="truncate text-sm font-medium text-[color:var(--text-silver-white)]">
                {title}
              </p>
            )}
            {total > 1 && (
              <p className="text-xs text-[color:var(--text-muted-silver)] tabular-nums">
                {safeIndex + 1} / {total}
              </p>
            )}
          </div>

          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label={t.projects.closeLightbox}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[color:var(--border-glass)]/60 bg-[var(--surface-control)] text-[color:var(--text-pure-white)] transition-colors duration-200 hover:border-[color:var(--glow-soft-violet)] hover:bg-[var(--surface-nav-btn-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex items-center justify-center">
          {total > 1 && (
            <button
              type="button"
              onClick={handlePrev}
              aria-label={t.projects.prevImage}
              className="absolute start-2 sm:-start-14 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-glass)]/60 bg-[#140522]/90 text-[color:var(--text-pure-white)] shadow-[var(--shadow-card)] backdrop-blur-md transition-colors duration-200 hover:border-[color:var(--glow-soft-violet)] hover:bg-[#290747] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
            >
              <ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
          )}

          <div className="overflow-hidden rounded-[var(--radius-card)] border border-[color:var(--border-glass)]/50 bg-[var(--bg-black-plum)] shadow-[var(--shadow-card)]">
            <ProjectImage
              imageUrl={activeImage}
              alt={`${title || t.projects.projectLabel} ${safeIndex + 1}`}
              className="max-h-[78vh] max-w-[90vw] sm:max-w-[82vw] w-auto object-contain"
            />
          </div>

          {total > 1 && (
            <button
              type="button"
              onClick={handleNext}
              aria-label={t.projects.nextImage}
              className="absolute end-2 sm:-end-14 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-glass)]/60 bg-[#140522]/90 text-[color:var(--text-pure-white)] shadow-[var(--shadow-card)] backdrop-blur-md transition-colors duration-200 hover:border-[color:var(--glow-soft-violet)] hover:bg-[#290747] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
            >
              <ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
