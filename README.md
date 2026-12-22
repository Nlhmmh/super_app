# Super App

Super App is an Expo and React Native app with an offline AI assistant, local music and radio, media downloads, a Myanmar Calendar, weather and everyday utilities. The interface supports English and Burmese, with light and dark themes.

[Run the app](#getting-started) · [Offline AI Assistant](#offline-ai-assistant) · [Music player](#music-player) · [Architecture and data ownership](PROJECT_CONTEXT.md)

## Features

- **[Offline AI Assistant](#offline-ai-assistant)** runs a downloaded or imported GGUF language model on the device. Start a chat, reopen a conversation, or adjust response and memory settings.
- **Personalized Home dashboard**: an entertainment-first layout — compact header with greeting and weather, sticky global search, a Music Player hero (song/playlist counts, vinyl that turns during playback), a Media Tools card with Downloader/Downloads/Video Player shortcuts and live queue status, Discover cards for Radio, Myanmar Calendar (today's Myanmar date) and Offline AI, one All Utilities toolbox, favourite and recent tools, and useful apps. Sections can be reordered or hidden in Edit Dashboard (existing layouts are migrated, keeping custom order). Cards use brief spring press feedback and a one-time staggered entrance; decorative motion follows the motion settings and stops when Home is hidden. A compact mini-player above the floating tab bar shows Now playing / Paused / Live radio, Play/Pause, Next and music progress.
- **Weather & Astronomy**: Open-Meteo weather forecasts with local caching, offline Suncalc solar calculations, lunar phase and Myanmar calendar integration, saved locations and local reminder scheduling.
- **Everyday Tools**: offline city-based World Clock, DST-aware timezone conversion and meeting planning, plus a currency converter with daily reference rates, locally entered rates, fee estimates and device-only rate history.
- **Media Tools**: analyze public YouTube videos on Android with yt-dlp, choose an available audio or video stream, and download authorized media on-device. Direct HTTPS downloads, a local SQLite queue, and offline media browsing/playback are also available.
- **Health & Lifestyle**: offline adult BMI and calorie/macronutrient estimates, optional secure profile, explicitly saved calculation history, trends, settings, and bilingual reference help. Results are educational estimates, not medical advice.

- **Radio**
  - Browse International stations from [Radio Browser](https://www.radio-browser.info/), with search and country, language, and tag filters.
  - Choose Burmese-only stations, combining Myanmar stations from Radio Browser with a bundled list of additional stations.
  - Play stations, save favourites, and display stations in a grid or list.
  - Use bundled artwork when a station does not provide a working image.
- **Myanmar Calendar**: a compact, swipeable month grid with lunar month, fortnight day and moon phase per date; solid crimson official public holidays (every day of multi-day periods), jade Sabbath and sage Sabbath-eve days, gold festivals and lavender personal events, each with an icon; selected-date details and upcoming Important Dates; a compact year overview with holiday counts; a Today hero; a single bidirectional converter with Copy/Share; an events agenda with reminders; and a holiday agenda with filters. Official holidays come from bundled, source-documented 2024–2027 lists marked Official or Provisional; other years show provisional/calculated days only. Heritage styling adapts to light and dark themes; highlight, numeral and week-start options are saved on-device.
- **Music Player**: browse and play local audio through compact, theme-aware library cards with track actions and details, and a gesture-driven player; manage playlists and smart playlists, delete audio files from device storage from track actions, view listening insights and yearly summaries, and use background playback controls. Music transitions respect the global motion mode and system reduced-motion setting; artwork defaults to the Vinyl Record presentation, and style choices are stored locally.
- **Audio visualizer**: view spectrum bars, mirrored spectrum, circular spectrum, or a minimal sampled waveform in an artwork-sized area of the expanded music player. Choose Battery Saver or High Quality in Player Settings; High Quality is the default, and sampling pauses when the visualizer is not visible or playback is stopped.
- **Device & System**: open Phone Info for device specifications and cellular details, or use the Network Monitor, Internet Speed Test, Battery Monitor, Hardware Diagnostics, Expo Camera-based Flashlight, and Screen Light tools. The flashlight hides the camera preview and captures no media.
- **Sensor Toolkit**: use the compass, spirit level, inclinometer, motion detector, vibration meter, and other device sensor and location tools. Hardware-dependent tools detect unsupported sensors and explain availability.
- **Settings**: select the app language and theme, edit the display name and profile image, toggle local haptic feedback, and configure Performance, Balanced, Expressive, or None motion modes with independent animation options.
- **Audio playback**: continue listening while navigating the app; background playback is configured for iOS and Android. Sensor readings and music visualization are processed locally.

## Offline AI Assistant

Open **Offline AI Assistant** from Home or search. Use a native development build with `llama.rn`. Expo Go does not include the inference runtime. The app ships with a [model catalog](data/ai-assistant/modelCatalog.json). Model files are installed separately.

### Start your first chat

1. Open **Models**. Check the download size, recommended memory and license. Download a catalog model or import a local GGUF file.
2. Return to the assistant. It tries the last selected model first, then looks for another installed file if the preferred file is missing.
3. Open **New conversation** when the model is ready. Type in **Ask anything…** and tap the arrow to send. The field moves below the messages after the first send.

```mermaid
flowchart TD
    Open["Open the assistant or a saved chat"] --> Active{"Model already loaded?"}
    Active -->|Yes| Chat["Chat on this device"]
    Active -->|No| Installed{"Installed model available?"}
    Installed -->|No| Models["Download or import in Models"]
    Models -->|Return to the assistant| Open
    Installed -->|Yes| Load["Load the preferred available model"]
    Load -->|Ready| Chat
    Load -->|Failed| Recover["Select another model or check the file in Models"]
    Recover --> Models
```

| What you see | What you can do |
| --- | --- |
| Loading in the chat header | Type a draft or read previous messages. Send becomes available when the model is ready and the draft contains text. |
| Select model | Tap the header to choose an installed model or open **Manage models**. |
| A reply is appearing | Tap Stop to interrupt it. Scroll up to read earlier messages and use the down arrow to return to the latest reply. |
| A completed reply | Copy, share or regenerate it. Code blocks have their own copy button. |
| A model fails to load | Check the file and device memory. Choose another model or lower the context length in **AI settings** before trying again. |

**History** searches conversation titles. Pinned chats appear first, followed by groups based on the last update. Tap a row to open it or use its three-dot menu to pin, rename or delete it. The header menu clears all history after confirmation.

**AI settings** offers three performance profiles, thinking and reasoning controls, Wi-Fi-only downloads and unloading when inactive. Expand **System prompt** for presets or custom instructions. Expand **Advanced settings** for sampling, token limits, CPU threads and diagnostics. Reset changes the draft. Save applies it. Changing the context length or thread count can reload the active model.

### Privacy and device limits

- Inference runs locally. Catalog downloads need a network connection. Keep the app in the foreground during downloads. An interrupted transfer can resume only when valid resume data exists.
- Conversations are stored in the local `ai-assistant.db` SQLite database without app-level encryption. Copy and Share send the selected content to the clipboard or the system share sheet.
- A valid file header or checksum does not guarantee that the device can run a model. Memory use, response speed and Burmese answer quality depend on the device and model.

See the [model loading flow](PROJECT_CONTEXT.md#offline-ai-assistant) and [reply sequence](PROJECT_CONTEXT.md#chat-streaming-and-storage) for implementation details.

## Music player

| Task | Gesture or control |
| --- | --- |
| Open the full player | Swipe up on the mini-player or tap the track title. A short deliberate pull is enough. |
| Return to the library | Drag down from the top of the player, tap the backdrop or use Android Back. Scroll the player content to the top before dragging down. |
| Change the display | Choose Artwork or Visualizer. Player Settings controls artwork style and visualizer quality. |
| Continue where you left off | On by default: reopening the app restores the last music track, queue, shuffle/repeat and position, paused. Press Play to continue. Turn off **Remember playback session** in Player Settings to stop saving and clear the saved session. |
| Reduce movement | Use the app’s motion preferences or the system reduced-motion setting. |
| Fix track metadata with AI | Open a track's actions (⋯) → **Fix Metadata with AI**, or **Edit Metadata** to correct it manually. Review the suggestion, edit fields if needed, then Apply. |
| Organize the library with AI | Tap the sparkles button in the library toolbar → **AI Organize Library**, choose a category (unknown artists, missing titles, messy filenames, selected tracks, all tracks, or previously failed), then review and apply suggestions. |
| Restore / change Smart Tagger options | Track actions offer **Restore Original Metadata** when a correction exists. Player Settings contains the **AI Smart Tagger** section (model choice, processing preferences, clear pending/history, restore-all). |

The player keeps the artwork and seek controls in place while the sheet opens. The mini-player progress line follows normal playback and jumps immediately on backward seeks and large forward jumps.

**AI Smart Tagger** cleans titles/artists/albums locally: an installed offline GGUF model generates the suggestion (with deterministic filename cleanup — download tags, bitrate labels, media suffixes removed; versions, featured artists and Burmese/English text preserved — supplied as a candidate and used as fallback when generation fails or no model is installed). When online, unknown artists are first verified through the existing artist lookup (on by default in Smart Tagger settings) and passed to the model; tagging still works fully offline. It reuses the AI Assistant model, loading and exclusive-generation lock — no second engine, no network requirement, and no model download. Suggestions are strictly validated, shown for approval (never auto-applied unless you disable approval and enable auto-apply), and stored as metadata overrides in `music-library.db`; original audio files and embedded tags are never modified. Approved corrections update search, grouping, playlists and the playing track's display without restarting playback, and can be restored per track or all at once. Confidence labels are heuristics from the model, not proof of correctness; verify suggestions before applying, especially for artist predictions. Batch processing is sequential, cancellable, persists each suggestion, and is never auto-resumed after an app restart (interrupted records are marked failed and can be retried). Manual/device verification is required for model quality, memory use and generation speed on a physical device.

## Media Tools

Media Tools is available under `/media-tools` and is registered in Home discovery, global search, favourites, and recent tools. Android recognizes YouTube watch, short-link, Shorts, live, and embed URLs. The local Expo module uses Chaquopy/Python 3.14 with `yt-dlp==2026.11.23` and `yt-dlp-ejs==0.8.0`, QuickJS and the youtubedl-android FFmpeg runtime. It retrieves real metadata and formats, refreshes extraction before a selected-format download, disables playlists, and merges separate video/audio streams to MKV when required. An authorized public test video passed metadata extraction, low-resolution download, and FFmpeg merge on a physical arm64 Android device. YouTube stream availability and extraction behavior can still change with upstream YouTube changes.

The native engine is Android-only and supports `arm64-v8a` and `x86_64`. `modules/media-downloader/app.plugin.js` enables legacy native-library packaging because QuickJS and FFmpeg are executable binaries. On Android, downloads are executed by the native manager in `modules/media-downloader/android/.../download/`: a serialized queue persisted in `media-download-queue.db`, a `dataSync` foreground service with native progress notifications and pause/resume/cancel/retry actions, WorkManager/boot/network recovery with bounded exponential retries, and validated HTTP Range resume for direct HTTPS files. YouTube transfers keep yt-dlp `.part`/fragment checkpoints in a stable per-job directory and poll a cooperative pause/cancel signal while transferring (FFmpeg processing cannot be paused mid-merge); unknown sizes stay indeterminate. iOS/web keep the previous in-app foreground queue. Android may delay recovery after force-stop until the app is reopened.

Downloads (`/media-tools/downloads`) combines the library, queue and history in Library, Queue and History tabs. The Library supports search, video/audio filters, sorting, grid/list layouts, play, open with, share, rename (the extension is kept), file details, delete and multi-select batch delete; the Queue shows real progress with pause/resume/cancel as the native engine allows; History lists completed, failed and cancelled downloads with retry. Clearing history never deletes or hides downloaded files. Android downloads are published through scoped MediaStore storage to `Downloads/Super App`; completed records keep only metadata and the MediaStore content URI in SQLite. On iOS, direct downloads use temporary cache storage and can be exported to Files from the share sheet. The Video Player (`/media-tools/player`) uses one `expo-video` player on a dark cinematic screen: custom auto-hiding controls with ±10 s seeking, speed 0.25–2×, subtitle/audio-track selection when the file provides tracks, repeat, sleep timer, Picture-in-Picture where supported, immersive full screen with a touch lock and Fit/Fill, gestures (double-tap seek, hold for 2×, and in full screen brightness/volume/seek swipes and pinch, which can be turned off), a resume toast, completion actions and in-place switching to other downloaded videos. It saves the resume position locally and pauses the shared Music/Radio audio context before playback. Downloaded audio uses the existing `AudioPlayerContext`. The current YouTube integration downloads formats actually returned by yt-dlp; it does not offer re-encoding or user-selectable MP3/WAV conversion. Cookies, account credentials, and backend services are not used.

The native distribution includes GPL-3.0 youtubedl-android/FFmpeg components. Review the applicable GPL obligations, FFmpeg build configuration, third-party notices, and source-offer requirements before redistributing the app. A local arm64 debug APK built for validation measured about 126 MB; this is not a release-size measurement and should be revisited with release builds and ABI splits. Android share-intent reception, background WorkManager jobs/notifications, external MediaStore export, native progress/cancellation, and audio conversion remain unimplemented.

Verify the native proof on a connected arm64 Android device with:

```sh
cd android
./gradlew :super-app-media-downloader:connectedDebugAndroidTest -PreactNativeArchitectures=arm64-v8a -Pandroid.injected.build.abi=arm64-v8a
```

Build the production Android application after Expo configuration changes with:

```sh
npx expo prebuild --platform android --no-install
cd android
./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a -Pandroid.injected.build.abi=arm64-v8a
```

### Dependency and platform feasibility

- The project already pins `expo-file-system` (`~58.0.14`) and `expo-video` (`~58.0.14`). The SDK 58 FileSystem API supports native file downloads, progress callbacks, pausing, and serializable pause state on Android/iOS. Its task JavaScript instance is not restored after app termination, so it is suitable for the current foreground implementation, not a durable Android worker.
- Android's built-in [DownloadManager](https://developer.android.com/reference/android/app/DownloadManager) runs long HTTP transfers with system retry/connectivity handling. [WorkManager](https://developer.android.com/develop/background-work/background-tasks/persistent) persists scheduled work across app restarts and reboots and supports long-running foreground work/notifications. Neither API is exposed by this app's current JS implementation; supporting these reliably needs a local Expo/Kotlin module, notification lifecycle handling, and MediaStore/scoped-storage decisions.
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [yt-dlp-ejs](https://github.com/yt-dlp/ejs) are pinned in the local Chaquopy module and use QuickJS for YouTube JavaScript challenges. They run only on Android; no credentials or cookies are configured.
- [youtubedl-android](https://github.com/yausername/youtubedl-android) provides the bundled QuickJS/FFmpeg runtime and is GPL-3.0. Its legacy Python extractor is not used for metadata or downloads; current yt-dlp executes through the module's Chaquopy Python 3.14 environment.
- [FFmpeg](https://ffmpeg.org/legal.html) is bundled through the wrapper and used for stream merging, not general-purpose transcoding. Review the exact build's codec configuration and licensing before distribution.

## Requirements

- Node.js 24.3 or newer and npm
- Android Studio, the Android SDK and an emulator or connected device for Android development
- Xcode for local iOS simulator/device builds on macOS

## Getting started

For a first Android run, start an emulator or connect a device, then run the following from the repository root.

```sh
npm ci
npm run android
```

The Android script runs `expo run:android` to build and install the native app. Once a compatible development build is installed, use `npm run start` to restart Metro for JavaScript changes. Rebuild after native dependency or config plugin changes.

| Command | Purpose |
| --- | --- |
| `npm run ios` | Build and launch the iOS app locally on macOS. |
| `npm run web` | Start the web development server. A web preview cannot verify native model loading, device sensors or Android media extraction. |

## Useful commands

```sh
npm run lint
npm run typecheck
npm test
npm run format
```

`npm run format` formats JavaScript, TypeScript, and stylesheet source files across the project with Prettier. Dependencies, generated/native build folders, and bundled assets are excluded in `.prettierignore`.
Run the Node-based feature tests with `npm test`, lint with `npm run lint`, and typecheck with `npm run typecheck`. Lint covers application source and tests while excluding generated Android and iOS output. GitHub Actions runs these checks on pushes and pull requests.

## Development standards

Keep UI components focused on rendering and coordinating interactions. Put domain rules and calculations in typed utilities or services, and avoid expensive work in render paths. Load screen-specific data only when needed; memoization prevents repeated calculations but does not move work off the JavaScript thread. For substantial asynchronous work, use bounded batches that yield to the UI, show loading feedback, and cancel stale work. Use workers or native background execution when profiling justifies them. See [AGENTS.md](./AGENTS.md) for the full guidance and [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) for the architecture and route map.

## Project structure

| Path                   | Purpose                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `app/`                 | Expo Router screens and route layouts                                              |
| `app/media-tools/`    | Media Tools downloader, unified downloads, player and settings routes       |
| `app/(tabs)/`          | Home and settings tabs                                                             |
| `app/myanmar-calendar/` | Myanmar Calendar route                                                             |
| `app/info/`            | Legacy Phone Info redirect                                                        |
| `app/radio/`           | Radio mode selection, station browsing, station details, and favourites            |
| `app/ai-assistant/` | Assistant home, chat, history, model management, settings and help |
| `app/music/`           | Local music browsing and playback                                                  |
| `app/sensor/`          | Sensor toolkit menu and individual measurement routes                             |
| `app/utilities/`       | Device & System hub, Phone Info, and utility routes                                |
| `app/weather-astronomy/` | Weather, solar, lunar, saved locations, settings, and help routes                 |
| `app/everyday-tools/`  | Currency, World Clock, timezone conversion, settings, and help routes              |
| `app/health-lifestyle/` | Health dashboard, calculators, profile, history, settings, and help routes         |
| `components/`          | Shared UI components, including radio station cards and the mini player            |
| `components/media-tools/` | Media Tools screens and local playback/download UI                              |
| `features/`            | Central feature registry, search ranking, navigation, usage tracking, and preferences |
| `components/calendar/` | Myanmar Calendar screens and controls                                              |
| `components/info/`     | Phone Info device and cellular information sections                                |
| `components/ai-assistant/` | Chat, Markdown, model cards, history actions and settings controls |
| `components/music/`    | Local music library, player, playlists and visualizer UI                   |
| `components/radio/`    | Radio station cards and player UI                                                  |
| `components/sensor/`   | Sensor tools, shared measurement UI, and help                                      |
| `components/utilities/` | Device & System screens and the in-app utilities guide                            |
| `components/everyday-tools/` | Currency, clock, timezone, help, and settings implementations                 |
| `components/health-lifestyle/` | Health dashboard, calculators, profile/history screens, charts, and help UI  |
| `components/weather-astronomy/` | Weather and astronomy implementations                                       |
| `contexts/`            | Shared app state for playback, favourites, language, country, and user preferences |
| `utils/`               | Calendar, sensor, radio, API, permission, and validation logic                     |
| `assets/images/radio/` | Bundled radio artwork used as fallback images                                      |
| `i18n/` and `locales/` | Localization setup and English (`en-US`) / Burmese (`my-MM`) translations          |
| `theme/`               | Theme definitions and theme context                                                |
| `hooks/ai-assistant/` and `services/ai-assistant/` | Model lifecycle, inference, conversations and persistence |
| `services/music/` | Music database, playlists, queue, artist lookup and playback history |
| `services/`            | Local health persistence, weather/astronomy providers, currency, and clock services |
| `data/everyday-tools/` | Bundled currency metadata and offline GeoNames-derived city catalog                |
| `AGENTS.md`            | Contributor guidance for implementation and validation                             |
| `PROJECT_CONTEXT.md`   | Detailed architecture, route, and data-ownership guide                            |
| `docs/myanmar-calendar-algorithm.md` | Myanmar calendar algorithm, JDN, exception, timezone, and verification guide |

## Weather & Astronomy

The Weather & Astronomy module uses the keyless Open-Meteo Forecast and Geocoding APIs for weather and city lookup. Forecast coordinates and city names leave the device only for the requested external API operation. Successful forecast responses are cached locally for 30 minutes; stale forecasts remain visible with an outdated-data label. Solar, lunar, saved-location and Myanmar-calendar calculations operate offline.

Open-Meteo data is modelled weather information assembled from national forecast providers and should not be presented as a guaranteed observation or severe-weather alert. Follow [Open-Meteo attribution and terms](https://open-meteo.com/en/license) in production distribution.

Astronomical calculations use Suncalc. Civil, nautical and astronomical twilight use 6°, 12° and 18° below the horizon respectively. Actual sunrise, sunset and lunar visibility vary with terrain, atmospheric conditions and observer elevation. Local notifications are optional OS-scheduled reminders, not real-time weather-alert delivery.

## Everyday Tools data

The Currency Converter defaults to an input of 1 USD and compares it against MMK, JPY, NZD, SGD, and THB; the source and destinations can be changed. It requests the latest USD-based reference dataset from [ExchangeRate-API](https://www.exchangerate-api.com/docs/free). It displays provider attribution, caches responses and locally collected snapshots on the device for end-user use, and does not bundle or redistribute provider rate data. The provider has no historical endpoint in this integration, so the chart only shows snapshots collected by this installation. Myanmar Kyat reference values are informational and can differ substantially from bank or market transaction rates; custom rates must be entered by the user and are not independently verified. Do not treat estimates or fee calculations as guaranteed quotes.

The offline World Clock city catalog is derived from [GeoNames](https://www.geonames.org/) data and is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); attribution is shown in the app. Clock, DST, timezone-conversion and meeting calculations use IANA timezone data provided by the JavaScript runtime. Currency and clock preferences, conversion history, and cached rates are stored locally and can be cleared independently in Everyday Tools settings.

## Health & Lifestyle

Health & Lifestyle is available under `/health-lifestyle`. BMI and Mifflin–St Jeor BMR/TDEE estimates, activity multipliers, energy conversions, and illustrative macronutrient splits run on-device without a network service. The standard calculators are intended for adults 18 and older. Pregnancy or breastfeeding suppresses calorie targets, and targets below 1,500 kcal/day are hidden as a cautious app display rule, not a medical safety threshold. The module is educational and does not diagnose conditions or provide personalized medical or dietary advice.

The optional profile is stored with Expo SecureStore. Calculation history is saved only when the user explicitly chooses Save to history; history saving is enabled in settings by default and uses local SQLite, which is not encrypted by this app. Profile and history can be deleted separately. No health values are sent to external APIs or included in module logs. The offline help screen explains BMI limitations, calculation assumptions, the target suppression rule, and references including WHO adult BMI guidance and Mifflin et al. (1990).

## Radio data

International station search and station metadata use the [Radio Browser API](https://www.radio-browser.info/). The API base URL is configured in `utils/constants.ts`.

Additional Myanmar stations are bundled in `utils/additionalStations.ts`, so those entries do not depend on a separate station-list API at runtime. Radio streams themselves are hosted by their respective broadcasters; availability and stream URLs can change.

## Platform notes

- Audio background modes are configured in `app.json`.
- Home haptics use Expo Haptics and can be disabled in Settings. Motion preferences are stored locally, default to Balanced, and always defer to the system reduced-motion setting. The mini-player artwork and entrance transitions use Reanimated; its decorative equalizer runs only during active playback while Home is visible. Android release-build performance has not been measured for these Home changes.
- Android music-library access requests audio-file permission; iOS local tracks can be selected from Files.
- Android audio visualization uses a small local patch to `expo-audio`. `npm install` reapplies it through the `postinstall` script; rebuild the native Android app after dependency or native-code changes.
- Draggable lists use a local compatibility patch for `react-native-draggable-flatlist` 4.0.3 so their legacy layout-animation bridge works safely with Reanimated 4.7.1. `npm install` reapplies the patch automatically.
- The sensor toolkit works offline. Location and sound tools request their respective device permissions when opened; availability and measurement accuracy depend on the phone's hardware.
- Android permissions are declared in `app.json`; after changing native permissions or plugins, run `npx expo prebuild --platform android --no-install` and rebuild/reinstall the native app. Restarting Metro alone does not update Android permissions.
- This project does not define a standalone `build` npm script. `eas.json` defines development, preview, and production profiles, and `build-android.sh` runs a local production Android APK build through EAS.
