# Myanmar Calendar Algorithm

## Selected implementation

The module uses `mycal` 2.2.0, a MIT-licensed TypeScript implementation derived from Yan Naing Aye's Myanmar Calendar algorithm. A small maintained patch corrects the package's Gregorian-to-JDN arithmetic and keeps civil-date parsing independent of device timezone in its Node and browser builds. The app uses one wrapper, `utils/myanmarCalendar.ts`, for forward conversion, reverse conversion, month grids, lunar fields and formatting.

The computational baseline is the Yan Naing Aye/JDN algorithm. `mycal` applies era constants and the installed package's FME/WTE exception tables. Traditional Myanmar lunar phases are separate from Suncalc astronomical phases in Weather & Astronomy.

## Date representation

Gregorian-to-Myanmar conversion uses civil date fields and passes a local-noon ISO date to `mycal`. The package patch treats ISO date-only inputs as local civil dates and replaces its two-day-high Gregorian-to-JDN result with the standard integer Gregorian civil-date JDN calculation, matching the helpers in `utils/myanmarCalendar.ts`. Julian Date (JD) fractional values are not used for civil-date conversion.

The JDN convention is midnight JDN, matching the Gregorian civil-date conversion helpers. Displayed "Today" uses the device civil date. Timestamp-based Myanmar civil dates should use `Asia/Yangon` explicitly and must remain separate from date-only selection.

## Year, month and lunar rules

`mycal` supplies:

- Myanmar Era year, Buddhist Era year and Myanmar weekday.
- Common, small-Watat and big-Watat year metadata.
- Standard and watat month names, including First/Second Waso and Late Tagu/Late Kason where returned.
- Traditional waxing, full, waning and new-moon phase names and fortnight day.

The wrapper adds stable `monthId` and `yearType` values so UI and dependent modules do not depend on translated month names.

## Corrections

`utils/calendarCorrections.ts` documents the exception years used by the installed `mycal` 2.2.0 package:

- ME 1201 and 1202 WTE corrections.
- ME 1261 FME correction.
- ME 1263 and 1264 WTE corrections.
- ME 1344 and 1345 WTE corrections.
- ME 1377 FME correction.

These entries are not new calculations and are not unsourced local adjustments. The package exception tables are derived from the project's installed implementation and should be reviewed against `EXCEPTIONS.md`, Yan Naing Aye's reference implementation and official published calendars before changing them.

## Reverse conversion

Reverse conversion validates the Myanmar year, month, moon phase and fortnight day, searches only the Gregorian three-year window around the approximate era-year mapping, and rejects ambiguous or nonexistent combinations. Full moon is limited to fortnight day 15. A match is returned only when it is unique and round-trips through forward conversion.

## Supported range

Engineering conversion support is configured for Gregorian 1900–2100. This range is broader than the project's currently claimed verification coverage and must not be interpreted as 100% officially verified.

## Known limitations

- Official future Myanmar calendar announcements can differ from computational estimates.
- Government holiday declarations are not added as silent calendar corrections.
- Traditional lunar dates and astronomical Suncalc moon events are intentionally separate.
- Astrology is cultural and not a scientific prediction.
- The reverse lookup remains bounded and scan-based. A future direct Myanmar-to-JDN implementation can replace it after independent validation.

## Verification

Run `npm test`, `npm run typecheck`, and `npm run lint`. Calendar tests cover civil-date JDN operations, forward/reverse localization, invalid dates, leap years, documented exception metadata, timezone independence and the August 1991 date sequence (including 29 Aug as Wagaung waning 4). Official Myanmar calendar records remain the final authority where available.
