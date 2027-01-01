import { BsArrowUpRight } from "react-icons/bs";

export default function ContactButton({
  href = "#contact",
  label = "Contact Me",
}) {
  return (
    <div className="ring-wrap my-1">
      <a
        href={href}
        className="ring-button group flex items-center justify-between px-5 py-3.5 text-base sm:text-[17px] font-bold text-[#3b1369] bg-[var(--text-pure-white)] shadow-[0_10px_28px_-8px_rgba(124,58,237,0.45)] rounded-[var(--radius-button)] transition-all duration-300 ease-in-out hover:bg-[#f7f4fc] hover:text-[#290747] hover:scale-[1.02] hover:shadow-[var(--shadow-glow)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-pale-lavender)]"
      >
        <span>{label}</span>
        <BsArrowUpRight
          className="w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform duration-300 ease-in-out group-hover:translate-x-1 group-hover:-translate-y-1 rtl:-scale-x-100"
          aria-hidden="true"
        />
      </a>
    </div>
  );
}