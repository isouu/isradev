export default function AvailabilityBadge({
  label = "Available for work",
  className = "",
}) {
  return (
    <div
      className={`inline-flex w-fit items-center gap-2.5 rounded-full border border-emerald-500/35 dark:border-emerald-400/30 bg-[var(--surface-badge)] px-3.5 py-1.5 text-xs font-medium tracking-wide text-[color:var(--text-silver-white)] backdrop-blur-md shadow-[0_0_20px_rgba(16,185,129,0.12)] ${className}`}
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 dark:bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
      </span>
      <span>{label}</span>
    </div>
  );
}
