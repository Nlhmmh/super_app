# Offline AI Assistant architecture

The assistant uses a presentation/application/domain/infrastructure split:

- Expo Router screens render UI and coordinate interactions.
- `AIAssistantContext` owns the active model, settings, conversations, and generation state.
- `InferenceEngine` defines model loading, generation, cancellation, and cleanup.
- `LlamaInferenceEngine` contains all `llama.rn` calls.
- `GenerationController` prevents concurrent generation and batches streaming updates.
- `ContextManager` builds bounded model prompts.
- `ModelManager` owns downloads, imports, validation, and lifecycle.
- SQLite repositories persist conversations, messages, models, and tool executions.
- `ToolRegistry` exposes only explicit local handlers.

The native runtime is lazy-loaded, one model and one generation are active at a time, and model resources are released on unload or app inactivity when configured.
