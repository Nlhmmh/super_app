# Development standards

## Separate UI from logic

- Keep React components focused on rendering UI and coordinating user interactions.
- Put domain rules, data transformations, and calculations in focused utilities or services rather than implementing them inside JSX or render paths.
- Keep reusable logic independent of React where practical. Prefer typed inputs and outputs, and make pure functions deterministic.
- Use hooks to connect components to state and services; keep effects for external side effects such as storage, subscriptions, and asynchronous work.

## Keep rendering responsive

- Avoid expensive calculations, full-data scans, and I/O in render paths. Calculate only the data the visible UI needs.
- Memoize derived values when their inputs are stable and recalculation is meaningfully expensive. Memoization prevents repeated work; it does not move computation off the JavaScript thread.
- Load tab- or screen-specific data only when it is needed. For substantial work, yield or process it in bounded batches so the UI can respond between batches.
- Use a worker or native background execution for CPU-heavy work when profiling justifies it and the target platforms support it.
- Show an appropriate loading state while asynchronous data is being prepared, and cancel or ignore stale work when its screen or inputs are no longer active.
- Cache deterministic calculations only when useful; use stable keys and keep cache growth bounded.

## Validate behavior

- Test the result and edge cases of extracted or asynchronous logic, not just its implementation details.
- Preserve existing behavior when moving logic out of components. Keep callers and loading/error states consistent with the new boundaries.

## Buttons and visual consistency

- Use the shared `CustomButton` for primary actions and standard Cancel/Save button groups. Use `variant="primary"` for the preferred action and `variant="secondary"` or `variant="tertiary"` for alternatives.
- Use `CommonButton` for icon-and-label grid or shortcut tiles. Do not recreate ad-hoc action button styles when a shared component provides the needed variant.
- Every action button must have a visible themed background, an accessible role/label, 44-pixel minimum touch height, and light/dark theme token colors.
- Keep destructive or reset actions visually distinct but still use themed container colors and the shared press behavior.

## Native device controls

- Prefer Expo-maintained packages and config plugins for device hardware. Do not add a custom local native module or manually maintain `android/` or `ios/` code for a feature unless explicitly requested.
- Explain native API limits accurately; Expo Camera does not expose hardware torch state readback or torch-strength controls.
- Turn active hardware off when its screen loses focus, the app backgrounds, or the owning component unmounts. Never restore an active torch after app restart.
- Explain sensitive permissions and hardware behavior in localized UI. A torch-only camera permission must not imply that photos or video are captured.
- Use an Expo config plugin for build-time permissions and validate generated native configuration without hand-editing platform project files.
