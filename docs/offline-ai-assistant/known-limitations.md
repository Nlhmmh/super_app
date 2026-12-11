# Known limitations

- Native inference has not been manually exercised on a device in this implementation pass.
- The initial model's Burmese quality and tool calling are unverified.
- OpenCL and Hexagon acceleration are optional and device-dependent.
- SQLite conversation storage is not encrypted by the app.
- Downloads require explicit user action and may use network access.
- Large models can consume substantial storage, memory, battery, and thermal budget.
- Tool calling is not enabled for the initial model candidate.
- Pause/resume is supported by the file-system task while active but is not restored across process termination.
