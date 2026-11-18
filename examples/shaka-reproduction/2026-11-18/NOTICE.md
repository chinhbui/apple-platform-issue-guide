# Provenance and licensing

Original reports and explanatory content follow the repository's CC BY 4.0 license. Original reproduction helpers follow its MIT license.

Shaka Player source snapshots, upstream patches, regression-test copies and the derived HEVC patch retain the Shaka project's Apache License 2.0. See [LICENSE-APACHE-2.0](LICENSE-APACHE-2.0). Source copyright notices are retained. The HEVC changes are a local candidate, not an upstream merged or released fix.

The published kit omits dependency trees, downloaded archives and compiled player bundles. Source is fetched by exact commit; browser distributions are fetched by explicit npm version. Public demonstration authorization is generated locally from the official Shaka demo definition and is not committed.

Saved logs are historical observations. Personal filesystem prefixes are replaced with placeholders; protocol events, numeric errors, timing and frame counts are retained. A raw state label is not a reviewed verdict: the modern AirPlay log contains 6006 despite its original airplay-progress label. Use [reviewed-results.json](public-fairplay/reviewed-results.json).

Reproduction helpers were made portable for this publication. Original recorded test counts refer to the recorded runs; rerun results should be recorded separately with their browser/OS versions. Unit regressions, real playback and unresolved field reports are distinct evidence scopes.

The included TS fixtures are generated FFmpeg testsrc2 outputs with their commands/audits; no FairPlay keys or protected movie segments are included.

Archival patches, raw logs and the two pinned issue54 source snapshots preserve original whitespace, including context-only patch lines and final blank lines. Whitespace checks for new helpers/docs exclude those byte-preserved artifacts.
