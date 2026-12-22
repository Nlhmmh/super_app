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
- Home shows a compact mini-player (Live radio / Connecting / Paused) while a station or track is selected.

Radio Browser requests use `RADIO_API_BASE_URL` in `utils/constants.ts` (`https://de1.api.radio-browser.info/json`). The station list uses the stations search API, and station details are fetched by UUID unless the station is in the local catalog.

`utils/additionalStations.ts` defines the local station records in the same `station` shape as Radio Browser. It currently combines two manually defined stations with a static list of Themelo station metadata and stream URLs. Themelo is not queried at runtime. Local station IDs use a `themelo-` prefix for the bundled Themelo entries.

Station artwork falls back to one of the bundled images under `assets/images/radio/` when the station has no favicon or its favicon fails to load. The fallback is randomly selected for each station card instance.

### Other screens

- **Home:** an entertainment-first, customizable dashboard (`app/(tabs)/home.tsx` composes `components/home/`; derivations in `utils/home/homeSummaries.ts`). Default section order: compact brand header (`HomeHeader`: logo, name, local-time greeting, weather chip with loading/outdated/unavailable states from the existing cached forecast and unchanged refresh policy; when data exists it uses a condition-tinted gradient from `theme/weatherTokens.ts` (sunny/night/cloudy/fog/rain/storm/snow × light/dark, via `getWeatherTone`) with a filled icon, temperature and today's ↑high ↓low) → sticky search (`HomeSearchBar`: opaque surface, a fixed trailing slot that cross-fades between dashboard customization and scroll-to-top, so the field never changes width) → featured (`MusicHeroCard` on the mini-player charcoal surface with a playback-aware vector vinyl, then `MediaToolsHeroCard` on primary gold with Downloader/Downloads/Video Player actions) → Discover (Radio, Myanmar Calendar, Offline AI; three columns, stacked rows on narrow screens or large font scales) → Favourite Tools → All Utilities (`UtilityToolbox`: full-width tile grid, 4 per row (3 on narrow screens or large font scales) incl. All Tools → `/search`) → Recently Used Tools (Clear history in an overflow menu) → Useful Apps. Favourite/Recent sections hide when empty.
- Home data stays cheap: the Music hero counts songs from the Music screen's existing library index cache and playlists via `countPlaylists()` (single-row query), deferred and refreshed on focus at most once a minute — it never scans. The Myanmar date uses one `gregorianToMyanmar` call for today; the AI card is static and never loads a model; utilities only navigate. Playback is subscribed only by `HomeMiniPlayer`, `HeroVinyl` and the Radio card, and downloads only by `HomeDownloadActivity` (outstanding count, status, real progress or an indeterminate bar; hidden when nothing is outstanding; opens the Queue tab), so the dashboard does not rerender on player or progress updates. The vinyl and radio signal waves animate only during matching playback while Home is visible and the playback-indicator motion preference allows it.
- `HomeMiniPlayer` uses the shared mini-player tokens, `MusicTrackArtwork`, `MarqueeText` and the isolated `MusicMiniProgress` (music only; radio shows no duration/progress). Labels: Now playing / Paused (including a restored session) / Live radio / Connecting. Music opens `/music?player=expanded`, radio `/radio/stations`. The floating tab bar reports its measured height through `HomeTabBarHeightProvider` (`contexts/HomeScrollContext.tsx`); Home places the mini-player above it and reserves both heights as scroll padding.
- Dashboard preferences are version 2. Section ids: `profile`, `search`, `featured`, `discover`, `favourites`, `utilities`, `recent`, `useful-links` (`featured` always renders Music before Media Tools). `cleanPreferences` migrates older data once: an untouched legacy default becomes the new default; a customized layout keeps its order and visibility, with the obsolete `modules` section replaced in place by featured → discover → utilities carrying its visibility. Unknown/duplicate ids are dropped; favourites, recents and search history are untouched.
- Home cards use opt-in Reanimated press feedback and a capped staggered entrance that follows saved dashboard section order. Entrances wait for dashboard preferences and do not replay during normal Home rerenders or tab navigation. The floating tab indicator measures each tab and follows Expo Router's active route.
- Home interaction haptics use Expo Haptics and default to enabled. `InteractionPreferencesContext` persists the toggle in AsyncStorage and follows the operating-system reduced-motion setting; reduced motion disables entrance/press transforms and snaps the tab indicator. No haptic permission is requested.
- **Weather & Astronomy (`/weather-astronomy`):** Open-Meteo weather forecasts, Open-Meteo geocoding, saved locations, Suncalc sunrise/sunset/twilight and lunar calculations, Myanmar lunar integration, units, and optional local reminders.
- **Everyday Tools (`/everyday-tools`):** currency conversion defaults to 1 USD with visible MMK, JPY, NZD, SGD, and THB comparisons, plus provider caching and custom rates; the module also includes an offline GeoNames-derived World Clock city catalog, DST-aware timezone conversion, meeting planning, and independently clearable local settings.
- **Health & Lifestyle (`/health-lifestyle`):** offline adult BMI and calorie/macronutrient estimates, optional profile, explicitly saved calculation history and trends, settings, and bilingual help. Calculators are intended for adults 18 and older and provide educational estimates, not diagnoses or personalized medical advice. Pregnancy/breastfeeding targets and targets below 1,500 kcal/day are suppressed; the latter is an app display rule, not a medical safety threshold.
- **Offline AI Assistant** runs GGUF models locally and provides streamed chat, searchable history, model management and generation settings. See [Offline AI Assistant](#offline-ai-assistant).
- **Media Tools (`/media-tools`):** Android-only yt-dlp YouTube metadata/format extraction and authorized downloading, plus direct HTTPS audio/video downloads, a device-local queue/library, and offline playback. The home screen is a dashboard (`MediaToolsHome` with `MediaDownloaderHeroCard`, `DownloadManagerSummaryCard` and `MediaDashboardTile`): a contrasting Video Downloader hero card, one unified Downloads card, and a compact Video Player row. The Downloads card shows the downloaded file count/storage and an outstanding-job count; while jobs are outstanding it also shows the current title, status, animated real progress, speed (only when measured) and how many more remain, and opens the Queue tab (otherwise the Library tab). Settings and Help live in the flat header's icon actions. Derivations are pure helpers in `utils/media-tools/dashboardStats.ts` and `downloadsView.ts`; a completed download's size total is withheld when any file size is unknown.
- **Downloads (`/media-tools/downloads`):** `components/media-tools/downloads/DownloadsScreen.tsx` combines the former Download Manager and Downloaded Media screens into Library (default), Queue and History tabs, selectable with `?tab=library|queue|history` (`/media-tools/library` redirects to the Library tab; notification deep links open Library on completion and Queue otherwise). The flat header has a collapsible per-tab search and a contextual overflow menu (Library: select files; Queue: Pause all/Resume all when more than one job is eligible; History: Clear history; plus Settings and Help). A compact contrasting storage card shows the real downloaded total and file count (no capacity bar) and a New Download button. Library: All/Video/Audio chips, sort popover (newest/oldest/name/size; unknown sizes last), grid/list toggle (filter/sort/layout persisted in AsyncStorage key `media-tools.library-preferences`), compact rows or two-column tiles with deterministic media-type artwork (no stored thumbnails, no network), a `MusicActionSheet`-based sheet (Play, Open with, Share, Rename, File details, Delete from device), and long-press multi-select with select/deselect all, single-file share and confirmed batch delete (failures stay selected). Rename always keeps the original extension. Queue: outstanding jobs grouped Active/Waiting/Queued/Paused with queue position, determinate progress or an indeterminate indicator, measured speed/ETA only, and pause/resume/cancel driven by native capability flags (status-based rules on the iOS/web JS queue). History: Completed/Failed/Cancelled chips, Today/Yesterday/Earlier groups, retry, error details and per-record removal. Pure derivations live in `utils/media-tools/downloadsView.ts`.
- **Video Downloader (`/media-tools/downloader`):** `components/media-tools/MediaDownloader.tsx` is a compact flow (link card → analyze → source summary, media preview, Video/Audio segment, quality grid, Advanced options, file-name row, sticky download bar) built from `components/media-tools/downloader/`. Presentation grouping and selection are pure helpers in `utils/media-tools/formatGroups.ts` and `downloadSelection.ts`: formats are grouped by resolution or bitrate+codec for display only (every `formatId` stays reachable through the variant sheet), Auto picks by codec compatibility then container then size, advanced options are derived from formats that exist, and the output extension is MKV when a video-only stream is merged. Analysis and submission results are guarded so stale responses cannot replace newer ones; downloads go through the existing `enqueue`/`enqueueYoutube` and are reported as queued, never completed.
- **Music (`/music`):** scans the device's local audio library, with search, sorting, filters, favorites, grid/list views, queue controls, and playback options. On Android it requests audio-library access; audio can continue in the background. Missing or placeholder artist names are looked up in MusicBrainz only after the user starts playback for that track. Only title, duration, and an album name when available are sent; local paths and URIs are never sent. The music area also includes local playlists, listening Insights and history, rule-based smart playlists, playback visualization, and a year-by-year Wrapped summary. Playlists are stored in SQLite and keep metadata snapshots so unavailable files can be identified; M3U import/export supports local `file://` and `content://` URIs, and imported files are limited to 2 MB. Smart playlist rules evaluate against the current local library and recorded listening history; genre filters only work if the device supplies genre metadata.
- Music presentation separates display metadata and deterministic fallback artwork from raw track paths and identifiers. The library card and compact mini-player remain presentation-only; centralized audio state in `AudioPlayerContext` remains the source of truth.
- Music library and player transitions use shared motion tokens and honor the global motion mode and system reduced-motion setting. Artwork defaults to the user-selectable Vinyl Record presentation (Static is the only alternative), with style choices stored locally; playback-position updates remain isolated from library rendering.
- Library track action sheets provide Play Next, Add to Queue, Add to Playlist, Track Details, AI metadata actions, and a separate destructive Delete from Device group. Deleting first shows a native confirmation, then permanently deletes the actual file (`services/music/trackDeletion.ts` via expo-media-library's MediaStore delete flow, which raises Android's system confirmation for files the app does not own; files owned by Media Tools are deleted through the download manager so its row/native job clear too), verifies the asset is gone, and only then removes the track from the library cache/favourites, regular playlists, the playback queue (a deleted current track advances via `AudioPlayerContext.removeTrackForDeletion`; repeat-one is not carried onto the replacement), AI overrides/tagging records, the artist cache, and Media Tools records. Cancelling either confirmation changes nothing, and listening-history rows are preserved. Smart playlists re-derive from the remaining library automatically. Track Details include available file metadata plus per-track play count and last-played time from the local playback-history database.
- The expanded player visualizer supports spectrum bars, symmetric spectrum, circular spectrum, and a minimal waveform derived from sampled PCM frames. The visualizer display uses the same square dimensions as artwork. Battery Saver and High Quality are configured in Player Settings, with High Quality as the default. Sampling pauses when the visualizer is not visible or playback is stopped.
- English Android emulator screenshots of the music library player and expanded player overlay, in paused and playing states, are stored in `screenshots-english/music/music-player.png`, `music-player-playing.png`, `music-player-overlay.png`, and `music-player-overlay-playing.png`.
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
| `/media-tools`                        | Media Tools module hub |
| `/media-tools/downloader`             | Direct HTTPS and authorized YouTube download setup |
| `/media-tools/downloads`              | Unified Downloads: Library, Queue and History tabs (`?tab=`) |
| `/media-tools/library`                | Redirect to the Downloads Library tab (legacy links/favourites) |
| `/media-tools/player`                 | Offline video playback |
| `/media-tools/settings`               | Download preferences and storage information |

The route layouts and screens live under `app/`; Expo Router derives navigation from this directory. The `(tabs)` group is a file-system organization group omitted from public route paths; its home and settings screens appear as the two app tabs.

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
- On Android, `modules/media-downloader/.../download/NativeDownloadManager.kt` is the single authoritative execution owner: a serialized single-threaded queue with a typed state machine (`queued/preparing/downloading/paused/waiting_for_network/interrupted/recovering/processing/finalizing/completed/failed/cancelled`), persisted in the native `media-download-queue.db` job store. A `dataSync` foreground service keeps transfers eligible in the background/screen-locked state, WorkManager plus a boot receiver and a connectivity callback recover eligible interrupted jobs, and native notifications expose working pause/resume/cancel/retry actions without JavaScript. Direct HTTPS transfers stream to app-private `files/media-downloads-partial/<id>/media.part` and resume only with validated Range/Content-Range/ETag/Last-Modified responses (a `200` to a Range request restarts instead of appending). Automatic retries are bounded (default 3, exponential backoff; network waits do not consume attempts), Wi-Fi-only is a native constraint, and paused jobs never auto-resume. YouTube transfers run in a stable per-job directory so yt-dlp `.part`/fragment checkpoints survive; pause/cancel are cooperative via the Python progress hook and unavailable mid-FFmpeg-processing. Completion is recorded only after MediaStore publication.
- `contexts/DownloadManagerContext.tsx` is command/UI synchronization on Android (configure settings/language, enqueue/pause/resume/cancel/retry, mirror native `downloadJobChanged` snapshots, reconcile on foreground/init) and keeps the previous JS queue on iOS/web. `services/media-tools/mediaDatabase.ts` (`media-tools.db`) is the presentation/library record synced from native snapshots; it stores provider, format, validators, retry checkpoints, capability flags, completion URI, playback position and a `history_hidden` flag. Library and History are independent views of the same rows: the Library is every `completed` row with a file URI, History is every terminal row whose `history_hidden` is 0. Legacy JS-queue records without a native job are migrated by native enqueue at init; their old cache partials are not adopted.
- Android downloads are published through the scoped MediaStore Downloads collection under `Downloads/Super App` with pending publication (publish → persist URI → clean partials); the library stores metadata and a `content://` URI, not media bytes, in SQLite. Clearing history deletes failed/cancelled records (and completed records without a file), only hides completed records that still have a file (they stay in the Library), never touches outstanding jobs, and removes terminal native job records whose cleanup deletes partial files only. Removing one record from History works the same way. Deleting a library item explicitly removes its MediaStore entry (iOS: the cached file) and its record. On iOS, direct downloads use temporary cache storage and can be exported to Files from the share sheet. Android 10+ uses MediaStore without broad storage access; older Android versions request legacy write permission.
- Offline video (`/media-tools/player?id=`, `components/media-tools/player/`) is a dark cinematic surface in both themes (`theme/cinemaTokens.ts`; the root `RouteSafeArea` in `app/_layout.tsx` paints the safe-area strips and uses light status-bar icons while a video is open). `VideoPlayerHost` owns one `expo-video` player (`useVideoPlayer(null)`), preferences, full screen/lock, the sleep timer and window brightness; `VideoSession` (keyed by video id) owns per-video state and loads files with `replaceAsync`, so More videos/Next video switch in place via `router.setParams({ id })`. Portrait: compact header (Back, title, ⋮ More actions), the video at its aspect ratio on black, a display title (extension/underscores removed; the file is never renamed), metadata chips, a quick-action row (Restart, Loop, Mini player when PiP is supported, Share, More) and More videos (newest other downloaded videos; View all opens Downloads → Library with `?filter=video`). Controls (`VideoControlsOverlay`) auto-hide after 3 s while playing (kept for paused, scrubbing, open sheets and screen readers) with native CSS gradient scrims, explicit ↶10/10↷ buttons and a toolbar (speed, CC only with subtitle tracks, settings, PiP, Fit/Fill in full screen, full screen). `VideoProgressBar` alone subscribes to `timeUpdate`, interpolates progress, grows the scrubber while seeking, seeks on release and toggles elapsed/remaining time. `VideoGestureLayer` handles single tap, accumulating double-tap ±10 s with haptics, long-press 2× (never saved), and in full screen left/right vertical swipes for brightness/player volume, horizontal swipe seek and pinch Fit↔Fill; all except single tap obey the Gesture controls setting and the full-screen lock (Unlock is revealed by a tap, Back, or permanently with a screen reader). Settings and More actions are in-screen sheets (`CinemaSheet`, not native modals): speed 0.25–2×, aspect, subtitle/audio tracks only when the file exposes them, repeat (native `loop`), sleep timer (15/30/45/60 min or end of video), gesture controls and auto-play next (off by default, 5 s cancellable countdown). More actions: Open with, Share, Playback settings, File details, Rename, Delete (playback is stopped and the source released before deletion); rename/details dialogs are shared with the Library (`downloads/MediaFileDialogs.tsx`). Completion order is end-of-video sleep → repeat → auto-next → completion overlay (Replay, Next video, Back to library). Resume shows a 5 s in-video toast with Start over; missing-file, unsupported-format and playback-error states render inside the video. Preferences persist in `media-tools.video-preferences` (the earlier `media-tools.video-playback-rate` is still read as a fallback). Brightness uses the serialized `createScreenLightBrightness` writer and is restored on blur, background and unmount (Android then returns to system brightness). Position persistence, blur/background pausing (not in PiP), the one-time shared-audio pause and the picker without an id are unchanged. Not implemented: Zoom (beyond Fill; Android SurfaceView ignores view transforms), system-volume control and an orientation setting (would need new native dependencies), and scrub thumbnails. Pure helpers live in `utils/media-tools/videoPlayback.ts`.
- Playing downloaded audio (Library/History) starts it in the shared `AudioPlayerContext` and opens `/music?player=expanded`; `MusicPlaybackOverlayContainer` expands the existing player once and clears the parameter.
- YouTube formats, metadata and stream sizes are shown only when yt-dlp returns them. Direct-file providers do not necessarily expose thumbnail, title, author, duration, resolution, or size metadata. Playlists, transcoding/audio conversion, inbound Android share-intent reception and custom destination selection remain unimplemented. Use only content the user is authorized to save.
- The native bundle includes GPL-3.0 youtubedl-android/FFmpeg components. Review the exact FFmpeg build configuration, third-party notices and GPL distribution obligations before public distribution. A locally built arm64 debug APK measured about 126 MB; this is not a release-size measurement and indicates APK-size optimization still needs evaluation. No backend, account credentials or browser cookies are used.

```mermaid
flowchart TD
    Entry["expo-router/entry"] --> Root["app/_layout.tsx"]
    Root --> Shell["Gesture Handler and Safe Area"]
    Shell --> Theme["ThemeProvider + InteractionPreferencesProvider"]
    Theme --> Providers["User, language, radio filters, favourites, audio, feature preferences, weather, AI"]
    Providers --> Router["DownloadManagerProvider + Expo Router Stack"]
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

The mini-player opens on a tap or an upward pull. Gesture Handler processes pan updates on the UI thread, and Reanimated follows the drag and settles using release direction, velocity and travel distance. A downward pull collapses the sheet when expanded content is at the top; the inner native scroll gesture can continue scrolling before the sheet takes over. A stable content height and a crossfade between controls prevent layout jumps during the gesture. The sheet keeps a fixed expanded height inside a clipping host and slides with a `translateY` transform, so drag and spring frames never re-run layout. Expanded-only work (visualizer handoff, vinyl rotation, title marquee) starts only after the expand spring settles.

The collapsed player is a premium mini-bar (`components/music/miniPlayerLayout.ts` owns its geometry): full width, docked flush on the safe-area line with only its top corners (22dp) rounded and its own elevation, so it reads as a separate surface from library cards. It has a centered drag handle (tap to expand), 52dp artwork (tap to expand), a NOW PLAYING/PAUSED status label, marquee title, secondary-text artist, a filled accent Play/Pause circle, a secondary Next button, and an always-visible thin progress bar with a muted track. Its surface comes from semantic theme tokens (`miniPlayerBackground/Foreground/SecondaryText/Accent/OnAccent/ProgressTrack/Handle`): a dark contrasting card in light themes and an elevated warm card in dark themes, never colors taken from a reference image. The sheet's own surface is transparent while collapsed and fades in with the expanded content, so expanding crossfades the floating card into the full player without animating layout properties. The library list reserves bottom space from the same layout module (card height + margin + safe-area inset).

`MusicPlayerProgress` reads playback position independently of the rest of the overlay. It interpolates normal forward updates and snaps on track changes, backward seeks and large jumps. Motion preferences control the spring and interpolation. Artwork can occupy the visualizer area while sampling is inactive.

The player sheet is a single flat surface (no nested framed containers). With Balanced/Expressive motion and a track that has artwork, a low-opacity blurred copy of the artwork sits behind the expanded content; Performance/None/reduced motion use the plain theme surface. Track actions and the playback queue share `components/music/MusicActionSheet.tsx` (fading backdrop, spring-settled sheet, grouped rows). Vinyl artwork coasts to a stop when playback pauses and resumes from its current angle. The visualizer uses fast attack/slow decay smoothing and eases bars to idle on pause. Insights/Wrapped use `MusicChartColumn` (staggered reveal of real data) and UI-thread count-up text for plain counts. `SearchBar variant="filled"` is the theme-aware, focus-animated music search field; Radio keeps the default variant.

### Music library header and toolbar

`BackBtnWithTitle` is the shared flat page header (no container background, border or shadow) with back, a single-line title, and an optional right action group; the Music library passes Search, Playlists and Insights icon actions through `rightElement`, and the old full-width Playlists/Insights buttons are gone from the library page (they remain on the Playlists, Insights and Wrapped screens via `MusicPageNav`). Search is collapsed by default: tapping the header icon expands a `SearchBar` (height/fade via Reanimated, auto-focused) with a close action; closing clears the query and dismisses the keyboard while other filters stay intact, and the library list is never remounted. The compact toolbar stacks the live song count over an interactive sort label that opens `MusicSortMenu` (a single-column anchored dropdown in a transparent Modal: measured anchor position, opens below or flips above when short of space, internal scrolling, no screen dimming, outside-tap/Android Back dismissal, checkmark + accent row for the selected option, and focus returned to the sort control on close) and right-aligns icon actions (favourites, AI Smart Tagger, filter with an active-filter badge, and the sliding grid/list segment). The count area doubles as the library selector: tapping it opens `MusicLibrarySelectorPopover` (same `AnchoredPopover` shell) with All songs, Favourites, every user playlist (artwork or fallback icon, name, track count, selected checkmark; internally scrollable), and Create/Manage playlist actions. Selection lives in `useMusicLibrary` (`MusicLibrarySelection` = all | favourites | playlist id) and feeds the pipeline library -> selected collection -> search/filters -> sort -> visible tracks, so the toolbar count is the visible count while popover counts are each collection's total. A deleted selected playlist falls back to All songs, the label follows renames, and switching never touches the playback queue. The filter icon opens `MusicFilterPopover` (same `AnchoredPopover` shell as the sort menu, never both at once): a mutually exclusive Any/15 sec/30 sec minimum-duration segment with a sliding indicator, a compact Hide-recordings switch, a Reset action disabled when nothing is active, and an active-count footer. Duration is one value (`minimumDurationSeconds`) plus `hideRecordings` in `MusicLibraryFilters`, persisted under `music-library-filters-v1` (hydrated before saving; the pre-persistence in-memory defaults - both duration boxes on, recordings hidden - are the migration target) and counts as one criterion, so the badge shows 0-2. Toolbar icon and search animations honour the music motion preferences; the song count fades on change, favourites bounce when enabled, and the AI sparkle pulses briefly on press.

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

- `app/_layout.tsx` initializes localization and audio mode. Its shell is `GestureHandlerRootView` → `SafeAreaProvider` → `ThemeProvider` → `InteractionPreferencesProvider`; the app content then nests user, language, radio country/language filters, station favourites, audio, feature preferences, Weather & Astronomy, and AI Assistant providers.
- `DownloadManagerProvider` wraps the Expo Router stack, keeping download queue state available while navigating. `MusicPlaybackOverlayContainer` is mounted once beside the safe-area/router content and remains the shared music-player surface. The root `/` route waits for user state initialization before replacing to `/start`.
- Feature discovery and personalization are centered on `features/featureRegistry.ts`, `FeaturePreferencesContext`, and `features/featureSearch.ts`. `HomeScrollContext` is scoped to the tabs layout; `InteractionPreferencesContext` owns persisted haptic/motion preferences and the live system reduced-motion state.
- `contexts/AudioPlayerContext.tsx` owns the `expo-audio` player and exposes playback controls and track state. Track metadata is persisted with AsyncStorage. Local music supports seeking; radio streams do not.
- **Persistent music session** (`services/music/playbackSession.ts` pure model/validation/restore plan/write serializer; `services/music/playbackSessionStore.ts` AsyncStorage + MediaLibrary adapter; keys `music.playback-session.v1` and `music.playback-session.remember`). `AudioPlayerContext` remains the owner: it checkpoints a versioned record (unique sanitized tracks with MediaStore IDs, queue and unshuffled order as indexes, current index, position/duration from the native status, shuffle, repeat, `playbackRate: null` because speed is not supported, `updatedAt`) every 5 s while playing, on pause/seek/stop, on track/queue/shuffle/repeat changes, and on every AppState background transition and provider unmount (no reliance on termination callbacks). Writes are serialized and coalesced to the latest snapshot; a clear always wins over earlier saves. Queues over 500 tracks are stored as a 500-track window around the current track. On launch (Android/iOS only) the context restores paused: it validates files by MediaStore asset ID first (renamed files resolve to their new URI; filename-derived titles are refreshed unless metadata is overridden), drops missing tracks keeping order, replaces a missing current track with the next (else previous) available track from 0:00, restarts a track saved within 2 s of its end, loads the queue into the existing playlist player and seeks once it is loaded. The saved position is shown immediately (no 0:00 flash). Any explicit playback action wins over the async restore; restore never runs when the queue is already populated, when the last played item was radio, or while the visualizer player is active; it only loads the idle playlist player paused, so it never starts or interrupts radio or video. Missing audio-library permission keeps the session and retries the restore when the app returns to the foreground. Corrupted records are discarded. A restored paused session creates no history event or listening time (`isCountableListenStatus`), starts no artist lookup/AI tagging/visualizer sampling, and shows no lock-screen notification until Play. Player Settings → **Remember playback session** (default on) disables future saves and clears the stored record without interrupting playback; Settings reset (`clearCurrentStation`) also clears it.
- `MusicPlaybackOverlayContainer` is mounted once above the router stack and shown only on `/music` routes. The player sheet accounts for the device's top and bottom safe-area insets.
- `services/music/musicDatabase.ts` initializes the local `music-library.db` SQLite database. Playlist metadata/tracks, saved smart-playlist rules, and playback sessions are stored there. `playlistStore.ts`, `smartPlaylistStore.ts`, and `playbackHistoryStore.ts` contain the focused persistence and query operations.
- **AI Smart Tagger** (`services/music/ai-tagging/`, `components/music/ai-tagging/`, `hooks/music/useMusicTagging.ts`, root `contexts/MusicTaggingContext.tsx`): metadata correction inside the Music Player using the existing AI Assistant GGUF/`llama.rn` engine — no second inference engine and no separate feature route. `filenameNormalizer.ts` performs deterministic cleanup (`Artist - Title`, track numbers, underscores, bitrate/quality/download tags, timestamps, media suffixes; meaningful `(Live)`/`(Acoustic)`/remix and featured artists preserved) and single-track Fix/Regenerate always generate with the AI model first, while batch organize shortcuts reliable deterministic cleanup and falls back to it when generation fails or no model exists. The canonical order is `Artist - Song Title`: reversed `Song Title - Artist` filenames are swapped when the right side matches a locally known artist, deterministic and AI suggestions store the title itself in combined `Artist - Song Title` form (idempotently via `combineArtistTitle`), and manual-edit drafts are prefilled the same way. `musicTaggingPrompt.ts` supplies a dedicated system prompt plus only filename/title/artist/album/duration, an optional verified lookup artist, and a bounded known-artist candidate list; filenames are treated as untrusted data. `musicTaggingValidator.ts` strictly validates one compact JSON object (fences tolerated for extraction, unexpected/missing/overlong fields rejected, max 2 attempts, 120 s timeout). Generation goes through `generateTaggingText` on `AIAssistantContext`: same `AssistantActivity` exclusivity as chat, dedicated `GenerationController`, temperature 0.1, 384 output tokens, thinking disabled; the tagger model is loaded once per run via the existing `loadModel`, falling back to the active/preferred installed model, and busy/no-model states are surfaced (no-model links to `/ai-assistant/models`). The sheet shows a prominent model-status card with an explicit state (`checking` → `ready` with the model name, or `loading`/`none` with guidance, visible in single-track and organize modes including after applying): the model list is re-read fresh from `ModelManager` on sheet open and kept in the tagger hook (never a stale empty snapshot), the run is marked active and yields to the UI before native model initialization so loading feedback paints first, cancellation works during the load phase, and pending cards show spinners — generation chunk callbacks never set React state, keeping library rendering smooth. There is no multi-select/auto-apply selection UI: each track shows its single best suggestion with per-card Apply/Reject/Regenerate (auto-apply only applies in the background when the user explicitly disabled approval, and only confident suggestions). Metadata resolution priority: user-approved override > existing library metadata (including conservatively matched artist lookup) > deterministic filename extraction > AI suggestion > filename/unknown; the preserve-reliable policy prevents AI from replacing reliable values. Overrides live in `music_metadata_overrides` (keyed by track URI, with first-seen originals and an input fingerprint of URI+metadata+model+prompt version so stale suggestions never apply to a moved/renamed track) and tagging runs in `music_tagging_records`; both are created by the additive `CREATE TABLE IF NOT EXISTS` schema, and interrupted pending/processing records are marked failed on startup instead of auto-resuming. `useMusicLibrary` resolves overrides centrally (search/sort/grouping/cards all reflect corrections while the cached scan keeps originals), applies also sync `music_playlist_tracks` snapshots, and `AudioPlayerContext.updateTrackMetadata` updates queue/current/lock-screen display without reloading playback. Settings (`smartTaggerSettingsStore.ts`, AsyncStorage) default to enabled with approval required, auto-apply off, album prediction off, skip-previously-corrected on, external verification **on** (online-first: unknown artists are verified through the existing lookup service before generation and supplied to the prompt; offline it fails gracefully and AI tagging continues), and background processing off (closing the sheet cancels a run unless enabled; inference still never resumes after restart). “Fix Metadata with AI” always runs the model (`forceAi`), so the first suggestion matches Regenerate quality; batch organize uses deterministic cleanup for reliable tracks and the model otherwise. Organize verification reports per-track progress and honors cancellation, concurrent runs are rejected, and results render capped (50 cards + Show more, skipped tracks summarized) because the sheet body is a plain ScrollView. The Selected-tracks picker reuses `MusicLibraryControls` plus the shared `sortMusicTracks`/`filterMusicTracks` utilities extracted from `useMusicLibrary` (identical search/sort/filter rules; favourites are registered from the library page), rendering capped plain rows with artwork and checkboxes — never a VirtualizedList inside the sheet ScrollView. The organize dialog uses icon scope cards with descriptions, the model-status card, and a prominent Start action. Audio files and embedded tags are never modified; historical play events keep their at-play-time snapshot names while new plays use corrected metadata. Resolved override tracks are marked `metadataOverridden`, and `getMusicDisplayTitle` shows their stored `Artist - Song Title` verbatim in library cards and track details (filename-derived titles keep the existing formatting). The library list footer shows a spinner with “Loading more songs…” while scanning or more pages remain, and an “All N songs loaded” end state at the true end of the list.
- `contexts/AudioPlayerContext.tsx` records local-music play sessions, listened-time deltas, completion/skip/pause outcomes, and serializes database writes. The latest roughly 15 seconds of listened time can be lost if the process terminates abruptly. `/music/insights` offers period summaries and recent history with a clear-history action; `/music/wrapped` filters aggregate metrics to the selected calendar year.
- `/music/playlists` supports create, rename, delete, duplicate, multi-track add/remove, drag reorder, custom covers, queue/Play Next, playback, and M3U import/export. Files missing from the scanned library remain as metadata snapshots and are excluded from playback until available. Playlist tracks are sorted manually by default; optional title/artist sorting also changes play/export order. Built-in smart lists are computed from local library/history data; custom rules can filter by artist, available genre metadata, duration, recent-addition age, and recorded play count. When no playlists exist, both Add-to-playlist pickers (track actions and player overlay) show `CreatePlaylistEmptyState` — animated icon, explanation, and an inline name-validated create form (same 60-char rules as the manager) that creates the playlist and adds the track in one step; the Playlists screen empty state carries the same prominent Create CTA. The playlist Add-songs picker (`PlaylistTrackPicker`) reuses the library's `MusicTrackCard` in selection mode (`isSelected`/`hideMoreActions`: selected highlight + check badge, no press spinner or ⋯ menu, favourites still toggleable), so it looks and behaves exactly like the music list.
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
- `contexts/AIAssistantContext.tsx` owns the single active model, generation controller, settings, model records, and conversation state. It also exposes `generateTaggingText`/`stopTaggingGeneration` for the Music AI Smart Tagger: a dedicated controller on the same engine, serialized by the same activity lock, with bounded low-temperature, thinking-disabled parameters that do not modify chat settings. `services/ai-assistant/inference/` isolates `llama.rn` behind `InferenceEngine`; `StreamNormalizer.ts` normalizes delta/cumulative callbacks and `ReasoningParser.ts` incrementally separates `<think>`/reasoning blocks from the visible answer. `services/ai-assistant/persistence/` owns the versioned `ai-assistant.db` schema and repositories. `services/ai-assistant/models/` handles the pinned catalog, checksum validation, resumable foreground downloads, custom imports, and safe deletion. Download resume state is local; transfers pause when the app backgrounds and do not run as an Android background worker. `services/ai-assistant/tools/` exposes only allowlisted local handlers and records execution state; tool calls remain model-gated and no arbitrary code or filesystem command is accepted.

Most UI should follow the existing patterns: use `ThemedView` / `ThemedText`, shared components from `components/`, and the `@/` alias for project imports. The shared button system is defined by `theme/buttonTokens.ts`: use `CustomButton` for text actions (`primary`, `secondary`, `tertiary`, `outline`, `subtle`, or `destructive`), `IconButton` for icon-only actions, `CommonButton` for icon-and-label tiles, and `HeaderActionButton` for header actions. `PressedButton` is the low-level press-animation and haptics primitive for specialized surfaces, not the default app action API. Shared controls expose consistent size, loading, disabled, selected, and pressed states; interactive targets must be at least 44 px and icon-only actions need localized accessible labels. Icon-only controls default to a transparent treatment with themed pressed feedback; reserve a filled surface for standalone actions that need one. Keep sliders, checkboxes, segmented selectors, drag handles, inline links, and full-screen touch surfaces specialized. When adding user-visible strings, update both locale resources in `locales/en-US/translation.json` and `locales/my-MM/translation.json`.

### UI and logic separation

- Keep components focused on rendering and coordinating interactions. Put domain rules, transformations, and calculations in focused utilities or services with typed inputs and outputs.
- Avoid expensive calculations, full-data scans, and I/O in render paths. Load only the data needed by the visible screen; use memoization to avoid repeated work, but do not treat it as background execution.
- For substantial asynchronous work, yield in bounded batches, provide loading feedback, and cancel or ignore stale work when the screen or inputs change. Use worker/native execution for CPU-heavy work when profiling justifies it.
- Cache deterministic calculations with stable keys and bounded growth. Test extracted logic and preserve behavior at the component boundary.
- Myanmar Calendar example: `components/calendar/MyanmarCalendarScreen.tsx` coordinates the separate month, year, today, conversion, and events views, while `utils/myanmarCalendar.ts` and `utils/myanmarHolidays.ts` contain conversion and holiday logic. Today-view upcoming holidays load asynchronously, checking dates in bounded batches rather than building multiple full-year lists during render.
- The calendar uses `theme/calendarTheme.ts` for calendar-only light/dark heritage colors. `CalendarHeritageHeader`, `CalendarSettingsModal`, and the memoized month grid own presentation and local display preferences; they must not alter Gregorian/Myanmar conversion behavior. Settings include week start, astrology, grid density, heritage artwork, lunar icons, and observance markers.
- The Holidays tab uses `components/calendar/HolidaysView.tsx` for loading, year navigation and rendering. `getMyanmarHolidaysAsync()` owns year preparation, yields in bounded 30-date batches, caches completed results and cancels stale year-change work.
- Holiday resolution (`utils/myanmarHolidays.ts`) separates official declarations from calculation. Bundled, source-documented year datasets in `data/myanmar-calendar/officialHolidays.ts` (types in `holidayTypes.ts`; 2024–2027, each record with id, EN/MY names, inclusive date-only range, category, status `confirmed`/`provisional`, source id and last-verified date) are authoritative for public-holiday status in their years and supersede the calculated occasions they cover (`observanceIds`). Fixed national days and mycal lunar occasions (full moons of Tabaung/Kason/Waso/Thadingyut/Tazaungmon, National Day, Karen New Year, Thingyan) are `provisional` public holidays only in years without a dataset and `calculated` observances otherwise; extended periods and separately announced days (Eid, Deepavali, Chinese New Year) are never invented. Waso full moon is taken from Second Waso in watat years. Dates are `YYYY-MM-DD` Myanmar civil dates expanded with JDN arithmetic. Overlapping occasions are all kept; `groupHolidays` merges multi-day periods and `countPublicHolidayDays` counts unique dates. Update a year by editing its records; the resolver needs no change.
- Day presentation: `utils/myanmarCalendarClassification.ts` picks a cell tone by priority (public → provisional public → Sabbath → Sabbath eve → festival → personal event → normal) and keeps all markers; tokens are `dayTones`/`accents` in `theme/calendarTheme.ts`. `components/calendar/CalendarDisplayContext.ts` provides palette, highlight toggles, numeral preference and motion duration to all calendar views. Month view: compact segmented navigation, Today shortcut beside month navigation, RNGH horizontal pan (fails on vertical movement), directional slide, semantic cells with icon markers, today (gold) and selected (dark ring + bar) outlines that keep the occasion background, selected-date details and Important Dates (`utils/myanmarCalendarAgenda.ts`). Highlight toggles persist in `myanmar_calendar_highlights_v1` (seeded from the legacy `myanmar_calendar_observances` switch); numerals in `myanmar_calendar_numerals`. Personal events keep their AsyncStorage shape plus an optional `notificationId` so edits/deletes cancel reminders.
- `gregorianToMyanmar` labels Tagu/Kason days more than 200 days after that Myanmar year's New Year Day as Late Tagu/Late Kason (mycal names them plain Tagu/Kason, which made reverse conversion ambiguous).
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
│   ├── home/                         # Home header, search, hero cards, Discover, toolbox, mini-player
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
│   ├── settings/                     # Profile, appearance, language, and motion settings
│   └── *.tsx                         # Shared themed controls and layout primitives
├── contexts/                         # App-wide user, language, audio, download and feature state
├── features/                         # Central feature registry, search, navigation, and preferences
├── hooks/                            # Shared hooks and AI model/chat lifecycle
├── services/                         # AI inference and persistence, music and other feature services
├── modules/
│   ├── gradle-memory/                # Android Gradle memory configuration plugin
│   └── media-downloader/             # Local Android Expo module and config plugin
├── tests/                            # Focused Node tests for feature and domain logic
├── docs/
│   ├── myanmar-calendar-algorithm.md # Calendar algorithm and correction notes
│   └── offline-ai-assistant/         # Assistant architecture, model, tools and evaluation notes
├── data/
│   ├── ai-assistant/                 # Bundled model catalog metadata
│   └── everyday-tools/               # Currency metadata and offline city catalog
├── screenshots/                      # Burmese Android emulator UI references, grouped by feature folder
├── screenshots-english/              # English Android emulator UI references, grouped by feature folder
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

## Keeping this guide current

- Treat source, configuration, tests, and focused feature documentation as authoritative. This file is a navigation and architecture index, not a release log.
- For user-visible behavior changes, update the relevant README or feature help. Keep algorithm-specific details in `docs/`, including the Myanmar calendar and offline AI Assistant guides.
- Check `package.json` and `app.json` before relying on dependency versions, scripts, native permissions, or platform support. Native configuration changes require Expo prebuild and a native rebuild; restarting Metro is not sufficient.
- Use `AGENTS.md` for contribution rules. `npm run lint`, `npm run typecheck`, and `npm test` are the repository checks; tests run through Node's built-in test runner with TypeScript stripping.
