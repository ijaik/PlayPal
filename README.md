# PlayPal — Play Your Moment

An open-source, ad-free, guest-first YouTube Music player for Android built with Expo, React Native, and NewPipe Extractor.

- **Monochrome Sound Design:** Restrained light and dark surfaces so album artwork carries the colour.
- **No Sign-In Required:** Browse, search, cache, download, and build local playlists directly on-device with SQLite storage and zero backend dependency.
- **Android-First:** Built for phones and tablets with responsive layouts, Media3 lock-screen & notification controls, and GitHub Releases APK update checks.

---

## Download

Grab the latest Android APK from **[GitHub Releases](https://github.com/ijaik/PlayPal/releases/latest)**, or check for new versions anytime inside **Settings → App Updates**.

---

## App Screenshots

| Home & Moments | Explore & Moods | Search | Full Player |
| :---: | :---: | :---: | :---: |
| ![Home](assets/screenshots/home.png) | ![Explore](assets/screenshots/explore.png) | ![Search](assets/screenshots/search.png) | ![Player](assets/screenshots/player.png) |

| Synced Lyrics | Interactive Queue | Library | Tablet |
| :---: | :---: | :---: | :---: |
| ![Lyrics](assets/screenshots/lyrics.png) | ![Queue](assets/screenshots/queue.png) | ![Library](assets/screenshots/library.png) | ![Tablet](assets/screenshots/tablet.png) |

---

## Features

- **Home Moments & Surprise Discovery:** Personalized feeds with mood filter pills, quick resume, offline shelf, and **Surprise** mode that discovers unheard tracks across genres, moods, and releases.
- **Explore & Moods:** Charts, new releases, and Moods & Genres browsing.
- **Scoped Search:** Filter across All, Songs, Videos, Albums, Artists, and Playlists with search suggestions and local history.
- **Full Audio Player:** Artwork backdrop, synced lyrics (`LRCLIB` with YouTube Music fallback), sleep timer, playback speed control, shuffle, repeat modes, and seamless call/mix fallback.
- **Interactive Queue:** Drag-to-reorder tracks, swipe-to-remove items, jump to any track, or open quick song actions.
- **Media3 Notification Controls:** Background playback with PlayPal notification icon, Previous / Play-Pause / Next track controls, two-way Like heart toggle, and Bluetooth/headset media button support.
- **Local Library & Offline Downloads:** Liked songs, local playlists, listening history, and on-device MP4/WebM audio downloads stored via SQLite and `expo-file-system`.
- **Adaptive Android UI:** Compact phone bottom navigation, left navigation rail with full MiniPlayer on tablets (`>= 600dp`), and System / Light / Dark themes.

---

## Tech Stack

- **Framework:** Expo SDK 58 (`~58.1.3`), React Native `0.88.2` (New Architecture + React Compiler), Expo Router `~58.1.0`
- **Styling:** Uniwind (`tailwindcss` v4 tokens) + `@expo/ui` Jetpack Compose modal sheets + `lucide-react-native`
- **State & Caching:** Zustand + TanStack Query
- **Metadata & Streams:** `youtubei.js` (`YouTube Music` client) + local Kotlin Expo Module (`modules/newpipe-extractor`) using NewPipe Extractor
- **Playback & Persistence:** `expo-audio` (Media3 `ExoPlayer` + `MediaSessionService`), `expo-sqlite`, `expo-file-system`

---

## Project Structure

```text
PlayPal/
├── src/
│   ├── app/                  # Expo Router routes & navigators ((tabs), player, settings, detail routes)
│   ├── screens/              # Screen views (home, explore, search, library, player, queue, settings...)
│   ├── components/           # Shared UI primitives, MiniPlayer, media cards, action sheets
│   ├── services/
│   │   ├── ytmusic/          # Innertube API, mappers, queries, NewPipe stream resolver, Surprise discovery
│   │   ├── audio/            # Playback controller & queue helpers
│   │   ├── lyrics/           # LRCLIB + YouTube Music lyrics fetcher & LRC parser
│   │   ├── storage/          # SQLite library, settings, stream cache & offline download manager
│   │   └── updates/          # GitHub Releases APK update checker
│   ├── stores/               # Zustand stores (player, progress, library)
│   ├── hooks/                # Responsive layout metrics
│   ├── theme/                # Monochrome Light/Dark theme tokens
│   └── types/                # Shared TypeScript models
├── modules/newpipe-extractor # Local Android Expo native module for stream extraction
├── plugins/                  # Expo config plugins (NewPipe Gradle/desugaring, Windows CMake, notification icon)
├── patches/                  # Deterministic Bun patches (expo-audio notification controls & icon)
└── .github/workflows/        # Automated EAS Cloud APK & GitHub Release workflow
```

---

## Development & Building APK

### Prerequisites

- [Bun](https://bun.sh/) (`>= 1.4`)
- Node.js `>= 22`
- Android SDK (API 36/37, NDK `27.1.12297006`, JDK 17+) for local builds, or an Expo account for EAS Cloud Builds

### Setup & Checks

```bash
bun install
bun test
bun run lint
bun x tsc --noEmit
```

### Build Android APK Locally

```bash
bun x expo prebuild --clean --platform android
cd android
./gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The generated APK is output under `android/app/build/outputs/apk/release/app-release.apk`.

### Build & Release via EAS Cloud + GitHub Actions

Pushing a semver tag (`v*`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), which builds a production APK on EAS Cloud and publishes it to GitHub Releases:

```bash
git tag v1.1.0
git push origin v1.1.0
```

---

## License

Licensed under the **GNU General Public License v3.0** — see [LICENSE](LICENSE).
