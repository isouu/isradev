import { BsArrowUpRight } from "react-icons/bs";

export default function ContactButton({
  href = "#contact",
  label = "Contact Me",
}) {
  return (
    <div className="ring-wrap my-1">
      <a
        href={href}
        className="ring-button group flex items-center justify-between px-6 py-4 text-lg sm:text-xl font-bold text-[#3b1369] bg-[var(--text-silver-white)] shadow-[0_10px_28px_-8px_rgba(150,113,184,0.4)] rounded-[var(--radius-button)] transition-all duration-300 ease-in-out hover:bg-[#f6f2fc] hover:text-[#290747] hover:scale-[1.02] hover:shadow-[var(--shadow-glow)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-pale-lavender)]"
      >
        <span>{label}</span>
        <BsArrowUpRight
          className="w-5 h-5 transition-transform duration-300 ease-in-out group-hover:translate-x-1 group-hover:-translate-y-1 rtl:-scale-x-100"
          aria-hidden="true"
        />
      </a>
    </div>
  );
}