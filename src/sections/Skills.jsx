import { useEffect, useState } from "react";
import { FiChevronDown } from "react-icons/fi";
import { usePreferences } from "../context/usePreferences";
import { listSkillGroups } from "../lib/skillRepository";
import { supabase } from "../lib/supabaseClient";

const INITIAL_GROUP_COUNT = 6;
const INITIAL_ITEM_COUNT = 6;

const DATABASE_KEYWORDS = new Set([
  "sql",
  "nosql",
  "postgresql",
  "postgres",
  "mysql",
  "mongodb",
  "sqlite",
  "redis",
  "supabase",
  "firebase",
  "firestore",
  "dynamodb",
  "mariadb",
  "oracle",
  "prisma",
  "drizzle",
  "cassandra",
  "elasticsearch",
  "neon",
  "planetscale",
]);

const LANGUAGE_KEYWORDS = new Set([
  "python",
  "javascript",
  "typescript",
  "java",
  "c",
  "c++",
  "c#",
  "go",
  "golang",
  "rust",
  "dart",
  "kotlin",
  "swift",
  "php",
  "ruby",
  "r",
  "scala",
  "bash",
  "shell",
  "html",
  "css",
  "html/css",
]);

function isDatabaseSkill(name) {
  const lower = name.toLowerCase();
  if (DATABASE_KEYWORDS.has(lower)) {
    return true;
  }
  return /\b(sql|database|db|postgres|mongo|redis|sqlite|mysql|supabase|firestore)\b/.test(
    lower
  );
}

function isProgrammingLanguage(name) {
  const lower = name.toLowerCase();
  return LANGUAGE_KEYWORDS.has(lower);
}

function isAiMlSkill(name) {
  const lower = name.toLowerCase();
  return /\b(ai|ml|nlp|llm|llms|rag|cv|cnn|gan)\b|machine learning|deep learning|pytorch|tensorflow|scikit|pandas|numpy|keras|computer vision|transformers|langchain|hugging\s?face|neural/.test(
    lower
  );
}

function organizeAdminSkillGroups(rawGroups, structuredCopy) {
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) {
    return [];
  }

  const buckets = {
    ai: {
      id: "group-ai",
      title: structuredCopy?.ai?.title || "AI & Machine Learning",
      summary: structuredCopy?.ai?.summary || "",
      items: [],
      seen: new Set(),
    },
    languages: {
      id: "group-languages",
      title: structuredCopy?.languages?.title || "Programming Languages",
      summary: structuredCopy?.languages?.summary || "",
      items: [],
      seen: new Set(),
    },
    frameworks: {
      id: "group-frameworks",
      title: structuredCopy?.frameworks?.title || "Frameworks & Tools",
      summary: structuredCopy?.frameworks?.summary || "",
      items: [],
      seen: new Set(),
    },
    databases: {
      id: "group-databases",
      title: structuredCopy?.databases?.title || "Databases",
      summary: structuredCopy?.databases?.summary || "",
      items: [],
      seen: new Set(),
    },
  };

  function pushToBucket(bucketKey, item) {
    const dedupeKey = item.name.toLowerCase();
    if (!buckets[bucketKey].seen.has(dedupeKey)) {
      buckets[bucketKey].seen.add(dedupeKey);
      buckets[bucketKey].items.push(item);
    }
  }

  rawGroups.forEach((group, groupIndex) => {
    const groupLabel = `${group.category || ""} ${group.title || ""}`.toLowerCase();
    const isExplicitLanguagesGroup = /programming\s+languages|\blanguages\b/.test(
      groupLabel
    );
    const isExplicitDatabasesGroup = /\bdatabases?\b/.test(groupLabel);
    const isExplicitFrameworksGroup = /frameworks?\s*(&|and)?\s*tools?/.test(
      groupLabel
    );
    const isAiGroup = /\bai\b|\bml\b|machine learning|artificial intelligence/.test(
      groupLabel
    );

    const rawItems = Array.isArray(group.items) ? group.items : [];
    rawItems.forEach((rawItem, itemIndex) => {
      const rawName = typeof rawItem === "string" ? rawItem : rawItem?.name;
      if (typeof rawName !== "string" || !rawName.trim()) {
        return;
      }
      const cleanName = rawName.trim();
      const item = {
        id:
          typeof rawItem === "object" && rawItem?.id
            ? rawItem.id
            : `${group.id || groupIndex}-${itemIndex}-${cleanName}`,
        name: cleanName,
      };

      if (isExplicitDatabasesGroup || isDatabaseSkill(cleanName)) {
        pushToBucket("databases", item);
      } else if (isExplicitLanguagesGroup || isProgrammingLanguage(cleanName)) {
        pushToBucket("languages", item);
      } else if (isAiGroup || isAiMlSkill(cleanName)) {
        pushToBucket("ai", item);
      } else if (isExplicitFrameworksGroup) {
        pushToBucket("frameworks", item);
      } else {
        pushToBucket("frameworks", item);
      }
    });
  });

  return ["ai", "languages", "frameworks", "databases"]
    .map((key) => ({
      id: buckets[key].id,
      title: buckets[key].title,
      summary: buckets[key].summary,
      items: buckets[key].items,
    }))
    .filter((group) => group.items.length > 0);
}

const FALLBACK_GROUP_KEYS = [
  { key: "ai", items: ["Machine Learning", "Deep Learning", "PyTorch", "LLMs", "RAG"] },
  { key: "languages", items: ["Python", "JavaScript", "TypeScript"] },
  { key: "frameworks", items: ["React", "Next.js", "Flutter", "Node.js", "Tailwind CSS"] },
  { key: "databases", items: ["SQL", "NoSQL"] },
];

function buildFallbackGroups(structuredCopy) {
  return FALLBACK_GROUP_KEYS.map((group) => {
    const copy = structuredCopy?.[group.key] || {};
    return {
      id: `fallback-${group.key}`,
      title: copy.title || group.key,
      summary: copy.summary || "",
      items: group.items.map((name) => ({ id: `${group.key}-${name}`, name })),
    };
  });
}

function SkillsSkeleton({ loadingLabel }) {
  return (
    <div
      role="status"
      aria-label={loadingLabel}
      className="grid grid-cols-1 gap-5 md:grid-cols-2"
    >
      <span className="sr-only">{loadingLabel}</span>
      {[1, 2, 3, 4].map((card) => (
        <div
          key={card}
          aria-hidden="true"
          className="flex h-full flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/40 bg-[var(--surface-card)] p-6 backdrop-blur-[14px] animate-pulse"
        >
          <div className="flex flex-col gap-2">
            <div className="h-6 w-40 rounded-lg bg-[var(--surface-skeleton-accent)]" />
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

  return (
    <article className="flex h-full flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-6 backdrop-blur-[14px] shadow-[var(--shadow-card)] transition-colors duration-200 hover:border-[color:var(--border-glass)]/80">
      <div className="flex flex-col gap-2">
        <h3 className="text-xl font-medium text-[color:var(--text-pure-white)]">
          {group.title}
        </h3>
        {group.summary && (
          <p className="min-h-[2.75rem] line-clamp-2 text-sm leading-relaxed text-[color:var(--text-soft-silver)]">
            {group.summary}
          </p>
        )}
      </div>

      {displayedItems.length > 0 && (
        <div className="flex flex-1 flex-col justify-between gap-3 border-t border-[color:var(--border-subtle-silver)]/30 pt-4">
          <ul className="flex flex-wrap items-center gap-2">
            {displayedItems.map((item) => (
              <li
                key={item.id}
                className="rounded-full bg-[var(--surface-pill)] px-3.5 py-1.5 text-xs sm:text-sm font-medium text-[color:var(--text-silver-white)] backdrop-blur-md transition-colors duration-150 hover:bg-[var(--surface-pill-hover)] hover:text-[color:var(--text-pure-white)]"
              >
                {item.name}
              </li>
            ))}
          </ul>

          {hasExtra && (
            <div className="pt-1">
              <button
                type="button"
                aria-expanded={expandedCard}
                onClick={() => setExpandedCard((prev) => !prev)}
                className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-[color:var(--glow-pale-lavender)] transition-colors duration-200 hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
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
  const [rawGroups, setRawGroups] = useState([]);
  const [isLoadingSkills, setIsLoadingSkills] = useState(true);
  const [skillsUnavailable, setSkillsUnavailable] = useState(false);

  useEffect(() => {
    let active = true;

    async function refreshSkills() {
      try {
        const groups = await listSkillGroups();
        if (active) {
          setRawGroups(Array.isArray(groups) ? groups : []);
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

  const organizedGroups = organizeAdminSkillGroups(
    rawGroups,
    t.skills.structuredGroups
  );

  const displayGroups =
    organizedGroups.length > 0
      ? organizedGroups
      : skillsUnavailable
        ? buildFallbackGroups(t.skills.structuredGroups)
        : [];

  const hasHiddenSkills = displayGroups.length > INITIAL_GROUP_COUNT;

  const visibleGroups = showAll
    ? displayGroups
    : displayGroups.slice(0, INITIAL_GROUP_COUNT);

  const gridClassName =
    visibleGroups.length === 1
      ? "grid grid-cols-1 gap-5 max-w-2xl items-stretch"
      : visibleGroups.length === 3
      ? "grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 items-stretch"
      : "grid grid-cols-1 gap-5 md:grid-cols-2 items-stretch";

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
