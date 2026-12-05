import { BsArrowUpRight } from "react-icons/bs";

export default function ContactButton({
  href = "#contact",
  label = "Contact Me",
}) {
  return (
    <a
      href={href}
      className="ring-button group flex items-center justify-between my-1 px-5 py-4 text-xl text-[color:var(--text-pure-white)] bg-[var(--bg-dark-purple)] rounded-[var(--radius-button)] hover:bg-[#5e2d91] dark:hover:bg-[#2a0f47] hover:text-white dark:hover:text-white transition-all duration-300 ease-in-out hover:scale-[1.02] hover:shadow-[var(--shadow-glow)]"
    >
      <span>{label}</span>
      <BsArrowUpRight
        className="w-5 h-5 rtl:-scale-x-100"
        aria-hidden="true"
      />
    </a>
  );
}