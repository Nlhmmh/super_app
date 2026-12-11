# Performance benchmarks

No device benchmark is claimed yet.

The implementation includes:

- one active model;
- one generation at a time;
- 40 ms streaming UI batching;
- bounded context construction;
- configurable CPU threads and context/output limits;
- automatic unload when the app is inactive when enabled.

Device measurements should record initialization time, time to first token, prompt speed, generation speed, memory, thermal state, backend, and concurrent music playback.
