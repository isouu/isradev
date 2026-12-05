import { useEffect, useState } from "react";
import {
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiLogOut,
  FiArrowLeft,
  FiEye,
  FiEyeOff,
  FiSearch,
  FiCheck,
  FiX,
  FiShield,
  FiUser,
  FiSun,
  FiMoon,
  FiFolder,
  FiCpu,
  FiMail,
} from "react-icons/fi";
import { useAuth } from "../context/useAuth";
import { usePreferences } from "../context/usePreferences";
import ProjectImage from "../components/ProjectImage";
import SkillsManager from "../components/admin/SkillsManager";
import MessagesManager from "../components/admin/MessagesManager";
import {
  fetchCombinedMessages,
  getSeenMessageIds,
  markMessageIdsAsSeen,
} from "../lib/messageRepository";
import {
  deleteProjectRecord,
  getSupabaseImagePaths,
  insertProject,
  isSupabaseStoragePath,
  listAdminProjects,
  removeProjectImages,
  setProjectPublished,
  updateProject,
  uploadProjectImage,
} from "../lib/projectRepository";
import { supabase } from "../lib/supabaseClient";

const EMPTY_FORM = {
  title: "",
  discipline: "",
  description: "",
  imageUrl: "",
  imageUrls: [],
  mainImageFile: null,
  additionalImageFiles: [],
  liveUrl: "",
  repoUrl: "",
  technologiesText: "",
  featuresText: "",
  order: "1",
  published: true,
};

const PROSCAN_SEED = {
  title: "ProScan — Prostate Cancer Risk Prediction",
  discipline: "AI & Medical Imaging",
  description:
    "An AI-powered system designed to assess prostate cancer risk using multiparametric MRI (mpMRI) images and clinical data.",
  imageUrl: "/assets/aistudio/Screenshot_2026-06-25_194001_307abd9e.jpg",
  liveUrl: "",
  repoUrl: "",
  technologies: [
    "Python",
    "PyTorch",
    "DenseNet121",
    "Transformers",
    "Deep Learning",
    "Medical Imaging",
  ],
  features: [
    "MRI image analysis (T2W, ADC, HBV).",
    "Clinical data integration.",
    "Deep learning-based risk classification.",
    "Identification of clinically significant prostate cancer risk.",
  ],
  order: 1,
  published: true,
};

function isValidUrlOrPath(value, allowStoragePath = false) {
  if (!value) {
    return true;
  }
  return (
    value.startsWith("https://") ||
    value.startsWith("http://") ||
    /^\/[a-zA-Z0-9_./-]+$/.test(value) ||
    (allowStoragePath && isSupabaseStoragePath(value))
  );
}

export default function AdminDashboard({
  onNavigateHome,
  currentPath = "/admin",
}) {
  const {
    user,
    loading: authLoading,
    authError,
    signInWithPassword,
    signOut,
  } = useAuth();
  const { theme, toggleTheme } = usePreferences();
  const isAdmin = Boolean(user);
  const adminEmail = user?.email ?? "";
  const [projectsState, setProjectsState] = useState({
    loaded: false,
    rows: [],
  });
  const [inboxMessages, setInboxMessages] = useState([]);
  const [seenMessageIds, setSeenMessageIds] = useState(() => getSeenMessageIds());
  const [actionError, setActionError] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [numberFilter, setNumberFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [activeView, setActiveView] = useState("projects");

  const [editorOpen, setEditorOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [originalImagePaths, setOriginalImagePaths] = useState([]);

  useEffect(() => {
    if (!isAdmin || !supabase) {
      return undefined;
    }

    let active = true;
    async function loadProjects() {
      try {
        const rows = await listAdminProjects();
        if (active) {
          setProjectsState({ loaded: true, rows });
          setActionError("");
        }
      } catch (error) {
        if (!active) {
          return;
        }
        setProjectsState({ loaded: true, rows: [] });
        setActionError(
          error instanceof Error ? error.message : "Could not load projects."
        );
      }
    }

    void loadProjects();
    const channel = supabase
      .channel("admin-projects")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "projects" },
        () => void loadProjects()
      )
      .subscribe((status) => {
        if (active && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) {
          setActionError("Live project updates are unavailable.");
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) {
      return undefined;
    }

    let active = true;
    async function loadInbox() {
      try {
        const list = await fetchCombinedMessages();
        if (active) {
          setInboxMessages(list);
        }
      } catch {
        // Non-blocking: MessagesManager handles detailed error state if opened
      }
    }

    void loadInbox();

    if (!supabase) {
      return () => {
        active = false;
      };
    }

    const msgChannel = supabase
      .channel("admin-dashboard-messages-badge")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "contact_messages" },
        () => {
          void loadInbox();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(msgChannel);
    };
  }, [isAdmin]);

  const newMessageCount = inboxMessages.filter(
    (item) => !seenMessageIds.has(item.id)
  ).length;

  function handleMarkSeenIds(ids) {
    setSeenMessageIds(markMessageIdsAsSeen(ids));
  }

  const projects = isAdmin ? projectsState.rows : [];
  const loadingProjects = isAdmin && !projectsState.loaded;

  async function handleLogin(event) {
    event.preventDefault();
    setLoginError("");
    setIsSigningIn(true);
    try {
      await signInWithPassword(loginEmail, loginPassword);
      setLoginPassword("");
    } catch (error) {
      setLoginError(
        error instanceof Error ? error.message : "Could not sign in."
      );
    } finally {
      setIsSigningIn(false);
    }
  }

  async function handleSignOut() {
    try {
      await signOut();
      setProjectsState({ loaded: false, rows: [] });
      setActionError("");
      setLoginError("");
      setLoginPassword("");
      setSearchQuery("");
      setNumberFilter("");
      setStatusFilter("all");
      setActiveView("projects");
      setEditorOpen(false);
      setEditingId(null);
      setFormState(EMPTY_FORM);
      setFormError("");
      setConfirmDeleteId(null);
      setOriginalImagePaths([]);
      if (typeof window !== "undefined" && window.location.pathname !== "/admin") {
        window.history.replaceState({}, "", "/admin");
      }
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not sign out."
      );
    }
  }

  async function handleBackToPortfolio() {
    try {
      if (user) {
        await handleSignOut();
      }
    } catch (error) {
      console.warn("Could not sign out when returning to portfolio:", error);
    } finally {
      onNavigateHome();
    }
  }

  function openCreateForm() {
    setEditingId(null);
    setOriginalImagePaths([]);
    setFormState({
      ...EMPTY_FORM,
      order: String(projects.length + 1),
    });
    setFormError("");
    setEditorOpen(true);
  }

  function openEditForm(project) {
    setEditingId(project.id);
    setOriginalImagePaths(getSupabaseImagePaths(project));
    setFormState({
      title: project.title ?? "",
      discipline: project.discipline ?? "",
      description: project.description ?? "",
      imageUrl: project.imageUrl ?? "",
      imageUrls: Array.isArray(project.imageUrls) ? project.imageUrls : [],
      mainImageFile: null,
      additionalImageFiles: [],
      liveUrl: project.liveUrl ?? "",
      repoUrl: project.repoUrl ?? "",
      technologiesText: Array.isArray(project.technologies)
        ? project.technologies.join(", ")
        : "",
      featuresText: Array.isArray(project.features)
        ? project.features.join("\n")
        : "",
      order: String(project.order ?? 1),
      published: Boolean(project.published),
    });
    setFormError("");
    setEditorOpen(true);
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditingId(null);
    setFormError("");
    setOriginalImagePaths([]);
  }

  async function handleSaveProject(event) {
    event.preventDefault();
    setFormError("");
    setActionError("");

    if (!user?.id) {
      setFormError("Please sign in again to save changes.");
      return;
    }

    const title = formState.title.trim().slice(0, 160);
    const discipline = formState.discipline.trim().slice(0, 80);
    const description = formState.description.trim().slice(0, 2000);
    const imageUrl = formState.imageUrl.trim().slice(0, 1000);
    const liveUrl = formState.liveUrl.trim().slice(0, 500);
    const repoUrl = formState.repoUrl.trim().slice(0, 500);

    const technologies = formState.technologiesText
      .split(",")
      .map((item) => item.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 12);

    const features = formState.featuresText
      .split("\n")
      .map((item) => item.trim().slice(0, 240))
      .filter(Boolean)
      .slice(0, 8);

    const parsedOrder = Number.parseInt(formState.order, 10);
    const order =
      Number.isFinite(parsedOrder) && parsedOrder >= 0 && parsedOrder <= 1000
        ? parsedOrder
        : 0;

    if (!title || !discipline || !description) {
      setFormError("Title, discipline, and description are required.");
      return;
    }

    if (
      !isValidUrlOrPath(imageUrl, true) ||
      !isValidUrlOrPath(liveUrl) ||
      !isValidUrlOrPath(repoUrl)
    ) {
      setFormError(
        "URLs must start with https://, http://, or a valid /assets/ path."
      );
      return;
    }

    const projectId = editingId || crypto.randomUUID();
    const uploadedPaths = [];
    setIsSaving(true);
    try {
      const savedImageUrl = formState.mainImageFile
        ? await uploadProjectImage(projectId, formState.mainImageFile)
        : imageUrl;
      if (formState.mainImageFile) {
        uploadedPaths.push(savedImageUrl);
      }

      const uploadedAdditionalImages = [];
      for (const file of formState.additionalImageFiles) {
        const path = await uploadProjectImage(projectId, file);
        uploadedPaths.push(path);
        uploadedAdditionalImages.push(path);
      }

      const project = {
        title,
        discipline,
        description,
        imageUrl: savedImageUrl,
        imageUrls: [...formState.imageUrls, ...uploadedAdditionalImages],
        liveUrl,
        repoUrl,
        technologies,
        features,
        order,
        published: Boolean(formState.published),
      };

      if (editingId) {
        await updateProject(projectId, project);
      } else {
        await insertProject(projectId, project, user.id);
      }

      const retainedPaths = new Set(getSupabaseImagePaths(project));
      const obsoletePaths = originalImagePaths.filter(
        (path) => !retainedPaths.has(path)
      );
      closeEditor();
      if (obsoletePaths.length > 0) {
        try {
          await removeProjectImages(obsoletePaths);
        } catch (error) {
          setActionError(
            `Project saved, but old image cleanup failed: ${
              error instanceof Error ? error.message : "Unknown storage error."
            }`
          );
        }
      }
    } catch (error) {
      if (uploadedPaths.length > 0) {
        try {
          await removeProjectImages(uploadedPaths);
        } catch (cleanupError) {
          setFormError(
            `${error instanceof Error ? error.message : "Could not save project."} Uploaded image cleanup also failed: ${
              cleanupError instanceof Error
                ? cleanupError.message
                : "Unknown storage error."
            }`
          );
          return;
        }
      }
      setFormError(
        error instanceof Error ? error.message : "Could not save project."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleTogglePublish(project) {
    setActionError("");
    try {
      await setProjectPublished(project.id, !project.published);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not update publish status."
      );
    }
  }

  async function handleDeleteProject(project) {
    setActionError("");
    try {
      await deleteProjectRecord(project.id);
      setProjectsState((current) => ({
        ...current,
        rows: current.rows.filter((row) => row.id !== project.id),
      }));
      setConfirmDeleteId(null);
      try {
        await removeProjectImages(getSupabaseImagePaths(project));
      } catch (error) {
        setActionError(
          `Project deleted, but image cleanup failed: ${
            error instanceof Error ? error.message : "Unknown storage error."
          }`
        );
      }
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not delete project."
      );
    }
  }

  async function handleSeedProScan() {
    if (!user?.id) {
      return;
    }
    setActionError("");
    try {
      await insertProject(crypto.randomUUID(), PROSCAN_SEED, user.id);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not import ProScan project."
      );
    }
  }

  const publishedCount = projects.filter((p) => p.published).length;
  const draftCount = projects.length - publishedCount;

  const filteredProjects = projects.filter((project) => {
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "published" && project.published) ||
      (statusFilter === "drafts" && !project.published);

    const projectNumber = String(project.order ?? 0);
    const cleanedNumber = numberFilter.trim().replace(/^#/, "");
    const matchesNumber = !cleanedNumber || projectNumber === cleanedNumber;

    const q = searchQuery.trim().toLowerCase();
    const qStripped = q.replace(/^#/, "");
    const matchesQuery =
      !q ||
      String(project.title || "")
        .toLowerCase()
        .includes(q) ||
      String(project.discipline || "")
        .toLowerCase()
        .includes(q) ||
      (qStripped !== "" && projectNumber === qStripped);

    return matchesStatus && matchesNumber && matchesQuery;
  });

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-black-plum)] px-5 text-sm text-[color:var(--text-soft-silver)]">
        Checking administrator session...
      </div>
    );
  }

  if (user && (currentPath === "/login" || currentPath === "/admin/login")) {
    return (
      <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-black-plum)] px-5 py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full opacity-35 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, var(--glow-soft-violet), transparent 70%)",
          }}
        />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="absolute right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/55 bg-[var(--surface-control)] text-[color:var(--text-silver-white)] transition-colors hover:border-[color:var(--glow-soft-violet)]"
        >
          {theme === "dark" ? <FiSun className="h-4 w-4" aria-hidden="true" /> : <FiMoon className="h-4 w-4" aria-hidden="true" />}
        </button>
        <div className="w-full max-w-md rounded-[24px] border border-[color:var(--border-glass)]/55 bg-[var(--surface-card-strong)] p-8 sm:p-10 backdrop-blur-[22px] shadow-[var(--shadow-card)] text-center">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold tracking-[0.22em] text-[color:var(--glow-pale-lavender)]">
              ISRA.DEV ADMIN
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold bg-[image:var(--gradient-text)] bg-clip-text text-transparent">
              Admin Session Active
            </h1>
            <p className="text-sm leading-relaxed text-[color:var(--text-soft-silver)]">
              You are currently signed in as{" "}
              <span className="font-semibold text-[color:var(--text-pure-white)]">
                {adminEmail}
              </span>
              .
            </p>
          </div>

          <div className="mt-7 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => {
                window.history.pushState({}, "", "/admin");
                window.dispatchEvent(new PopStateEvent("popstate"));
              }}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-button)] bg-[image:var(--gradient-primary)] px-5 py-3 text-sm font-medium text-[color:var(--text-on-accent)] shadow-[0_10px_28px_-8px_rgba(150,113,184,0.5)] transition-transform hover:-translate-y-0.5"
            >
              Open Admin Dashboard
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-control)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-silver-white)] hover:text-[color:var(--text-pure-white)] hover:border-[color:var(--glow-soft-violet)]"
            >
              <FiLogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out &amp; Use Another Account
            </button>
            <button
              type="button"
              onClick={() => void handleBackToPortfolio()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/50 px-5 py-2.5 text-sm text-[color:var(--text-soft-silver)] transition-colors hover:text-[color:var(--text-pure-white)]"
            >
              <FiArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Portfolio
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-black-plum)] px-5 py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full opacity-35 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, var(--glow-soft-violet), transparent 70%)",
          }}
        />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="absolute right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/55 bg-[var(--surface-control)] text-[color:var(--text-silver-white)] transition-colors hover:border-[color:var(--glow-soft-violet)]"
        >
          {theme === "dark" ? <FiSun className="h-4 w-4" aria-hidden="true" /> : <FiMoon className="h-4 w-4" aria-hidden="true" />}
        </button>
        <div className="w-full max-w-md rounded-[24px] border border-[color:var(--border-glass)]/55 bg-[var(--surface-card-strong)] p-8 sm:p-10 backdrop-blur-[22px] shadow-[var(--shadow-card)]">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold tracking-[0.22em] text-[color:var(--glow-pale-lavender)]">
              ISRA.DEV ADMIN
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold bg-[image:var(--gradient-text)] bg-clip-text text-transparent">
              Portfolio Dashboard
            </h1>
            <p className="text-sm leading-relaxed text-[color:var(--text-soft-silver)]">
              Sign in with the authorized administrator account.
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-7 flex flex-col gap-4">
            <label className="flex flex-col gap-2 text-xs font-medium text-[color:var(--text-soft-silver)]">
              Email
              <span className="relative">
                <FiUser
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--text-muted-silver)]"
                  aria-hidden="true"
                />
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={loginEmail}
                  onChange={(event) => setLoginEmail(event.target.value)}
                  className="min-h-[48px] w-full rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-input)] pl-10 pr-4 text-sm text-[color:var(--text-pure-white)] outline-none transition-colors focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)]"
                />
              </span>
            </label>

            <label className="flex flex-col gap-2 text-xs font-medium text-[color:var(--text-soft-silver)]">
              Password
              <span className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  maxLength={1024}
                  required
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  className="min-h-[48px] w-full rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-input)] px-4 pr-11 text-sm text-[color:var(--text-pure-white)] outline-none transition-colors focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[color:var(--text-muted-silver)] transition-colors hover:text-[color:var(--text-pure-white)]"
                >
                  {showPassword ? (
                    <FiEyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <FiEye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </span>
            </label>

            {(loginError || authError) && (
              <p
                role="alert"
                className="rounded-[var(--radius-button)] border border-rose-500/40 dark:border-rose-400/40 bg-rose-500/10 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200"
              >
                {loginError || authError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSigningIn}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-[var(--radius-button)] bg-[image:var(--gradient-primary)] px-5 py-3 text-sm font-medium text-[color:var(--text-on-accent)] shadow-[0_10px_28px_-8px_rgba(150,113,184,0.45)] transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSigningIn ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="mt-3 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => void handleBackToPortfolio()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/50 px-5 py-2.5 text-sm text-[color:var(--text-soft-silver)] transition-colors hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0"
            >
              <FiArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Portfolio
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-black-plum)] px-5 py-16">
        <div className="w-full max-w-md rounded-[24px] border border-[color:var(--border-glass)]/55 bg-[var(--surface-card-strong)] p-8 text-center backdrop-blur-xl shadow-[var(--shadow-card)]">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--border-glass)]/50 bg-[var(--surface-pill)] text-[color:var(--glow-pale-lavender)]">
            <FiShield className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-[color:var(--text-pure-white)]">
            Admin Access Restricted
          </h1>
          <p className="mt-2 text-sm text-[color:var(--text-soft-silver)]">
            This account is not authorized to manage projects.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--radius-button)] bg-[image:var(--gradient-primary)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-on-accent)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={() => void handleBackToPortfolio()}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/50 px-5 py-2.5 text-sm text-[color:var(--text-soft-silver)] hover:text-[color:var(--text-pure-white)]"
            >
              Back to Portfolio
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen bg-[var(--bg-black-plum)] text-[color:var(--text-silver-white)] transition-colors duration-200">
      {/* Subtle corner glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          className="absolute -top-32 -left-32 h-96 w-96 rounded-full opacity-25 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, var(--glow-soft-violet), transparent 70%)",
          }}
        />
        <div
          className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full opacity-25 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, var(--glow-smoky-lavender), transparent 70%)",
          }}
        />
      </div>

      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[color:var(--border-subtle-silver)]/35 bg-[var(--surface-card-strong)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => void handleBackToPortfolio()}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/50 bg-[var(--surface-control)] px-3 py-1.5 text-xs sm:text-sm text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0"
            >
              <FiArrowLeft className="h-4 w-4" aria-hidden="true" />
              Portfolio
            </button>
            <span aria-hidden="true" className="text-[color:var(--border-subtle-silver)]">
              /
            </span>
            <h1 className="truncate text-base sm:text-lg font-semibold text-[color:var(--text-pure-white)]">
              {activeView === "projects"
                ? "Projects Admin"
                : activeView === "skills"
                ? "Skills Admin"
                : "Messages & Inquiries"}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center rounded-full border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-pill)] px-3 py-1 text-xs text-[color:var(--text-muted-silver)]">
              {adminEmail || "Admin"}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-control)] text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] shrink-0"
            >
              {theme === "dark" ? (
                <FiSun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <FiMoon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-control)] px-3.5 py-1.5 text-xs sm:text-sm text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FiLogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-8 sm:py-10">
        <div
          role="tablist"
          aria-label="Admin sections"
          className="flex flex-wrap items-center gap-1.5 self-start rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-control)] p-1.5 shadow-[var(--shadow-card)]"
        >
          {[
            { key: "projects", label: "Projects", icon: FiFolder },
            { key: "skills", label: "Skills", icon: FiCpu },
            {
              key: "messages",
              label: "Messages",
              icon: FiMail,
              badgeCount: newMessageCount,
            },
          ].map((tab) => {
            const active = activeView === tab.key;
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveView(tab.key)}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-[8px] px-4 py-1.5 text-sm font-medium transition-all ${
                  active
                    ? "bg-[image:var(--gradient-primary)] text-[color:var(--text-on-accent)] shadow-sm"
                    : "text-[color:var(--text-muted-silver)] hover:bg-[var(--surface-pill)] hover:text-[color:var(--text-silver-white)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.badgeCount > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none ${
                      active
                        ? "bg-white/20 text-white"
                        : "border border-[color:var(--glow-soft-violet)]/45 bg-[var(--surface-pill-hover)] text-[color:var(--glow-pale-lavender)]"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {tab.badgeCount} new
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeView === "skills" ? (
          <SkillsManager />
        ) : activeView === "messages" ? (
          <MessagesManager
            externalMessages={inboxMessages}
            seenIds={seenMessageIds}
            onMessagesUpdate={setInboxMessages}
            onMarkSeen={handleMarkSeenIds}
            onMarkAllRead={handleMarkSeenIds}
          />
        ) : (
          <>
        {/* Summary Stats */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] backdrop-blur-md">
            <p className="text-xs font-medium text-[color:var(--text-muted-silver)]">
              Total Projects
            </p>
            <p className="mt-1.5 text-2xl font-semibold text-[color:var(--text-pure-white)] tabular-nums">
              {projects.length}
            </p>
          </div>
          <div className="rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] backdrop-blur-md">
            <p className="text-xs font-medium text-[color:var(--text-muted-silver)]">
              Published
            </p>
            <p className="mt-1.5 text-2xl font-semibold text-[color:var(--glow-pale-lavender)] tabular-nums">
              {publishedCount}
            </p>
          </div>
          <div className="rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] backdrop-blur-md">
            <p className="text-xs font-medium text-[color:var(--text-muted-silver)]">
              Drafts
            </p>
            <p className="mt-1.5 text-2xl font-semibold text-[color:var(--text-silver-white)] tabular-nums">
              {draftCount}
            </p>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-sm">
              <FiSearch
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--text-muted-silver)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects..."
                aria-label="Search projects"
                className="min-h-[42px] w-full rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] pl-10 pr-4 text-sm text-[color:var(--text-silver-white)] placeholder:text-[color:var(--text-muted-silver)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
              />
            </div>

            <div className="relative w-full sm:w-28 shrink-0">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[color:var(--glow-pale-lavender)]"
              >
                #
              </span>
              <input
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={numberFilter}
                onChange={(e) => setNumberFilter(e.target.value)}
                placeholder="1"
                aria-label="Filter by project number"
                className="min-h-[42px] w-full rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] pl-7 pr-3 text-sm text-[color:var(--text-silver-white)] placeholder:text-[color:var(--text-muted-silver)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none tabular-nums"
              />
            </div>

            <div
              role="tablist"
              aria-label="Filter projects by status"
              className="flex items-center gap-1 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-control)] p-1 self-start"
            >
              {[
                { key: "all", label: "All" },
                { key: "published", label: "Published" },
                { key: "drafts", label: "Drafts" },
              ].map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.key)}
                    className={`min-h-[34px] rounded-[8px] px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? "bg-[image:var(--gradient-primary)] text-[color:var(--text-on-accent)]"
                        : "text-[color:var(--text-muted-silver)] hover:text-[color:var(--text-silver-white)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {projects.length === 0 && !loadingProjects && (
              <button
                type="button"
                onClick={handleSeedProScan}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-pill)] px-4 py-2 text-sm font-medium text-[color:var(--glow-pale-lavender)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0"
              >
                Import ProScan Project
              </button>
            )}
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-button)] bg-[image:var(--gradient-primary)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-on-accent)] shadow-[0_10px_28px_-8px_rgba(150,113,184,0.45)] transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
            >
              <FiPlus className="h-4 w-4" aria-hidden="true" />
              New Project
            </button>
          </div>
        </div>

        {actionError && (
          <p
            role="alert"
            className="rounded-[var(--radius-button)] border border-rose-500/40 dark:border-rose-400/40 bg-rose-500/10 dark:bg-rose-950/35 px-4 py-3 text-sm text-rose-700 dark:text-rose-200"
          >
            {actionError}
          </p>
        )}

        {/* Projects List */}
        {loadingProjects ? (
          <div className="flex flex-col gap-3">
            {[1, 2].map((row) => (
              <div
                key={row}
                className="h-24 animate-pulse rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/30 bg-[var(--surface-card)]"
              />
            ))}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-[color:var(--border-glass)]/50 bg-[var(--surface-card)] p-10 text-center shadow-[var(--shadow-card)]">
            <p className="text-base font-medium text-[color:var(--text-silver-white)]">
              {projects.length === 0
                ? "No saved projects in the database yet"
                : "No projects match your filter"}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[color:var(--text-muted-silver)]">
              {projects.length === 0
                ? "Add a new project or import ProScan to manage it from this dashboard."
                : "Try adjusting your search query or status filter."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-[color:var(--border-subtle-silver)]/30 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] backdrop-blur-md shadow-[var(--shadow-card)]">
            {filteredProjects.map((project) => (
              <div
                key={project.id}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-[var(--surface-pill)]"
              >
                <div className="flex min-w-0 items-center gap-4">
                  {project.imageUrl && (
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-[color:var(--border-glass)]/50 bg-[var(--surface-media)]">
                      <ProjectImage
                        imageUrl={project.imageUrl}
                        alt={`${project.title} preview`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--text-muted-silver)]">
                      <span className="tabular-nums text-[color:var(--glow-pale-lavender)]">
                        #{project.order ?? 0}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{project.discipline}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[color:var(--text-silver-white)]">
                        {project.published ? (
                          <>
                            <FiEye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                            Published
                          </>
                        ) : (
                          <>
                            <FiEyeOff className="h-3.5 w-3.5 text-[color:var(--text-muted-silver)]" aria-hidden="true" />
                            Draft
                          </>
                        )}
                      </span>
                    </div>
                    <h2 className="truncate text-lg font-medium text-[color:var(--text-pure-white)]">
                      {project.title}
                    </h2>
                    <p className="line-clamp-1 text-sm text-[color:var(--text-soft-silver)]">
                      {project.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(project)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-control)] px-3 py-1.5 text-xs font-medium text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0"
                  >
                    {project.published ? "Unpublish" : "Publish"}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditForm(project)}
                    aria-label={`Edit ${project.title}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-control)] px-3 py-1.5 text-xs font-medium text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0"
                  >
                    <FiEdit2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </button>

                  {confirmDeleteId === project.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteProject(project)}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-[var(--radius-button)] border border-rose-500/50 dark:border-rose-400/50 bg-rose-500/15 dark:bg-rose-950/50 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-200 hover:bg-rose-500/25 dark:hover:bg-rose-900/60 whitespace-nowrap shrink-0"
                      >
                        <FiCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 bg-[var(--surface-control)] px-2.5 py-1.5 text-xs text-[color:var(--text-soft-silver)] hover:text-[color:var(--text-pure-white)]"
                      >
                        <FiX className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(project.id)}
                      aria-label={`Delete ${project.title}`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-control)] px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-300 transition-colors hover:border-rose-500/60 dark:hover:border-rose-400/60 whitespace-nowrap shrink-0"
                    >
                      <FiTrash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
          </>
        )}
      </main>

      {/* Project Create / Edit Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-editor-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 dark:bg-black/75 px-4 py-6 backdrop-blur-sm overflow-y-auto"
        >
          <div className="my-auto w-full max-w-2xl rounded-[20px] border border-[color:var(--border-glass)]/60 bg-[var(--bg-dark-purple)] p-6 sm:p-8 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-4 border-b border-[color:var(--border-subtle-silver)]/30 pb-4">
              <h2
                id="project-editor-title"
                className="text-xl font-semibold text-[color:var(--text-pure-white)]"
              >
                {editingId ? "Edit Project" : "New Project"}
              </h2>
              <button
                type="button"
                onClick={closeEditor}
                aria-label="Close editor"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/50 bg-[var(--surface-control)] text-[color:var(--text-soft-silver)] hover:text-[color:var(--text-pure-white)]"
              >
                <FiX className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveProject} className="mt-5 flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2 flex flex-col gap-1.5">
                  <label htmlFor="proj-title" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                    Project Title
                  </label>
                  <input
                    id="proj-title"
                    type="text"
                    required
                    maxLength={160}
                    value={formState.title}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="ProScan — Prostate Cancer Risk Prediction"
                    className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 text-sm text-[color:var(--text-pure-white)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-order" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                    Display Order
                  </label>
                  <input
                    id="proj-order"
                    type="number"
                    min={0}
                    max={1000}
                    value={formState.order}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, order: e.target.value }))
                    }
                    className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 text-sm text-[color:var(--text-pure-white)] tabular-nums focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="proj-discipline" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                  Discipline / Category
                </label>
                <input
                  id="proj-discipline"
                  type="text"
                  required
                  maxLength={80}
                  value={formState.discipline}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      discipline: e.target.value,
                    }))
                  }
                  placeholder="AI & Medical Imaging"
                  className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 text-sm text-[color:var(--text-pure-white)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="proj-desc" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                  Description
                </label>
                <textarea
                  id="proj-desc"
                  rows={3}
                  required
                  maxLength={2000}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Describe what the project does..."
                  className="rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] p-3.5 text-sm text-[color:var(--text-pure-white)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="proj-tech" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                  Technologies (comma separated, max 12)
                </label>
                <input
                  id="proj-tech"
                  type="text"
                  value={formState.technologiesText}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      technologiesText: e.target.value,
                    }))
                  }
                  placeholder="Python, PyTorch, Next.js, Flutter"
                  className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 text-sm text-[color:var(--text-pure-white)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="proj-features" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                  Key Features (one per line, max 8)
                </label>
                <textarea
                  id="proj-features"
                  rows={3}
                  value={formState.featuresText}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      featuresText: e.target.value,
                    }))
                  }
                  placeholder={"MRI image analysis (T2W, ADC, HBV).\nClinical data integration."}
                  className="rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] p-3.5 text-sm text-[color:var(--text-pure-white)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-image" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                    Image URL (optional)
                  </label>
                  <input
                    id="proj-image"
                    type="text"
                    maxLength={1000}
                    value={formState.imageUrl}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        imageUrl: e.target.value,
                      }))
                    }
                    placeholder="https://... or /assets/..."
                    className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 text-sm text-[color:var(--text-pure-white)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-live" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                    Live URL (optional)
                  </label>
                  <input
                    id="proj-live"
                    type="text"
                    maxLength={500}
                    value={formState.liveUrl}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        liveUrl: e.target.value,
                      }))
                    }
                    placeholder="https://..."
                    className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 text-sm text-[color:var(--text-pure-white)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-repo" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                    Repo URL (optional)
                  </label>
                  <input
                    id="proj-repo"
                    type="text"
                    maxLength={500}
                    value={formState.repoUrl}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        repoUrl: e.target.value,
                      }))
                    }
                    placeholder="https://github.com/..."
                    className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 text-sm text-[color:var(--text-pure-white)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-main-upload" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                    Upload / replace main image
                  </label>
                  <input
                    id="proj-main-upload"
                    type="file"
                    accept="image/avif,image/gif,image/jpeg,image/png,image/webp"
                    onChange={(event) =>
                      setFormState((prev) => ({
                        ...prev,
                        mainImageFile: event.target.files?.[0] ?? null,
                      }))
                    }
                    className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 py-2 text-sm text-[color:var(--text-pure-white)]"
                  />
                  {formState.mainImageFile && (
                    <span className="text-xs text-[color:var(--text-muted-silver)]">
                      Selected: {formState.mainImageFile.name}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-additional-upload" className="text-xs font-medium text-[color:var(--text-silver-white)]">
                    Add additional images
                  </label>
                  <input
                    id="proj-additional-upload"
                    type="file"
                    multiple
                    accept="image/avif,image/gif,image/jpeg,image/png,image/webp"
                    onChange={(event) =>
                      setFormState((prev) => ({
                        ...prev,
                        additionalImageFiles: [
                          ...prev.additionalImageFiles,
                          ...Array.from(event.target.files ?? []),
                        ],
                      }))
                    }
                    className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-input)] px-3.5 py-2 text-sm text-[color:var(--text-pure-white)]"
                  />
                  {formState.additionalImageFiles.length > 0 && (
                    <span className="text-xs text-[color:var(--text-muted-silver)]">
                      {formState.additionalImageFiles.length} image(s) selected
                    </span>
                  )}
                </div>
              </div>

              {formState.imageUrls.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-medium text-[color:var(--text-silver-white)]">
                    Additional images
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {formState.imageUrls.map((imageUrl, index) => (
                      <div
                        key={`${imageUrl}-${index}`}
                        className="relative h-16 w-20 overflow-hidden rounded-lg border border-[color:var(--border-glass)]/50 bg-[var(--surface-media)]"
                      >
                        <ProjectImage
                          imageUrl={imageUrl}
                          alt={`Additional image ${index + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          aria-label={`Remove additional image ${index + 1}`}
                          onClick={() =>
                            setFormState((prev) => ({
                              ...prev,
                              imageUrls: prev.imageUrls.filter(
                                (_, itemIndex) => itemIndex !== index
                              ),
                            }))
                          }
                          className="absolute right-0.5 top-0.5 rounded bg-black/75 p-1 text-white"
                        >
                          <FiX className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 pt-1 text-sm text-[color:var(--text-silver-white)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.published}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      published: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[var(--glow-soft-violet)]"
                />
                Publish on portfolio immediately
              </label>

              {formError && (
                <p
                  role="alert"
                  className="rounded-[var(--radius-button)] border border-rose-500/40 dark:border-rose-400/40 bg-rose-500/10 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200"
                >
                  {formError}
                </p>
              )}

              <div className="mt-2 flex items-center justify-end gap-3 border-t border-[color:var(--border-subtle-silver)]/30 pt-4">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="min-h-[42px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 bg-[var(--surface-control)] px-4 py-2 text-sm text-[color:var(--text-soft-silver)] hover:text-[color:var(--text-pure-white)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-[42px] rounded-[var(--radius-button)] bg-[image:var(--gradient-primary)] px-6 py-2 text-sm font-medium text-[color:var(--text-on-accent)] disabled:opacity-60"
                >
                  {isSaving ? "Saving..." : editingId ? "Save Changes" : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
