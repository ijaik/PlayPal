const GITHUB_OWNER = "ijaik";
const GITHUB_REPO = "PlayPal";
export const GITHUB_PROFILE_URL = `https://github.com/${GITHUB_OWNER}`;
export const GITHUB_REPO_URL = `${GITHUB_PROFILE_URL}/${GITHUB_REPO}`;
export const GITHUB_LICENSE_URL = `${GITHUB_REPO_URL}/blob/main/LICENSE`;
export const GITHUB_RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const UPDATE_CHECK_COOLDOWN_MS = 24 * 60 * 60 * 1000;
type GitHubReleaseAsset = {
  name?: string;
  browser_download_url?: string;
};
export type GitHubReleasePayload = {
  tag_name?: string;
  name?: string;
  body?: string | null;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
};
type ParsedSemver = {
  core: [number, number, number];
  pre: string[];
};
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/;
export function normalizeVersionTag(raw: string): string {
  return raw.trim().replace(/^v/i, "");
}
function parseSemver(raw: string): ParsedSemver | null {
  const match = SEMVER_RE.exec(normalizeVersionTag(raw));
  if (!match) return null;
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    pre: match[4] ? match[4].split(".").filter(Boolean) : [],
  };
}
function compareSemver(a: ParsedSemver, b: ParsedSemver): number {
  for (let i = 0; i < 3; i++) {
    if (a.core[i] !== b.core[i]) {
      return a.core[i] > b.core[i] ? 1 : -1;
    }
  }
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;
  const len = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < len; i++) {
    const ai = a.pre[i];
    const bi = b.pre[i];
    if (ai === undefined) return -1;
    if (bi === undefined) return 1;
    if (ai === bi) continue;
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) return Number(ai) > Number(bi) ? 1 : -1;
    if (aNum !== bNum) return aNum ? -1 : 1;
    return ai > bi ? 1 : -1;
  }
  return 0;
}
export function isNewerVersion(
  latestTag: string,
  currentVersion: string,
): boolean {
  const latest = parseSemver(latestTag);
  const current = parseSemver(currentVersion);
  if (!latest || !current) return false;
  return compareSemver(latest, current) > 0;
}
export function selectApkDownloadUrl(release: GitHubReleasePayload): {
  url: string;
  isDirectApk: boolean;
  multipleApks?: boolean;
} {
  const apkAssets = (release.assets ?? []).filter(
    (asset): asset is { name: string; browser_download_url: string } =>
      typeof asset.name === "string" &&
      asset.name.toLowerCase().endsWith(".apk") &&
      typeof asset.browser_download_url === "string" &&
      asset.browser_download_url.startsWith("https://"),
  );
  const fallback =
    typeof release.html_url === "string" &&
    release.html_url.startsWith("https://")
      ? release.html_url
      : GITHUB_RELEASES_PAGE_URL;
  if (apkAssets.length === 1)
    return { url: apkAssets[0].browser_download_url, isDirectApk: true };
  if (apkAssets.length > 1)
    return { url: fallback, isDirectApk: false, multipleApks: true };
  return { url: fallback, isDirectApk: false };
}
export function buildUpdateMessage(
  latestTag: string,
  currentVersion: string,
  releaseBody?: string | null,
): string {
  const header = `PlayPal v${normalizeVersionTag(latestTag)} is available (you have v${normalizeVersionTag(currentVersion)}).`;
  if (!releaseBody) return header;
  const cleaned = releaseBody
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!cleaned) return header;
  const snippet =
    cleaned.length > 180 ? `${cleaned.slice(0, 177).trimEnd()}...` : cleaned;
  return `${header}\n\n${snippet}`;
}
