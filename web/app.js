const RELEASE_API_URL =
  "https://api.github.com/repos/ijaik/PlayPal/releases/latest";
const RELEASE_PAGE_URL = "https://github.com/ijaik/PlayPal/releases/latest";
const SHOTS = [
  { src: "../assets/screenshots/phone/home.png", label: "Phone · Home" },
  { src: "../assets/screenshots/phone/explore.png", label: "Phone · Explore" },
  { src: "../assets/screenshots/phone/search.png", label: "Phone · Search" },
  { src: "../assets/screenshots/phone/player.png", label: "Phone · Player" },
  { src: "../assets/screenshots/phone/lyrics.png", label: "Phone · Lyrics" },
  { src: "../assets/screenshots/phone/queue.png", label: "Phone · Queue" },
  { src: "../assets/screenshots/phone/library.png", label: "Phone · Library" },
  { src: "../assets/screenshots/tablet/home.png", label: "Tablet · Home" },
  {
    src: "../assets/screenshots/tablet/explore.png",
    label: "Tablet · Explore",
  },
  { src: "../assets/screenshots/tablet/search.png", label: "Tablet · Search" },
  {
    src: "../assets/screenshots/tablet/library.png",
    label: "Tablet · Library",
  },
  {
    src: "../assets/screenshots/tablet/player-and-lyrics.png",
    label: "Tablet · Player & Lyrics",
  },
  {
    src: "../assets/screenshots/tablet/player-and-queue.png",
    label: "Tablet · Player & Queue",
  },
];
const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
function currentTheme() {
  if (root.dataset.theme === "dark" || root.dataset.theme === "light")
    return root.dataset.theme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}
function syncTheme() {
  if (!themeToggle) return;
  const dark = currentTheme() === "dark";
  themeToggle.setAttribute("aria-pressed", String(dark));
  themeToggle.title = dark ? "Light theme" : "Dark theme";
}
syncTheme();
themeToggle?.addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  syncTheme();
  try {
    localStorage.setItem("playpal-theme", next);
  } catch {}
});
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(target, focus = false) {
  for (const tab of tabs) {
    const active = tab === target;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(
      tab.getAttribute("aria-controls") || "",
    );
    if (panel) panel.hidden = !active;
  }
  if (focus) target.focus();
}
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") selectTab(tabs[(i + 1) % tabs.length], true);
    else if (e.key === "ArrowLeft")
      selectTab(tabs[(i - 1 + tabs.length) % tabs.length], true);
    else if (e.key === "Home") selectTab(tabs[0], true);
    else if (e.key === "End") selectTab(tabs[tabs.length - 1], true);
  });
});
const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
for (const btn of document.querySelectorAll("[data-strip]"))
  btn.addEventListener("click", () => {
    const strip = document.getElementById(btn.getAttribute("data-strip") || "");
    if (!strip) return;
    const dir = Number(btn.getAttribute("data-dir")) || 1;
    strip.scrollBy({
      left: Math.max(240, strip.clientWidth * 0.72) * dir,
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  });
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function safeGithubUrl(url) {
  return typeof url === "string" && url.startsWith("https://github.com/")
    ? url
    : RELEASE_PAGE_URL;
}
function cleanNotes(body) {
  if (typeof body !== "string") return "";
  return body
    .replace(/\r\n/g, "\n")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .trim()
    .slice(0, 600);
}
async function loadRelease() {
  const statusEl = document.getElementById("release-status");
  const versionEl = document.getElementById("hero-version");
  const arm64Link = document.getElementById("arm64-link");
  const armv7Link = document.getElementById("armv7-link");
  const arm64Size = document.getElementById("arm64-size");
  const armv7Size = document.getElementById("armv7-size");
  const notesWrap = document.getElementById("notes-wrap");
  const notesEl = document.getElementById("release-notes");
  const pageLink = document.getElementById("release-page-link");
  try {
    const res = await fetch(RELEASE_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) throw new Error();
    const release = await res.json();
    if (!release || release.draft || release.prerelease) throw new Error();
    const tag =
      typeof release.tag_name === "string" ? release.tag_name : "Latest";
    const date = release.published_at
      ? new Date(release.published_at).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "";
    if (versionEl) versionEl.textContent = tag;
    if (statusEl) statusEl.textContent = date ? `${tag} · ${date}` : tag;
    if (pageLink) pageLink.href = safeGithubUrl(release.html_url);
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const arm64 = assets.find(
      (a) =>
        typeof a?.name === "string" &&
        a.name.endsWith(".apk") &&
        a.name.includes("arm64-v8a"),
    );
    const armv7 = assets.find(
      (a) =>
        typeof a?.name === "string" &&
        a.name.endsWith(".apk") &&
        a.name.includes("armeabi-v7a"),
    );
    if (arm64 && arm64Link) {
      arm64Link.href = safeGithubUrl(arm64.browser_download_url);
      const size = formatBytes(arm64.size);
      if (arm64Size && size) arm64Size.textContent = `Recommended · ${size}`;
    }
    if (armv7 && armv7Link) {
      armv7Link.href = safeGithubUrl(armv7.browser_download_url);
      const size = formatBytes(armv7.size);
      if (armv7Size && size) armv7Size.textContent = `Older 32-bit · ${size}`;
    }
    const notes = cleanNotes(release.body);
    if (notes && notesEl && notesWrap) {
      notesEl.textContent = notes;
      notesWrap.hidden = false;
    }
  } catch {
    if (statusEl)
      statusEl.textContent = "Latest Android APK on GitHub Releases.";
  }
}
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxLabel = document.getElementById("lightbox-label");
const lightboxMeta = document.getElementById("lightbox-meta");
let shotIndex = 0;
function showShot(index) {
  shotIndex = (index + SHOTS.length) % SHOTS.length;
  const shot = SHOTS[shotIndex];
  if (lightboxImg) {
    lightboxImg.src = shot.src;
    lightboxImg.alt = shot.label;
  }
  if (lightboxLabel) lightboxLabel.textContent = shot.label;
  if (lightboxMeta)
    lightboxMeta.textContent = `${shotIndex + 1} / ${SHOTS.length}`;
  if (lightbox && !lightbox.open) lightbox.showModal();
}
for (const btn of document.querySelectorAll("[data-shot]"))
  btn.addEventListener("click", () =>
    showShot(Number(btn.getAttribute("data-shot")) || 0),
  );
document
  .getElementById("lightbox-close")
  ?.addEventListener("click", () => lightbox?.close());
document
  .getElementById("lightbox-prev")
  ?.addEventListener("click", () => showShot(shotIndex - 1));
document
  .getElementById("lightbox-next")
  ?.addEventListener("click", () => showShot(shotIndex + 1));
lightbox?.addEventListener("click", (e) => {
  if (e.target === lightbox) lightbox.close();
});
document.addEventListener("keydown", (e) => {
  if (!lightbox?.open) return;
  if (e.key === "ArrowLeft") showShot(shotIndex - 1);
  else if (e.key === "ArrowRight") showShot(shotIndex + 1);
});
void loadRelease();
