import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Code2 } from "lucide-react";
import { usePreferences } from "../context/usePreferences";
import ProjectImage from "../components/ProjectImage";
import {
  isSupabaseStoragePath,
  listPublishedProjects,
} from "../lib/projectRepository";
import {
  PROSCAN_FALLBACK_IMAGE,
  mergeWithShowcasePreviews,
} from "../lib/showcaseProjects";
import { supabase } from "../lib/supabaseClient";

function getCardsPerView() {
  if (typeof window === "undefined") {
    return 3;
  }
  if (window.innerWidth >= 1024) {
    return 3;
  }
  if (window.innerWidth >= 768) {
    return 2;
  }
  return 1;
}

function isSafeMediaSrc(url) {
  if (!url || typeof url !== "string") {
    return false;
  }
  return (
    url.startsWith("https://") ||
    url.startsWith("http://") ||
    url.startsWith("data:image/") ||
    /^\/[a-zA-Z0-9_./-]+$/.test(url) ||
    isSupabaseStoragePath(url)
  );
}

function ProjectCard({ project, onSelectProject }) {
  const [imageFailed, setImageFailed] = useState(false);
  const displaySrc =
    project.imageUrl ||
    (String(project.title || "").toLowerCase().includes("proscan")
      ? PROSCAN_FALLBACK_IMAGE
      : "");
  const hasImage = !imageFailed && isSafeMediaSrc(displaySrc);
  const detailsHref = project?.id
    ? `/projects/${encodeURIComponent(project.id)}`
    : "#projects";

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-[#9671B8]/40 dark:border-[#9671B8]/40 bg-white/95 dark:bg-gradient-to-br dark:from-[#290747]/50 dark:via-[#140522]/92 dark:to-[#08020F]/98 backdrop-blur-xl shadow-[0_12px_32px_-12px_rgba(41,7,71,0.18)] dark:shadow-[0_14px_36px_-12px_rgba(80,36,119,0.45)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#9671B8]/85 hover:shadow-[0_18px_40px_-10px_rgba(109,63,160,0.3)] dark:hover:shadow-[0_0_34px_rgba(150,113,184,0.32)]">
      {/* Top subtle luminous rim with subtle blue touch */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-sky-400/70 to-transparent opacity-70"
      />

      {hasImage ? (
        <div className="p-3 pb-0">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[14px] border border-[#9671B8]/25 bg-[#08020F]">
            <ProjectImage
              imageUrl={displaySrc}
              fallbackSrc={PROSCAN_FALLBACK_IMAGE}
              alt={project.title}
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
            />
            {/* Subtle purple overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08020F]/75 via-[#290747]/25 to-[#502477]/10"
            />
          </div>
        </div>
      ) : (
        <div className="p-3 pb-0">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[14px] border border-[#9671B8]/30 bg-gradient-to-br from-[#1f0b4d]/90 via-[#140522]/95 to-[#08020F] flex flex-col items-center justify-center p-6 text-center shadow-inner">
            <div
              aria-hidden="true"
              className="absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#9671B8]/20 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-12 -left-12 h-36 w-36 rounded-full bg-[#502477]/25 blur-2xl"
            />
            <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#9671B8]/40 bg-[#290747]/60 text-[#bba3d0] shadow-lg backdrop-blur-md mb-3 transition-transform duration-300 group-hover:scale-110">
              <Code2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <span className="relative z-10 text-xs font-semibold uppercase tracking-[0.2em] text-[#bba3d0]">
              {project.discipline || "Project Preview"}
            </span>
            <p className="relative z-10 mt-1 max-w-[240px] truncate text-sm font-bold text-white">
              {project.title}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col justify-between gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-2.5">
          <h3 className="text-lg sm:text-xl font-bold leading-snug tracking-tight text-[color:var(--text-pure-white)] transition-colors duration-200 group-hover:text-white">
            {project.title}
          </h3>

          {project.description && (
            <p className="line-clamp-3 text-sm leading-relaxed text-[color:var(--text-soft-silver)]">
              {project.description}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-[color:var(--border-subtle-silver)]/20 pt-3.5">
          <a
            href={detailsHref}
            onClick={(event) => {
              event.preventDefault();
              onSelectProject?.(project);
            }}
            className="group/link inline-flex items-center gap-1.5 rounded-full border border-[#9671B8]/60 bg-transparent px-4 py-1.5 text-xs sm:text-sm font-medium text-[color:var(--text-silver-white)] transition-all duration-200 hover:border-[#9671B8] hover:bg-[#502477]/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
          >
            <span>View Details</span>
            <ArrowUpRight
              className="h-4 w-4 transition-transform duration-200 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5 rtl:rotate-180"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>
    </article>
  );
}

export default function Projects({ onSelectProject }) {
  const { t, isRtl } = usePreferences();
  const [projects, setProjects] = useState([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [projectsError, setProjectsError] = useState("");
  const [cardsPerView, setCardsPerView] = useState(getCardsPerView);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHoverOrFocusPaused, setIsHoverOrFocusPaused] = useState(false);
  const [isInteractionPaused, setIsInteractionPaused] = useState(false);
  const interactionResumeTimerRef = useRef(null);

  const trackRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  useEffect(() => {
    return () => {
      if (interactionResumeTimerRef.current) {
        window.clearTimeout(interactionResumeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    function handleResize() {
      setCardsPerView(getCardsPerView());
    }
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    let active = true;

    async function refreshProjects() {
      try {
        const rows = await listPublishedProjects();
        if (active) {
          setProjects(mergeWithShowcasePreviews(rows));
          setProjectsError("");
        }
      } catch (error) {
        if (active) {
          setProjects(mergeWithShowcasePreviews([]));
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

  const totalSlides = projects.length;
  const isSingleProject = totalSlides === 1;
  const maxIndex = isSingleProject ? 0 : Math.max(0, totalSlides - cardsPerView);
  const safeIndex = Math.min(activeIndex, maxIndex);
  const totalStops = maxIndex + 1;

  function pauseTemporarilyOnInteraction() {
    setIsInteractionPaused(true);
    if (interactionResumeTimerRef.current) {
      window.clearTimeout(interactionResumeTimerRef.current);
    }
    interactionResumeTimerRef.current = window.setTimeout(() => {
      setIsInteractionPaused(false);
      interactionResumeTimerRef.current = null;
    }, 4500);
  }

  useEffect(() => {
    if (
      isSingleProject ||
      maxIndex <= 0 ||
      isHoverOrFocusPaused ||
      isInteractionPaused ||
      isDragging
    ) {
      return undefined;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setActiveIndex((prev) => {
        const clamped = Math.min(prev, maxIndex);
        return clamped >= maxIndex ? 0 : clamped + 1;
      });
    }, 4200);

    return () => window.clearInterval(intervalId);
  }, [isSingleProject, maxIndex, isHoverOrFocusPaused, isInteractionPaused, isDragging]);

  function handlePrev() {
    if (maxIndex <= 0) return;
    pauseTemporarilyOnInteraction();
    setActiveIndex((prev) => {
      const clamped = Math.min(prev, maxIndex);
      return clamped <= 0 ? maxIndex : clamped - 1;
    });
  }

  function handleNext() {
    if (maxIndex <= 0) return;
    pauseTemporarilyOnInteraction();
    setActiveIndex((prev) => {
      const clamped = Math.min(prev, maxIndex);
      return clamped >= maxIndex ? 0 : clamped + 1;
    });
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

  function handleMouseDown(e) {
    if (isSingleProject || !trackRef.current) return;
    setIsDragging(true);
    pauseTemporarilyOnInteraction();
    setStartX(e.pageX - trackRef.current.offsetLeft);
    setScrollLeft(trackRef.current.scrollLeft);
  }

  function handleMouseMove(e) {
    if (!isDragging || !trackRef.current) return;
    e.preventDefault();
    const x = e.pageX - trackRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    trackRef.current.scrollLeft = scrollLeft - walk;
  }

  function handleMouseUpOrLeave() {
    if (!isDragging) return;
    setIsDragging(false);
  }

  return (
    <section
      id="projects"
      aria-labelledby="projects-heading"
      aria-busy={isLoadingProjects}
      className="relative overflow-hidden px-5 py-24 md:py-28 border-t border-[color:var(--border-subtle-silver)]/25"
    >
      <div className="relative z-10 mx-auto max-w-5xl md:max-w-3xl lg:max-w-5xl flex flex-col gap-10">
        <div className="flex flex-col gap-3 max-w-xl">
          <p className="text-xs font-semibold tracking-[0.22em] text-[color:var(--glow-pale-lavender)]">
            {t.projects.eyebrow}
          </p>
          <h2
            id="projects-heading"
            className="bg-[image:var(--gradient-text)] bg-clip-text text-transparent [text-wrap:balance]"
          >
            My Work
          </h2>
          <p className="text-[15px] text-[color:var(--text-soft-silver)]">
            {t.projects.subtitle}
          </p>
        </div>

        {projectsError && (
          <p
            role="alert"
            className="rounded-[var(--radius-button)] border border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/25 px-4 py-3 text-sm text-rose-700 dark:text-rose-200"
          >
            {projectsError}
          </p>
        )}

        {isLoadingProjects && projects.length === 0 ? (
          <div className="py-8 text-sm text-[color:var(--text-muted-silver)]">
            {t.projects.loading}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-[20px] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-8 text-sm text-[color:var(--text-soft-silver)] backdrop-blur-md">
            No published projects available right now.
          </div>
        ) : (
          <div
            className="relative flex flex-col gap-6"
            onMouseEnter={() => setIsHoverOrFocusPaused(true)}
            onMouseLeave={() => setIsHoverOrFocusPaused(false)}
            onTouchStart={pauseTemporarilyOnInteraction}
            onPointerDown={pauseTemporarilyOnInteraction}
            onFocusCapture={() => setIsHoverOrFocusPaused(true)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setIsHoverOrFocusPaused(false);
              }
            }}
          >
            <div className="relative">
              {!isSingleProject && maxIndex > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label={t.projects.prevSlide}
                    className="absolute -start-4 sm:-start-6 top-1/2 -translate-y-1/2 z-20 inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-[#140522]/90 text-white shadow-[0_0_20px_rgba(150,113,184,0.35)] backdrop-blur-md transition-all duration-200 hover:scale-110 hover:border-white hover:bg-[#290747] hover:shadow-[0_0_28px_rgba(255,255,255,0.6)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <ChevronLeft
                      className="h-6 w-6 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label={t.projects.nextSlide}
                    className="absolute -end-4 sm:-end-6 top-1/2 -translate-y-1/2 z-20 inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-[#140522]/90 text-white shadow-[0_0_20px_rgba(150,113,184,0.35)] backdrop-blur-md transition-all duration-200 hover:scale-110 hover:border-white hover:bg-[#290747] hover:shadow-[0_0_28px_rgba(255,255,255,0.6)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <ChevronRight
                      className="h-6 w-6 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </button>
                </>
              )}

              <div
                ref={trackRef}
                role="region"
                aria-roledescription="carousel"
                aria-label="My Work"
                tabIndex={0}
                onKeyDown={handleKeyDown}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUpOrLeave}
                onMouseLeave={handleMouseUpOrLeave}
                className={`overflow-hidden py-4 -my-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--glow-soft-violet)] ${
                  isDragging ? "cursor-grabbing select-none" : "cursor-grab"
                }`}
              >
                <div
                  className={`-mx-3 flex transition-transform duration-500 ease-out motion-reduce:transition-none ${
                    isSingleProject ? "lg:justify-center" : ""
                  }`}
                  style={{
                    transform: isSingleProject
                      ? "none"
                      : `translateX(${
                          isRtl
                            ? safeIndex * (100 / cardsPerView)
                            : -safeIndex * (100 / cardsPerView)
                        }%)`,
                  }}
                >
                  {projects.map((project) => (
                    <div
                      key={project.id}
                      className={`${
                        isSingleProject
                          ? "w-full max-w-md mx-auto"
                          : "w-full md:w-1/2 lg:w-1/3"
                      } shrink-0 px-3`}
                    >
                      <ProjectCard
                        project={project}
                        onSelectProject={onSelectProject}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {!isSingleProject && totalStops > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                {Array.from({ length: totalStops }).map((_, idx) => {
                  const isCurrent = idx === safeIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        pauseTemporarilyOnInteraction();
                        setActiveIndex(idx);
                      }}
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
          </div>
        )}
      </div>
    </section>
  );
}
