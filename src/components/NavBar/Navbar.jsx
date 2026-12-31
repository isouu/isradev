import { useEffect, useRef, useState } from "react";
import { BsArrowUpRight } from "react-icons/bs";
import { FiCheck, FiChevronDown, FiGlobe } from "react-icons/fi";
import { usePreferences } from "../../context/usePreferences";
import Logo from "../defaults/Logo";
import MenuButton from "../defaults/MenuButton";
import NavLink from "./NavLink";

const SECTION_IDS = ["home", "projects", "skills", "about", "contact"];

const contactBaseClasses =
  "group inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-[length:var(--fs-nav)] font-medium text-[color:var(--text-on-accent)] backdrop-blur-md transition-all duration-200 whitespace-nowrap shrink-0";

const contactIdleClasses =
  "border-[color:var(--border-glass)]/60 bg-[var(--surface-nav-btn)] shadow-[inset_0_1px_0_rgba(187,163,208,0.18),0_4px_16px_rgba(8,2,15,0.22)] hover:border-[color:var(--glow-soft-violet)]/80 hover:bg-[var(--surface-nav-btn-hover)] hover:text-[color:var(--text-on-accent)]";

const contactActiveClasses =
  "border-[color:var(--glow-soft-violet)] bg-[var(--surface-nav-btn-active)] shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_0_22px_rgba(150,113,184,0.38)]";

function LanguageDropdown({
  language,
  languages,
  setLanguage,
  label,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef(null);

  const currentLang =
    languages.find((item) => item.code === language) || languages[0];

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`${label}: ${currentLang.label}`}
        onClick={() => setMenuOpen((prev) => !prev)}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-control)] px-2.5 text-xs font-semibold text-[color:var(--text-silver-white)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] whitespace-nowrap shrink-0"
      >
        <FiGlobe
          className="h-3.5 w-3.5 text-[color:var(--glow-pale-lavender)]"
          aria-hidden="true"
        />
        <span>{currentLang.short}</span>
        <FiChevronDown
          className={`h-3.5 w-3.5 text-[color:var(--text-muted-silver)] transition-transform duration-150 ${
            menuOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label={label}
          className="absolute end-0 mt-2 w-36 overflow-hidden rounded-xl border border-[color:var(--border-glass)]/55 bg-[var(--surface-card-strong)] p-1 backdrop-blur-[24px] shadow-[var(--shadow-card)] z-50"
        >
          {languages.map((item) => {
            const isSelected = item.code === language;
            return (
              <button
                key={item.code}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => {
                  setLanguage(item.code);
                  setMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  isSelected
                    ? "bg-[var(--purple-deep-violet)] text-[color:var(--text-on-accent)]"
                    : "text-[color:var(--text-soft-silver)] hover:bg-[var(--surface-nav-link-hover)] hover:text-[color:var(--text-pure-white)]"
                }`}
              >
                <span>{item.label}</span>
                {isSelected && <FiCheck className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const { language, setLanguage, languages, t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("home");
  const navRef = useRef(null);

  const links = [
    { id: "home", label: t.nav.home, href: "#home" },
    { id: "projects", label: t.nav.projects, href: "#projects" },
    { id: "skills", label: t.nav.skills, href: "#skills" },
    { id: "about", label: t.nav.about, href: "#about" },
  ];

  useEffect(() => {
    let frameId = 0;

    function detectActiveSection() {
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 40;

      if (atBottom && document.getElementById("contact")) {
        setActiveSection("contact");
        return;
      }

      const threshold = 180;
      let current = SECTION_IDS[0];

      for (const id of SECTION_IDS) {
        const element = document.getElementById(id);
        if (!element) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        if (rect.top <= threshold) {
          current = id;
        }
      }

      setActiveSection(current);
    }

    function handleScroll() {
      if (frameId) {
        return;
      }
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        detectActiveSection();
      });
    }

    detectActiveSection();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });
    window.addEventListener("hashchange", detectActiveSection);

    return () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
      window.removeEventListener("hashchange", detectActiveSection);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    function handleResize() {
      if (window.innerWidth >= 768) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [open]);

  const isContactActive = activeSection === "contact";

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none md:hidden ${
          open
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      />
      <header className="fixed top-4 inset-x-4 z-50 mx-auto max-w-5xl">
        <nav
          ref={navRef}
          className="px-4 sm:px-5 py-3 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/35 bg-[var(--glass-purple)] backdrop-blur-[25px] shadow-[var(--shadow-card)]"
        >
        <div className="flex items-center justify-between gap-3">
          <a
            href="#home"
            onClick={() => setActiveSection("home")}
            className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] rounded-lg shrink-0"
          >
            <Logo />
          </a>

          {/* Desktop navigation */}
          <div className="hidden md:flex items-center gap-2 lg:gap-4">
            {links.map((link) => (
              <NavLink
                key={link.href}
                href={link.href}
                active={activeSection === link.id}
                onClick={() => setActiveSection(link.id)}
              >
                {link.label}
              </NavLink>
            ))}

            <LanguageDropdown
              language={language}
              languages={languages}
              setLanguage={setLanguage}
              label={t.nav.languageLabel}
            />

            <a
              href="#contact"
              aria-current={isContactActive ? "location" : undefined}
              onClick={() => setActiveSection("contact")}
              className={`${contactBaseClasses} ${
                isContactActive ? contactActiveClasses : contactIdleClasses
              }`}
            >
              <span>{t.nav.contact}</span>
              <BsArrowUpRight
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                aria-hidden="true"
              />
            </a>
          </div>

          {/* Mobile / sm quick actions + menu button */}
          <div className="flex items-center gap-2 md:hidden">
            <LanguageDropdown
              language={language}
              languages={languages}
              setLanguage={setLanguage}
              label={t.nav.languageLabel}
            />
            <MenuButton
              className="flex"
              open={open}
              controlsId="mobile-nav-menu"
              label={open ? t.nav.closeMenu : t.nav.openMenu}
              onClick={() => setOpen((prev) => !prev)}
            />
          </div>
        </div>

        {/* Mobile navigation drawer */}
        <div
          id="mobile-nav-menu"
          aria-hidden={!open}
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none md:hidden ${
            open
              ? "grid-rows-[1fr] opacity-100"
              : "grid-rows-[0fr] opacity-0 pointer-events-none"
          }`}
        >
          <div className="overflow-hidden">
            <div
              className={`flex flex-col gap-2 pt-4 mt-3 border-t border-[color:var(--border-subtle-silver)]/40 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                open ? "translate-y-0" : "-translate-y-2"
              }`}
            >
              {links.map((link) => (
                <NavLink
                  key={link.href}
                  href={link.href}
                  active={activeSection === link.id}
                  tabIndex={open ? 0 : -1}
                  className="w-fit"
                  onClick={() => {
                    setActiveSection(link.id);
                    setOpen(false);
                  }}
                >
                  {link.label}
                </NavLink>
              ))}

              <a
                href="#contact"
                tabIndex={open ? 0 : -1}
                aria-current={isContactActive ? "location" : undefined}
                onClick={() => {
                  setActiveSection("contact");
                  setOpen(false);
                }}
                className={`${contactBaseClasses} ${
                  isContactActive ? contactActiveClasses : contactIdleClasses
                } w-fit mt-1`}
              >
                <span>{t.nav.contact}</span>
                <BsArrowUpRight
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
            </div>
          </div>
        </div>
      </nav>
    </header>
    </>
  );
}
