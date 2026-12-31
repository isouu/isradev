import { useState } from "react";
import { GraduationCap } from "lucide-react";
import { usePreferences } from "../context/usePreferences";

export default function About() {
  const { t } = usePreferences();
  const [avatarSrc, setAvatarSrc] = useState("/avatar.png");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const educationItems = Array.isArray(t.about.education) ? t.about.education : [];
  const sharedInstitution =
    educationItems.length > 0 &&
    educationItems.every(
      (item) => item.institution === educationItems[0].institution
    )
      ? educationItems[0].institution
      : "";

  function handleAvatarError() {
    if (avatarSrc === "/avatar.png") {
      setAvatarSrc("/avatar.jpg");
      return;
    }
    setAvatarFailed(true);
  }

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="relative overflow-hidden px-5 py-20 md:py-24 border-t border-[color:var(--border-subtle-silver)]/25"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full opacity-20 blur-[110px]"
        style={{
          background:
            "radial-gradient(circle, var(--glow-soft-violet), transparent 70%)",
        }}
      />
      <div className="relative mx-auto max-w-5xl md:max-w-3xl lg:max-w-5xl">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12 items-start">
          {/* Portrait & Introduction */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <p className="text-xs font-semibold tracking-[0.22em] text-[color:var(--glow-pale-lavender)]">
              {t.about.eyebrow}
            </p>

            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              {!avatarFailed && (
                <div className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-2xl border border-[color:var(--border-glass)]/55 bg-[var(--surface-card-strong)] shadow-[var(--shadow-card)]">
                  <img
                    src={avatarSrc}
                    alt={t.about.profileAlt}
                    loading="lazy"
                    onError={handleAvatarError}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              )}

              <h2
                id="about-heading"
                className="bg-[image:var(--gradient-text)] bg-clip-text text-transparent [text-wrap:balance]"
              >
                {t.about.title}
              </h2>
            </div>

            <p className="max-w-2xl text-[15px] sm:text-base leading-relaxed text-[color:var(--text-soft-silver)]">
              {t.about.bio}
            </p>
          </div>

          {/* Education & Background */}
          {educationItems.length > 0 && (
            <aside
              aria-labelledby="about-education-heading"
              className="lg:col-span-5 rounded-[var(--radius-card)] border border-[color:var(--border-glass)]/45 bg-[var(--surface-card)] p-6 backdrop-blur-md shadow-[var(--shadow-card)]"
            >
              <div className="flex items-center gap-2.5 border-b border-[color:var(--border-subtle-silver)]/25 pb-4">
                <GraduationCap
                  className="h-5 w-5 text-[color:var(--glow-pale-lavender)] shrink-0"
                  aria-hidden="true"
                />
                <h3
                  id="about-education-heading"
                  className="text-base sm:text-lg font-semibold text-[color:var(--text-pure-white)]"
                >
                  {t.about.educationHeading}
                </h3>
              </div>

              <ul className="mt-4 flex flex-col gap-3.5">
                {educationItems.map((item) => (
                  <li
                    key={item.degree}
                    className="border-s-2 border-[color:var(--glow-soft-violet)]/55 ps-3.5"
                  >
                    <p className="text-sm sm:text-[15px] font-medium text-[color:var(--text-silver-white)]">
                      {item.degree}
                    </p>
                    {!sharedInstitution && item.institution && (
                      <p className="mt-0.5 text-xs text-[color:var(--glow-pale-lavender)]">
                        {item.institution}
                      </p>
                    )}
                  </li>
                ))}
              </ul>

              {sharedInstitution && (
                <p className="mt-4 border-t border-[color:var(--border-subtle-silver)]/20 pt-3.5 text-xs sm:text-sm text-[color:var(--glow-pale-lavender)]">
                  {sharedInstitution}
                </p>
              )}
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}
