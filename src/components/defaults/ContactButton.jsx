import { BsArrowUpRight } from "react-icons/bs";

export default function ContactButton({
  href = "#contact",
  label = "Contact Me",
}) {
  return (
    <a
      href={href}
      className="ring-button flex items-start justify-between m-3 px-5 py-5 text-xl text-[color:var(--text-pure-white)] bg-[var(--bg-dark-purple)] rounded-[var(--radius-button)] hover:text-[color:var(--text-pure-white)] transition-all duration-300 ease-in-out hover:scale-[1.02] hover:shadow-[var(--shadow-glow)]"
    >
      <span>{label}</span>
      <BsArrowUpRight
        className="w-5 h-5 rtl:-scale-x-100"
        aria-hidden="true"
      />
    </a>
  );
}