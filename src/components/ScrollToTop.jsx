import { useEffect, useState } from "react";
import { FiArrowUp } from "react-icons/fi";
import { usePreferences } from "../context/usePreferences";

const SCROLL_THRESHOLD = 400;

export default function ScrollToTop() {
  const { t } = usePreferences();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frameId = 0;

    function updateVisibility() {
      setVisible(window.scrollY > SCROLL_THRESHOLD);
    }

    function handleScroll() {
      if (frameId) {
        return;
      }
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        updateVisibility();
      });
    }

    updateVisibility();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  function handleScrollTop() {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }

  return (
    <button
      type="button"
      onClick={handleScrollTop}
      aria-label={t.footer.backToTop}
      title={t.footer.backToTop}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className={`fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-glass)]/65 bg-[var(--surface-nav-btn)] text-[#e9dcf7] backdrop-blur-md shadow-[inset_0_1px_0_rgba(187,163,208,0.2),0_8px_24px_rgba(8,2,15,0.4)] transition-all duration-200 ease-out motion-reduce:transition-none hover:border-[color:var(--glow-soft-violet)] hover:bg-[var(--surface-nav-btn-hover)] hover:text-white hover:shadow-[0_0_24px_rgba(150,113,184,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] ${
        visible
          ? "opacity-100 translate-y-0 pointer-events-auto"
          : "opacity-0 translate-y-2 pointer-events-none"
      }`}
    >
      <FiArrowUp className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
