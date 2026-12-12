# Project Context for AI Assistants

This document is a detailed orientation guide for coding assistants and contributors working on this repository. It describes the project as currently implemented; source code is the authority if this document and the code differ.

## Project at a glance

- **Product:** Super App, a mobile app for offline AI chat, radio, local music and media downloads, weather and astronomy, Device & System utilities, a Myanmar Calendar, offline sensor measurement tools, Health & Lifestyle estimates, and Everyday Tools for currency and time.
- **Stack:** Expo SDK 58.0.26, React Native 0.88.1, React 19.3.0, TypeScript 6.0.3, Expo Router 58.
- **Target:** Android. iOS and web configurations remain in the Expo project, but current work is focused on Android.
- **Node:** Node 24.3 or newer is required. CI uses Node 24 and installs the lockfile with `npm ci`.
- **Generated native projects:** The generated Android project is present. iOS is configured in Expo, but no generated `ios/` project is currently present. Run Expo prebuild after app config or plugin changes before building the affected native target.
- **Entry point:** `expo-router/entry`; the root screen at `/` waits for user state to load and then routes to `/start`.
- **Languages:** English (`en-US`) and Burmese (`my-MM`); Burmese is the translation fallback.
- **Appearance:** light and dark themes; light is the default and a user selection is persisted.

There is no application backend configuration required for the radio screens. Radio discovery uses Radio Browser, while the additional Myanmar station records are bundled in the app.

## Main capabilities

### Radio

- `/radio` is a mode selector with Burmese-only and International choices.
- `/radio/stations?mode=burmese` shows Myanmar Radio Browser results and the app's bundled Myanmar stations. It omits the search and tag/country/language filter controls.
- `/radio/stations?mode=international` shows Radio Browser stations with name search, country/language selection, and tag filters.
- The station list supports grid and list layouts; grid is the initial layout.
- Selecting a station in the station list starts or pauses its stream. Playback controls are shown in the player overlay.
- `/radio/favourites` displays locally saved favourites.
- A mini-player can be shown on Home while a track is selected.

Radio Browser requests use `RADIO_API_BASE_URL` in `utils/constants.ts` (`https://de1.api.radio-browser.info/json`). The station list uses the stations search API, and station details are fetched by UUID unless the station is in the local catalog.

`utils/additionalStations.ts` defines the local station records in the same `station` shape as Radio Browser. It currently combines two manually defined stations with a static list of Themelo station metadata and stream URLs. Themelo is not queried at runtime. Local station IDs use a `themelo-` prefix for the bundled Themelo entries.

Station artwork falls back to one of the bundled images under `assets/images/radio/` when the station has no favicon or its favicon fails to load. The fallback is randomly selected for each station card instance.

### Other screens

- **Home:** a customizable dashboard of registry-backed feature shortcuts, reorderable favourites, recent usage, dashboard section visibility/order, global search entry points, and the current radio or music playback surface.
- Home cards use opt-in Reanimated press feedback and a capped staggered entrance that follows saved dashboard section order. Entrances wait for dashboard preferences and do not replay during normal Home rerenders or tab navigation. The floating tab indicator measures each tab and follows Expo Router's active route.
- Home interaction haptics use Expo Haptics and default to enabled. `InteractionPreferencesContext` persists the toggle in AsyncStorage and follows the operating-system reduced-motion setting; reduced motion disables entrance/press transforms and snaps the tab indicator. No haptic permission is requested.
- **Weather & Astronomy (`/weather-astronomy`):** Open-Meteo weather forecasts, Open-Meteo geocoding, saved locations, Suncalc sunrise/sunset/twilight and lunar calculations, Myanmar lunar integration, units, and optional local reminders.
- **Everyday Tools (`/everyday-tools`):** currency conversion defaults to 1 USD with visible MMK, JPY, NZD, SGD, and THB comparisons, plus provider caching and custom rates; the module also includes an offline GeoNames-derived World Clock city catalog, DST-aware timezone conversion, meeting planning, and independently clearable local settings.
- **Health & Lifestyle (`/health-lifestyle`):** offline adult BMI and calorie/macronutrient estimates, optional profile, explicitly saved calculation history and trends, settings, and bilingual help. Calculators are intended for adults 18 and older and provide educational estimates, not diagnoses or personalized medical advice. Pregnancy/breastfeeding targets and targets below 1,500 kcal/day are suppressed; the latter is an app display rule, not a medical safety threshold.
- **Offline AI Assistant** runs GGUF models locally and provides streamed chat, searchable history, model management and generation settings. See [Offline AI Assistant](#offline-ai-assistant).
- **Media Tools (`/media-tools`):** Android-only yt-dlp YouTube metadata/format extraction and authorized downloading, plus direct HTTPS audio/video downloads, a device-local queue/library, and offline playback.
- **Music (`/music`):** scans the device's local audio library, with search, sorting, filters, favorites, grid/list views, queue controls, and playback options. On Android it requests audio-library access; audio can continue in the background. Missing or placeholder artist names are looked up in MusicBrainz only after the user starts playback for that track. Only title, duration, and an album name when available are sent; local paths and URIs are never sent. The music area also includes local playlists, listening Insights and history, rule-based smart playlists, playback visualization, and a year-by-year Wrapped summary. Playlists are stored in SQLite and keep metadata snapshots so unavailable files can be identified; M3U import/export supports local `file://` and `content://` URIs, and imported files are limited to 2 MB. Smart playlist rules evaluate against the current local library and recorded listening history; genre filters only work if the device supplies genre metadata.
- Music presentation separates display metadata and deterministic fallback artwork from raw track paths and identifiers. The library card and compact mini-player remain presentation-only; centralized audio state in `AudioPlayerContext` remains the source of truth.
- Music library and player transitions use shared motion tokens and honor the global motion mode and system reduced-motion setting. Artwork defaults to the user-selectable Vinyl Record presentation, with style choices stored locally; playback-position updates remain isolated from library rendering.
- Library track action sheets provide Play Next, Add to Queue, Add to Playlist, and Track Details. Details include available file metadata plus per-track play count and last-played time from the local playback-history database.
- The expanded player visualizer supports spectrum bars, symmetric spectrum, circular spectrum, and a minimal waveform derived from sampled PCM frames. The visualizer display uses the same square dimensions as artwork. Battery Saver and High Quality are configured in Player Settings, with High Quality as the default. Sampling pauses when the visualizer is not visible or playback is stopped.
- English Android emulator screenshots of the music library player and expanded player overlay, in paused and playing states, are stored in `screenshots-english/music-player.png`, `music-player-playing.png`, `music-player-overlay.png`, and `music-player-overlay-playing.png`.
- **Phone Info (`/utilities/phone-info`):** shows device specifications and cellular details. Battery, brightness, and network information are intentionally handled by their separate Device & System tools instead of being duplicated here. The old `/info` route redirects here.
- **Sensor Toolkit (`/sensor`):** categorized menu for Compass, Spirit Level, Inclinometer, Motion Detector, Vibration Meter, Magnetic Field Detector, Light Meter, GPS Information, Speedometer, Distance Tracker, GPS Altimeter, Sound Level Meter, Step Counter, Barometer, and Rotation Detector. Tools start readings on entry and stop subscriptions when their route loses focus or the app backgrounds. Accelerometer readings are smoothed, gravity-compensated for motion/vibration, and shown as approximate device measurements. Magnetometer field readings are in µT and may be affected by nearby electronics; the detector does not identify all metals. Light readings are in lux, with lighting categories. GPS tools use foreground location updates only; location permissions are requested when a location tool opens. Distance sessions and sensor preferences are stored locally. GPS speed, distance, and altitude are approximate; GPS altitude is ellipsoid-referenced and may differ from sea-level elevation. Sound measurement starts when opened, requests microphone permission, processes PCM locally, stores no audio, and reports relative dBFS rather than calibrated sound-pressure level. Step counting uses the native pedometer when available and an explicitly estimated accelerometer fallback otherwise; Expo does not deliver pedometer updates in the background, so counts are collected only while the tool is active in the foreground. Distance, calories, duration, and pace are estimates. Barometer readings require a physical pressure sensor, are stored as local sessions, and reflect both weather and elevation changes; pressure trends are not weather forecasts. Rotation readings use the gyroscope and show angular velocity; integrated pitch, roll, and yaw are relative estimates that drift and are not sensor-fused orientation.
- Every sensor tool screen has an offline, bilingual help guide with usage steps, reading explanations, accuracy advice, and hardware limitations. The guide opens in a scrollable modal without replacing the active measurement screen.
- **Device & System utilities (`/utilities`):** includes Phone Info plus Network Monitor, Internet Speed Test, Battery Monitor, Hardware Diagnostics, Expo Camera-based Flashlight, and Screen Light. Network Monitor tracks connectivity and local history only while monitoring is enabled, the screen is focused, and the app is foregrounded. Public IP lookup is explicit and contacts ipify. Internet Speed Test is user-started, transfers about 2 MB plus overhead with Cloudflare, and stores results locally; the service can see the device IP. Battery Monitor samples once per minute only while its screen is focused and the app is foregrounded; remaining-time estimates require a recent, consistent trend and are approximate. Hardware Diagnostics checks sensor availability separately from foreground location permission and does not collect sensor readings or location. The Flashlight uses the Expo Camera package and its config plugin, keeps its camera preview visually hidden while in use, requires camera permission, captures no images, defaults off, and stops on route blur, app background, timer expiry, or the configured battery threshold. Expo Camera exposes neither torch state readback nor torch-intensity controls, so the displayed state is the requested setting and intensity is not simulated. SOS follows Morse timing and requires acknowledging the photosensitivity warning. Screen Light is a separate alternative when camera torch access is unavailable. Utility histories are local and clearable. The hub links to offline bilingual help.
- **Settings:** username/profile image, app language, theme, About screen, haptic feedback preference, and a clear-settings action.
- **Everyday Tools:** currency conversion using daily USD reference rates plus separate user-entered rates, local conversion history and fee estimates; offline World Clock, timezone conversion and meeting planning from a bundled city catalog.

## Navigation map

| Route                                | Purpose                                                 |
| ------------------------------------ | ------------------------------------------------------- |
| `/`                                  | Wait for user state initialization, then route to Start |
| `/start`                             | Start screen                                            |
| `/(tabs)/home`                       | Home tab                                                |
| `/(tabs)/setting`                    | Settings tab                                            |
| `/radio`                             | Radio mode selector                                     |
| `/radio/stations?mode=burmese`       | Burmese station collection                              |
| `/radio/stations?mode=international` | International station collection                        |
| `/radio/favourites`                  | Saved radio favourites                                  |
| `/music`                             | Local music library and playback                        |
| `/music/playlists`                   | Local playlists, M3U import/export, and smart playlists |
| `/music/insights`                    | Playback statistics and listening history               |
| `/music/wrapped`                     | Annual listening summary and share card                 |
| `/myanmar-calendar`                  | Myanmar Calendar month, year, today, and conversion views |
| `/info`                              | Redirect to Phone Info under Device & System            |
| `/sensor`                            | Offline sensor toolkit menu                             |
| `/sensor/[tool]`                     | Compass or an individual sensor measurement tool        |
| `/utilities`                         | Device & System utility hub                             |
| `/utilities/phone-info`              | Device specifications and cellular information         |
| `/utilities/network`                 | Network Monitor                                         |
| `/utilities/speed-test`              | Internet Speed Test                                     |
| `/utilities/battery`                 | Battery Monitor                                         |
| `/utilities/diagnostics`             | Hardware Diagnostics                                    |
| `/utilities/flashlight`              | Android rear-LED flashlight                             |
| `/utilities/screen-light`            | Timed Screen Light                                      |
| `/utilities/help`                    | Offline help for Device & System utilities              |
| `/about`                             | About screen                                            |
| `/search`                            | Global feature search and favourite management           |
| `/favourites`                        | Reorder and remove favourite tools                      |
| `/dashboard`                         | Reorder and show/hide Home sections                     |
| `/weather-astronomy`                 | Weather and astronomy module hub                        |
| `/weather-astronomy/weather`         | Open-Meteo current and forecast weather dashboard      |
| `/weather-astronomy/sun`             | Offline sunrise, sunset and daylight calculations      |
| `/weather-astronomy/moon`            | Offline lunar phases and Myanmar lunar integration     |
| `/weather-astronomy/locations`       | GPS, geocoded and manual location management           |
| `/weather-astronomy/settings`        | Weather units and local astronomy reminders            |
| `/weather-astronomy/help`            | Offline weather and astronomy help guide               |
| `/everyday-tools`                    | Everyday Tools module hub                              |
| `/everyday-tools/currency-converter` | Currency converter, custom rates and local history     |
| `/everyday-tools/world-clock`        | Offline World Clock and saved city list                |
| `/everyday-tools/timezone-converter` | DST-aware local date/time conversion                   |
| `/everyday-tools/settings`           | Independently clear currency data and clock settings   |
| `/everyday-tools/help`               | Offline provider, calculation and data attribution guide |
| `/health-lifestyle`                  | Health & Lifestyle dashboard                          |
| `/health-lifestyle/bmi-calculator`    | Adult BMI estimate and standard reference range       |
| `/health-lifestyle/calories-calculator` | BMR/TDEE, illustrative calorie targets and macros    |
| `/health-lifestyle/profile`           | Optional local health profile                         |
| `/health-lifestyle/history`           | Saved calculations, filters, trends, reuse and deletion |
| `/health-lifestyle/settings`          | History preference, units, privacy and deletion       |
| `/health-lifestyle/help`              | Offline assumptions, limitations and source references |
| `/ai-assistant`                       | Offline AI Assistant home and active model status |
| `/ai-assistant/chat/[id]`             | Streaming local chat conversation |
| `/ai-assistant/history`               | Search, pin, rename and delete conversations |
| `/ai-assistant/models`                | Download, import, load, unload and delete GGUF models |
| `/ai-assistant/settings`              | Local generation, context and performance settings |
| `/ai-assistant/help`                  | Offline inference, privacy and known limitations |

The route layouts and screens live under `app/`; Expo Router derives navigation from this directory.

## System architecture

### Offline AI Assistant

The root assistant provider survives navigation. It loads settings, model records and conversation metadata on first entry to the assistant. Direct chat routes can render during that lookup. The provider checks for an installed file after the screen gets a frame to paint, then starts asynchronous native loading. Keep the composer editable and gate Send on a ready model.

```mermaid
flowchart TD
    Entry["Assistant home or chat in foreground"] --> State{"Model state"}
    State -->|Ready| Reuse["Reuse active model"]
    State -->|Loading| Wait["Keep the current load and show status"]
    State -->|No active model| Lock["Wait for exclusive model activity if a model is installed"]
    Lock --> Files["Check saved selection first, then available local files"]
    Files -->|File found| Native["Load GGUF with llama.rn"]
    Native -->|Success while assistant is active| Reuse
    Native -->|Error| Recovery["Show failure and allow manual selection"]
    Files -->|No usable file| Recovery
```

`useAssistantModels` uses a concrete chat route to track load attempts. It waits for existing model or generation activity to finish through `AssistantActivity` and avoids concurrent loads. If the user leaves the assistant or backgrounds the app, the automatic load checks whether it should keep the native model before publishing it to the UI. The optional unload-on-inactive setting releases an idle model in the background. Loading uses CPU inference in the current hook.

| Area | Implementation and ownership |
| --- | --- |
| Model files | `ModelManager` stores GGUF files in the app-private `ai-assistant/models` documents directory. Catalog downloads validate size, GGUF header and pinned SHA-256. Local imports validate the header and compute a hash. |
| Model preferences | AsyncStorage stores assistant settings, last selection and download resume data. The catalog lives in `data/ai-assistant/modelCatalog.json`. |
| Conversation data | `ai-assistant.db` stores conversations, messages, model records and tool execution records. This database has no app-level encryption. |
| History and settings | A virtualized section list groups title matches by pin and update date. Settings keep a draft until Save. Context length and thread changes can reload an active model. |
| Model evaluation | Use a native build with an installed GGUF to measure startup, memory, output quality and streaming. CI covers application logic and does not measure device inference. |

### Chat streaming and storage

```mermaid
sequenceDiagram
    participant Chat as Chat screen
    participant Gen as Generation hook
    participant DB as SQLite
    participant Model as Native inference
    Chat->>Chat: Show optimistic user and assistant rows
    Chat->>Gen: Send text for the conversation
    Gen->>DB: Save user message and assistant placeholder
    Gen->>Model: Generate with bounded conversation context
    loop During generation
        Model-->>Gen: Token updates
        Gen-->>Chat: Stream visible answer and separate reasoning
        Gen->>DB: Queue updated reply snapshot
    end
    Gen->>DB: Commit final or interrupted reply
    Gen-->>Chat: Publish saved reply
    Chat->>DB: Refresh conversation messages
```

`useChatMessages` overlays the saved final reply while the database query catches up. The list passes live text to the streaming row and memoizes completed rows. The message list follows the latest reply when the user is near the bottom. Earlier messages remain readable during generation.


### Personalized Home and feature discovery

- `features/featureRegistry.ts` is the centralized typed source of truth for modules and individual tools. New features should add one registry entry and the matching localized name and description keys.
- `features/featureSearch.ts` normalizes English/Burmese text, ranks exact and prefix matches ahead of keyword/category/fuzzy matches, and performs only local in-memory filtering.
- `FeaturePreferencesContext` owns favourite IDs, recent usage entries, search history, and dashboard section order. `featurePreferences.ts` validates, migrates, and persists versioned AsyncStorage data.
- `InteractionPreferencesContext` owns the local haptic toggle, system reduced-motion state, and persisted motion settings. `services/interactionPreferencesStore.ts` persists haptics; `services/motionPreferencesStore.ts` validates and stores the Performance, Balanced, Expressive, or None mode and individual animation toggles. `utils/haptics.ts` rate-limits best-effort Expo feedback. `theme/motion.ts` centralizes transition tokens, typed feature-icon presets, and mode/reduced-motion resolution.
- `/search` provides live offline search and favourite toggles. `/favourites` supports drag reordering, and `/dashboard` stages draft section order/visibility so cancellation does not change the active layout.
- Recent usage is recorded only from focus entry paths and registry navigation, capped locally, and moved to the front when reopened.

### Weather & Astronomy

- `/weather-astronomy` is a module hub for weather, solar, and lunar tools. Individual routes are `/weather-astronomy/weather`, `/weather-astronomy/sun`, `/weather-astronomy/moon`, `/weather-astronomy/locations`, `/weather-astronomy/settings`, and `/weather-astronomy/help`.
- `WeatherAstronomyContext` persists the active saved location and measurement units. GPS permission is requested only by the current-location action. City search uses the Open-Meteo geocoding API; precise coordinates are sent to the forecast API only when weather is requested.
- Open-Meteo is the provider-independent weather adapter behind `WeatherProvider`. Successful responses are validated and cached in AsyncStorage for 30 minutes by location key. Cached responses are displayed immediately and remain marked outdated after the cache age expires.
- Solar and lunar calculations use Suncalc and saved coordinates, timezone metadata, and local date handling. Suncalc twilight thresholds are civil 6 degrees, nautical 12 degrees, and astronomical 18 degrees below the horizon. Polar and missing event cases return unavailable values rather than fabricated times.
- Moon calculations use Suncalc illumination and phase data. Lunar phase events are searched over the following lunar month and are approximate astronomical events, distinct from Myanmar traditional lunar/observance dates from `mycal`.
- Local reminders use Expo Notifications. Sunrise, Full Moon and New Moon reminders are scheduled only after notification permission is granted and can be disabled in Weather settings.

### Everyday Tools

- The three public feature routes are `/everyday-tools/currency-converter`, `/everyday-tools/world-clock`, and `/everyday-tools/timezone-converter`; the module hub, help, and settings are separate routes. Feature IDs and localized metadata remain in `features/featureRegistry.ts`.
- The Currency Converter defaults to 1 USD as its source amount and MMK, JPY, NZD, SGD, and THB as destinations. All selected results appear in the top card, and destination management is expanded on entry. Source and targets remain user-selectable. Untouched legacy defaults are migrated without changing saved conversion history or custom rates.
- `services/everyday-tools/currency/` validates the USD-base provider response, stores the current dataset and up to 366 locally fetched snapshots in AsyncStorage, and keeps custom exchange rates separate from provider data. No provider rates are bundled. The no-key endpoint used here is `https://open.er-api.com/v6/latest/USD`; keep provider attribution visible and do not redistribute rate data.
- Currency amounts and fees use `decimal.js`. The chart is based only on snapshots fetched by this device because the provider integration has no historical endpoint; do not generate or imply historical rates. MMK reference values may diverge from transaction-market rates and all displayed conversions are estimates.
- `data/everyday-tools/currencies.json` contains currency metadata, not rates. `services/everyday-tools/clock/cityService.ts` lazily loads `data/everyday-tools/cities.json`, a GeoNames-derived offline city snapshot licensed CC BY 4.0; preserve attribution in the UI and source documentation.
- `utils/everyday-tools/timezoneMath.ts` uses runtime `Intl` IANA timezone data for offsets, DST transitions, repeated/nonexistent wall times, and formatting. No city offsets or historical data are hardcoded.
- Currency history, custom rates and currency preferences, provider rate cache, saved cities, timezone pairs and clock preferences use separate local persistence controls under Everyday Tools settings.

### Health & Lifestyle

- The route group is `/health-lifestyle`: dashboard, BMI calculator, calories calculator, optional profile, history, settings, and help. Thin Expo Router files delegate screen composition to `components/health-lifestyle/`.
- `utils/health-lifestyle/healthCalculations.ts` contains pure BMI classification/reference-range calculations, Mifflin–St Jeor BMR, activity-multiplier TDEE, target suppression, macro estimates, and kcal/kJ conversion. `healthValidation.ts` validates adult calculator inputs; `measurementConversion.ts` handles metric/imperial conversion and rejects malformed inches.
- Standard calculator inputs are limited to adults aged 18–120, heights 80–250 cm, and weights 20–400 kg (or equivalent units). BMI uses standard adult categories; the help screen explains limitations and notes that some references use age-specific charts at 18–19.
- The calorie calculator uses activity factors 1.2, 1.375, 1.55, 1.725, and 1.9. The 1,500 kcal/day suppression floor is a conservative display rule selected for this module, not a universal safe-intake threshold. Pregnancy or breastfeeding suppresses calorie targets. Adjustments are capped at 500 kcal; macro presets are illustrative and are not personalized dietary advice.
- Profile data is optional and stored in OS secure storage. Saved calculations use local SQLite only after an explicit Save to history action; the setting defaults to enabled. SQLite history is not encrypted by the app. Settings use AsyncStorage, and profile/history have separate delete controls. No health measurements leave the device.
- English and Burmese text is defined in `locales/en-US/translation.json` and `locales/my-MM/translation.json`. Keep health help, privacy notices, safety explanations, and accessibility labels localized.

### Media Tools

- `DownloadManagerProvider` is mounted in the root layout so queued work survives navigation between app routes. Only Media Tools screens consume its download state.
- `utils/media-tools/urlValidator.ts` normalizes HTTPS links, recognizes YouTube watch, short, Shorts, live, and embed URL forms, rejects unsafe schemes and credentials, and distinguishes provider pages from direct-file handling. `services/media-tools/providers/DirectDownloadProvider.ts` only accepts a successful HTTPS `HEAD` response with an audio/video MIME type and reports size only when the server supplies a valid `Content-Length`.
- `modules/media-downloader/` is a local Android Expo module. Chaquopy/Python 3.14 runs pinned `yt-dlp==2026.11.23` and `yt-dlp-ejs==0.8.0`; youtubedl-android supplies QuickJS, FFmpeg and their native runtime libraries. Metadata extraction and a low-resolution authorized download/merge were verified on an arm64 Android device. `modules/media-downloader/app.plugin.js` enables `expo.useLegacyPackaging` so executable native libraries are extracted. Supported ABIs are arm64-v8a and x86_64.
- The media-downloader Expo config plugin also adds Android ProGuard keep rules for Jackson runtime-reflection types and Commons Compress ZIP extra-field types used by native download dependencies. It updates the generated app ProGuard configuration through an Expo dangerous mod, so rerun `npx expo prebuild --no-install` after native module or plugin changes.
- `contexts/DownloadManagerContext.tsx` coordinates the serialized direct-file and YouTube queues, direct-transfer progress/pause/resume/cancel/retry, Wi-Fi-only gating, storage checks, file verification, and startup reconciliation. YouTube downloads report indeterminate progress and currently cannot be paused/cancelled or recovered in the background. `services/media-tools/mediaDatabase.ts` stores provider, format, queue state and playback position in the local `media-tools.db` SQLite database. Interrupted in-progress jobs are marked failed; YouTube jobs can be retried using their saved format identifier.
- Android downloads are streamed from temporary app cache to the scoped MediaStore Downloads collection under `Downloads/Super App`; the library stores metadata and a `content://` URI, not media bytes, in SQLite. Clearing history removes database records only; deleting a library item explicitly removes its MediaStore entry. On iOS, direct downloads use temporary cache storage and can be exported to Files from the share sheet. Android 10+ uses MediaStore without broad storage access; older Android versions request legacy write permission.
- Offline video uses the existing `expo-video` player and saves the last play position in SQLite. It pauses the shared `AudioPlayerContext` before playback rather than creating duplicate music/radio state. Downloaded audio is playable through that same context from this library.
- YouTube formats, metadata and stream sizes are shown only when yt-dlp returns them. Direct-file providers do not necessarily expose thumbnail, title, author, duration, resolution, or size metadata. Playlists, transcoding/audio conversion, WorkManager jobs/notifications, inbound Android share-intent reception and custom destination selection remain unimplemented. Use only content the user is authorized to save.
- The native bundle includes GPL-3.0 youtubedl-android/FFmpeg components. Review the exact FFmpeg build configuration, third-party notices and GPL distribution obligations before public distribution. A locally built arm64 debug APK measured about 126 MB; this is not a release-size measurement and indicates APK-size optimization still needs evaluation. No backend, account credentials or browser cookies are used.

```mermaid
flowchart TD
    Entry["expo-router/entry"] --> Root["app/_layout.tsx"]
    Root --> Shell["Gesture Handler and Safe Area"]
    Shell --> Theme["ThemeProvider"]
    Theme --> Providers["User, language, radio filters, favourites, and audio providers"]
    Providers --> Router["Expo Router Stack"]
    Router --> Tabs["Home and Settings tabs"]
    Router --> Radio["Radio routes"]
    Router --> Music["Music routes"]
    Router --> Sensors["Sensor Toolkit routes"]
    Router --> Calendar["Myanmar Calendar"]
    Router --> Utilities["Device & System hub"]
    Router --> Weather["Weather and Astronomy"]
    Router --> Everyday["Everyday Tools"]
    Router --> Media["Media Tools"]
    Router --> Health["Health & Lifestyle"]
    Router --> Assistant["Offline AI Assistant"]
    Assistant --> LocalAI["Local GGUF inference and SQLite"]
    Utilities --> PhoneInfo["Phone Info: device + cellular"]
    Utilities --> OtherTools["Network, speed, battery, diagnostics, screen light"]
    Music --> Player["AudioPlayerContext + player overlay"]
    Player --> MusicData["Local media library and SQLite stores"]
    Radio --> RadioData["Radio Browser + bundled Myanmar station catalog"]
    Sensors --> DeviceAPIs["Foreground sensor, location, and microphone APIs"]
    Weather --> WeatherData["Open-Meteo, Suncalc, saved locations and local reminders"]
    Everyday --> CurrencyData["ExchangeRate-API + local currency store"]
    Everyday --> ClockData["Bundled GeoNames cities + IANA timezone data"]
```

### Music player gestures and progress

The mini-player opens on a tap or an upward pull. The sheet follows the drag and settles using the release direction, velocity and travel distance. A downward pull collapses it when the expanded content is at the top. A stable content height and a crossfade between controls prevent layout jumps during the gesture.

`MusicPlayerProgress` reads playback position independently of the rest of the overlay. It interpolates normal forward updates and snaps on track changes, backward seeks and large jumps. Motion preferences control the spring and interpolation. Artwork can occupy the visualizer area while sampling is inactive.

### Startup and navigation flow

```mermaid
sequenceDiagram
    participant Expo as Expo Router entry
    participant Layout as Root layout
    participant I18n as i18n
    participant User as UserProvider
    participant Index as Root route /
    participant Start as /start

    Expo->>Layout: Mount app shell
    Layout->>I18n: Initialize translations
    Layout->>Layout: Configure audio mode and mount providers
    Layout->>User: Load persisted user/profile state
    Index->>User: Read isReady
    User-->>Index: Initialization complete
    Index->>Start: router.replace("/start")
```

The root layout provides the global theme, safe-area and gesture roots, user and language state, radio filters, favourites, and audio player. The music playback overlay is mounted beside the router stack so it can remain available across music routes. Route-level measurement screens should own their subscriptions and stop them when they lose focus or the app backgrounds, unless a feature explicitly documents different behavior.

### Device & System flow

```mermaid
sequenceDiagram
    actor User
    participant Home as Home shortcut
    participant Hub as /utilities
    participant Phone as /utilities/phone-info
    participant Device as expo-device
    participant Cellular as expo-cellular

    User->>Home: Open Device & System
    Home->>Hub: Navigate to utility hub
    User->>Hub: Select Phone Info
    Hub->>Phone: Navigate to Phone Info
    Phone->>Device: Read device and OS metadata
    Phone->>Cellular: Request access when needed; read carrier/network metadata
    Device-->>Phone: Device specifications
    Cellular-->>Phone: Cellular details or unavailable values
    Phone-->>User: Render localized Device and Cellular cards
```

Phone Info deliberately contains only device and cellular sections. The Network Monitor, Internet Speed Test, Battery Monitor, Hardware Diagnostics, and Screen Light each have a separate route and their own interaction/lifecycle behavior; do not re-add those sections to Phone Info without an explicit product decision.

### Data ownership and external boundaries

| Area | Primary source or store | Network / privacy notes |
| --- | --- | --- |
| Radio discovery | Radio Browser API; additional Myanmar stations are bundled in `utils/additionalStations.ts` | Station search/details require network access; playback streams are hosted by broadcasters. |
| Radio favourites | `FavouriteStationsContext` and AsyncStorage | Saved station records are local. |
| Music tracks | Device media library via `expo-media-library` | Track files remain local. Artist metadata lookup may contact MusicBrainz, iTunes, or LRCLIB after playback starts for tracks needing a lookup. |
| Playlists and listening history | `expo-sqlite` stores under `components/music/` | Playlist snapshots and listening records are local; M3U import/export uses device files. |
| User profile, language, theme | User/language/theme contexts and AsyncStorage | Local preferences; no remote account/auth backend is implied. |
| Haptic feedback preference | `InteractionPreferencesContext` and AsyncStorage | Enabled by default and stored on-device; reduced-motion state follows `AccessibilityInfo` and the OS setting. |
| Sensor preferences and sessions | AsyncStorage and device sensor/location APIs | Measurement is local; foreground location and microphone access are requested only by relevant tools. |
| Device & System histories | AsyncStorage for Network Monitor, Battery Monitor, and Internet Speed Test history | Public IP lookup is explicit and contacts ipify; a user-started speed test transfers data to Cloudflare and exposes the device IP to that service. |
| Myanmar Calendar calculations | `mycal` plus local conversion and holiday utilities | Date conversion and holiday lookup run locally; upcoming holidays are calculated incrementally. |
| Myanmar Calendar events/reminders | AsyncStorage and local Expo notifications | Personal events and reminders are local; no calendar backend is configured. |
| Weather forecast and geocoding | Open-Meteo Forecast/Geocoding APIs and AsyncStorage | Coordinate-based forecast/geocoding requests leave the device for the provider; successful forecasts are cached locally for 30 minutes. |
| Weather astronomy and reminders | Suncalc, `mycal`, and Expo Notifications | Solar/lunar calculations run locally; reminders are OS-scheduled local notifications and require permission. |
| Currency reference rates and snapshots | ExchangeRate-API and AsyncStorage | USD-based daily rates are fetched on demand and cached locally for end-user use; the provider integration has no historical endpoint. Do not bundle or redistribute rate values. |
| Custom currency rates and conversions | Currency preferences in AsyncStorage | User-entered rates, conversion history and selections remain on-device; rates are not independently verified and conversion values are not guaranteed transaction quotes. |
| World Clock and timezone data | GeoNames-derived bundled city metadata, runtime IANA data, and AsyncStorage | City search and timezone calculations work offline; GeoNames attribution and CC BY 4.0 apply to the city snapshot. |
| Media files and download queue | Android MediaStore, iOS temporary cache, and `media-tools.db` SQLite store | Direct media URLs are contacted by the device; media and history stay local. No credentials/cookies or analytics uploads. |
| Health profile | Expo SecureStore through `services/health-lifestyle/healthProfileStore.ts` | Optional and device-local; profile values are never sent to external APIs or written to module logs. |
| Health calculation history | `health-lifestyle.db` through `services/health-lifestyle/healthDatabase.ts` | User explicitly saves calculations; history saving defaults to enabled. SQLite is not encrypted by this app; profile and history can be deleted separately. |
| Health settings | AsyncStorage through `services/health-lifestyle/healthSettingsStore.ts` | Local history toggle and measurement/energy display preferences. |
| Health calculations and conversions | Pure functions under `utils/health-lifestyle/` | BMI, BMR/TDEE, macro and unit calculations run offline; no network provider is used. |

## Architecture and state

- `app/_layout.tsx` initializes localization, sets the audio mode, and provides the app-wide contexts.
- The root provider stack includes user, language, country/language radio filters, favourites, audio, feature preferences, and Weather & Astronomy state. Feature navigation and personalization are centered on `features/featureRegistry.ts`, `FeaturePreferencesContext`, and `features/featureSearch.ts`.
- `contexts/AudioPlayerContext.tsx` owns the `expo-audio` player and exposes playback controls and track state. Track metadata is persisted with AsyncStorage. Local music supports seeking; radio streams do not.
- `MusicPlaybackOverlayContainer` is mounted once above the router stack and shown only on `/music` routes. The player sheet accounts for the device's top and bottom safe-area insets.
- `services/music/musicDatabase.ts` initializes the local `music-library.db` SQLite database. Playlist metadata/tracks, saved smart-playlist rules, and playback sessions are stored there. `playlistStore.ts`, `smartPlaylistStore.ts`, and `playbackHistoryStore.ts` contain the focused persistence and query operations.
- `contexts/AudioPlayerContext.tsx` records local-music play sessions, listened-time deltas, completion/skip/pause outcomes, and serializes database writes. The latest roughly 15 seconds of listened time can be lost if the process terminates abruptly. `/music/insights` offers period summaries and recent history with a clear-history action; `/music/wrapped` filters aggregate metrics to the selected calendar year.
- `/music/playlists` supports create, rename, delete, duplicate, multi-track add/remove, drag reorder, custom covers, queue/Play Next, playback, and M3U import/export. Files missing from the scanned library remain as metadata snapshots and are excluded from playback until available. Playlist tracks are sorted manually by default; optional title/artist sorting also changes play/export order. Built-in smart lists are computed from local library/history data; custom rules can filter by artist, available genre metadata, duration, recent-addition age, and recorded play count.
- The expanded shared music-player overlay shows Artwork or Visualizer above the progress bar. It switches from `AudioPlaylist` to a separate `AudioPlayer` because Expo's playlist API does not expose audio-sample events. The visualizer subscribes to samples only while the expanded overlay is visible, the app is foregrounded, and playback is active; it releases the subscription when any condition ends. `visualizerProcessing.ts` uses reusable buffers and a radix-2 FFT. A small Expo Audio patch caps Android waveform capture at 256 frames, avoiding unused sample transfer beyond the largest FFT profile. Battery Saver and High Quality are the user-selectable modes. The modes adjust FFT size, bands, and analysis/update cadence. Quality preference is stored in AsyncStorage. The bar graph uses Reanimated shared values and transform-based scaling, with no per-sample React state updates. Playback position is isolated in its own context so high-frequency progress updates only rerender the progress control, not the library or full player overlay; the full progress control stays mounted so expansion does not change the content height. Visualizer-player status updates use a 500 ms interval. Skia is not used: a small number of simple bars do not justify another native rendering dependency. No particles, blur, or glow effects are rendered. On Android, playback sampling may request `RECORD_AUDIO`; no ambient audio is saved or transmitted. A short matched Android release profile on a 120 Hz Samsung SM-S928Q while playing the same local track showed the optimized expanded view at a lower CPU cost than before the sample-size patch and frame jank decreased. These brief high-end-device measurements are not representative of budget Android hardware.
- `components/music/useMusicLibrary.ts` manages local audio-library permission, scanning, filtering, sorting, pagination, and track favorites. `app/music/index.tsx` connects the library UI to the shared audio player and playback queue.
- `services/music/artist/artistLookup.ts` searches MusicBrainz on explicit playback for unknown artists, then falls back to iTunes and LRCLIB when a provider is limited, unavailable, or has no reliable match. It cleans common filename suffixes, extracts artist/title hints from clear separators, applies conservative title/duration/album and ambiguity checks, and caches successful matches for 30 days. No-match results are not cached, so another playback can try again. MusicBrainz requests are spaced at least 1.1 seconds apart; iTunes requests at least 3 seconds apart; LRCLIB requests at least 1.1 seconds apart. Provider timing and retry-after backoffs are persisted. Last.fm is not configured because it requires an API key. Local diagnostics log request details and response status/selected headers; LRCLIB response bodies are omitted because they can contain lyrics. MusicBrainz supports international and Unicode titles, but Burmese catalog coverage depends on community contributions and is not guaranteed. Confirm each provider's terms before commercial distribution.
- Background audio and lock-screen playback are configured through `expo-audio` in `app.json` with `enableBackgroundPlayback: true`. iOS requires the `audio` background mode, and Android requires the media playback foreground-service permissions and service. Run `npx expo prebuild --no-install` after plugin/config changes, then rebuild the native app.
- `contexts/FavouriteStationsContext.tsx` persists complete station records in AsyncStorage.
- `contexts/UserContext.tsx` persists the local user/profile fields in AsyncStorage. This is not by itself a remote authentication implementation.
- `contexts/LanguageContext.tsx` is for the app's UI language. `LanguageCodeContext.tsx` is a separate value used by radio station filtering. `CountryCodeContext.tsx` stores the radio country filter.
- `theme/ThemeContext.tsx` provides the selected light/dark theme and persists it in AsyncStorage.
- Sensor histories, goals, calibration values, units, and preferences are stored locally with AsyncStorage. Step goal notifications are scheduled locally with `expo-notifications`; they require notification permission on Android where applicable and do not use a backend.
- `utils/models.ts` defines the `station` record and shared label/value types.
- `utils/api.ts` is a generic fetch helper. Relative paths use its configured base URL; absolute URLs are used as supplied. Radio Browser calls use the dedicated constant in `utils/constants.ts`.
- `contexts/AIAssistantContext.tsx` owns the single active model, generation controller, settings, model records, and conversation state. `services/ai-assistant/inference/` isolates `llama.rn` behind `InferenceEngine`; `StreamNormalizer.ts` normalizes delta/cumulative callbacks and `ReasoningParser.ts` incrementally separates `<think>`/reasoning blocks from the visible answer. `services/ai-assistant/persistence/` owns the versioned `ai-assistant.db` schema and repositories. `services/ai-assistant/models/` handles the pinned catalog, checksum validation, resumable foreground downloads, custom imports, and safe deletion. Download resume state is local; transfers pause when the app backgrounds and do not run as an Android background worker. `services/ai-assistant/tools/` exposes only allowlisted local handlers and records execution state; tool calls remain model-gated and no arbitrary code or filesystem command is accepted.

Most UI should follow the existing patterns: use `ThemedView` / `ThemedText`, shared components from `components/`, and the `@/` alias for project imports. The shared button system is defined by `theme/buttonTokens.ts`: use `CustomButton` for text actions (`primary`, `secondary`, `tertiary`, `outline`, `subtle`, or `destructive`), `IconButton` for icon-only actions, `CommonButton` for icon-and-label tiles, and `HeaderActionButton` for header actions. `PressedButton` is the low-level press-animation and haptics primitive for specialized surfaces, not the default app action API. Shared controls expose consistent size, loading, disabled, selected, and pressed states; interactive targets must be at least 44 px and icon-only actions need localized accessible labels. Icon-only controls default to a transparent treatment with themed pressed feedback; reserve a filled surface for standalone actions that need one. Keep sliders, checkboxes, segmented selectors, drag handles, inline links, and full-screen touch surfaces specialized. When adding user-visible strings, update both locale resources in `locales/en-US/translation.json` and `locales/my-MM/translation.json`.

### UI and logic separation

- Keep components focused on rendering and coordinating interactions. Put domain rules, transformations, and calculations in focused utilities or services with typed inputs and outputs.
- Avoid expensive calculations, full-data scans, and I/O in render paths. Load only the data needed by the visible screen; use memoization to avoid repeated work, but do not treat it as background execution.
- For substantial asynchronous work, yield in bounded batches, provide loading feedback, and cancel or ignore stale work when the screen or inputs change. Use worker/native execution for CPU-heavy work when profiling justifies it.
- Cache deterministic calculations with stable keys and bounded growth. Test extracted logic and preserve behavior at the component boundary.
- Myanmar Calendar example: `components/calendar/MyanmarCalendarScreen.tsx` coordinates the separate month, year, today, conversion, and events views, while `utils/myanmarCalendar.ts` and `utils/myanmarHolidays.ts` contain conversion and holiday logic. Today-view upcoming holidays load asynchronously, checking dates in bounded batches rather than building multiple full-year lists during render.
- The calendar uses `theme/calendarTheme.ts` for calendar-only light/dark heritage colors. `CalendarHeritageHeader`, `CalendarSettingsModal`, and the memoized month grid own presentation and local display preferences; they must not alter Gregorian/Myanmar conversion behavior. Settings include week start, astrology, grid density, heritage artwork, lunar icons, and observance markers.
- The Holidays tab uses `components/calendar/HolidaysView.tsx` for loading, year navigation and rendering. `getMyanmarHolidaysAsync()` owns year preparation, yields in bounded 30-date batches, caches completed results and cancels stale year-change work.
- Follow [AGENTS.md](./AGENTS.md) for the complete repository development standards.

## Project structure

The tree below shows the main source boundaries. Individual shared controls, translation keys, and bundled media files are grouped rather than exhaustively listed.

```text
.
├── app/                              # Expo Router routes and layouts
│   ├── (tabs)/                       # Home and Settings tabs
│   ├── info/                         # Legacy /info redirect
│   ├── media-tools/                  # Downloader, queue, library, player, settings
│   ├── ai-assistant/                 # Home, chat, history, models, settings and help
│   ├── music/                        # Library, playlists, insights, Wrapped
│   ├── myanmar-calendar/             # Myanmar Calendar screen
│   ├── radio/                        # Mode selection, stations, favourites
│   ├── sensor/                       # Toolkit menu and [tool] route
│   ├── weather-astronomy/            # Weather, solar, lunar, locations, and settings
│   ├── everyday-tools/               # Currency, clocks, timezone, settings, and help
│   ├── health-lifestyle/             # Dashboard, calculators, profile, history, settings, help
│   ├── utilities/                    # Hub and individual Device & System routes
│   │   ├── battery.tsx
│   │   ├── diagnostics.tsx
│   │   ├── help.tsx
│   │   ├── index.tsx
│   │   ├── network.tsx
│   │   ├── phone-info.tsx
│   │   ├── screen-light.tsx
│   │   └── speed-test.tsx
│   ├── _layout.tsx                   # Providers, app shell, router stack
│   ├── about.tsx
│   ├── index.tsx                     # Waits for user state, then opens /start
│   └── start.tsx
├── assets/
│   └── images/radio/                 # Fallback station artwork
├── components/
│   ├── ai-assistant/                 # Chat, Markdown, model management and settings UI
│   ├── animations/                  # Staggered entrance primitives
│   ├── calendar/                     # Calendar screen, picker, help
│   ├── everyday-tools/               # Currency, clock, timezone, settings, help
│   ├── info/                         # Device-information sections and shared rows
│   ├── media-tools/                  # Download, queue, library, playback UI
│   ├── music/                        # Library UI, player, visualizer, persistence
│   ├── radio/                        # Station cards and playback UI
│   ├── sensor/                       # Measurement tools, shared sensor UI, help
│   ├── utilities/                    # Device & System screen implementations
│   │   ├── BatteryMonitorScreen.tsx
│   │   ├── FlashlightScreen.tsx
│   │   ├── HardwareDiagnosticsScreen.tsx
│   │   ├── InternetSpeedTestScreen.tsx
│   │   ├── NetworkMonitorScreen.tsx
│   │   ├── PhoneInfoScreen.tsx
│   │   ├── ScreenLightScreen.tsx
│   │   ├── UtilitiesHelpScreen.tsx
│   │   └── UtilitiesHome.tsx
│   ├── weather-astronomy/            # Weather, location, solar and lunar screens
│   ├── health-lifestyle/             # Health dashboard, calculators, charts, profile and history
│   └── *.tsx                         # Shared themed controls and layout primitives
├── contexts/                         # App-wide user, language, audio, download and feature state
├── features/                         # Central feature registry, search, navigation, and preferences
├── hooks/                            # Shared hooks and AI model/chat lifecycle
├── services/                         # AI inference and persistence, music and other feature services
├── data/everyday-tools/              # Currency metadata and bundled offline city catalog
├── modules/media-downloader/         # Local Android Expo module and config plugin
├── tests/                            # Focused Node tests for feature and domain logic
├── docs/                             # Focused algorithm and implementation notes
├── screenshots-english/              # English Android emulator UI references
├── i18n/
│   └── index.ts                      # i18next initialization
├── locales/
│   ├── en-US/translation.json        # English strings
│   └── my-MM/translation.json        # Burmese strings
├── theme/                            # Theme tokens, types, provider, hook, motion presets
├── utils/                            # APIs, models, permissions, domain helpers
├── android/                          # Generated Android project; iOS project is generated on demand
├── app.json                          # Expo plugins, permissions, platform config
├── package.json                      # Dependencies and npm scripts
├── AGENTS.md                         # Development and code organization standards
├── README.md                         # User/developer setup overview
├── makefile                          # Local Android debug/production deployment targets
├── build-android.sh                  # Local Android debug build and device deploy workflow
├── build-android-prod.sh             # Local Android production build and device deploy workflow
└── PROJECT_CONTEXT.md                # Detailed architecture guide for contributors
```

### Route-to-screen implementation map

| Route / route group | Route file | Main screen implementation |
| --- | --- | --- |
| `/` and `/start` | `app/index.tsx`, `app/start.tsx` | Root readiness gate and start screen |
| `/(tabs)/home`, `/(tabs)/setting` | `app/(tabs)/` | Home and settings screens |
| `/radio/*` | `app/radio/` | Radio screens compose `components/radio/` |
| `/ai-assistant/*` | `app/ai-assistant/` | Assistant screens compose `components/ai-assistant/` and consume the root assistant provider |
| `/music/*` | `app/music/` | Music screens compose `components/music/` |
| `/myanmar-calendar` | `app/myanmar-calendar/index.tsx` | `MyanmarCalendarScreen` and calendar helpers |
| `/sensor`, `/sensor/[tool]` | `app/sensor/` | `SensorToolkit` and tool components |
| `/utilities` and `/utilities/*` | `app/utilities/` | Hub and Device & System screens |
| `/weather-astronomy/*` | `app/weather-astronomy/` | Weather/astronomy hub, screens, settings, and help |
| `/everyday-tools/*` | `app/everyday-tools/` | Currency, World Clock, timezone, settings, and help |
| `/health-lifestyle/*` | `app/health-lifestyle/` | Health dashboard, BMI/calorie calculators, profile, history, settings, and help |
| `/media-tools/*` | `app/media-tools/` | Direct downloader, persistent local queue, downloaded library, offline player and settings |
| `/info` | `app/info/index.tsx` | Compatibility redirect to `/utilities/phone-info` |

The route files are intentionally thin where possible: screen composition and feature behavior belong in `components/`, reusable state belongs in `contexts/` or feature-specific stores, and domain/permission helpers belong in `utils/`.

### Key files and responsibilities

| Path                                       | Responsibility                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `app/`                                     | Expo Router screens and route layouts                                                |
| `components/`                              | Reusable UI, including radio station cards, local music, and player overlays         |
| `theme/buttonTokens.ts`                    | Shared button variants, semantic palettes, sizes, and shadow tokens                  |
| `components/CustomButton.tsx`              | Text actions with shared variants, sizes, and loading/disabled/selected states       |
| `components/IconButton.tsx`                 | Accessible icon-only actions with consistent hit targets and selected feedback        |
| `components/CommonButton.tsx`               | Icon-and-label shortcut and grid tiles                                                |
| `components/HeaderActionButton.tsx`         | Shared header action presentation                                                     |
| `components/PressedButton.tsx`              | Low-level press animation, haptics, and shadow behavior                               |
| `components/calendar/`                     | Myanmar Calendar UI, picker controls, and help                                       |
| `components/music/`                        | Local music library, controls, track cards, playback overlay, and library hook       |
| `components/media-tools/`                  | Media Tools downloader, queue, library, player, settings, and help UI                |
| `contexts/DownloadManagerContext.tsx`      | Route-scoped download lifecycle, transfer progress, and queue reconciliation         |
| `services/media-tools/mediaDatabase.ts`     | Local SQLite persistence for download queue and media playback position              |
| `services/media-tools/providers/DirectDownloadProvider.ts` | Direct-file URL inspection and Expo FileSystem transfer tasks          |
| `utils/media-tools/`                        | HTTPS URL validation and safe filename handling                                       |
| `services/music/musicDatabase.ts`        | Local SQLite schema and shared database initialization                               |
| `services/music/playlistStore.ts`        | Playlist persistence, ordering, and M3U serialization                                |
| `services/music/playbackHistoryStore.ts` | Playback event tracking, aggregates, and listening-history queries                   |
| `services/music/smartPlaylistStore.ts`   | Saved smart-playlist rule persistence                                                |
| `services/music/artist/artistLookup.ts`         | MusicBrainz artist lookup, confidence checks, rate limiting, and persistent cache    |
| `components/sensor/`                       | Sensor Toolkit tools, shared measurement UI, sensor subscriptions, and local history |
| `components/sensor/SensorHelp.tsx`         | Reusable offline help button, diagrams, and localized sensor guide modal             |
| `components/utilities/`                    | Device & System screens, utility hub, and offline help                               |
| `contexts/`                                | Shared playback, favourites, user, language, and radio-filter state                  |
| `features/featureRegistry.ts`              | Central typed catalog of modules and individual navigation targets                    |
| `features/featureSearch.ts`                | Local English/Burmese feature search and result ranking                               |
| `contexts/FeaturePreferencesContext.tsx`   | Favourites, recents, search history, and dashboard layout persistence                 |
| `contexts/WeatherAstronomyContext.tsx`     | Saved weather location, units, and shared weather/astronomy state                     |
| `services/weather-astronomy/`              | Weather, geocoding, astronomy, location, and caching services                         |
| `services/everyday-tools/`                 | Currency provider/store and World Clock catalog/preferences                            |
| `components/health-lifestyle/`             | Health screens, shared UI, trends, and offline help                                    |
| `services/health-lifestyle/`               | Secure profile, SQLite history, and local settings persistence                         |
| `utils/health-lifestyle/`                   | BMI/calorie/macro calculations, validation, types, and measurement conversion          |
| `utils/myanmarCalendar.ts`                 | Gregorian/Myanmar date conversion, month grids, and formatting                       |
| `utils/calendarCorrections.ts`             | Versioned documentation for installed `mycal` FME/WTE exception years                |
| `utils/myanmarHolidays.ts`                  | Fixed/lunar holiday lookup and incremental upcoming-holiday calculation              |
| `utils/myanmarAstrology.ts`                 | Local traditional Myanmar astrology calculations                                    |
| `utils/sensorMath.ts`                       | Sensor measurement and display calculations                                         |
| `utils/additionalStations.ts`              | Static Myanmar station catalog                                                       |
| `utils/constants.ts`                       | Radio Browser base URL, country/language options, and other constants                |
| `utils/api.ts`                             | Generic fetch-based API utilities                                                    |
| `utils/models.ts`                          | Shared TypeScript data models                                                        |
| `assets/images/radio/`                     | Bundled radio fallback artwork                                                       |
| `i18n/index.ts`                            | i18next setup and supported language selection                                       |
| `locales/`                                 | English and Burmese translations                                                     |
| `theme/`                                   | Theme definitions and theme context                                                  |
| `app.json`                                 | Expo app, plugin, platform, permission, and background audio configuration           |

## Development commands

```sh
npm install
npm run start
npm run android
npm run ios
npm run web
npm run lint
npm run typecheck
npm test
npm run format
npx expo-doctor
npx expo prebuild --no-install
npx expo export --platform web
make a-deploy-local
make a-deploy-prod
```

For native development:

```sh
npm run ios
npm run android
```

Use `npm ci` for a clean install from the committed lockfile, matching GitHub Actions.

`npm run format` runs Prettier over project JavaScript, TypeScript, and stylesheet source files. `.prettierignore` excludes dependencies, generated/native build folders, bundled assets, and lockfiles. `npm run typecheck` runs `tsc --noEmit` for IDE and build-level TypeScript diagnostics. `npm test` runs the focused Node test files under `tests/` with Node TypeScript stripping. There is no standalone `build` npm script; `eas.json` defines EAS profiles and `build-android.sh` provides a local Android production APK workflow.

## Recent implementation notes

- The assistant now opens chat while model initialization runs, uses a single centered composer for new chats, groups history by date and exposes advanced settings in expandable panels.
- The latest UI pass improves localized layout behavior and shared component consistency. Home now wraps the recent-tools heading so the Burmese Clear History action remains onscreen, and useful-app labels use a single-line shared-button mode to keep Facebook and Messenger cards compact. The feature-search history Clear action uses the themed secondary button style instead of a transparent subtle button. Music filter rows rely on their checkboxes for selected state and no longer add redundant selected borders.
- The Health & Lifestyle dashboard now emphasizes BMI and Calories as full-width primary feature cards with shared `CommonButton` actions, themed icon tiles, strong primary borders, descriptions, and clear primary actions. Settings moved out of the title row to the end of the scrollable page and is presented as a themed card with a localized description and shared secondary action. Help remains in the header. The settings description is localized in English and Burmese.
- The Myanmar Calendar Today action remains a floating shared `CommonButton` near the bottom safe-area edge, with compact reserved scroll padding and explicit high-contrast selected-text colors for its icon and label. The button uses the calendar primary background and white selected-text token.
- `ThemedText` now lets caller-provided styles override the default theme foreground color. This preserves explicit component colors, including white text on dark buttons, while retaining the theme default when no override is supplied.
- `react-native-draggable-flatlist` is pinned to 4.0.3 and uses `patches/react-native-draggable-flatlist+4.0.3.patch`. The patch guards the legacy `LayoutAnimationRepository` bridge so Reanimated 4.7.1 does not throw `Cannot read property 'configs' of undefined` in `CellRendererComponent` worklets. Existing layout animations remain enabled; `postinstall` reapplies the patch. The Android bundle compiled successfully, and Dashboard/Favourites were exercised on a connected Android device without the reported worklet crash. The repository test suite passed 66 tests, and focused ESLint checks passed for the affected screens.
- Home now uses shared motion tokens for opt-in spring press states and a capped, preference-ordered staggered entrance. The persistent floating tab bar measures route item layouts and animates its active indicator from Expo Router state. Expo Haptics is rate-limited and user-toggleable; system reduced motion disables decorative transforms. These changes add no dependencies; release-device performance has not yet been profiled.
- Motion & Animation settings now expose four locally persisted modes and per-effect switches. Home uses UI-thread scroll values for a compacting profile header, sticky search entry, once-only section reveals, optional direction-aware navigation hiding (disabled by default and suppressed for screen readers), and an accessible scroll-to-top control. Feature icons use typed stable-ID presets; favourite/dashboard drag surfaces and the mini-player have lightweight transitions. The mini-player equalizer is decorative only, and stops when playback pauses, Home loses focus, motion mode disallows it, or reduced motion is enabled. No Android release performance comparison has been measured.
- The latest Android build workflow provides `make a-deploy-local` and `make a-deploy-prod` wrappers for the local debug and production APK scripts. The media-downloader Expo plugin preserves legacy native-library packaging and injects Jackson/Commons Compress ProGuard rules into generated Android app configuration.
- Added `Weather & Astronomy` routes backed by a shared `WeatherAstronomyContext`, Open-Meteo weather/geocoding services, Suncalc calculations, Myanmar lunar integration, cached forecasts, saved locations, unit preferences, and optional local notifications.
- Added `Everyday Tools` routes for a decimal-based currency converter, provider response/cache validation, custom rates and snapshots, an offline bundled city catalog, IANA/DST-aware world clocks, timezone conversion, and meeting planning. Persistence and clear controls are separated by currency and clock concerns.
- Added Health & Lifestyle with offline adult BMI and calorie/macronutrient estimates, metric/imperial input, optional SecureStore profile, explicitly saved SQLite history and trends, configurable local settings, and bilingual help. History saving defaults to enabled, but calculations enter history only after an explicit save. The calorie display suppresses targets below 1,500 kcal/day and during pregnancy/breastfeeding; the minimum is an app display rule, not a medical safety recommendation. The help documents the educational-only scope and SQLite's lack of app-level encryption.
- Phone Info lives under Device & System at `/utilities/phone-info`; the legacy `/info` route redirects there. The current screen composes only the device-specification and cellular sections using the shared `InfoSection` card and `InfoCard` label/value row. Battery, brightness, and network information are not duplicated on Phone Info because dedicated Device & System screens cover those functions.
- Added an offline Myanmar Calendar module with the MIT-licensed `mycal` library for Gregorian-to-Myanmar conversion, leap/watat information, Myanmar month/moon-phase details, Thingyan dates, and Mahabote-style astrology hooks. `patches/mycal+2.2.0.patch` corrects Gregorian-to-JDN arithmetic and timezone-safe civil-date parsing in the package's Node and browser builds. A local implementation provides bounded reverse lookup, month-grid generation, Burmese numerals, fixed and lunar holiday records, personal events in AsyncStorage, and locally scheduled Expo reminders. The `/myanmar-calendar` route includes month/year/today/converter/holiday/event/help views and a Home shortcut. Single-date holiday queries avoid scanning a full year; Today-view upcoming holidays load asynchronously in cancellable batches and stop after finding the requested number. Date conversions use a bounded cache. Holiday entries distinguish public, religious, festival, confirmed, and tentative information; government-announced exceptions remain outside the static bundle and should be updated year-by-year.

- The Radio Browser station-list fetch effect was stabilized to avoid a callback/state dependency loop. Pagination is stored in refs, and an in-flight guard prevents overlapping station requests.
- Radio Browser and `utils/additionalStations.ts` use the same station model and assigned `fallbackImage` behavior. Bundled stations receive a fallback during module initialization, and API stations receive fallbacks during list loading. Station cards use the assigned fallback consistently.
- The compass checks magnetometer availability and permission before subscribing. Its subscription is stored in a ref and cleaned up on unmount; heading updates drive an animated needle. The dial has 72 tick marks, and direction labels sit above the ticks on solid theme-colored backgrounds.
- The sensor toolkit uses `components/sensor/useAccelerometer.ts` for an 80 ms, exponentially smoothed accelerometer stream and a slow gravity estimate. The Spirit Level and Inclinometer use gravity direction; Motion Detector and Vibration Meter use the high-pass residual in approximate m/s². Sensor tools require no network access or Android runtime permission. Vibration readings are not a substitute for a calibrated professional instrument.
- Phase 5 adds `StepCounterTool.tsx`, `BarometerTool.tsx`, and `RotationTool.tsx` with shared graphs, status indicators, metrics, and controls from `Phase5SensorUI.tsx`. The pedometer requests activity-recognition permission when needed and falls back to estimated accelerometer steps if unavailable; Expo pedometer updates are foreground-only, and the fallback can misclassify device movement. Barometer pressure and altitude are relative estimates affected by weather and sensor calibration. Gyroscope angular velocity is measured directly; integrated orientation is relative and drifts over time. Step distance/calories/pace, pressure-derived altitude, and gyroscope orientation are estimates, not professional or clinical measurements.
- `components/sensor/SensorHelp.tsx` provides the top-right help action and theme-aware, scrollable guide modal for all 15 sensor tools. Guide content is stored in the English and Burmese translation resources, so it works offline and remains separate from measurement logic. Level and inclinometer guides include simple positioning diagrams.
- `components/sensor/EnvironmentalTools.tsx` provides Magnetometer and LightSensor views at reduced sampling rates. Magnetic calibration stores a local reference field strength for disturbance detection; it does not remove hard-iron offsets or identify metal. Light Sensor is Android-only and is disabled on unsupported devices.
- `components/sensor/LocationTools.tsx` provides GPS coordinates/accuracy, GPS speed, foreground distance tracking with local session history, and approximate altitude. It filters poor-accuracy fixes and implausible movement, stops location subscriptions while inactive, and does not request background location. Distance and speed may undercount slow movement on devices with poor GPS accuracy; altitude gain/loss is a noisy GPS estimate, not barometric elevation.
- `components/sensor/SoundTools.tsx` uses Expo Audio's PCM audio stream for relative dBFS readings, an animated meter, and a bounded recent graph. Opening the tool requests microphone permission and starts measurement. Expo Audio does not expose a microphone hardware probe, so unsupported input is reported if stream startup fails. Audio is not written to a file or sent over the network; dBFS readings are not calibrated dB SPL.
- Expo Location is configured for foreground location access only. The Speedometer's optional threshold alerts can vibrate or play the bundled local alert tone; units, alert threshold, and alert preferences are stored locally. GPS reference/unit preferences and Distance Tracker units are also persisted.
- The music screen scans local audio with `expo-media-library` and uses the shared `expo-audio` player. Android playback errors trigger a library rescan when the current local track may have become unavailable.
- Playlist, history, and smart-playlist persistence uses `expo-sqlite`; drag reordering uses `react-native-draggable-flatlist`; M3U and Wrapped sharing use Expo document picker, file-system, and sharing APIs. Rebuild native apps after Expo plugin/config changes.
- Artist lookup runs asynchronously after a user starts playback for a track with a missing or placeholder artist. It tries MusicBrainz, then iTunes and LRCLIB when needed. Matches require an exact cleaned title, a strong artist hint or unique credited artist, and duration within five seconds when available; only successful matches are cached for 30 days. Ambiguous and unsuccessful results are not cached and can be retried on the next play. Provider request intervals and HTTP 429/5xx retry-after backoffs are persisted. Successful names are propagated to the library index, active track, playback queue, and lock-screen metadata.
- Native iOS and Android folders are generated by Expo prebuild. Rebuild native apps rather than only restarting Metro after `expo-audio` plugin or manifest changes.
- CocoaPods 1.15 or newer is required for iOS native tooling. The verified local setup uses CocoaPods 1.16.2 with Ruby 4.0.5.
