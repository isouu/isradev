import { useEffect, useState } from "react";
import { ArrowLeft, Check, Code2, ExternalLink, Maximize2 } from "lucide-react";
import { usePreferences } from "../../context/usePreferences";
import ProjectImage from "../ProjectImage";
import ImageLightbox from "./ImageLightbox";
import { listPublishedProjects } from "../../lib/projectRepository";
import {
  findShowcaseProjectById,
  PROSCAN_FALLBACK_IMAGE,
} from "../../lib/showcaseProjects";

function isSafeLink(url) {
  return (
    typeof url === "string" &&
    (url.startsWith("https://") || url.startsWith("http://"))
  );
}

function isSafeImage(url) {
  return typeof url === "string" && url.trim().length > 0;
}

export default function ProjectDetailsView({
  projectId,
  initialProject = null,
  onBackToWork,
}) {
  const { t } = usePreferences();
  const showcaseMatch = findShowcaseProjectById(projectId);
  const hasInitialMatch = Boolean(
    (initialProject && initialProject.id === projectId) || showcaseMatch
  );
  const [fetchedProject, setFetchedProject] = useState(null);
  const [fetchedForId, setFetchedForId] = useState("");
  const [error, setError] = useState("");
  const [lightboxIndex, setLightboxIndex] = useState(null);

  useEffect(() => {
    if (hasInitialMatch) {
      return undefined;
    }

    let active = true;
    async function loadProject() {
      try {
        const rows = await listPublishedProjects();
        if (!active) {
          return;
        }
        const match = rows.find((item) => item.id === projectId) || null;
        setFetchedProject(match);
        setFetchedForId(projectId);
        setError(
          match
            ? ""
            : "This project could not be found or is no longer published."
        );
      } catch (err) {
        if (active) {
          setFetchedForId(projectId);
          setError(
            err instanceof Error
              ? err.message
              : "Could not load project details."
          );
        }
      }
    }

    void loadProject();
    return () => {
      active = false;
    };
  }, [projectId, hasInitialMatch]);

  const project =
    initialProject && initialProject.id === projectId
      ? initialProject
      : showcaseMatch
        ? showcaseMatch
        : fetchedForId === projectId
          ? fetchedProject
          : null;
  const isLoading = !hasInitialMatch && fetchedForId !== projectId;

  const primaryOrFallback = project
    ? project.imageUrl ||
      project.fallbackImageUrl ||
      (String(project.title || "").toLowerCase().includes("proscan")
        ? PROSCAN_FALLBACK_IMAGE
        : "")
    : "";

  const galleryImages = project
    ? [primaryOrFallback, ...(project.imageUrls ?? [])].filter(isSafeImage)
    : [];

  return (
    <div className="relative isolate min-h-screen overflow-x-clip">
      {/* Ambient corner lights matching portfolio root layout */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          className="absolute -top-32 -left-32 h-[420px] w-[420px] rounded-full opacity-35 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, var(--glow-soft-violet), var(--purple-deep-violet) 55%, transparent 75%)",
          }}
        />
        <div
          className="absolute -bottom-36 -right-36 h-[460px] w-[460px] rounded-full opacity-35 blur-[130px]"
          style={{
            background:
              "radial-gradient(circle, var(--glow-smoky-lavender), var(--purple-dark-royal) 55%, transparent 75%)",
          }}
        />
      </div>

      <main className="mx-auto flex max-w-5xl md:max-w-3xl lg:max-w-5xl flex-col gap-8 px-5 py-12 sm:py-16">
        <div>
          <button
            type="button"
            onClick={onBackToWork}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 bg-[var(--surface-control)] px-4 py-2 text-sm font-medium text-[color:var(--text-silver-white)] transition-colors duration-200 hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t.projects.backToWork}</span>
          </button>
        </div>

        {isLoading ? (
          <div
            role="status"
            className="rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-10 text-center text-sm text-[color:var(--text-muted-silver)] backdrop-blur-[14px]"
          >
            Loading project details...
          </div>
        ) : error || !project ? (
          <div className="flex flex-col items-center gap-4 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-10 text-center backdrop-blur-[14px]">
            <h1 className="text-2xl font-semibold text-[color:var(--text-pure-white)]">
              Project Not Available
            </h1>
            <p className="max-w-md text-sm text-[color:var(--text-soft-silver)]">
              {error || "This project could not be found."}
            </p>
            <button
              type="button"
              onClick={onBackToWork}
              className="mt-2 inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/55 bg-[var(--surface-nav-btn)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-on-accent)] transition-colors hover:bg-[var(--surface-nav-btn-hover)]"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              <span>{t.projects.backToWork}</span>
            </button>
          </div>
        ) : (
          <article className="rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-6 sm:p-10 backdrop-blur-[14px] shadow-[var(--shadow-card)]">
            <div className="flex flex-col gap-8">
              <header className="flex flex-col gap-4 border-b border-[color:var(--border-subtle-silver)]/30 pb-6">
                {project.discipline && (
                  <p className="text-xs font-semibold tracking-[0.22em] text-[color:var(--glow-pale-lavender)]">
                    {project.discipline}
                  </p>
                )}

                <h1 className="text-3xl sm:text-4xl font-bold leading-tight tracking-tight bg-[image:var(--gradient-text)] bg-clip-text text-transparent [text-wrap:balance]">
                  {project.title}
                </h1>

                <p className="max-w-3xl text-[15px] sm:text-base leading-relaxed text-[color:var(--text-soft-silver)]">
                  {project.description}
                </p>

                {(isSafeLink(project.liveUrl) ||
                  isSafeLink(project.repoUrl)) && (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {isSafeLink(project.liveUrl) && (
                      <a
                        href={project.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-nav-btn)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-on-accent)] transition-colors hover:bg-[var(--surface-nav-btn-hover)]"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        <span>{t.projects.liveDemo}</span>
                      </a>
                    )}
                    {isSafeLink(project.repoUrl) && (
                      <a
                        href={project.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 bg-[var(--surface-control)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-silver-white)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)]"
                      >
                        <Code2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.projects.sourceCode}</span>
                      </a>
                    )}
                  </div>
                )}
              </header>

              {galleryImages.length > 0 && (
                <section aria-label="Project gallery" className="flex flex-col gap-4">
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(0)}
                    aria-label={`${project.title} — ${t.projects.viewScreenshot}`}
                    className="group/shot relative block w-full overflow-hidden rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/35 bg-[var(--surface-media)] text-start transition-colors hover:border-[color:var(--glow-soft-violet)]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
                  >
                    <ProjectImage
                      imageUrl={galleryImages[0]}
                      alt={`${project.title} preview`}
                      className="max-h-[460px] w-full object-cover object-center transition-transform duration-300 group-hover/shot:scale-[1.02]"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute bottom-3 end-3 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#08020F]/80 text-white opacity-80 backdrop-blur-md transition-opacity duration-200 group-hover/shot:opacity-100"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </span>
                  </button>
                  {galleryImages.length > 1 && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {galleryImages.slice(1).map((imgUrl, idx) => (
                        <button
                          key={`${imgUrl}-${idx}`}
                          type="button"
                          onClick={() => setLightboxIndex(idx + 1)}
                          aria-label={`${project.title} ${idx + 2} — ${t.projects.viewScreenshot}`}
                          className="group/shot relative block w-full overflow-hidden rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/35 bg-[var(--surface-media)] text-start transition-colors hover:border-[color:var(--glow-soft-violet)]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)]"
                        >
                          <ProjectImage
                            imageUrl={imgUrl}
                            alt={`${project.title} preview ${idx + 2}`}
                            className="aspect-[16/10] w-full object-cover object-center transition-transform duration-300 group-hover/shot:scale-[1.03]"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute bottom-2.5 end-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-[#08020F]/80 text-white opacity-80 backdrop-blur-md transition-opacity duration-200 group-hover/shot:opacity-100"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                {Array.isArray(project.features) &&
                  project.features.length > 0 && (
                    <section
                      aria-label="Key features"
                      className={`${
                        Array.isArray(project.technologies) &&
                        project.technologies.length > 0
                          ? "lg:col-span-7"
                          : "lg:col-span-12"
                      } flex flex-col gap-3`}
                    >
                      <h2 className="text-sm font-semibold tracking-wider text-[color:var(--glow-pale-lavender)]">
                        {t.projects.keyFeatures}
                      </h2>
                      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {project.features.map((feature) => (
                          <li
                            key={feature}
                            className="flex items-start gap-2.5 text-sm leading-relaxed text-[color:var(--text-soft-silver)]"
                          >
                            <Check
                              className="mt-1 h-4 w-4 shrink-0 text-[color:var(--glow-soft-violet)]"
                              aria-hidden="true"
                            />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                {Array.isArray(project.technologies) &&
                  project.technologies.length > 0 && (
                    <section
                      aria-label={t.projects.technologiesLabel}
                      className={`${
                        Array.isArray(project.features) &&
                        project.features.length > 0
                          ? "lg:col-span-5"
                          : "lg:col-span-12"
                      } flex flex-col gap-3`}
                    >
                      <h2 className="text-sm font-semibold tracking-wider text-[color:var(--glow-pale-lavender)]">
                        {t.projects.technologiesLabel}
                      </h2>
                      <ul className="flex flex-wrap gap-2">
                        {project.technologies.map((tech) => (
                          <li
                            key={tech}
                            className="rounded-full bg-[var(--surface-pill)] px-3.5 py-1.5 text-xs sm:text-sm font-medium text-[color:var(--text-silver-white)]"
                          >
                            {tech}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
              </div>
            </div>
          </article>
        )}
      </main>

      {lightboxIndex !== null && (
        <ImageLightbox
          images={galleryImages}
          initialIndex={lightboxIndex}
          title={project?.title || ""}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  );
}
