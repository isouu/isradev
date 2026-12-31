import { BsArrowDownRight } from "react-icons/bs";
import { usePreferences } from "../../context/usePreferences";
import RoleTag from "../../components/defaults/RoleTag";
import AvailabilityBadge from "../../components/defaults/AvailabilityBadge";
import HeroHeading from "./HeroHeading";
import ContactButton from "../../components/defaults/ContactButton";
import Navbar from "../../components/NavBar/Navbar";
import SocialLinks from "../../components/defaults/SocialLinks";

export default function Hero() {
  const { language, t } = usePreferences();

  return (
    <section
      className="px-5 pt-24 pb-8 sm:pt-26 sm:pb-10 md:min-h-screen md:pb-12"
      style={{
        background:
          "radial-gradient(ellipse at 80% 100%, var(--purple-dark-royal), transparent 60%)",
      }}
    >
      <Navbar />
      <div className="mx-auto max-w-5xl flex flex-col gap-5 sm:gap-6 md:max-w-3xl">
        <AvailabilityBadge label={t.hero.available} />
        <RoleTag key={language}>{t.hero.roleTag}</RoleTag>
        <HeroHeading />
        <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[color:var(--text-soft-silver)]">
          {t.hero.tagline}
        </p>
        <div className="flex flex-col gap-3.5 mt-1 w-full md:max-w-md">
          <ContactButton label={t.hero.contactMe} href="#contact" />
          <a
            href="#projects"
            className="group flex items-center justify-between px-6 py-4 text-lg sm:text-xl font-bold text-[color:var(--text-silver-white)] bg-white/[0.02] border border-white/15 rounded-[var(--radius-button)] transition-all duration-300 ease-in-out hover:bg-white/[0.06] hover:border-[color:var(--glow-soft-violet)]/65 hover:text-white hover:scale-[1.01] hover:shadow-[var(--shadow-glow)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-pale-lavender)]"
          >
            <span>{t.hero.viewProjects}</span>
            <BsArrowDownRight
              className="w-5 h-5 transition-transform duration-300 ease-in-out group-hover:translate-x-1 group-hover:translate-y-1 rtl:-scale-x-100"
              aria-hidden="true"
            />
          </a>
          <SocialLinks />
        </div>
      </div>
    </section>
  );
}