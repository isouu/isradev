import { BsArrowUpRight } from "react-icons/bs";

export default function ContactButton({
  href = "#contact",
  label = "Contact Me",
}) {
  return (
    <div className="ring-wrap my-1">
      <a
        href={href}
        className="ring-button group flex items-center justify-between px-6 py-4 text-lg sm:text-xl font-bold text-white bg-[#6d3fa0] dark:bg-[#5e2d91] rounded-[var(--radius-button)] transition-all duration-300 ease-in-out hover:bg-[#3b1369] dark:hover:bg-[#320c57] hover:text-white hover:scale-[1.02] hover:shadow-[var(--shadow-glow)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-pale-lavender)]"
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