import { useEffect, useState } from "react";

export default function RoleTag({ children, speed = 50, pause = 2000 }) {
  const text = String(children);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const done = count >= text.length;
    const timer = setTimeout(
      () => setCount(done ? 0 : count + 1),
      done ? pause : speed
    );
    return () => clearTimeout(timer);
  }, [count, text, speed, pause]);

  return (
    <div className="flex items-center gap-3.5 min-h-[1.5rem] max-w-[360px] sm:max-w-md">
      <div
        aria-hidden="true"
        className="w-[3px] h-5 shrink-0 bg-[color:var(--glow-soft-violet)]"
      />
      <p
        aria-label={text}
        className="text-[length:var(--fs-small)] leading-snug text-[color:var(--text-soft-silver)]"
      >
        <span aria-hidden="true">{text.slice(0, count)}</span>
        <span
          aria-hidden="true"
          className="inline-block w-[2px] h-4 ms-0.5 align-middle bg-[color:var(--glow-soft-violet)] animate-pulse"
        />
      </p>
    </div>
  );
}