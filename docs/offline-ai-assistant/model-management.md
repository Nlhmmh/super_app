# Model management

Models are downloaded or imported by the user and stored under app-private document storage. They are never bundled in the APK.

The initial catalog entry is `lmstudio-community/Qwen3-0.6B-GGUF` at Q4_K_M, 484,219,808 bytes, Apache-2.0. Its published SHA-256 LFS object ID is recorded in `data/ai-assistant/modelCatalog.json`.

Downloads use a `.part` file and are validated by size and SHA-256 before the final `.gguf` file is activated. A paused task's native resume state is stored locally, including when the app backgrounds; transfers are foreground-only and cannot continue as an Android background worker. Interrupted transfers without saved resume state are marked failed and must restart. Catalog imports are validated against the pinned size and checksum. Custom imports validate the GGUF magic and calculate a local SHA-256 for duplicate detection. Architecture, family and embedded chat-template metadata are detected through llama.rn whenever an installed model is initialized, so existing imports do not need to be reimported. Model deletion does not delete conversation history.

The catalog entry remains a candidate until native initialization and language/device checks are completed.

The Model Manager groups installed, recommended and alternative catalog entries, supports search and local custom GGUF import, and shows storage estimates and a RAM/CPU-architecture compatibility recommendation. Model switching unloads the current native context before initializing another. The initial context/output defaults are Lite 2048/512, Standard 4096/1024, Pro 4096/2048 and Ultra 8192/2048 tokens; non-default app settings override these defaults. llama.rn uses a model's supported embedded Jinja chat template. For Qwen3.5, automatic thinking is disabled by default; enabling it uses llama.rn's thinking budget, repetition controls and output-token reserve. Sampling defaults are adjusted for Qwen3.5 while explicit user values and the existing Qwen3 0.6B behavior are preserved. These runtime settings still require device validation. The catalog is versioned in `data/ai-assistant/modelCatalog.json`; only one download runs at a time, and mobile-data use is confirmed when Wi-Fi-only downloads are disabled.

## Bigger catalog models (Q4_K_M)

Additional entries were verified against Hugging Face at implementation time (exact filename, byte size, LFS SHA-256, license, and a pinned `/resolve/<commit>/` download URL in every entry — never track `main`, so an upstream repack cannot silently change size/checksum). HEAD on every pinned URL returned the catalog byte size and each file starts with the `GGUF` magic. All entries remain `candidate: true` because on-device load/inference and Burmese evaluation have not been run yet.

| Catalog ID | Branded / original name | Bytes | RAM recommendation | License |
|---|---|---:|---:|---|
| `qwen3.5-2b-q4-k-m` | Super AI Standard (Qwen3.5 2B) | 1,270,808,032 | 6 GB | Apache-2.0 |
| `qwen3.5-4b-q4-k-m` | Super AI Pro (Qwen3.5 4B) | 2,707,513,696 | 8 GB | Apache-2.0 |
| `qwen3.5-9b-q4-k-m` | Super AI Ultra (Qwen3.5 9B) | 5,627,044,256 | 16 GB | Apache-2.0 |
| `qwen3-1.7b-q4-k-m` | Qwen3 1.7B | 1,282,439,328 | 4 GB | Apache-2.0 (upstream; GGUF repo card untagged) |
| `qwen3-4b-instruct-2507-q4-k-m` | Qwen3 4B Instruct 2507 | 2,497,280,448 | 6 GB | Apache-2.0 (upstream; GGUF repo card untagged) |
| `qwen3-8b-q4-k-m` | Qwen3 8B | 5,027,783,968 | 12 GB | Apache-2.0 |
| `llama-3.2-3b-instruct-q4-k-m` | Llama 3.2 3B Instruct | 2,019,377,440 | 6 GB | Meta Llama 3.2 Community License |
| `gemma-3-1b-it-q4-k-m` | Gemma 3 1B IT | 806,058,240 | 3 GB | Gemma Terms of Use |
| `gemma-3-4b-it-q4-k-m` | Gemma 3 4B IT | 2,489,757,856 | 6 GB | Gemma Terms of Use |
| `gemma-4-e2b-it-q4-k-m` | Gemma 4 E2B IT | 3,427,880,384 | 8 GB | Apache-2.0 |
| `gemma-4-e4b-it-q4-k-m` | Gemma 4 E4B IT | 5,335,291,936 | 12 GB | Apache-2.0 |

Sources are the corresponding `lmstudio-community/*-GGUF` repositories. The bundled llama.cpp (llama.rn 0.12.9) source contains `qwen3`, `qwen35`, `llama`, `gemma3` and `gemma4` architectures, but that is not a substitute for on-device load testing. RAM recommendations are estimates (file size + KV cache + app overhead); the app clamps inference context to 8192 tokens regardless of each model's maximum context length in the catalog. The existing 0.6B model remains the default for current users and is unchanged.
