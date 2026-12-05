import { IoMenu } from "react-icons/io5";

export default function MenuButton({ className = "", open, onClick, label }) {
  return (
    <button
      type="button"
      aria-label={label || (open ? "Close menu" : "Open menu")}
      aria-expanded={open}
      onClick={onClick}
      className={`cursor-pointer transition-colors duration-300 ${className}`}
    >
      <IoMenu className="w-6 h-6 text-[var(--text-pure-white)] hover:text-[var(--glow-soft-violet)] transition-transform duration-300 hover:scale-110" />
    </button>
  );
}