export default function MenuButton({
  className = "",
  open = false,
  onClick,
  label,
  controlsId,
}) {
  const barBaseClass =
    "block h-[2px] w-5 rounded-full bg-current transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none";

  return (
    <button
      type="button"
      aria-label={label || (open ? "Close menu" : "Open menu")}
      aria-expanded={open}
      aria-controls={controlsId}
      onClick={onClick}
      className={`group relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-transparent text-[var(--text-pure-white)] transition-colors duration-200 hover:border-[color:var(--border-subtle-silver)]/40 hover:bg-[var(--surface-nav-link-hover)] hover:text-[var(--glow-pale-lavender)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] cursor-pointer ${className}`}
    >
      <span className="relative flex h-5 w-5 items-center justify-center" aria-hidden="true">
        <span
          className={`absolute ${barBaseClass} ${
            open ? "translate-y-0 rotate-45" : "-translate-y-[6px] rotate-0"
          }`}
        />
        <span
          className={`absolute ${barBaseClass} ${
            open ? "scale-x-0 opacity-0" : "scale-x-100 opacity-100"
          }`}
        />
        <span
          className={`absolute ${barBaseClass} ${
            open ? "translate-y-0 -rotate-45" : "translate-y-[6px] rotate-0"
          }`}
        />
      </span>
    </button>
  );
}