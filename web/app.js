const RELEASE_API_URL =
  "https://api.github.com/repos/ijaik/PlayPal/releases/latest";
const RELEASE_PAGE_URL = "https://github.com/ijaik/PlayPal/releases/latest";
const SHOTS = [
  {
    src: "../assets/screenshots/phone/home.png",
    label: "Phone · Home",
    res: "1080×2400",
  },
  {
    src: "../assets/screenshots/phone/explore.png",
    label: "Phone · Explore",
    res: "1080×2400",
  },
  {
    src: "../assets/screenshots/phone/search.png",
    label: "Phone · Search",
    res: "1080×2400",
  },
  {
    src: "../assets/screenshots/phone/player.png",
    label: "Phone · Player",
    res: "1080×2400",
  },
  {
    src: "../assets/screenshots/phone/lyrics.png",
    label: "Phone · Lyrics",
    res: "1080×2400",
  },
  {
    src: "../assets/screenshots/phone/queue.png",
    label: "Phone · Queue",
    res: "1080×2400",
  },
  {
    src: "../assets/screenshots/phone/library.png",
    label: "Phone · Library",
    res: "1080×2400",
  },
  {
    src: "../assets/screenshots/tablet/home.png",
    label: "Tablet · Home",
    res: "2560×1600",
  },
  {
    src: "../assets/screenshots/tablet/explore.png",
    label: "Tablet · Explore",
    res: "2560×1600",
  },
  {
    src: "../assets/screenshots/tablet/search.png",
    label: "Tablet · Search",
    res: "2560×1600",
  },
  {
    src: "../assets/screenshots/tablet/library.png",
    label: "Tablet · Library",
    res: "2560×1600",
  },
  {
    src: "../assets/screenshots/tablet/player-and-lyrics.png",
    label: "Tablet · Player & Lyrics",
    res: "2560×1600",
  },
  {
    src: "../assets/screenshots/tablet/player-and-queue.png",
    label: "Tablet · Player & Queue",
    res: "2560×1600",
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
function syncThemeButton() {
  if (!themeToggle) return;
  const dark = currentTheme() === "dark";
  themeToggle.setAttribute("aria-pressed", String(dark));
  themeToggle.title = dark ? "Switch to light theme" : "Switch to dark theme";
}
syncThemeButton();
themeToggle?.addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  syncThemeButton();
  try {
    localStorage.setItem("playpal-theme", next);
  } catch {}
});
const tabs = [...document.querySelectorAll('[role="tab"]')];
function activateTab(targetTab, focusTab = false) {
  for (const tab of tabs) {
    const selected = tab === targetTab;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(
      tab.getAttribute("aria-controls") || "",
    );
    if (panel) panel.hidden = !selected;
  }
  if (focusTab) targetTab.focus();
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => activateTab(tab));
  tab.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight")
      activateTab(tabs[(index + 1) % tabs.length], true);
    else if (e.key === "ArrowLeft")
      activateTab(tabs[(index - 1 + tabs.length) % tabs.length], true);
    else if (e.key === "Home") activateTab(tabs[0], true);
    else if (e.key === "End") activateTab(tabs[tabs.length - 1], true);
  });
});
const phoneStrip = document.getElementById("phone-strip");
const prefersReduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function scrollStrip(direction) {
  if (!phoneStrip) return;
  const distance = Math.max(240, phoneStrip.clientWidth * 0.72) * direction;
  phoneStrip.scrollBy({
    left: distance,
    behavior: prefersReduced() ? "auto" : "smooth",
  });
}
document
  .getElementById("strip-prev")
  ?.addEventListener("click", () => scrollStrip(-1));
document
  .getElementById("strip-next")
  ?.addEventListener("click", () => scrollStrip(1));
const paletteStatus = document.getElementById("palette-status");
let copyTimer = 0;
for (const btn of document.querySelectorAll("[data-copy]"))
  btn.addEventListener("click", async () => {
    const hex = btn.getAttribute("data-copy") || "";
    if (!hex || !paletteStatus) return;
    clearTimeout(copyTimer);
    try {
      await navigator.clipboard.writeText(hex);
      paletteStatus.textContent = `Copied ${hex} to clipboard.`;
    } catch {
      paletteStatus.textContent = `Selected token: ${hex}`;
    }
    copyTimer = window.setTimeout(() => {
      paletteStatus.textContent = "Theme preview follows the top-right toggle.";
    }, 2400);
  });
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function safeGithubUrl(url) {
  if (typeof url !== "string") return RELEASE_PAGE_URL;
  return url.startsWith("https://github.com/") ? url : RELEASE_PAGE_URL;
}
function cleanReleaseNotes(body) {
  if (typeof body !== "string") return "";
  return body
    .replace(/\r\n/g, "\n")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .trim()
    .slice(0, 600);
}
async function loadLatestRelease() {
  const statusEl = document.getElementById("release-status");
  const tagEl = document.getElementById("release-tag");
  const dotEl = document.getElementById("release-dot");
  const heroVersionEl = document.getElementById("hero-version");
  const arm64Link = document.getElementById("arm64-link");
  const armv7Link = document.getElementById("armv7-link");
  const arm64Size = document.getElementById("arm64-size");
  const armv7Size = document.getElementById("armv7-size");
  const notesWrap = document.getElementById("release-notes-wrap");
  const notesEl = document.getElementById("release-notes");
  const pageLink = document.getElementById("release-page-link");
  try {
    const res = await fetch(RELEASE_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const release = await res.json();
    if (!release || release.draft || release.prerelease)
      throw new Error("No stable release");
    const tag =
      typeof release.tag_name === "string" ? release.tag_name : "Latest";
    const date = release.published_at
      ? new Date(release.published_at).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "";
    if (tagEl?.lastChild) tagEl.lastChild.textContent = tag;
    if (dotEl) dotEl.hidden = false;
    if (heroVersionEl) heroVersionEl.textContent = tag;
    if (statusEl)
      statusEl.textContent = date
        ? `Latest stable release ${tag} · Published ${date}`
        : `Latest stable release ${tag}`;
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
      if (arm64Size) arm64Size.textContent = formatBytes(arm64.size);
    }
    if (armv7 && armv7Link) {
      armv7Link.href = safeGithubUrl(armv7.browser_download_url);
      if (armv7Size) armv7Size.textContent = formatBytes(armv7.size);
    }
    const notes = cleanReleaseNotes(release.body);
    if (notes && notesEl && notesWrap) {
      notesEl.textContent = notes;
      notesWrap.hidden = false;
    }
  } catch {
    if (statusEl)
      statusEl.textContent =
        "Download the latest Android APK directly from GitHub Releases.";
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
    lightboxImg.alt = `${shot.label} (${shot.res})`;
  }
  if (lightboxLabel) lightboxLabel.textContent = shot.label;
  if (lightboxMeta)
    lightboxMeta.textContent = `${shot.res} · ${shotIndex + 1} / ${SHOTS.length}`;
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
void loadLatestRelease();
