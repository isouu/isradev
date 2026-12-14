import { useEffect, useState } from "react";
import { LANGUAGES, TRANSLATIONS } from "../i18n/translations";
import { PreferencesContext } from "./PreferencesContext";

const THEME_STORAGE_KEY = "isradev_theme";
const LANG_STORAGE_KEY = "isradev_lang";

function getInitialTheme() {
  if (typeof window === "undefined") {
    return "dark";
  }
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function getInitialLanguage() {
  if (typeof window === "undefined") {
    return "en";
  }
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved && TRANSLATIONS[saved] ? saved : "en";
  } catch {
    return "en";
  }
}

export function PreferencesProvider({ children }) {
  const [theme, setTheme] = useState(getInitialTheme);
  const [language, setLanguage] = useState(getInitialLanguage);

  const langMeta =
    LANGUAGES.find((item) => item.code === language) || LANGUAGES[0];
  const isRtl = langMeta.dir === "rtl";

  const currentTranslations = TRANSLATIONS[langMeta.code] || TRANSLATIONS.en;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.lang = langMeta.code;
    root.dir = langMeta.dir;

    if (currentTranslations.seo) {
      const { title, description } = currentTranslations.seo;
      document.title = title;

      const setMetaContent = (selector, attr, name, content) => {
        let el = document.head.querySelector(selector);
        if (!el) {
          el = document.createElement("meta");
          el.setAttribute(attr, name);
          document.head.appendChild(el);
        }
        el.setAttribute("content", content);
      };

      setMetaContent('meta[name="description"]', "name", "description", description);
      setMetaContent('meta[property="og:title"]', "property", "og:title", title);
      setMetaContent('meta[property="og:description"]', "property", "og:description", description);
      setMetaContent('meta[name="twitter:title"]', "name", "twitter:title", title);
      setMetaContent('meta[name="twitter:description"]', "name", "twitter:description", description);

      const currentUrl = `${window.location.origin}${window.location.pathname}`;
      setMetaContent('meta[property="og:url"]', "property", "og:url", currentUrl);

      let canonical = document.head.querySelector('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.setAttribute("rel", "canonical");
        document.head.appendChild(canonical);
      }
      canonical.setAttribute("href", currentUrl);
    }

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      window.localStorage.setItem(LANG_STORAGE_KEY, langMeta.code);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }, [theme, langMeta, currentTranslations]);

  function toggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  return (
    <PreferencesContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        language: langMeta.code,
        setLanguage,
        dir: langMeta.dir,
        isRtl,
        t: TRANSLATIONS[langMeta.code] || TRANSLATIONS.en,
        languages: LANGUAGES,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}
