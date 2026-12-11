# Tool calling

The initial registry is intentionally small and allowlisted:

- `getMyanmarDate`
- `getMyanmarHolidays`
- `calculateBMI`
- `openFeature`

Arguments are JSON objects validated by typed handlers. Execution is limited to three calls per request. Consequential navigation requires confirmation. Arbitrary code, shell access, unrestricted filesystem access, and unvalidated routes are not supported.

Tool calling remains disabled for the initial model candidate. Normal chat does not depend on tool support.
