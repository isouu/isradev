import { useEffect, useState } from "react";
import {
  downloadProjectImage,
  isSupabaseStoragePath,
} from "../lib/projectRepository";

export default function ProjectImage({
  imageUrl,
  fallbackSrc = "",
  alt,
  className,
  onError,
}) {
  const effectiveSource = imageUrl || fallbackSrc;
  const [resolvedUrl, setResolvedUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = "";

    async function resolveImage() {
      setResolvedUrl("");
      setFailed(false);
      if (typeof effectiveSource !== "string" || !effectiveSource) {
        return;
      }

      if (
        /^\/(?!\/)[a-zA-Z0-9_./-]+$/.test(effectiveSource) ||
        /^https?:\/\//i.test(effectiveSource) ||
        /^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,/i.test(
          effectiveSource
        )
      ) {
        setResolvedUrl(effectiveSource);
        return;
      }

      if (!isSupabaseStoragePath(effectiveSource)) {
        if (fallbackSrc && fallbackSrc !== effectiveSource) {
          setResolvedUrl(fallbackSrc);
          return;
        }
        setFailed(true);
        onError?.();
        return;
      }

      try {
        const blob = await downloadProjectImage(effectiveSource);
        if (!active) {
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setResolvedUrl(objectUrl);
      } catch {
        if (active) {
          if (fallbackSrc && fallbackSrc !== effectiveSource) {
            setResolvedUrl(fallbackSrc);
            return;
          }
          setFailed(true);
          onError?.();
        }
      }
    }

    void resolveImage();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [effectiveSource, fallbackSrc, onError]);

  if (failed || !effectiveSource) {
    return (
      <span
        role="img"
        aria-label={`${alt}: image unavailable`}
        className={`flex items-center justify-center bg-[var(--surface-media)] text-[10px] text-[color:var(--text-muted-silver)] ${className ?? ""}`}
      >
        Image unavailable
      </span>
    );
  }

  if (!resolvedUrl) {
    return (
      <span
        role="status"
        aria-label={`Loading ${alt}`}
        className={`block animate-pulse bg-[var(--surface-skeleton-accent)] ${className ?? "h-full w-full"}`}
      />
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      onError={() => {
        if (fallbackSrc && resolvedUrl !== fallbackSrc) {
          setResolvedUrl(fallbackSrc);
          return;
        }
        setFailed(true);
        onError?.();
      }}
      className={className}
      referrerPolicy="no-referrer"
    />
  );
}
