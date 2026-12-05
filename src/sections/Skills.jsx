import { useEffect, useState } from "react";
import { FiChevronDown } from "react-icons/fi";
import { usePreferences } from "../context/usePreferences";
import { listSkillGroups } from "../lib/skillRepository";
import { supabase } from "../lib/supabaseClient";

const INITIAL_GROUP_COUNT = 3;
const INITIAL_ITEM_COUNT = 3;

const CURATED_BUILD_PILLARS = [
  {
    key: "ai",
    priorityItems: ["Python", "PyTorch", "LLMs", "RAG"],
    maxItems: 4,
    fallbackItems: ["Python", "PyTorch", "LLMs", "RAG"],
  },
  {
    key: "web",
    priorityItems: ["React", "Next.js", "TypeScript", "Tailwind CSS"],
    maxItems: 4,
    fallbackItems: ["React", "Next.js", "TypeScript", "Tailwind CSS"],
  },
  {
    key: "mobileApi",
    priorityItems: ["Flutter", "Node.js", "SQL", "REST APIs", "Express"],
    maxItems: 4,
    fallbackItems: ["Flutter", "Node.js", "SQL", "REST APIs"],
  },
  {
    key: "design",
    priorityItems: ["Figma", "Design Systems", "Prototyping"],
    maxItems: 3,
    fallbackItems: ["Figma", "Design Systems"],
  },
];

function curateSkillGroups(rawGroups) {
  const availableMap = new Map();
  for (const group of rawGroups || []) {
    for (const item of group.items || []) {
      const name = typeof item === "string" ? item : item?.name;
      if (typeof name === "string" && name.trim()) {
        const clean = name.trim();
        availableMap.set(clean.toLowerCase(), clean);
      }
    }
  }

  return CURATED_BUILD_PILLARS.map((pillar) => {
    const matched = [];
    for (const candidate of pillar.priorityItems) {
      if (matched.length >= pillar.maxItems) {
        break;
      }
      const liveName = availableMap.get(candidate.toLowerCase());
      if (liveName && !matched.includes(liveName)) {
        matched.push(liveName);
      }
    }

    return {
      key: pillar.key,
      items: matched.length >= 2 ? matched : pillar.fallbackItems,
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
  const maxInitial = 3;
  const hasExtra = group.items.length > maxInitial;
  const shouldCap = !expandedCard;
  const displayedItems =
    hasExtra && shouldCap ? group.items.slice(0, maxInitial) : group.items;

  return (
    <article className="flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-6 backdrop-blur-[14px] shadow-[var(--shadow-card)] transition-colors duration-200 hover:border-[color:var(--border-glass)]/80">
      <div className="flex flex-col gap-2">
        <h3 className="text-xl font-medium text-[color:var(--text-silver-white)]">
          {group.category}
        </h3>
        <p className="text-sm leading-relaxed text-[color:var(--text-muted-silver)]">
          {group.summary}
        </p>
      </div>

      <div className="flex flex-col gap-3 border-t border-[color:var(--border-subtle-silver)]/30 pt-4">
        <ul className="flex flex-wrap items-center gap-2">
          {displayedItems.map((item) => (
            <li
              key={item}
              className="rounded-full border border-[color:var(--border-glass)]/40 bg-[var(--surface-pill)] px-3.5 py-1.5 text-xs sm:text-sm font-medium text-[color:var(--text-silver-white)] backdrop-blur-md transition-all duration-150 hover:border-[color:var(--glow-soft-violet)]/65 hover:bg-[var(--surface-pill-hover)] hover:text-[color:var(--text-pure-white)]"
            >
              {item}
            </li>
          ))}
        </ul>

        {hasExtra && (
          <div>
            <button
              type="button"
              aria-expanded={expandedCard}
              onClick={() => setExpandedCard((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--glow-pale-lavender)] transition-colors duration-200 hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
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
    </article>
  );
}

export default function Skills() {
  const { t } = usePreferences();
  const [activeCategoryKey, setActiveCategoryKey] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [curatedGroups, setCuratedGroups] = useState([]);
  const [isLoadingSkills, setIsLoadingSkills] = useState(true);
  const [skillsUnavailable, setSkillsUnavailable] = useState(false);

  useEffect(() => {
    let active = true;

    async function refreshSkills() {
      try {
        const groups = await listSkillGroups();
        if (active) {
          setCuratedGroups(curateSkillGroups(groups));
          setSkillsUnavailable(false);
        }
      } catch (error) {
        if (active) {
          console.warn("Live skills unavailable, using curated stack:", error);
          setCuratedGroups((current) =>
            current.length > 0 ? current : curateSkillGroups([])
          );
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

  const localizedGroups = curatedGroups.map((group) => {
    const copy = t.skills.groups[group.key];
    return {
      key: group.key,
      category: copy.category,
      summary: copy.summary,
      items: group.items,
    };
  });

  const filterOptions = [
    { key: "all", label: t.skills.all },
    ...localizedGroups.map((group) => ({
      key: group.key,
      label: group.category,
    })),
  ];

  const selectedKey = filterOptions.some((opt) => opt.key === activeCategoryKey)
    ? activeCategoryKey
    : "all";

  const hasHiddenSkills =
    localizedGroups.length > INITIAL_GROUP_COUNT ||
    localizedGroups.some((group) => group.items.length > INITIAL_ITEM_COUNT);

  const isCollapsedAll = selectedKey === "all" && !showAll;

  const visibleGroups =
    selectedKey === "all"
      ? isCollapsedAll
        ? localizedGroups.slice(0, INITIAL_GROUP_COUNT)
        : localizedGroups
      : localizedGroups.filter((group) => group.key === selectedKey);

  const gridClassName =
    visibleGroups.length === 1
      ? "grid grid-cols-1 gap-5 max-w-2xl"
      : visibleGroups.length === 3
      ? "grid grid-cols-1 gap-5 lg:grid-cols-3"
      : "grid grid-cols-1 gap-5 md:grid-cols-2";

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
        {/* Header + Filter Controls */}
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

          {isLoadingSkills ? (
            <div
              aria-hidden="true"
              className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-control)] p-1.5 backdrop-blur-md animate-pulse"
            >
              <div className="h-[38px] w-14 rounded-[8px] bg-[var(--surface-skeleton-accent)]" />
              <div className="h-[38px] w-24 rounded-[8px] bg-[var(--surface-skeleton-base)]" />
              <div className="h-[38px] w-24 rounded-[8px] bg-[var(--surface-skeleton-base)]" />
              <div className="h-[38px] w-24 rounded-[8px] bg-[var(--surface-skeleton-base)]" />
            </div>
          ) : (
            <div
              role="tablist"
              aria-label={t.skills.filterLabel}
              className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-control)] p-1.5 backdrop-blur-md"
            >
              {filterOptions.map((option) => {
                const isActive = selectedKey === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveCategoryKey(option.key)}
                    className={`min-h-[38px] rounded-[8px] px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-all duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] ${
                      isActive
                        ? "bg-[var(--purple-deep-violet)] text-[color:var(--text-on-accent)] border border-[color:var(--border-glass)]/70 shadow-[0_0_16px_rgba(150,113,184,0.2)]"
                        : "text-[color:var(--text-muted-silver)] border border-transparent hover:text-[color:var(--text-pure-white)]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Skills Grid */}
        {isLoadingSkills ? (
          <SkillsSkeleton loadingLabel={t.skills.loading} />
        ) : (
          <div className="flex flex-col gap-8">
            <div id="skills-grid" className={gridClassName}>
              {visibleGroups.map((group) => (
                <SkillCard
                  key={group.key}
                  group={group}
                  labels={t.skills}
                />
              ))}
            </div>

            {selectedKey === "all" && hasHiddenSkills && (
              <div className="flex justify-center">
                <button
                  type="button"
                  aria-expanded={showAll}
                  aria-controls="skills-grid"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-nav-btn)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-silver-white)] backdrop-blur-md transition-all duration-200 hover:border-[color:var(--glow-soft-violet)] hover:bg-[var(--surface-nav-btn-hover)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
                >
                  <span>{showAll ? t.skills.showLess : t.skills.viewMore}</span>
                  <FiChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 transition-transform duration-200 ${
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
