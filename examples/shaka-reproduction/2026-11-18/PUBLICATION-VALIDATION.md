# Publication validation — 18 November 2026

The independently packaged kit was checked before publication.

- Fresh pinned source bootstrap for issue53: baseline has 1 FAILED / 120 SUCCESS (missing close); fixed source has 121 SUCCESS. See publication-validation/issue-53-red.log and issue-53-green.log.
- Issue38 actual-method regression: 5 expected red / 5 green, fetched again from pinned source.
- Issue54 actual-source WebCrypto: 14/14 fixed cases and 14/14 explicit-IV controls; five expected old-code corruptions.
- Issue43 actual routing/native ownership checks and all10 renewal-helper checks pass. Spinner policy check passes.
- Public evidence verifier passes13 assertions, including expected failure records rather than treating every state label as success.
- Public fixture preparation fetched the pinned official demo definition; local server returned the exact downloaded5.2.12 bundle.
- Published JavaScript syntax, Markdown links, bounded artifact inventory and sensitive/local-path scan checked. No downloaded source trees, npm dependencies, compiled bundles, public demo JWTs or private device metadata are committed.

The original playback/scoped-source measurements are retained separately in per-issue reports. This packaging check does not expand their Safari/device scope or claim that every helper was rerun on every OS.

Whitespace validation applies to authored helpers/documentation. Embedded diff/log formats and byte-preserved issue54 before.js/after.js are excluded; their existing EOF/context whitespace is intentionally retained.
