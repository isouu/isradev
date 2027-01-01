export default function Logo() {
  return (
    <span
      dir="ltr"
      aria-label="isra.dev"
      className="group inline-flex items-center bg-transparent select-none"
    >
      <span className="inline-flex items-baseline font-[family-name:var(--font-logo)] text-[15px] sm:text-[17px] leading-none tracking-[0.03em]">
        <span className="text-[color:var(--text-pure-white)]">isra</span>
        <span className="text-[#9333ea] transition-colors duration-200 group-hover:text-[color:var(--glow-pale-lavender)]">
          .dev
        </span>
      </span>
    </span>
  );
}