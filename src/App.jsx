import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./index.css";
import ErrorBoundary from "./components/ErrorBoundary";
import { AuthProvider } from "./context/AuthProvider.jsx";
import { PreferencesProvider } from "./context/PreferencesProvider.jsx";
import { usePreferences } from "./context/usePreferences.js";
import Hero from "./sections/Hero/Hero";
import About from "./sections/About";
import Skills from "./sections/Skills";
import Projects from "./sections/Projects";
import ProjectDetailsView from "./components/projects/ProjectDetailsView";
import Contact from "./sections/Contact";
import AdminDashboard from "./pages/AdminDashboard";
import NotFound from "./pages/NotFound";
import ScrollToTop from "./components/ScrollToTop";
import { useAuth } from "./context/useAuth.js";

const CURRENT_YEAR = new Date().getFullYear();

const isAdminRoute = (path) =>
  path === "/admin" ||
  path.startsWith("/admin/") ||
  path === "/login" ||
  path === "/admin-login";

const getProjectIdFromPath = (path) => {
  const match = path.match(/^\/projects\/([^/]+)$/);
  if (!match) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
};

function PortfolioApp() {
  const { t } = usePreferences();
  const { user, signOut } = useAuth();
  const portfolioRef = useRef(null);
  const pendingScrollActionRef = useRef(null);
  const [selectedProject, setSelectedProject] = useState(null);
  const [pathname, setPathname] = useState(() =>
    typeof window !== "undefined" ? window.location.pathname : "/"
  );

  useEffect(() => {
    function handlePopState(event) {
      const nextPath = window.location.pathname;
      if (!isAdminRoute(nextPath) && user) {
        void signOut();
      }
      if (getProjectIdFromPath(nextPath)) {
        window.scrollTo({ top: 0, behavior: "auto" });
      } else if (typeof event.state?.portfolioScrollY === "number") {
        pendingScrollActionRef.current = {
          type: "restore",
          y: event.state.portfolioScrollY,
        };
      }
      setPathname(nextPath);
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [user, signOut]);

  useEffect(() => {
    const normalized = pathname.replace(/\/+$/, "") || "/";
    if (
      (normalized === "/" || normalized === "/index.html") &&
      pendingScrollActionRef.current
    ) {
      const action = pendingScrollActionRef.current;
      pendingScrollActionRef.current = null;
      window.requestAnimationFrame(() => {
        if (action.type === "restore") {
          window.scrollTo({ top: action.y, behavior: "auto" });
        } else if (action.type === "section") {
          document.getElementById(action.id)?.scrollIntoView({
            behavior: "auto",
          });
        }
      });
    }
  }, [pathname]);

  useLayoutEffect(() => {
    const root = portfolioRef.current;
    if (
      !root ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      return undefined;
    }

    const selector = "h1,h2,h3,h4,p,li,button,a,span";
    function isRevealTarget(element) {
        if (element.closest("footer, header, nav")) {
          return false;
        }
        const isHeading = /^H[1-4]$/.test(element.tagName);
        const directSpans = Array.from(element.children).filter(
          (child) => child.tagName === "SPAN"
        );
        const headingUsesLines =
          isHeading &&
          directSpans.length > 1 &&
          directSpans.length === element.children.length;

        if (headingUsesLines) {
          return false;
        }

        const ancestor = element.parentElement?.closest(selector);
        if (!ancestor) {
          return true;
        }

        return (
          element.tagName === "SPAN" &&
          element.parentElement === ancestor &&
          /^H[1-4]$/.test(ancestor.tagName) &&
          Array.from(ancestor.children).filter(
            (child) => child.tagName === "SPAN"
          ).length > 1
        );
    }

    const siblingDelays = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.dataset.scrollReveal = "visible";
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.08 }
    );

    function observeTargets(elements) {
      elements.filter(isRevealTarget).forEach((element) => {
        if (element.dataset.scrollReveal === "visible") {
          return;
        }
        if (element.dataset.scrollReveal !== "pending") {
          const parent = element.parentElement;
          const siblingIndex =
            siblingDelays.get(parent) ||
            Array.from(parent.children).filter((child) =>
              child.hasAttribute("data-scroll-reveal")
            ).length;
          siblingDelays.set(parent, siblingIndex + 1);
          element.dataset.scrollReveal = "pending";
          element.style.setProperty(
            "--scroll-reveal-delay",
            `${Math.min(siblingIndex * 80, 320)}ms`
          );
        }
        observer.observe(element);
      });
    }

    observeTargets(Array.from(root.querySelectorAll(selector)));

    const mutations = new MutationObserver((records) => {
      const addedElements = [];
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node.nodeType !== 1) {
            return;
          }
          if (node.matches(selector)) {
            addedElements.push(node);
          }
          addedElements.push(...node.querySelectorAll(selector));
        });
      });
      observeTargets(addedElements);
    });
    mutations.observe(root, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, [pathname]);

  function navigateTo(nextPath, scrollTargetId = "") {
    if (!isAdminRoute(nextPath) && user) {
      void signOut();
    }
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
      setPathname(nextPath);
    }
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (scrollTargetId) {
      window.requestAnimationFrame(() => {
        document.getElementById(scrollTargetId)?.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
      });
    } else {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    }
  }

  function openProjectDetails(project) {
    if (!project?.id) {
      return;
    }
    window.history.replaceState(
      {
        ...(window.history.state || {}),
        portfolioScrollY: window.scrollY,
      },
      "",
      window.location.pathname + window.location.search + window.location.hash
    );
    const nextPath = `/projects/${encodeURIComponent(project.id)}`;
    setSelectedProject(project);
    window.history.pushState({ fromPortfolio: true }, "", nextPath);
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function handleBackToMyWork() {
    if (window.history.state?.fromPortfolio) {
      window.history.back();
      return;
    }
    pendingScrollActionRef.current = { type: "section", id: "projects" };
    window.history.pushState({}, "", "/");
    setPathname("/");
  }

  const normalizedPath = pathname.replace(/\/+$/, "") || "/";

  if (
    normalizedPath === "/admin" ||
    normalizedPath.startsWith("/admin/") ||
    normalizedPath === "/login" ||
    normalizedPath === "/admin-login"
  ) {
    return (
      <AdminDashboard
        currentPath={normalizedPath}
        onNavigateHome={() => navigateTo("/")}
      />
    );
  }

  const activeProjectId = getProjectIdFromPath(normalizedPath);
  if (activeProjectId) {
    return (
      <ProjectDetailsView
        projectId={activeProjectId}
        initialProject={
          selectedProject && selectedProject.id === activeProjectId
            ? selectedProject
            : null
        }
        onBackToWork={handleBackToMyWork}
      />
    );
  }

  if (normalizedPath !== "/" && normalizedPath !== "/index.html") {
    return (
      <NotFound
        onNavigateHome={() => navigateTo("/")}
        onNavigateContact={() => navigateTo("/", "contact")}
      />
    );
  }

  return (
    <>
      <div
        ref={portfolioRef}
        className="relative isolate overflow-x-clip"
      >
      {/* Subtle ambient corner lights */}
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
        <div
          className="hidden md:block absolute top-1/2 -right-40 h-[360px] w-[360px] -translate-y-1/2 rounded-full opacity-20 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, var(--glow-soft-violet), transparent 72%)",
          }}
        />
      </div>

      <div id="home">
        <Hero />
      </div>
      <main>
        <Projects onSelectProject={openProjectDetails} />
        <Skills />
        <About />
        <Contact />
      </main>
      <footer className="relative z-10 border-t border-[color:var(--border-subtle-silver)]/35 bg-[var(--bg-black-plum)] px-5 py-8 text-center text-xs text-[color:var(--text-soft-silver)]">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 sm:flex-row">
          <p>
            © {CURRENT_YEAR} IsraDev. {t.footer.rights}
          </p>
          <a
            href="#home"
            className="text-[color:var(--text-silver-white)] transition-colors hover:text-[color:var(--glow-soft-violet)]"
          >
            {t.footer.backToTop}
          </a>
        </div>
      </footer>
      </div>
      <ScrollToTop />
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <PreferencesProvider>
        <AuthProvider>
          <PortfolioApp />
        </AuthProvider>
      </PreferencesProvider>
    </ErrorBoundary>
  );
}

export default App;
