import { useId } from "react";

export default function Logo() {
  const uid = useId().replace(/:/g, "");
  const letterGradId = `isra-letter-grad-${uid}`;
  const orbitGradId = `isra-orbit-grad-${uid}`;
  const cutMaskId = `isra-orbit-cut-${uid}`;

  return (
    <span
      dir="ltr"
      aria-label="isra.dev"
      className="group inline-flex items-center gap-1.5 bg-transparent select-none"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="h-7 w-7 shrink-0 transition-transform duration-200 group-hover:scale-105 drop-shadow-[0_2px_8px_rgba(91,33,182,0.45)]"
      >
        <defs>
          <linearGradient id={letterGradId} x1="18%" y1="15%" x2="82%" y2="85%">
            <stop offset="0%" stopColor="#9333ea" />
            <stop offset="50%" stopColor="#6d28d9" />
            <stop offset="100%" stopColor="#4c1d95" />
          </linearGradient>
          <linearGradient id={orbitGradId} x1="10%" y1="70%" x2="90%" y2="25%">
            <stop offset="0%" stopColor="#581c87" />
            <stop offset="55%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#6d28d9" />
          </linearGradient>
          <mask id={cutMaskId}>
            <rect width="100" height="100" fill="white" />
            <path
              d="M11 63 C22 69 52 57 73 43 C86 34 86 24 72 22"
              fill="none"
              stroke="black"
              strokeWidth="8.5"
              strokeLinecap="round"
            />
          </mask>
        </defs>

        {/* ID Monogram masked behind the orbital ring */}
        <g mask={`url(#${cutMaskId})`} fill={`url(#${letterGradId})`}>
          {/* Slanted 'I' bar */}
          <path d="M21 30 L34.5 21 L34.5 70 L21 79 Z" />

          {/* Geometric 'D' outer ring */}
          <path d="M39 22 H54.5 C67.5 22 75.5 31 75.5 46 C75.5 61 67.5 70 54.5 70 H39 V59 H53.5 C60.5 59 64 54.5 64 46 C64 37.5 60.5 33 53.5 33 H39 Z" />

          {/* Inner curved accent inside 'D' */}
          <path d="M39 45 C39 39.5 43 36.5 48.5 36.5 V59 H39 Z" />
        </g>

        {/* Orbital crescent swoosh */}
        <path
          d="M19 48 C8 58 8 69 26 67 C47 64 73 49 82 37 C88 29 81 21 63 23 C74 23 79 29 74 36 C65 47 41 60 23 62 C13 63 12 56 19 48 Z"
          fill={`url(#${orbitGradId})`}
        />

        {/* Top-right 4-point star */}
        <path
          d="M77 8 L79.2 14.8 L86 17 L79.2 19.2 L77 26 L74.8 19.2 L68 17 L74.8 14.8 Z"
          fill={`url(#${orbitGradId})`}
        />

        {/* Bottom-left 4-point star */}
        <path
          d="M15 69 L16.2 72.8 L20 74 L16.2 75.2 L15 79 L13.8 75.2 L10 74 L13.8 72.8 Z"
          fill={`url(#${letterGradId})`}
        />
      </svg>

      <span className="inline-flex items-baseline font-[family-name:var(--font-logo)] text-[15px] sm:text-[17px] leading-none tracking-[0.03em]">
        <span className="text-[#140624] dark:text-[#FFFFFF]">isra</span>
        <span className="text-[#4c1d95] dark:text-[#7e22ce] transition-colors duration-200 group-hover:text-[#3b0764] dark:group-hover:text-[#9333ea]">
          .dev
        </span>
      </span>
    </span>
  );
}