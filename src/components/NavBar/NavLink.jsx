export default function NavLink({ href, children, onClick, active = false }) {
  return (
    <a
      href={href}
      onClick={onClick}
      aria-current={active ? "location" : undefined}
      className={`relative px-3 py-2 rounded-[var(--radius-button)] text-[length:var(--fs-nav)] font-medium transition-all duration-200 whitespace-nowrap ${
        active
          ? "border border-[color:var(--border-glass)]/60 bg-[var(--surface-nav-link-active)] text-[color:var(--text-pure-white)] shadow-[0_0_16px_rgba(150,113,184,0.22)]"
          : "border border-transparent text-[color:var(--text-soft-silver)] hover:text-[color:var(--text-pure-white)] hover:bg-[var(--surface-nav-link-hover)]"
      }`}
    >
      {children}
    </a>
  );
}
