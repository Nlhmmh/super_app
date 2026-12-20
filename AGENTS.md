# AGENTS.md — Super App development handbook

## 1. Mandatory rules

- MUST inspect the affected implementation and its callers before editing. Source code, configuration and tests are authoritative; PROJECT_CONTEXT.md describes intended/current architecture and may lag behind code.
- MUST preserve unrelated behavior, user data, settings, accessibility, localization and platform limitations.
- MUST reuse existing state owners, services, components and design tokens before creating alternatives.
- MUST implement complete behavior, not placeholders, fabricated data or silent fallbacks.
- MUST NOT add a custom native module or manually maintain generated Android/iOS code for a feature unless explicitly requested.
- MUST NOT overwrite user changes, reset Git history, commit, push or perform destructive operations without authorization.
- MUST run relevant, proportionate validation and distinguish verified behavior from assumptions.
- SHOULD prefer the smallest maintainable solution; MAY extend architecture when the requirement genuinely needs it.

## 2. Project orientation

Super App is an Android-first Expo Router application with English (`en-US`) and Burmese (`my-MM`) localization, light/dark themes and local-first data. Documented stack: Expo SDK 58, React Native 0.88, React 19, TypeScript 6, Node >=24.3. Check package.json and lockfile before relying on versions. iOS and web are configured but native Android is the primary target.

Read README.md for setup and commands; read relevant sections of PROJECT_CONTEXT.md for routes, state ownership and module details. Do not load every file or repeat historical notes. Check actual code when documentation conflicts. Paths below are documented repository references; verify existence and signatures before using them.

## 3. Implementation workflow

1. Identify requested behavior, constraints and acceptance criteria. For a bug, trace actual cause and reproduction conditions.
2. Check `git status --short` and locate the route, feature, state owner, callers and relevant tests using targeted searches.
3. Inspect one or two comparable implementations and shared primitives. Check types and public contracts before editing.
4. Decide the smallest complete change, including error, permission, lifecycle and persistence cases. For simple changes, do not produce a long plan.
5. Implement at the correct layer; update affected callers, translations and tests together.
6. Inspect the diff for regressions, stale imports, duplicate logic, race conditions and unintended changes.
7. Run necessary checks. Report actual results and a short manual verification checklist for runtime behavior.

Proceed independently on reversible implementation choices consistent with existing patterns. Ask before changing product semantics, deleting data, adding native dependencies, expanding permissions, or making ambiguous high-impact changes. Do not stop at a proposal when implementation was requested.

## 4. Architecture and placement

```mermaid
flowchart TD
    R[Expo Router routes] --> C[Screen and shared UI]
    C --> H[Hooks and contexts]
    H --> S[Services and persistence]
    H --> U[Pure domain utilities]
    S --> E[Native APIs / external providers / storage]
    C --> T[Theme and localization]
```

| Layer | Responsibility | Avoid |
|---|---|---|
| `app/` | Routes, layouts, navigation and screen composition | Large domain algorithms or duplicate providers |
| `components/` | UI, interaction coordination, feature-specific presentation | Direct heavy computation in JSX |
| `hooks/` | React lifecycle and service/state coordination | Hidden duplicate global state |
| `contexts/` | Shared state with clear ownership | High-frequency updates broadcast unnecessarily |
| `services/` | I/O, databases, provider adapters, orchestration | UI rendering or navigation |
| `utils/` | Typed deterministic calculations, validation, transformations | React dependencies or hidden I/O in pure functions |
| `features/` | Feature registry, discovery, usage and preferences logic | Independent duplicate catalogs |
| `data/` | Bundled catalogs and static datasets | Mutable runtime user data |
| `theme/` | Semantic colors, button and motion tokens | Feature business logic |
| `i18n/`, `locales/` | Translation setup and resources | Hardcoded user-facing strings |
| `modules/` | Existing native integrations | New native modules without explicit approval |
| `tests/` | Behavior, edge cases and regression tests | Tests that only mirror implementation |

Extend existing files when responsibility is unchanged. Create a focused file when a distinct responsibility or reusable logic warrants it. Avoid circular dependencies and reverse dependencies from domain utilities to UI. Follow existing colocated patterns rather than moving unrelated files.

## 5. Repository reference map

| Path | Use |
|---|---|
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
| `services/music/ai-tagging/`       | AI Smart Tagger: filename cleanup, prompt/validation, queue, override + record stores |
| `contexts/MusicTaggingContext.tsx` | Root Smart Tagger sheet host and track-action entry points                             |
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

## 6. TypeScript and React

- Use existing domain types and naming conventions; inspect tsconfig and existing imports before selecting aliases.
- Type external inputs as unknown until validated. Avoid `any`, unjustified assertions, non-null assertions and lint suppressions.
- Use explicit units in names where ambiguous (`durationMs`, `distanceKm`). Keep constants near their domain or in existing shared configuration.
- Keep render pure; use event handlers for user actions and effects for external synchronization.
- Include correct effect dependencies. Stabilize inputs or callbacks where needed; never suppress dependencies to hide a loop.
- Use immutable updates and functional state updates when based on previous state.
- Handle rejected promises and cleanup. Do not use an async function directly as an effect callback.
- Keep derived values derived rather than synchronizing duplicate state with effects.

Illustrative patterns (adapt to existing APIs):

```ts
// Avoid: const count = (payload as any).count;
function readCount(payload: unknown): number | undefined {
  if (typeof payload !== 'object' || payload === null || !('count' in payload)) return;
  return typeof payload.count === 'number' && Number.isFinite(payload.count)
    ? payload.count : undefined;
}
```

```ts
useEffect(() => {
  let active = true;
  void loadData().then(
    result => { if (active) setData(result); },
    error => { if (active) setError(error); },
  );
  return () => { active = false; };
}, [loadData]);
```

The latter ignores stale results; cancel underlying work as well when the API supports cancellation. Ensure `loadData` has stable identity.

## 7. UI, interaction and localization

- Use `ThemedView` and `ThemedText` where existing screens do. Inspect actual props; explicit foreground overrides must retain contrast.
- Use `CustomButton` for standard actions and Cancel/Save groups (`primary`, `secondary`, `tertiary`); `CommonButton` for icon-and-label shortcuts; `IconButton` for icon-only actions; `HeaderActionButton` for header actions. `PressedButton` is the shared low-level press primitive, not a reason to recreate standard buttons.
- Every action button needs visible themed background, accessible role/label, at least 44 logical pixels touch height, and light/dark token colors. Distinguish destructive actions and confirm irreversible operations.
- Reuse `theme/buttonTokens.ts` and `theme/motion.ts`; honor persisted motion modes, system reduced motion and haptic preferences. Avoid animation loops when invisible or inactive.
- Respect safe areas, keyboard, font scaling, scrolling, screen reader order and long labels. Keep modal dismissal and Android Back consistent with existing screens.
- Provide loading, empty, error, retry, disabled and unsupported states as applicable. Do not confuse zero with unavailable.
- Add user-visible strings, accessibility labels, help and errors to both `locales/en-US/translation.json` and `locales/my-MM/translation.json`. Burmese is the fallback. Use existing i18next conventions and interpolation rather than concatenating sentences.
- Use Burmese Unicode; allow wrapping and flexible heights for Burmese labels. Do not truncate essential actions to force English-sized layouts.
- Preserve existing visual identity unless redesign is requested.

## 8. State and persistence decision guide

| Need | Preferred owner |
|---|---|
| Temporary input or modal | Local state |
| Reusable screen lifecycle | Existing hook |
| Shared playback or feature preferences | Existing context |
| Small persistent settings | Existing AsyncStorage store |
| Queryable history, conversations, playlists | Existing SQLite store |
| Sensitive small profile values | Existing SecureStore integration |
| Large media or GGUF | Existing file manager; database stores metadata |
| Derived calculations | Pure utility; bounded cache only when useful |

Initialize persisted data before overwriting defaults. Validate decoded data, preserve unknown/legacy values when appropriate, and version migrations. Serialize conflicting writes and use transactions for multi-record invariants. Keep clear/delete controls scoped to their stated data. Handle missing files and storage failures explicitly. Do not claim SQLite is encrypted. Avoid logging private prompts, health values, credentials or local paths.

## 9. Performance and lifecycle

- Avoid I/O, full-data scans and expensive calculations in render. Compute only visible/required data.
- Memoize expensive stable derivations when justified; memoization does not move work off the JS thread.
- Virtualize long lists, use stable keys and isolate high-frequency playback, sensor and AI streaming updates from unrelated UI.
- Load on demand, bound caches and histories, batch substantial work and yield between batches. Use native/background execution only when supported and justified.
- Throttle display updates separately from measurement or persistence when needed; do not discard important domain events.
- Track ownership of timers, listeners, requests, native resources and subscriptions. Stop or ignore stale work on blur, background and unmount as appropriate.
- Prevent concurrent initialization, duplicate subscriptions, stale async results and overlapping writes. Use existing activity locks and request guards.
- Preserve intentional root-owned background audio. Do not apply foreground-only sensor rules to playback.
- Turn active hardware off on blur/background/unmount. Never restore an active torch after restart.

## 10. Module-specific invariants

Read only the relevant subsection and matching PROJECT_CONTEXT.md section before editing.

### Offline AI Assistant (`app/ai-assistant/`)

- Use existing `hooks/ai-assistant/`, `services/ai-assistant/`, root assistant provider, `useAssistantModels`, `AssistantActivity`, `ModelManager` and `useChatMessages`; locate their definitions before editing.
- Reuse active model and serialize loading/generation/unloading. Check installed preferred file first, then available files. Do not publish stale native load results after navigation or backgrounding.
- Keep composer editable during loading; gate Send on ready model and valid input. Stop must preserve interrupted reply.
- Persist user message and assistant placeholder before generation; queue streaming snapshots and commit final/interrupted output. Avoid duplicate optimistic and saved rows.
- Keep visible answer and model-emitted reasoning separate; preserve scrolling when reading older messages. Bound context/output and handle stop, token exhaustion, reasoning-only and load failures explicitly.
- Validate catalog downloads by size, GGUF header and pinned SHA-256; imports validate header and compute hash. Header validity does not guarantee device compatibility.
- Model files remain app-private; conversations in `ai-assistant.db` are not app-level encrypted. Do not send prompts externally.
- Native `llama.rn` inference requires a compatible development build, not Expo Go. Static tests do not establish inference quality, memory or speed.

### Music and Radio

- `contexts/AudioPlayerContext.tsx` is the single audio owner; do not create another player for downloaded audio. Local music can seek; radio cannot.
- Preserve root playback across navigation and backgrounding. Keep overlay mounted once; isolate progress updates in `MusicPlayerProgress`.
- Keep artwork/metadata presentation separate from raw track IDs and paths. Visualizer sampling stops when hidden or playback stops; preserve quality settings.
- Preserve playlist metadata snapshots for missing tracks; skip unavailable tracks during playback. M3U imports accept local file/content URIs and are capped at 2 MB.
- Artist lookup occurs after playback starts for missing/placeholder artists; never transmit local paths. Preserve confidence checks, rate limits, successful-match cache and provider backoff.
- AI Smart Tagger (`services/music/ai-tagging/`, `contexts/MusicTaggingContext.tsx`) reuses the AI Assistant engine through `generateTaggingText` on `AIAssistantContext` — never add a second inference engine, model load, or concurrent generation. The AI suggestion is generated first when a model is installed (deterministic filename cleanup is supplied as a candidate/fallback, and online artist verification precedes generation when that setting is on); never apply unvalidated model output. Approved corrections are stored only as `music_metadata_overrides` keyed by track URI; never rename files or rewrite embedded tags. `useMusicLibrary` is the central override-resolution point — do not duplicate override logic in cards, playlists or the player. Suggestions are fingerprint-guarded (URI + metadata + model + prompt version), persisted incrementally, and interrupted records are marked failed on startup rather than auto-resumed.
- Use Radio Browser and bundled `utils/additionalStations.ts` records; preserve assigned fallback artwork and `themelo-` IDs. Keep Burmese mode free of international filters. Guard overlapping pagination requests.

### Media Tools

- Root `DownloadManagerProvider` and `contexts/DownloadManagerContext.tsx` coordinate UI and commands. On Android the native manager in `modules/media-downloader/.../download/` is the single authoritative execution owner (serialized single-threaded queue, foreground `dataSync` service, WorkManager recovery, native notifications, `media-download-queue.db` job store). The JS `media-tools.db` is a synchronized presentation/library record. Never run a second JS queue on Android; iOS/web keep the existing JS foreground queue. Reconcile native snapshots on init/foreground; unmounting or backgrounding must never pause native work.
- Download state machine (all platforms): `queued → preparing → downloading → processing/finalizing → completed`, plus `paused`, `waiting_for_network`, `interrupted → recovering → queued`, `failed`, `cancelled`. Terminal states never auto-restart; paused jobs never auto-resume; completion is recorded only after MediaStore publication succeeds. Keep the Kotlin `DownloadStatus` table and `utils/media-tools/downloadState.ts` in sync.
- Direct downloads require validated HTTPS and audio/video MIME type; unknown metadata stays unknown (indeterminate progress, never fabricated). Reject unsafe schemes and credentials. Native direct transfers stream to app-private `files/media-downloads-partial/<id>/media.part` and resume only with validated Range/Content-Range/ETag/Last-Modified; a `200` response to a Range request restarts and never appends.
- Android native YouTube extraction is existing `modules/media-downloader/`; only display returned formats. yt-dlp runs in a stable per-job directory (`.part`/fragment checkpoints survive). Pause/cancel are cooperative via the Python progress hook and are unavailable during FFmpeg processing (`canPause=false` then); do not simulate unsupported actions.
- Background limits are platform rules, not bugs to hide: Android may reject background foreground-service starts after force-stop/reboot; recovery then happens on next foreground/network/worker opportunity. Retry is bounded (default 3, exponential backoff, network waits do not consume attempts). Do not request battery-optimization exemptions.
- Preserve MediaStore scoped storage and content URIs (`Downloads/Super App`, IS_PENDING, publish-then-persist-then-clean-partials); clearing history is not deleting files. Video pauses shared audio before playback.
- Preserve existing native packaging and ProGuard config plugin rules (including the progress-bridge keep for `controlState`/`onProcessing`). Review licensing before distribution. Only support authorized downloads.

### Myanmar Calendar

- Use `utils/myanmarCalendar.ts`, `utils/calendarCorrections.ts`, `utils/myanmarHolidays.ts`, `utils/myanmarAstrology.ts` and `docs/myanmar-calendar-algorithm.md`.
- Preserve patched `mycal` JDN/civil-date behavior, leap/watat exceptions, timezone-safe conversion and bounded reverse lookup.
- Do not treat tentative holidays as confirmed or fabricate government-announced exceptions. Distinguish traditional lunar dates from astronomical phases.
- Avoid full-year scans for single dates; use cancellable incremental upcoming-holiday lookup and bounded caches.
- Preserve local events, reminders, Burmese numerals, theme and week-start preferences.

### Sensor Toolkit and Device & System

- Use existing sensor hooks, `utils/sensorMath.ts` and `components/sensor/SensorHelp.tsx`. Start readings only when relevant screen is active; stop on blur/background/unmount.
- Detect hardware availability separately from permission. Do not fabricate readings or claim calibrated accuracy.
- Sound is relative dBFS, not dB SPL; process PCM locally without recording or uploading. GPS altitude is approximate ellipsoid-referenced; step fallback and integrated gyroscope orientation are estimates.
- Keep Phone Info limited to device/cellular sections. Separate battery, network and brightness tools remain separate.
- Public IP lookup and speed tests are explicit user actions; preserve provider privacy explanations. Network/battery sampling remains foreground-scoped.
- Flashlight uses Expo Camera with hidden preview and captures no media. Expo Camera does not expose torch readback or intensity; show requested state only. Stop on blur/background/timer/battery threshold. SOS requires photosensitivity acknowledgement.
- Prefer Expo-maintained hardware APIs and config plugins. Preserve offline bilingual help and limitations.

### Weather & Astronomy

- Use `WeatherAstronomyContext` and `services/weather-astronomy/`; request GPS only on current-location action.
- Keep Open-Meteo cache keyed by location, 30-minute freshness and stale-data labels. Do not present modelled forecasts as guaranteed observations.
- Use Suncalc and timezone metadata; polar/missing events are unavailable, not fabricated times. Preserve civil/nautical/astronomical twilight thresholds of 6/12/18 degrees.
- Local reminders require notification permission and can be disabled.

### Everyday Tools

- Use existing currency provider/store and `decimal.js` for amounts/fees. Provider rates and custom rates remain separate.
- Chart only device-collected snapshots; no historical endpoint exists in current integration. Do not bundle provider rates or fabricate history. MMK values are reference estimates.
- Preserve GeoNames attribution and offline catalog. Use `utils/everyday-tools/timezoneMath.ts` and runtime IANA data; handle DST repeated/nonexistent times rather than hardcoding offsets.
- Preserve independent clear controls for currency and clock data.

### Health & Lifestyle

- Keep calculations in `utils/health-lifestyle/healthCalculations.ts`, validation and conversion utilities. Adult-only educational estimates, not diagnoses.
- Preserve existing input ranges, Mifflin–St Jeor formula, activity factors, pregnancy/breastfeeding suppression and 1,500 kcal display floor (not a medical threshold). Do not silently change calculation policy.
- Optional profile in SecureStore; history in SQLite only on explicit Save. Keep profile/history deletion separate and never send measurements externally.
- Preserve localized assumptions, limitations, privacy and reference help.

### Home and feature discovery

- `features/featureRegistry.ts` is the typed catalog. Add one stable ID per discoverable feature; do not duplicate Home/search catalogs.
- Use `FeaturePreferencesContext` for favourites, recents, search history and dashboard layout. Preserve versioned preferences and capped recent usage; record usage on intended focus/navigation paths only.
- Use `features/featureSearch.ts` for local bilingual search ranking.
- Use `InteractionPreferencesContext`, existing motion/haptic stores and `theme/motion.ts`. Do not replay entrance animations on ordinary rerenders. Dashboard changes remain draft until saved.

## 11. New feature checklist

- [ ] Add thin Expo Router route and matching screen implementation.
- [ ] Register discoverable tool in central registry with stable ID, localized metadata and navigation target.
- [ ] Verify Home/search/favourites/recents integration through existing mechanisms.
- [ ] Reuse UI, theme, motion, state and storage patterns.
- [ ] Add typed domain logic, input validation and error/empty/loading states.
- [ ] Add both locale resources, accessibility and offline help where relevant.
- [ ] Handle permissions, unsupported platforms, lifecycle and data deletion.
- [ ] Add relevant behavior tests and update README/PROJECT_CONTEXT when architecture or user behavior changes.

## 12. Native dependencies and security

Prefer installed Expo-compatible packages. Check lockfile, SDK compatibility, license and native rebuild requirements before adding dependencies. Obtain approval for new native modules or permissions. Modify `app.json` or existing config plugin rather than generated native files. After config changes, prebuild and rebuild the affected target when required; Metro alone cannot update native permissions. Preserve existing patches for expo-audio, draggable-flatlist and mycal; inspect patch and postinstall before upgrading.

Validate URLs, filenames, external response shapes and imported data. Request least privilege at point of use. Apply timeouts, bounded retries and provider rate limits. Never expose secrets, private user data or sensitive logs. Do not silently widen network use or permissions.

## 13. Validation and context budget

Documented commands (verify package.json before running):

| Command | When |
|---|---|
| `npm run typecheck` | Type/interface changes or cross-module integration |
| `npm run lint` | Source changes; prefer focused lint when supported |
| `npm test` | Domain behavior or regression changes; prefer relevant tests when supported |
| `npm run format` | Repository-wide formatting only when requested; prefer targeted formatting |
| `npx expo-doctor` | Dependency/config compatibility issues |
| `npx expo prebuild --platform android --no-install` | Native config/plugin changes, when authorized |
| `npm run android` | Native runtime validation when requested/necessary |

CI runs lint, typecheck and tests. There is no documented standalone npm build script. Use npm ci for clean lockfile installs only when necessary. Do not run expensive native builds, emulator sessions, full suites repeatedly or install dependencies just to inspect code. Manual UI/device testing is normally developer-owned. For documentation-only edits, check paths, headings and consistency rather than running app tests.

Use targeted `rg` searches and limited file excerpts. Avoid reading generated folders, node_modules, large catalogs or binaries. Do not reread unchanged files or print massive logs. Review the relevant module subsection only. Report failed checks and whether failures pre-existed; never claim unperformed tests passed.

## 14. Common mistakes

| Incorrect | Correct |
|---|---|
| New audio player in a screen | Reuse AudioPlayerContext |
| Hardcoded button colors/text | Shared button, semantic tokens and both locales |
| Expensive calculations in JSX | Pure utility, bounded async work if needed |
| Effect loop from unstable dependency | Stabilize dependency and guard in-flight work |
| Sensor listener survives navigation | Focus/background cleanup |
| Overwrite settings before hydration | Wait for validated persisted state |
| Fake unavailable values or progress | Explicit unavailable/indeterminate state |
| Edit generated Android manifest | Existing Expo config/plugin |
| Hide type error with any | Validate input and use domain types |
| Reformat whole repo for small fix | Focused diff |
| Report native behavior from static checks | State manual/device validation still required |

## 15. Definition of Done

- [ ] Requested behavior and acceptance criteria implemented.
- [ ] Existing state owners, architecture and shared components respected.
- [ ] Type-safe code; relevant errors, lifecycle, permissions and edge cases handled.
- [ ] Theme, localization and accessibility preserved.
- [ ] Existing data and unrelated functionality preserved.
- [ ] Relevant validation completed or explicit blocker reported.
- [ ] Diff reviewed; no unrelated edits.
- [ ] Final response lists changes, actual checks/results, assumptions and remaining manual verification.

Do not mark incomplete work as complete.
