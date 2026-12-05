export const PROSCAN_FALLBACK_IMAGE = "";

export const SHOWCASE_PREVIEW_PROJECTS = [];

export function findShowcaseProjectById() {
  return null;
}

export function mergeWithShowcasePreviews(liveProjects) {
  return Array.isArray(liveProjects) ? liveProjects : [];
}
