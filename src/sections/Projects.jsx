import { useEffect, useState } from "react";
import {
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiLayers,
  FiCheck,
  FiExternalLink,
  FiCode,
  FiPlay,
  FiPause,
} from "react-icons/fi";
import { usePreferences } from "../context/usePreferences";
import ProjectImage from "../components/ProjectImage";
import {
  isSupabaseStoragePath,
  listPublishedProjects,
} from "../lib/projectRepository";
import { supabase } from "../lib/supabaseClient";

const ALL_DISCIPLINE_KEY = "__all__";
const INITIAL_TECH_COUNT = 3;

function isSafeLink(url) {
  if (!url || typeof url !== "string") {
    return false;
  }
  return url.startsWith("https://") || url.startsWith("http://");
}

function isSafeMediaSrc(url) {
  if (!url || typeof url !== "string") {
    return false;
  }
  return (
    url.startsWith("https://") ||
    url.startsWith("http://") ||
    /^\/[a-zA-Z0-9_./-]+$/.test(url) ||
    isSupabaseStoragePath(url)
  );
}

function ProjectVisual({ imageUrl, imageUrls = [], title, onImageUnavailable }) {
  const [hasError, setHasError] = useState(false);
  const safeMainSrc = isSafeMediaSrc(imageUrl) ? imageUrl : "";
  const safeExtraSrcs = Array.isArray(imageUrls)
    ? imageUrls.filter(isSafeMediaSrc)
    : [];

  const primarySrc = safeMainSrc || safeExtraSrcs[0] || "";
  const thumbnailSrcs = safeMainSrc ? safeExtraSrcs : safeExtraSrcs.slice(1);

  if ((!primarySrc || hasError) && thumbnailSrcs.length === 0) {
    return null;
  }

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-[color:var(--border-glass)]/50 bg-[var(--surface-media)] shadow-[var(--shadow-card)]">
      {!hasError && primarySrc && (
        <div className="relative aspect-[4/3] w-full overflow-hidden">
          <ProjectImage
            imageUrl={primarySrc}
            alt={`${title} preview`}
            onError={() => {
              setHasError(true);
              if (thumbnailSrcs.length === 0) {
                onImageUnavailable?.();
              }
            }}
            className="h-full w-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent"
          />
        </div>
      )}

      {thumbnailSrcs.length > 0 && (
        <div className="flex gap-2 overflow-x-auto border-t border-[color:var(--border-glass)]/30 p-2">
          {thumbnailSrcs.map((url, index) => (
            <div
              key={`${url}-${index}`}
              className="h-14 w-16 shrink-0 overflow-hidden rounded-md border border-[color:var(--border-glass)]/40"
            >
              <ProjectImage
                imageUrl={url}
                alt={`${title} image ${index + 1}`}
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-[color:var(--border-glass)]/30 bg-[var(--surface-media-bar)] px-4 py-2.5 text-xs text-[color:var(--text-soft-silver)] backdrop-blur-md">
        <span className="truncate">{title}</span>
      </div>
    </div>
  );
}

function ProjectCardContent({ slide, labels, onInteract }) {
  const [showAllTech, setShowAllTech] = useState(false);
  const hasProjectMedia =
    isSafeMediaSrc(slide.imageUrl) ||
    (Array.isArray(slide.imageUrls) && slide.imageUrls.some(isSafeMediaSrc));

  if (slide.isPlaceholder) {
    return (
      <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between min-h-[220px]">
        <div className="flex flex-col gap-3 max-w-xl">
          <div className="flex items-center gap-2 text-xs text-[color:var(--glow-pale-lavender)]">
            <span className="tabular-nums">
              {labels.slotLabel} {slide.slot}
            </span>
            <span aria-hidden="true">·</span>
            <span>{slide.discipline}</span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight bg-[image:var(--gradient-text)] bg-clip-text text-transparent">
            {slide.title}
          </h3>
          <p className="text-[15px] leading-relaxed text-[color:var(--text-soft-silver)]">
            {slide.description}
          </p>
        </div>

        <div className="flex h-36 w-full md:h-40 md:w-56 shrink-0 flex-col items-center justify-center gap-2.5 rounded-[var(--radius-card)] border border-dashed border-[color:var(--border-glass)]/55 bg-[var(--surface-control)] p-5 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border-glass)]/50 bg-[var(--purple-deep-violet)] text-[color:var(--text-on-accent)]">
            <FiLayers className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="text-sm font-medium text-[color:var(--text-silver-white)]">
            {labels.comingSoon}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
      <div
        className={`${
          hasProjectMedia ? "lg:col-span-7" : "lg:col-span-12"
        } flex flex-col gap-5`}
      >
        <div className="flex items-center gap-2 text-xs text-[color:var(--glow-pale-lavender)]">
          <span className="tabular-nums">
            {labels.projectLabel} {slide.slot}
          </span>
          <span aria-hidden="true">·</span>
          <span>{slide.discipline}</span>
        </div>

        <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight bg-[image:var(--gradient-text)] bg-clip-text text-transparent [text-wrap:balance]">
          {slide.title}
        </h3>

        <p className="text-[15px] leading-relaxed text-[color:var(--text-soft-silver)]">
          {slide.description}
        </p>

        {Array.isArray(slide.features) && slide.features.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold tracking-wider text-[color:var(--glow-pale-lavender)]">
              {labels.keyFeatures}
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
              {slide.features.map((feature) => (
                <li
                  key={feature}
                  className="flex items-start gap-2 text-sm text-[color:var(--text-soft-silver)]"
                >
                  <FiCheck
                    className="mt-1 h-3.5 w-3.5 shrink-0 text-[color:var(--glow-soft-violet)]"
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {Array.isArray(slide.technologies) && slide.technologies.length > 0 && (() => {
          const totalTech = slide.technologies.length;
          const hasExtraTech = totalTech > INITIAL_TECH_COUNT;
          const displayedTech =
            hasExtraTech && !showAllTech
              ? slide.technologies.slice(0, INITIAL_TECH_COUNT)
              : slide.technologies;
          const hiddenCount = totalTech - INITIAL_TECH_COUNT;

          return (
            <ul
              aria-label={labels.technologiesLabel}
              className="flex flex-wrap items-center gap-2 pt-1"
            >
              {displayedTech.map((tech) => (
                <li
                  key={tech}
                  className="rounded-full border border-[color:var(--border-glass)]/40 bg-[var(--surface-pill)] px-3.5 py-1 text-xs font-medium text-[color:var(--text-silver-white)] backdrop-blur-md"
                >
                  {tech}
                </li>
              ))}
              {hasExtraTech && (
                <li>
                  <button
                    type="button"
                    aria-expanded={showAllTech}
                    onClick={() => {
                      onInteract?.();
                      setShowAllTech((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[color:var(--border-glass)]/60 bg-[var(--surface-nav-btn)] px-3 py-1 text-xs font-medium text-[color:var(--glow-pale-lavender)] backdrop-blur-md transition-colors duration-150 hover:border-[color:var(--glow-soft-violet)] hover:bg-[var(--surface-nav-btn-hover)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
                  >
                    <span>
                      {showAllTech
                        ? labels.showLess
                        : `${labels.viewMore} (+${hiddenCount})`}
                    </span>
                    <FiChevronDown
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        showAllTech ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </li>
              )}
            </ul>
          );
        })()}

        {(isSafeLink(slide.liveUrl) || isSafeLink(slide.repoUrl)) && (
          <div className="flex flex-wrap items-center gap-4 pt-1">
            {isSafeLink(slide.liveUrl) && (
              <a
                href={slide.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-[color:var(--glow-pale-lavender)] underline underline-offset-4 hover:text-[color:var(--text-pure-white)]"
              >
                <FiExternalLink className="h-4 w-4" aria-hidden="true" />
                {labels.liveDemo}
              </a>
            )}
            {isSafeLink(slide.repoUrl) && (
              <a
                href={slide.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-[color:var(--text-soft-silver)] underline underline-offset-4 hover:text-[color:var(--text-pure-white)]"
              >
                <FiCode className="h-4 w-4" aria-hidden="true" />
                {labels.sourceCode}
              </a>
            )}
          </div>
        )}
      </div>

      {hasProjectMedia && (
        <div className="lg:col-span-5">
          <ProjectVisual
            imageUrl={slide.imageUrl}
            imageUrls={slide.imageUrls}
            title={slide.title}
          />
        </div>
      )}
    </div>
  );
}

function ProjectsSkeleton({ loadingLabel }) {
  return (
    <div
      role="status"
      aria-label={loadingLabel}
      className="rounded-[20px] border border-[color:var(--border-glass)]/40 bg-[var(--surface-card-strong)] p-7 sm:p-10 md:p-12 backdrop-blur-[18px] shadow-[var(--shadow-card)]"
    >
      <span className="sr-only">{loadingLabel}</span>
      <div
        aria-hidden="true"
        className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center animate-pulse"
      >
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div className="h-3.5 w-36 rounded-full bg-[var(--surface-skeleton-base)]" />
          <div className="h-8 w-3/4 rounded-lg bg-[var(--surface-skeleton-accent)]" />
          <div className="space-y-2">
            <div className="h-4 w-full rounded-full bg-[var(--surface-skeleton-base)]" />
            <div className="h-4 w-5/6 rounded-full bg-[var(--surface-skeleton-base)]" />
            <div className="h-4 w-2/3 rounded-full bg-[var(--surface-skeleton-base)]" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="h-4 w-5/6 rounded-full bg-[var(--surface-skeleton-base)]" />
            <div className="h-4 w-4/5 rounded-full bg-[var(--surface-skeleton-base)]" />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <div className="h-7 w-16 rounded-full bg-[var(--surface-skeleton-accent)]" />
            <div className="h-7 w-20 rounded-full bg-[var(--surface-skeleton-accent)]" />
            <div className="h-7 w-24 rounded-full bg-[var(--surface-skeleton-accent)]" />
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className="aspect-[4/3] w-full rounded-[var(--radius-card)] border border-[color:var(--border-glass)]/30 bg-[var(--surface-skeleton-accent)]" />
        </div>
      </div>
    </div>
  );
}

export default function Projects() {
  const { t, isRtl } = usePreferences();
  const [projects, setProjects] = useState([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [projectsError, setProjectsError] = useState("");
  const [activeDiscipline, setActiveDiscipline] = useState(ALL_DISCIPLINE_KEY);
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);

  useEffect(() => {
    let active = true;

    async function refreshProjects() {
      try {
        const rows = await listPublishedProjects();
        if (active) {
          setProjects(
            rows.map((project, index) => ({
              ...project,
              slot: String(index + 1).padStart(2, "0"),
            }))
          );
          setProjectsError("");
        }
      } catch (error) {
        if (active) {
          setProjectsError(
            error instanceof Error
              ? error.message
              : "Could not load published projects."
          );
        }
      } finally {
        if (active) {
          setIsLoadingProjects(false);
        }
      }
    }

    void refreshProjects();
    const channel = supabase
      ? supabase
          .channel("portfolio-projects")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "projects" },
            () => void refreshProjects()
          )
          .subscribe()
      : null;
    const refreshInterval = window.setInterval(
      () => void refreshProjects(),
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

  const comingSoonSlides = [
    {
      id: "coming-soon-2",
      slot: "02",
      discipline: "Web & Mobile",
      title: t.projects.comingSoon,
      description: t.projects.comingSoonDesc1,
      isPlaceholder: true,
    },
    {
      id: "coming-soon-3",
      slot: "03",
      discipline: "UI/UX & AI",
      title: t.projects.comingSoon,
      description: t.projects.comingSoonDesc2,
      isPlaceholder: true,
    },
  ];

  const baseSlides = projects.length > 0 ? projects : comingSoonSlides;
  const disciplines = [
    ALL_DISCIPLINE_KEY,
    ...new Set(baseSlides.map((item) => item.discipline).filter(Boolean)),
  ];
  const selectedDiscipline = disciplines.includes(activeDiscipline)
    ? activeDiscipline
    : ALL_DISCIPLINE_KEY;
  const slides =
    selectedDiscipline === ALL_DISCIPLINE_KEY
      ? baseSlides
      : baseSlides.filter((item) => item.discipline === selectedDiscipline);

  const totalSlides = slides.length;
  const safeIndex = activeIndex >= totalSlides ? 0 : activeIndex;

  useEffect(() => {
    if (!autoPlay || totalSlides <= 1) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      return;
    }

    const intervalId = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 5500);

    return () => clearInterval(intervalId);
  }, [autoPlay, totalSlides]);

  function stopAutoSlide() {
    setAutoPlay(false);
  }

  function handlePrev() {
    stopAutoSlide();
    setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }

  function handleNext() {
    stopAutoSlide();
    setActiveIndex((prev) => (prev + 1) % totalSlides);
  }

  function handleSelectSlide(idx) {
    stopAutoSlide();
    setActiveIndex(idx);
  }

  function handleKeyDown(event) {
    if (event.key === "ArrowLeft") {
      if (isRtl) {
        handleNext();
      } else {
        handlePrev();
      }
    } else if (event.key === "ArrowRight") {
      if (isRtl) {
        handlePrev();
      } else {
        handleNext();
      }
    }
  }

  return (
    <section
      id="projects"
      aria-labelledby="projects-heading"
      aria-busy={isLoadingProjects}
      className="relative overflow-hidden px-5 py-24 md:py-28 border-t border-[color:var(--border-subtle-silver)]/25"
    >
      {/* Soft corner light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full opacity-25 blur-[110px]"
        style={{
          background:
            "radial-gradient(circle, var(--glow-soft-violet), transparent 70%)",
        }}
      />

      <div className="relative mx-auto max-w-5xl md:max-w-3xl lg:max-w-5xl flex flex-col gap-10">
        {/* Section Header + Carousel Controls */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 max-w-xl">
              <p className="text-xs font-semibold tracking-[0.22em] text-[color:var(--glow-pale-lavender)]">
                {t.projects.eyebrow}
              </p>
              <h2
                id="projects-heading"
                className="bg-[image:var(--gradient-text)] bg-clip-text text-transparent [text-wrap:balance]"
              >
                {t.projects.title}
              </h2>
              <p className="text-[15px] text-[color:var(--text-soft-silver)]">
                {t.projects.subtitle}
              </p>
            </div>

            {!isLoadingProjects && (
              <div className="flex items-center gap-2.5 self-start sm:self-auto">
                {totalSlides > 1 && (
                  <button
                    type="button"
                    aria-pressed={autoPlay}
                    onClick={() => setAutoPlay((prev) => !prev)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-button)] border px-3 py-1.5 text-xs font-medium transition-all duration-200 whitespace-nowrap ${
                      autoPlay
                        ? "border-[color:var(--glow-soft-violet)]/70 bg-[var(--purple-deep-violet)] text-[color:var(--text-on-accent)]"
                        : "border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-card)] text-[color:var(--text-soft-silver)] hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)]"
                    }`}
                  >
                    {autoPlay ? (
                      <>
                        <FiPause className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.projects.autoPlayOn}
                      </>
                    ) : (
                      <>
                        <FiPlay className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.projects.autoPlayOff}
                      </>
                    )}
                  </button>
                )}

                <span className="mx-1 text-xs font-medium text-[color:var(--text-muted-silver)] tabular-nums">
                  {String(safeIndex + 1).padStart(2, "0")} /{" "}
                  {String(totalSlides).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label={t.projects.prevSlide}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-card)] text-[color:var(--text-silver-white)] transition-all duration-200 hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
                >
                  <FiChevronLeft
                    className="h-5 w-5 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label={t.projects.nextSlide}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-card)] text-[color:var(--text-silver-white)] transition-all duration-200 hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
                >
                  <FiChevronRight
                    className="h-5 w-5 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </button>
              </div>
            )}
          </div>

          {/* Discipline Filter Tabs */}
          {isLoadingProjects ? (
            <div
              aria-hidden="true"
              className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-control)] p-1.5 backdrop-blur-md self-start animate-pulse"
            >
              <div className="h-9 w-14 rounded-[8px] bg-[var(--surface-skeleton-accent)]" />
              <div className="h-9 w-28 rounded-[8px] bg-[var(--surface-skeleton-base)]" />
              <div className="h-9 w-24 rounded-[8px] bg-[var(--surface-skeleton-base)]" />
            </div>
          ) : (
            disciplines.length > 1 && (
              <div
                role="tablist"
                aria-label={t.projects.filterLabel}
                className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-control)] p-1.5 backdrop-blur-md self-start"
              >
                {disciplines.map((discipline) => {
                  const isActive = selectedDiscipline === discipline;
                  const label =
                    discipline === ALL_DISCIPLINE_KEY
                      ? t.projects.all
                      : discipline;
                  return (
                    <button
                      key={discipline}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        stopAutoSlide();
                        setActiveDiscipline(discipline);
                        setActiveIndex(0);
                      }}
                      className={`min-h-[36px] rounded-[8px] px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-all duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] ${
                        isActive
                          ? "bg-[var(--purple-deep-violet)] text-[color:var(--text-on-accent)] border border-[color:var(--border-glass)]/70 shadow-[0_0_16px_rgba(150,113,184,0.2)]"
                          : "text-[color:var(--text-muted-silver)] border border-transparent hover:text-[color:var(--text-pure-white)]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )
          )}
        </div>

        {projectsError && (
          <p
            role="alert"
            className="rounded-[var(--radius-button)] border border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/25 px-4 py-3 text-sm text-rose-700 dark:text-rose-200"
          >
            {projectsError}
          </p>
        )}

        {isLoadingProjects ? (
          <ProjectsSkeleton loadingLabel={t.projects.loading} />
        ) : (
          <>
            {/* Carousel Viewport */}
            <div
              role="region"
              aria-roledescription="carousel"
              aria-label={t.projects.title}
              tabIndex={0}
              onKeyDown={handleKeyDown}
              onMouseEnter={stopAutoSlide}
              onPointerDown={stopAutoSlide}
              onTouchStart={stopAutoSlide}
              onFocus={stopAutoSlide}
              className="overflow-hidden rounded-[20px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--glow-soft-violet)]"
            >
              <div
                className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
                style={{
                  transform: `translateX(${
                    isRtl ? safeIndex * 100 : -safeIndex * 100
                  }%)`,
                }}
              >
                {slides.map((slide) => (
                  <div key={slide.id || slide.slot} className="w-full shrink-0">
                    <article className="relative h-full overflow-hidden rounded-[20px] border border-[color:var(--border-glass)]/55 bg-[var(--surface-card-strong)] p-7 sm:p-10 md:p-12 backdrop-blur-[18px] shadow-[var(--shadow-card)]">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-24 -right-20 h-72 w-72 rounded-full opacity-35 blur-3xl"
                        style={{
                          background:
                            "radial-gradient(circle, var(--glow-smoky-lavender), transparent 70%)",
                        }}
                      />
                      <ProjectCardContent
                        slide={slide}
                        labels={t.projects}
                        onInteract={stopAutoSlide}
                      />
                    </article>
                  </div>
                ))}
              </div>
            </div>

            {/* Slide Selectors */}
            {totalSlides > 1 && (
              <div className="flex items-center justify-center gap-2">
                {slides.map((slide, idx) => {
                  const isCurrent = idx === safeIndex;
                  return (
                    <button
                      key={slide.id || slide.slot || idx}
                      type="button"
                      onClick={() => handleSelectSlide(idx)}
                      aria-label={`${t.projects.goToSlide} ${idx + 1}`}
                      aria-current={isCurrent ? "true" : undefined}
                      className={`h-2.5 rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] ${
                        isCurrent
                          ? "w-8 bg-[var(--glow-soft-violet)]"
                          : "w-2.5 bg-[var(--border-subtle-silver)]/70 hover:bg-[var(--glow-smoky-lavender)]"
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
