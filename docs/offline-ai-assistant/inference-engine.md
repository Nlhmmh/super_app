# Inference engine

`llama.rn` 0.12.9 is pinned because it supports React Native New Architecture and provides Android prebuilt native libraries. `expo-build-properties` 58.0.12 is used with the package's Expo plugin.

The engine uses CPU inference initially. GPU/Hexagon options are detected from native runtime metadata but are not enabled automatically. Native initialization, streaming completion, cancellation, and release are all behind `InferenceEngine`.

The app requires a development build or generated native app. Expo Go cannot load the native inference module.
