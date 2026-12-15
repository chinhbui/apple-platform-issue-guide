# [HLS] AES-128 implicit IV truncation above 2^32

> Research snapshot: 14 December 2026. This is an hls.js implementation defect, not evidence of a native AVPlayer or FairPlay defect.

## Sources
- Issue: https://github.com/video-dev/hls.js/issues/8185
- Proposed fix: https://github.com/video-dev/hls.js/pull/8193
- RFC 8216 §5.2: https://www.rfc-editor.org/rfc/rfc8216#section-5.2
- ECMAScript 2026 §13.9: https://tc39.es/ecma262/2026/multipage/ecmascript-language-expressions.html#sec-bitwise-shift-operators
- Related, distinct report: https://github.com/video-dev/hls.js/issues/8186

## Problem

When an AES-128 HLS EXT-X-KEY omits IV, RFC 8216 §5.2 derives a 128-bit big-endian IV from the segment Media Sequence Number (MSN), left-padded with zero octets. Issue #8185 reports that hls.js loses all MSN bits above bit 31 when deriving this IV. The report includes a deterministic Node.js/WebCrypto reproduction and a CI run against hls.js 1.7.4.

This is an HLS AES-128 client/parser defect. It is not FairPlay: AES-128 segment encryption is distinct from SAMPLE-AES/FairPlay key delivery.

## Eligibility audit — 14 December 2026

| Gate | Finding |
|---|---|
| Issue state | OPEN |
| Accepted fix | None verified |
| Resolving PR | #8193 OPEN; explicitly fixes #8185 |
| Merge | Not merged at inspection |
| Review | One COMMENTED review; no APPROVED review observed |
| Maintainer acceptance | Not verified |
| Complete workaround | None documented |
| Duplicate/follow-up | No relationship shown on #8185; #8186 is a separate explicit-IV parsing report |

The open PR is a proposed fix, not an accepted or merged fix. Recheck issue and PR state before publication.

## Reporter evidence

Environment: hls.js 1.7.4 and canary build 1.7.5-0.canary.12111; Node.js 24.21.0; no browser or media element required. The test parses a playlist with EXT-X-MEDIA-SEQUENCE:4294967297 and METHOD=AES-128 without an explicit IV, then compares the parser-derived IV with the RFC value using WebCrypto.

Expected IV:

~~~text
00000000000000000000000100000001
~~~

Reported hls.js IV:

~~~text
00000000000000000000000000000001
~~~

The reporter's CI run exits non-zero on the affected release. This is reporter-supplied reproduction evidence; this article author has not independently executed that CI job or rebuilt the test.

## Specification and implementation explanation

RFC 8216 §5.2 requires the MSN to be represented as a 16-octet big-endian integer, padded on the left with zeros. For 2^32 + 1, the byte immediately above the low 32-bit word must therefore be non-zero.

The issue identifies createInitializationVector in src/loader/level-key.ts. Its reported byte extraction uses JavaScript Number bitwise right shift. ECMAScript bitwise shift operators convert a Number operand to a 32-bit integer; high bits are discarded before shifting. This is consistent with the reported IV truncation.

PR #8193 proposes arithmetic byte extraction using division/remainder and adds tests for 1, 0x01020304, 2^32 + 1, and Number.MAX_SAFE_INTEGER. The PR review comments that the arithmetic approach matches RFC 8216 §5.2 and recommends an end-to-end parser test. The review state observed was COMMENTED, not APPROVED.

Precision caveat: JavaScript Number represents integers exactly only through Number.MAX_SAFE_INTEGER (2^53 - 1). RFC 8216's MSN field is wider. Do not claim that an arithmetic fix using Number supports the entire 64-bit RFC range. Preserving MSN as BigInt/string through parsing may be required for full-range correctness.

## Pinned source audit

The affected file was fetched from hls.js commit `c4637e53bb` at `src/loader/level-key.ts` (blob SHA `0302660e7e4ea43310cdf5ddbfc2b550358a1678`). The inspected `createInitializationVector(segmentNumber: number)` creates a 16-byte array and writes only indices 12–15 using `(segmentNumber >> (8 * (15 - i))) & 0xff`. The same file shows `getDecryptData` calls this helper for full-segment encryption when the key has no IV. This independently confirms the source expression and call path at that pinned commit; it does not independently run the reporter's test.

## Evidence grade

- Specification-confirmed: RFC 8216 defines implicit AES-128 IV construction.
- Language-semantics confirmed: ECMAScript defines 32-bit conversion for Number bitwise shifts.
- Reporter-reproduced: issue #8185 includes deterministic parser/WebCrypto output and a CI run.
- Implementation explanation: consistent with the reported source expression and output; independent checkout/build remains pending.
- Native Apple applicability: unverified. No AVPlayer test or Apple-platform trace has been supplied.

## Verification matrix

| Case | Expected | Status |
|---|---|---|
| MSN = 1 | 16-byte big-endian IV | PR test described |
| MSN = 0x01020304 | Four low-order bytes preserved | PR test described |
| MSN = 2^32 + 1 | High-order byte preserved | Reporter reproduction and PR test described |
| MSN = 2^53 - 1 | Exact Number-representable integer | PR test described |
| MSN above 2^53 - 1 | No silent precision loss | Design/test gap to investigate |
| Explicit full-length IV | Existing path unchanged | Not independently tested here |

## Client engineering guidance

1. Do not use JavaScript bitwise operators to serialize protocol integers wider than 32 bits.
2. Treat implicit AES-128 IV derivation as explicit-width, big-endian serialization.
3. Test boundaries at 2^32 and 2^53, and at the parser's actual supported upper bound.
4. Test the complete playlist parser → decryptdata → AES-CBC consumer path, not only a helper.
5. Keep explicit-IV parsing (#8186) separate from implicit-IV/MSN derivation (#8185).
6. Do not generalize this hls.js finding to AVPlayer or FairPlay without independent Apple-platform evidence.

## Reusable rule

> When a protocol field is wider than the language's bitwise integer width, serialize it with explicit-width arithmetic and test boundary values across the full parser-to-consumer path.

## Status recheck — 15 December 2026

The issue and proposed fix were re-fetched on 15 December 2026.

| Gate | Current finding |
|---|---|
| #8185 issue | OPEN; no close timestamp |
| #8193 resolving PR | OPEN, not merged |
| PR review | COMMENTED; no approval or maintainer acceptance verified |
| Complete confirmed workaround | None found |
| Duplicate/follow-up | #8186 remains a separate explicit-IV-length issue |
| Eligibility | Still qualifies for investigation |

The PR diff uses arithmetic division/remainder to serialize bytes and adds helper-level tests for 2^32 + 1 and Number.MAX_SAFE_INTEGER. A reviewer specifically notes that the parser reads MEDIA-SEQUENCE with parseInt; values above 2^53 - 1 therefore cannot be represented exactly as a JavaScript Number. The PR's helper-level arithmetic does not, by itself, establish full RFC 64-bit MSN support.

The reviewer also recommends an end-to-end test that parses a playlist containing MEDIA-SEQUENCE:4294967297 and an implicit METHOD=AES-128 IV, then asserts the parsed fragment's decryptdata.iv. That parser-path coverage was not present in the PR diff inspected on 15 December.

No independent execution was performed for this status update. The PR's own test and CI statements remain author-reported.

## Remaining work

- Re-fetch #8185 and #8193 immediately before publication.
- Inspect pinned source and the full PR diff.
- Run the reporter's reproduction against the affected release and proposed fix.
- Add tests around 2^32 and 2^53, plus explicit-IV parsing.
- Decide whether the parser should preserve 64-bit MSN values as BigInt/string.
- Do not claim AVPlayer or FairPlay applicability without independent evidence.

## References

- RFC 8216 §5.2: https://www.rfc-editor.org/rfc/rfc8216#section-5.2
- ECMAScript 2026 §13.9: https://tc39.es/ecma262/2026/multipage/ecmascript-language-expressions.html#sec-bitwise-shift-operators
- hls.js #8185: https://github.com/video-dev/hls.js/issues/8185
- hls.js PR #8193: https://github.com/video-dev/hls.js/pull/8193
- hls.js #8186: https://github.com/video-dev/hls.js/issues/8186