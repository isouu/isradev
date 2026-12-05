export default function Logo() {
  return (
    <span
      dir="ltr"
      aria-label="isra.dev"
      className="group inline-flex items-baseline gap-[0.04em] bg-transparent font-[family-name:var(--font-logo)] text-lg sm:text-[21px] leading-none tracking-[0.03em] select-none"
    >
      <span className="text-[#140624] dark:text-[#FFFFFF]">isr</span>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="555 380 320 165"
        aria-hidden="true"
        className="h-[0.64em] w-auto translate-y-[0.03em] text-[#9333EA] transition-colors duration-200 group-hover:text-[#A855F7]"
      >
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="28"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M645 405L575 468L640 525" />
          <line x1="735" y1="400" x2="678" y2="527" />
          <path d="M778 405L855 468L780 525" />
        </g>
      </svg>
      <span className="text-[#140624] dark:text-[#FFFFFF]">.dev</span>
    </span>
  );
}