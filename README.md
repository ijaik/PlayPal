<div align="center">

<img alt="PlayPal Logo" src="assets/icons/icon.svg" width="128" height="128">

# PlayPal

**Play Your Moment**

An open-source, ad-free, guest-first YouTube Music player for Android.<br>
No accounts. No backend server. Calm **Light Steel** surfaces so album artwork brings the colour.

<p>
  <a href="https://github.com/ijaik/PlayPal/releases/latest">
    <img alt="Latest release" src="https://img.shields.io/github/v/release/ijaik/PlayPal?style=flat-square&label=release&labelColor=212529&color=343A40">
  </a>
  <img alt="Android 7.0+" src="https://img.shields.io/badge/Android-7.0%2B-343A40?style=flat-square&labelColor=212529&logo=android&logoColor=F8F9FA">
  <a href="LICENSE">
    <img alt="GPL-3.0 License" src="https://img.shields.io/github/license/ijaik/PlayPal?style=flat-square&labelColor=212529&color=343A40">
  </a>
  <a href="https://github.com/ijaik/PlayPal/stargazers">
    <img alt="GitHub stars" src="https://img.shields.io/github/stars/ijaik/PlayPal?style=flat-square&labelColor=212529&color=343A40">
  </a>
</p>

<p>
  <a href="#download"><strong>Download</strong></a> &nbsp;·&nbsp;
  <a href="#screenshots"><strong>Screenshots</strong></a> &nbsp;·&nbsp;
  <a href="#features"><strong>Features</strong></a> &nbsp;·&nbsp;
  <a href="#tech-stack"><strong>Tech Stack</strong></a> &nbsp;·&nbsp;
  <a href="#build-from-source"><strong>Build</strong></a>
</p>

</div>

---

## Download

<div align="center">

<a href="https://github.com/ijaik/PlayPal/releases/latest">
  <img alt="Download Latest APK from GitHub Releases" src="https://img.shields.io/badge/Download_Latest_APK-GitHub_Releases-343A40?style=for-the-badge&labelColor=212529&logo=github&logoColor=F8F9FA">
</a>

</div>

<br>

Pick the APK that matches your phone's CPU architecture:

| File                             | Recommended For                                                           |
| :------------------------------- | :------------------------------------------------------------------------ |
| **`PlayPal-v*-arm64-v8a.apk`**   | Modern 64-bit Android phones (**recommended** — most devices from ~2018+) |
| **`PlayPal-v*-armeabi-v7a.apk`** | Older 32-bit Android phones                                               |

> **Not sure which to pick?** Install `arm64-v8a` first. If Android reports the package isn't compatible, install `armeabi-v7a` instead. Once installed, check for new releases anytime inside **Settings → App Updates**.

---

## Screenshots

### Phone (`1080×2400`)

<div align="center">

<table>
  <tr>
    <td align="center"><strong>Home</strong></td>
    <td align="center"><strong>Explore</strong></td>
    <td align="center"><strong>Search</strong></td>
    <td align="center"><strong>Player</strong></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/phone/home.png" width="210" alt="PlayPal Home screen showing Afternoon Moments, mood filters, Song mixes, and MiniPlayer"></td>
    <td><img src="assets/screenshots/phone/explore.png" width="210" alt="PlayPal Explore screen with charts, new releases, and moods"></td>
    <td><img src="assets/screenshots/phone/search.png" width="210" alt="PlayPal Search screen with scoped filters and mood browsing"></td>
    <td><img src="assets/screenshots/phone/player.png" width="210" alt="PlayPal Full Player screen with artwork and controls"></td>
  </tr>
</table>

<table>
  <tr>
    <td align="center"><strong>Lyrics</strong></td>
    <td align="center"><strong>Queue</strong></td>
    <td align="center"><strong>Library</strong></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/phone/lyrics.png" width="210" alt="PlayPal synced lyrics view"></td>
    <td><img src="assets/screenshots/phone/queue.png" width="210" alt="PlayPal interactive queue with drag-to-reorder and swipe-to-remove"></td>
    <td><img src="assets/screenshots/phone/library.png" width="210" alt="PlayPal local Library with likes, downloads, cached songs, and playlists"></td>
  </tr>
</table>

</div>

### Tablet (`2560×1600`)

<div align="center">

<table>
  <tr>
    <td align="center"><strong>Home</strong></td>
    <td align="center"><strong>Explore</strong></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/tablet/home.png" width="420" alt="PlayPal tablet Home screen with left navigation rail and persistent MiniPlayer"></td>
    <td><img src="assets/screenshots/tablet/explore.png" width="420" alt="PlayPal tablet Explore screen with charts, new releases, and moods"></td>
  </tr>
  <tr>
    <td align="center"><strong>Search</strong></td>
    <td align="center"><strong>Library</strong></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/tablet/search.png" width="420" alt="PlayPal tablet Search screen with multi-column browse grid"></td>
    <td><img src="assets/screenshots/tablet/library.png" width="420" alt="PlayPal tablet Library screen with local collections and playlists"></td>
  </tr>
  <tr>
    <td align="center"><strong>Player &amp; Lyrics</strong></td>
    <td align="center"><strong>Player &amp; Queue</strong></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/tablet/player-and-lyrics.png" width="420" alt="PlayPal tablet two-column Player with synced lyrics"></td>
    <td><img src="assets/screenshots/tablet/player-and-queue.png" width="420" alt="PlayPal tablet two-column Player with interactive queue"></td>
  </tr>
</table>

<sub>Adaptive left navigation rail, persistent MiniPlayer, and two-column Player studio layout on screens <code>&gt;= 600dp</code>.</sub>

</div>

---

## Features

| Area                        | Highlights                                                                                                                                                                     |
| :-------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Moments & Discovery**     | Mood filter pills, quick resume, offline rail, and **Surprise** mode that pulls unheard tracks across genres, moods, and releases instead of repeating history or downloads.   |
| **Explore & Search**        | Charts, New Releases, and Moods & Genres browsing, plus scoped search across All, Songs, Videos, Albums, Artists, and Playlists with live suggestions.                         |
| **Player & Synced Lyrics**  | Full-screen artwork player with synced `LRCLIB` lyrics (plus YouTube Music fallback), playback speed, sleep timer, shuffle, repeat modes, and smart call/audio-focus recovery. |
| **Interactive Queue**       | Drag-to-reorder with edge auto-scroll, swipe-to-remove, jump-to-track, quick action sheets, and optional **Auto Moment Radio** top-up near the end of a queue.                 |
| **Local Library & Offline** | Guest-first SQLite library for Liked Songs, Listening History, Local Playlists, Offline Downloads, and Cached Songs (up to 2 GB managed LRU cache).                            |
| **Android Media Controls**  | Background Media3 playback with PlayPal's monochrome notification icon, Previous / Play-Pause / Next controls, two-way Like heart toggle, and headset/Bluetooth media keys.    |
| **Adaptive Light Steel UI** | Responsive phone bottom bar and tablet navigation rail with System, Light (_Bright Snow_), and Dark (_Shadow Grey_) themes.                                                    |
| **Zero-Wall Updates**       | In-app GitHub Releases update check inside **Settings → App Updates** that prompts you to pick the matching ABI APK.                                                           |

---

## Design Philosophy

> _"Let the music bring the colour; let PlayPal provide the canvas."_

**Pal (पल)** means _Moment_. PlayPal keeps the chrome calm and monochrome—**Gunmetal** (`#343A40`), **Slate Grey** (`#6C757D`), **Bright Snow** (`#F8F9FA`), and **Shadow Grey** (`#212529`)—so your album artwork, mood, and listening session take center stage with zero login walls or setup friction.

---

## Tech Stack

| Layer                | Technology                                                                                                                      |
| :------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| **Core**             | Expo SDK `~58.1.4` · React Native `0.88.2` (New Architecture + React Compiler) · React `19.3.0`                                 |
| **Navigation**       | Expo Router `~58.1.1` (file-based typed routes, native stack + tabs)                                                            |
| **UI & Styling**     | Uniwind `^1.14.1` (Tailwind CSS `^4.3.5`) · `@expo/ui` `~58.2.0` (Jetpack Compose) · `lucide-react-native`                      |
| **State & Data**     | Zustand `^5.1.0` · TanStack Query `^5.108.7` · FlashList `~2.3.2`                                                               |
| **Streams & Lyrics** | Local Kotlin module (`modules/newpipe-extractor`) · `youtubei.js` `^18.3.0` · `LRCLIB`                                          |
| **Audio & Storage**  | `expo-audio` `~58.0.12` (Media3 `ExoPlayer` + `MediaSessionService`) · `expo-sqlite` `~58.0.19` · `expo-file-system` `~58.0.18` |

<details>
<summary><strong>Project Structure</strong></summary>

```text
PlayPal/
├── src/
│   ├── app/                    # Expo Router routes & navigators ((tabs), player, settings, details)
│   ├── screens/                # Feature screens (home, explore, search, library, player, queue, settings)
│   ├── components/             # Shared primitives, MiniPlayer, media cards, action sheets
│   ├── services/
│   │   ├── ytmusic/            # Innertube API, mappers, queries, stream resolver, Surprise discovery
│   │   ├── audio/              # Playback controller & queue utilities
│   │   ├── lyrics/             # LRCLIB + YouTube Music lyrics fetcher & LRC parser
│   │   ├── storage/            # SQLite DB, audio cache, chunked writer, cache jobs & offline downloads
│   │   └── updates/            # GitHub Releases APK update checker
│   ├── stores/                 # Zustand stores (player, progress, library)
│   ├── hooks/                  # Responsive phone/tablet layout metrics
│   ├── theme/                  # Light Steel design tokens
│   └── types/                  # Shared TypeScript models
├── modules/newpipe-extractor/  # Local Kotlin Expo module for stream extraction
├── plugins/                    # Config plugins (NewPipe Gradle, ABI splits, Windows CMake, notification icon)
├── patches/                    # Deterministic Bun patches (expo-audio notification controls)
├── assets/                     # App icons, monochrome notification PNGs, and README screenshots
└── .github/workflows/          # Automated EAS Cloud split-APK & GitHub Release pipeline
```

</details>

---

## Build from Source

### Prerequisites

- [Bun](https://bun.sh/) (`>= 1.4`) and Node.js (`>= 22`)
- Android SDK (API 36/37, NDK `27.1.12297006`, JDK 17+) for local builds, **or** an Expo account for EAS Cloud builds

### 1. Install & Verify

```bash
bun install
bun test
bun run lint
bun x tsc --noEmit
```

### 2. Build Android APKs Locally

```bash
bun x expo prebuild --clean --platform android
cd android
./gradlew.bat assembleRelease
```

Split release APKs are written to `android/app/build/outputs/apk/release/`:

- `app-arm64-v8a-release.apk`
- `app-armeabi-v7a-release.apk`

To build only a single architecture APK (e.g. for fast device testing):

```bash
./gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a
```

### 3. Automated Releases (EAS Cloud + GitHub Actions)

Pushing a version tag matching `app.json` triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), which builds **both** `arm64-v8a` and `armeabi-v7a` APKs in a single EAS Cloud build and publishes them to GitHub Releases:

```bash
git tag v1.0.2
git push origin v1.0.2
```

---

## Credits & License

- **License:** Distributed under the **GNU General Public License v3.0** — see [LICENSE](LICENSE).
- **Powered by:** [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor) · [youtubei.js](https://github.com/LuanRT/YouTube.js) · [LRCLIB](https://lrclib.net/) · [Expo](https://expo.dev/)

<div align="center">

<br>

Made by [**Jai**](https://github.com/ijaik)

<sub>PlayPal is an independent open-source project and is not affiliated with Google or YouTube.</sub>

</div>
