import { usePreferences } from "../context/usePreferences";

export default function About() {
  const { t } = usePreferences();

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="relative overflow-hidden px-5 py-24 md:py-28 border-t border-[color:var(--border-subtle-silver)]/25"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full opacity-25 blur-[110px]"
        style={{
          background:
            "radial-gradient(circle, var(--glow-soft-violet), transparent 70%)",
        }}
      />
      <div className="relative mx-auto max-w-5xl md:max-w-3xl lg:max-w-5xl">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-14 items-start">
          {/* Narrative Column */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <p className="text-xs font-semibold tracking-[0.22em] text-[color:var(--glow-pale-lavender)]">
              {t.about.eyebrow}
            </p>
            <h2
              id="about-heading"
              className="bg-[image:var(--gradient-text)] bg-clip-text text-transparent [text-wrap:balance]"
            >
              {t.about.title}
            </h2>
            <p className="text-[15px] sm:text-base leading-relaxed text-[color:var(--text-soft-silver)]">
              {t.about.bio}
            </p>
          </div>

          {/* Pillars Column */}
          <div className="lg:col-span-7 flex flex-col gap-8">
            {t.about.pillars.map((pillar) => (
              <article
                key={pillar.title}
                className="border-s-2 border-[color:var(--glow-soft-violet)]/45 ps-5 transition-colors duration-200 hover:border-[color:var(--glow-soft-violet)]"
              >
                <div className="flex flex-col gap-2">
                  <h3 className="text-lg sm:text-xl font-medium text-[color:var(--text-silver-white)]">
                    {pillar.title}
                  </h3>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-[color:var(--text-soft-silver)]">
                    {pillar.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
