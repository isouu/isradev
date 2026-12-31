export default function NavLink({
  href,
  children,
  onClick,
  active = false,
  tabIndex,
  className = "",
}) {
  return (
    <a
      href={href}
      onClick={onClick}
      tabIndex={tabIndex}
      aria-current={active ? "location" : undefined}
      className={`group relative inline-flex items-center px-3 py-2 text-[length:var(--fs-nav)] font-medium transition-colors duration-200 whitespace-nowrap ${
        active
          ? "text-[color:var(--text-pure-white)] font-semibold"
          : "text-[color:var(--text-soft-silver)] hover:text-[color:var(--text-pure-white)]"
      } ${className}`}
    >
      <span>{children}</span>
      <span
        className={`absolute bottom-1 left-3 right-3 h-[2px] bg-gradient-to-r from-[var(--glow-soft-violet)] via-[var(--glow-pale-lavender)] to-[var(--glow-soft-violet)] transition-all duration-200 ease-out ${
          active
            ? "opacity-100 scale-x-100"
            : "opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-100"
        }`}
        aria-hidden="true"
      />
    </a>
  );
}
