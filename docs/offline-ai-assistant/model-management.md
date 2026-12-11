# Model management

Models are downloaded or imported by the user and stored under app-private document storage. They are never bundled in the APK.

The initial catalog entry is `lmstudio-community/Qwen3-0.6B-GGUF` at Q4_K_M, 484,219,808 bytes, Apache-2.0. Its published SHA-256 LFS object ID is recorded in `data/ai-assistant/modelCatalog.json`.

Downloads use a temporary file and are validated by size and SHA-256 before the final `.gguf` file is activated. Imports follow the same validation. Failed or partial files are removed. Model deletion does not delete conversation history.

The catalog entry remains a candidate until native initialization and language/device checks are completed.
