import { useEffect, useState } from "react";
import { FiChevronDown } from "react-icons/fi";
import { usePreferences } from "../context/usePreferences";
import { listSkillGroups } from "../lib/skillRepository";
import { supabase } from "../lib/supabaseClient";

const INITIAL_GROUP_COUNT = 6;
const INITIAL_ITEM_COUNT = 8;

const FALLBACK_GROUP_KEYS = [
  { key: "ai", items: ["Python", "PyTorch", "LLMs", "RAG"] },
  { key: "web", items: ["React", "Next.js", "TypeScript", "Tailwind CSS"] },
  { key: "mobileApi", items: ["Flutter", "Node.js", "SQL", "REST APIs"] },
  { key: "design", items: ["Figma", "Design Systems"] },
];

function buildFallbackGroups(localizedGroupsCopy) {
  return FALLBACK_GROUP_KEYS.map((group) => {
    const copy = localizedGroupsCopy?.[group.key] || {};
    return {
      id: `fallback-${group.key}`,
      category: copy.category || group.key,
      title: copy.category || group.key,
      summary: copy.summary || "",
      items: group.items.map((name) => ({ id: `${group.key}-${name}`, name })),
    };
  });
}

function normalizeSkillGroups(rawGroups) {
  if (!Array.isArray(rawGroups)) {
    return [];
  }

  return rawGroups.map((group, index) => {
    const rawItems = Array.isArray(group.items) ? group.items : [];
    const items = rawItems
      .map((item, itemIndex) => {
        const name = typeof item === "string" ? item : item?.name;
        if (typeof name !== "string" || !name.trim()) {
          return null;
        }
        return {
          id:
            typeof item === "object" && item?.id
              ? item.id
              : `${group.id || index}-${itemIndex}-${name.trim()}`,
          name: name.trim(),
        };
      })
      .filter(Boolean);

    const category = typeof group.category === "string" ? group.category.trim() : "";
    const title = typeof group.title === "string" ? group.title.trim() : "";
    const summary = typeof group.summary === "string" ? group.summary.trim() : "";

    return {
      id: group.id || `group-${index}`,
      category,
      title: title || category,
      summary,
      items,
    };
  });
}

function SkillsSkeleton({ loadingLabel }) {
  return (
    <div
      role="status"
      aria-label={loadingLabel}
      className="grid grid-cols-1 gap-5 lg:grid-cols-3"
    >
      <span className="sr-only">{loadingLabel}</span>
      {[1, 2, 3].map((card) => (
        <div
          key={card}
          aria-hidden="true"
          className="flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/40 bg-[var(--surface-card)] p-6 backdrop-blur-[14px] animate-pulse"
        >
          <div className="flex flex-col gap-2">
            <div className="h-6 w-36 rounded-lg bg-[var(--surface-skeleton-accent)]" />
            <div className="h-3.5 w-full rounded-full bg-[var(--surface-skeleton-base)]" />
          </div>

          <div className="flex flex-wrap gap-2 border-t border-[color:var(--border-subtle-silver)]/30 pt-4">
            <div className="h-8 w-20 rounded-full bg-[var(--surface-skeleton-accent)]" />
            <div className="h-8 w-24 rounded-full bg-[var(--surface-skeleton-accent)]" />
            <div className="h-8 w-16 rounded-full bg-[var(--surface-skeleton-accent)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SkillCard({ group, labels }) {
  const [expandedCard, setExpandedCard] = useState(false);
  const hasExtra = group.items.length > INITIAL_ITEM_COUNT;
  const shouldCap = !expandedCard;
  const displayedItems =
    hasExtra && shouldCap ? group.items.slice(0, INITIAL_ITEM_COUNT) : group.items;
  const showCategoryKicker =
    Boolean(group.category) &&
    Boolean(group.title) &&
    group.category.toLowerCase() !== group.title.toLowerCase();

  return (
    <article className="flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-6 backdrop-blur-[14px] shadow-[var(--shadow-card)] transition-colors duration-200 hover:border-[color:var(--border-glass)]/80">
      <div className="flex flex-col gap-2">
        {showCategoryKicker && (
          <p className="text-xs font-medium tracking-[0.04em] text-[color:var(--glow-pale-lavender)]">
            {group.category}
          </p>
        )}
        <h3 className="text-xl font-medium text-[color:var(--text-silver-white)]">
          {group.title || group.category}
        </h3>
        {group.summary && (
          <p className="text-sm leading-relaxed text-[color:var(--text-muted-silver)]">
            {group.summary}
          </p>
        )}
      </div>

      {displayedItems.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-[color:var(--border-subtle-silver)]/30 pt-4">
          <ul className="flex flex-wrap items-center gap-2">
            {displayedItems.map((item) => (
              <li
                key={item.id}
                className="rounded-full bg-[var(--surface-pill)] px-3.5 py-1.5 text-xs sm:text-sm font-medium text-[color:var(--text-silver-white)] backdrop-blur-md transition-all duration-150 hover:bg-[var(--surface-pill-hover)] hover:text-[color:var(--text-pure-white)]"
              >
                {item.name}
              </li>
            ))}
          </ul>

          {hasExtra && (
            <div>
              <button
                type="button"
                aria-expanded={expandedCard}
                onClick={() => setExpandedCard((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5e2d91] dark:text-[color:var(--glow-pale-lavender)] transition-colors duration-200 hover:text-black dark:hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
              >
                <span>{expandedCard ? labels.showLess : labels.viewMore}</span>
                <FiChevronDown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    expandedCard ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default function Skills() {
  const { t } = usePreferences();
  const [showAll, setShowAll] = useState(false);
  const [liveGroups, setLiveGroups] = useState([]);
  const [isLoadingSkills, setIsLoadingSkills] = useState(true);
  const [skillsUnavailable, setSkillsUnavailable] = useState(false);

  useEffect(() => {
    let active = true;

    async function refreshSkills() {
      try {
        const groups = await listSkillGroups();
        if (active) {
          setLiveGroups(normalizeSkillGroups(groups));
          setSkillsUnavailable(false);
        }
      } catch (error) {
        if (active) {
          console.warn("Live skills unavailable, using fallback stack:", error);
          setSkillsUnavailable(true);
        }
      } finally {
        if (active) {
          setIsLoadingSkills(false);
        }
      }
    }

    void refreshSkills();
    const channel = supabase
      ? supabase
          .channel("portfolio-skills")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "skill_groups" },
            () => void refreshSkills()
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "skills" },
            () => void refreshSkills()
          )
          .subscribe()
      : null;
    const refreshInterval = window.setInterval(
      () => void refreshSkills(),
      30000
    );

    return () => {
      active = false;
      window.clearInterval(refreshInterval);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, []);

  const displayGroups =
    liveGroups.length > 0
      ? liveGroups
      : skillsUnavailable
        ? buildFallbackGroups(t.skills.groups)
        : [];

  const hasHiddenSkills = displayGroups.length > INITIAL_GROUP_COUNT;

  const visibleGroups = showAll
    ? displayGroups
    : displayGroups.slice(0, INITIAL_GROUP_COUNT);

  const gridClassName =
    visibleGroups.length === 1
      ? "grid grid-cols-1 gap-5 max-w-2xl"
      : visibleGroups.length === 2 || visibleGroups.length === 4
      ? "grid grid-cols-1 gap-5 md:grid-cols-2"
      : "grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3";

  return (
    <section
      id="skills"
      aria-labelledby="skills-heading"
      aria-busy={isLoadingSkills}
      className="relative overflow-hidden px-5 py-24 md:py-28 border-t border-[color:var(--border-subtle-silver)]/25"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full opacity-25 blur-[110px]"
        style={{
          background:
            "radial-gradient(circle, var(--glow-smoky-lavender), transparent 70%)",
        }}
      />
      <div className="relative mx-auto max-w-5xl md:max-w-3xl lg:max-w-5xl flex flex-col gap-10">
        {/* Header */}
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-3 max-w-xl">
            <p className="text-xs font-semibold tracking-[0.22em] text-[color:var(--glow-pale-lavender)]">
              {t.skills.eyebrow}
            </p>
            <h2
              id="skills-heading"
              className="bg-[image:var(--gradient-text)] bg-clip-text text-transparent [text-wrap:balance]"
            >
              {t.skills.title}
            </h2>
            <p className="text-[15px] text-[color:var(--text-soft-silver)]">
              {t.skills.subtitle}
            </p>
          </div>

          {skillsUnavailable && (
            <p
              role="status"
              className="text-xs text-[color:var(--text-muted-silver)]"
            >
              {t.skills.unavailableNote}
            </p>
          )}
        </div>

        {/* Skills Grid */}
        {isLoadingSkills ? (
          <SkillsSkeleton loadingLabel={t.skills.loading} />
        ) : displayGroups.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-8 text-sm text-[color:var(--text-soft-silver)] backdrop-blur-md">
            No skills added yet.
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            <div id="skills-grid" className={gridClassName}>
              {visibleGroups.map((group) => (
                <SkillCard
                  key={group.id}
                  group={group}
                  labels={t.skills}
                />
              ))}
            </div>

            {hasHiddenSkills && (
              <div className="flex justify-center">
                <button
                  type="button"
                  aria-expanded={showAll}
                  aria-controls="skills-grid"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-nav-btn)] px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition-all duration-200 hover:border-[color:var(--glow-soft-violet)] hover:bg-[var(--surface-nav-btn-hover)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
                >
                  <span className="text-white">{showAll ? t.skills.showLess : t.skills.viewMore}</span>
                  <FiChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 text-white transition-transform duration-200 ${
                      showAll ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
