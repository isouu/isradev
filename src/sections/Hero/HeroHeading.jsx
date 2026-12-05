import { usePreferences } from "../../context/usePreferences";

export default function HeroHeading() {
  const { t } = usePreferences();

  return (
    <h1 className="text-5xl font-bold leading-[1.15] text-[color:var(--text-pure-white)] md:text-6xl lg:text-7xl">
      <span className="block">{t.hero.headingLine1}</span>
      <span className="block">{t.hero.headingLine2}</span>
      <span className="block w-fit bg-[image:var(--gradient-text)] bg-clip-text text-transparent">
        {t.hero.headingLine3}
      </span>
    </h1>
  );
}