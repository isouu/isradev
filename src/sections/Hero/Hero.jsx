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
        <div className="flex flex-col gap-4 mt-1 w-full md:max-w-md">
          <ContactButton label={t.hero.contactMe} href="#contact" />
          <SocialLinks />
        </div>
      </div>
    </section>
  );
}