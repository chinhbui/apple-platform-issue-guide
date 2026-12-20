# [HLS] Short explicit AES-128 IVs must be left-padded to 16 bytes

> Investigation date: 20 December 2026  
> Upstream issue: https://github.com/video-dev/hls.js/issues/8186  
> Proposed fix: https://github.com/video-dev/hls.js/pull/8254  
> Scope: hls.js EXT-X-KEY parsing for explicit AES-128 IV values. This is not evidence of a native AVPlayer or FairPlay defect.

## Eligibility audit — 20 December 2026

| Gate | Finding |
|---|---|
| Issue #8186 | OPEN; updated 9 December 2026 |
| Accepted fix | None verified |
| Resolving PR | #8254 OPEN, not merged |
| PR review / maintainer acceptance | No review submissions or PR comments returned by the current GitHub retrieval |
| Complete confirmed workaround | None found in the issue or PR record |
| Duplicate / follow-up | No duplicate or follow-up relationship surfaced in the issue record; #8185 is a separate implicit-IV/MSN defect |
| Eligibility | Qualifies for investigation |

The existence of PR #8254 does not make the issue resolved: the PR is open and unmerged, and no accepted resolution was found at this check. Re-fetch issue and PR state before publication.

## Problem

Issue #8186 reports that hls.js parses a short explicit IV in an `EXT-X-KEY` tag into fewer than 16 bytes. The deterministic example is:

```m3u8
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:6
#EXT-X-KEY:METHOD=AES-128,URI="key.bin",IV=0x1
#EXTINF:6,
segment.ts
#EXT-X-ENDLIST
```

The report says `M3U8Parser.parseLevelPlaylist` produces a one-byte IV for `0x1`. AES-CBC consumers such as WebCrypto require a 16-byte IV, so decryption rejects the value instead of interpreting it as the 128-bit integer 1.

This is distinct from #8185. #8185 concerns an implicit IV derived from a large Media Sequence Number; #8186 concerns an explicit IV attribute whose hexadecimal representation is shorter than 128 bits.

## Specification evidence

RFC 8216 §4.3.2.4 defines the `IV` attribute as a hexadecimal-sequence specifying a 128-bit unsigned integer. RFC 8216 §4.2 defines a hexadecimal-sequence but does not impose a minimum number of hex digits. Section 5.2 describes AES-128 IV values as 128-bit numbers and requires the implicit MSN form to be placed in a 16-octet big-endian buffer with left zero-padding.

For an explicit integer value of 1, the 16-octet representation is:

```text
00000000000000000000000000000001
```

For `IV=0x123`, it is:

```text
00000000000000000000000000000123
```

Sources:
- RFC 8216 §4.2: https://www.rfc-editor.org/rfc/rfc8216#section-4.2
- RFC 8216 §4.3.2.4: https://www.rfc-editor.org/rfc/rfc8216#section-4.3.2.4
- RFC 8216 §5.2: https://www.rfc-editor.org/rfc/rfc8216#section-5.2

The RFC calls the IV a 128-bit unsigned integer. The left-padding behavior is therefore an integer-to-16-octet encoding requirement, not a requirement that playlist authors spell every IV with 32 hex digits.

## Implementation evidence

The issue identifies `AttrList.hexadecimalInteger('IV')` in `src/utils/attr-list.ts` as the parser path. The helper returns bytes based on the supplied hexadecimal digits and does not left-pad the result to 16 bytes. Thus `0x1` yields one byte instead of a 16-byte encoding of the integer 1.

PR #8254 proposes a narrowly scoped fix in `parseKey`:
- Read the IV using the existing attribute parser.
- If an explicit IV is present and shorter than 16 bytes, allocate a 16-byte array.
- Copy the parsed bytes at the right-hand end, leaving leading zero bytes.
- Keep generic `AttrList.hexadecimalInteger` behavior unchanged.

The PR adds parser tests for `IV=0x1` and `IV=0x123`. It also changes an existing decrypt-error test fixture to use an 8-byte key rather than relying on a short IV to cause a decrypt error; after the fix, short IVs are valid values and no longer suitable as that negative test input.

This source explanation is based on the PR diff and issue reproduction. The article author has not independently checked out the branch or run the tests.

## Expected byte vectors

| Playlist IV | Integer | Expected 16-byte IV |
|---|---:|---|
| `0x1` | 1 | `00000000000000000000000000000001` |
| `0x123` | 291 | `00000000000000000000000000000123` |
| `0x01020304` | 16,909,060 | `00000000000000000000000001020304` |
| 32 hex digits | 128-bit value | Preserve all 16 bytes |

A zero-length or malformed value should be handled according to parser validation rules; do not silently treat malformed syntax as a valid zero IV without a specification-backed decision.

## Evidence grade

| Claim | Evidence grade | Status |
|---|---|---|
| IV attribute represents a 128-bit unsigned integer | Specification-confirmed | RFC 8216 §4.3.2.4 |
| Hexadecimal-sequence has no minimum length in §4.2 | Specification-confirmed | RFC 8216 §4.2 |
| hls.js returns a short byte array for `0x1` | Reporter reproduction | Not independently run |
| PR pads short values on the left to 16 bytes | Source-diff verified | PR #8254 |
| PR resolves issue #8186 | Proposed by PR author | Not merged or accepted |
| Native AVPlayer has the same defect | No evidence | Not established |
| FairPlay is implicated | No evidence | Not established |

## Regression test plan

1. Parse an AES-128 playlist with `IV=0x1`; assert exactly 16 bytes and the expected rightmost byte.
2. Parse `IV=0x123`; assert the two low-order bytes are `01 23` and all preceding bytes are zero.
3. Parse a 32-hex-digit IV; assert byte-for-byte preservation.
4. Parse an IV with leading zeros; assert numeric value and 16-byte output are preserved.
5. Run a known AES-CBC test vector using the parsed IV and verify the expected plaintext.
6. Confirm explicit IV parsing remains separate from implicit MSN-derived IV generation.
7. Confirm malformed syntax and overlong IV handling are explicit and do not silently truncate.
8. Test both WebCrypto and hls.js software AES paths where supported.

The PR currently describes parser-level tests for the short values. The broader consumer and malformed-input tests above are recommendations, not tests claimed to have run.

## Client engineering insight

An HLS IV is a fixed-width 128-bit integer even when its hexadecimal representation is short. Parse the numeric value, then serialize it into exactly 16 bytes using big-endian order and left zero-padding.

Do not conflate:
- explicit IV parsing from `EXT-X-KEY`;
- implicit IV derivation from Media Sequence Number;
- FairPlay/SAMPLE-AES content-key handling.

AES-128 full-segment encryption with `KEYFORMAT=identity` is not FairPlay Streaming. Apple FairPlay uses its own key-delivery and sample-encryption workflow. No native AVPlayer or FairPlay applicability has been demonstrated for this hls.js parser defect.

## Specialist review prompt

```text
ROLE
Act as a senior HLS parser engineer, cryptographic implementation reviewer, senior iOS AVFoundation investigator, and FairPlay Streaming specialist.

CASE
hls.js #8186:
https://github.com/video-dev/hls.js/issues/8186
Proposed fix:
https://github.com/video-dev/hls.js/pull/8254

OBJECTIVE
Independently verify whether short explicit AES-128 IV values are parsed into fewer than 16 bytes and whether the proposed fix implements RFC 8216's 128-bit integer semantics correctly.

EVIDENCE HIERARCHY
1. Official Apple documentation/specifications and RFC 8216.
2. Pinned hls.js/WebKit/open-source source and verified security research. Do not treat WebKit as native AVPlayer source.
3. Controlled parser, byte-vector, AES-CBC, and device experiments.
4. Labeled hypotheses with falsification tests.

ELIGIBILITY
Re-fetch issue and PR state. Inspect comments, reviews, duplicates, follow-ups, release notes, accepted fixes, and complete workarounds. Exclude if resolved.

SPECIFICATION
Verify RFC 8216 §§4.2, 4.3.2.4 and 5.2. Establish the 16-octet big-endian representation of short hexadecimal integer values.

SOURCE
Trace EXT-X-KEY parsing through AttrList.hexadecimalInteger and parseKey to fragment.decryptdata.iv. Inspect the exact PR #8254 diff and pinned base/head commits.

TESTS
Cover IV=0x1, IV=0x123, IV=0x01020304, 32 hex digits, leading zeroes, malformed and overlong values. Assert 16-byte length and exact byte order. Run AES-CBC known-answer tests with WebCrypto and the software decryptor where supported.

DISTINCTIONS
Keep explicit IV parsing separate from implicit MSN IV derivation (#8185). Distinguish AES-128 identity encryption from SAMPLE-AES/FairPlay. Do not infer an AVPlayer defect from hls.js.

ROOT CAUSE
Require reproducible failure, exact parser divergence, controlled intervention, and regression coverage. Otherwise state ROOT CAUSE UNVERIFIED.

OUTPUT
Eligibility audit, evidence ledger, source references, byte vectors, actual test output, native Apple applicability, FairPlay applicability, and article review. Never invent tests, measurements, citations, root causes, or publication status.
```

## Remaining work

- Re-fetch #8186 and #8254 immediately before publication.
- Run the issue's parser/WebCrypto reproduction against the affected release and PR branch.
- Verify the software AES consumer path.
- Confirm malformed and overlong IV behavior.
- Do not merge or publish until the fix is accepted and the relevant tests are independently checked.

## References

- Issue #8186: https://github.com/video-dev/hls.js/issues/8186
- PR #8254: https://github.com/video-dev/hls.js/pull/8254
- RFC 8216 §4.2: https://www.rfc-editor.org/rfc/rfc8216#section-4.2
- RFC 8216 §4.3.2.4: https://www.rfc-editor.org/rfc/rfc8216#section-4.3.2.4
- RFC 8216 §5.2: https://www.rfc-editor.org/rfc/rfc8216#section-5.2
- Apple FairPlay Streaming: https://developer.apple.com/streaming/fps/
- Apple TN2454, Debugging FairPlay Streaming: https://developer.apple.com/library/archive/technotes/tn2454/_index.html
```
