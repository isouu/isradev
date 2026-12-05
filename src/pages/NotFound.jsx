import { FiArrowLeft, FiCompass, FiMail } from "react-icons/fi";
import { usePreferences } from "../context/usePreferences";

export default function NotFound({ onNavigateHome, onNavigateContact }) {
  const { t } = usePreferences();

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-black-plum)] px-5 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full opacity-35 blur-[120px]"
        style={{
          background:
            "radial-gradient(circle, var(--glow-soft-violet), transparent 70%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full opacity-30 blur-[120px]"
        style={{
          background:
            "radial-gradient(circle, var(--glow-smoky-lavender), transparent 70%)",
        }}
      />

      <main className="relative w-full max-w-lg rounded-[24px] border border-[color:var(--border-glass)]/55 bg-[var(--surface-card-strong)] p-8 sm:p-12 text-center backdrop-blur-[22px] shadow-[var(--shadow-card)]">
        <div
          aria-hidden="true"
          className="pointer-events-none mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[color:var(--border-glass)]/50 bg-[var(--surface-pill)] text-[color:var(--glow-pale-lavender)]"
        >
          <FiCompass className="h-7 w-7" />
        </div>

        <p className="text-xs font-semibold tracking-[0.26em] text-[color:var(--glow-pale-lavender)]">
          {t.notFound.eyebrow}
        </p>

        <h1 className="mt-2 text-6xl sm:text-7xl font-bold tracking-tight bg-[image:var(--gradient-text)] bg-clip-text text-transparent tabular-nums">
          404
        </h1>

        <h2 className="mt-3 text-xl sm:text-2xl font-semibold text-[color:var(--text-pure-white)]">
          {t.notFound.title}
        </h2>

        <p className="mx-auto mt-3 max-w-md text-sm sm:text-[15px] leading-relaxed text-[color:var(--text-soft-silver)]">
          {t.notFound.description}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[var(--radius-button)] bg-[image:var(--gradient-primary)] px-6 py-2.5 text-sm font-medium text-[color:var(--text-on-accent)] shadow-[0_10px_28px_-8px_rgba(150,113,184,0.45)] transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
          >
            <FiArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t.notFound.backHome}
          </button>

          <button
            type="button"
            onClick={onNavigateContact}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-control)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0"
          >
            <FiMail className="h-4 w-4" aria-hidden="true" />
            {t.notFound.contactMe}
          </button>
        </div>
      </main>
    </div>
  );
}
