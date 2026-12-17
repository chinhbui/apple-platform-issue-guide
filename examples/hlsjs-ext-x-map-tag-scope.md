# [HLS.js] Media-playlist tags before EXT-X-MAP are attached to the initialization segment

> Investigation date: 17 December 2026  
> Upstream report: https://github.com/video-dev/hls.js/issues/8237  
> Proposed PR: https://github.com/video-dev/hls.js/pull/8238  
> Scope: hls.js playlist-parser behavior; this is not evidence of a native AVPlayer defect.

## Current verdict

The upstream issue is still **OPEN**. Its proposed resolving PR #8238 is also **OPEN**, has no submitted review, no review threads, and no maintainer comment in the fetched PR conversation at this check. The issue itself has no comments. No accepted fix, merged resolving PR, complete workaround, or authoritative root-cause resolution was found.

The reported behavior is deterministic at the parser level. The reporter supplies two minimal playlists and the parsed values that diverge from the expected values. The report does not include an end-to-end browser playback capture; treat playback consequences as code-path implications, not as an independently reproduced device failure.

## Source and environment

- Repository: video-dev/hls.js
- Reported version: v1.7.5 and master at `1bc83f58`
- Reproduction environment: parser unit tests; Chrome 159 headless on macOS, according to the reporter
- No network stream is required for the parser reproduction
- Current source reviewed: `src/loader/m3u8-parser.ts` at commit `1bc83f58`

## Observed behavior

The parser initializes a media-fragment object before reading playlist tags. When `EXT-X-MAP` appears before the first `EXTINF`, the current implementation converts that in-progress fragment into the initialization segment.

In the reported ordering, tags that semantically apply to the next Media Segment can therefore remain attached to the object repurposed as the initialization segment.

### Case A — BYTERANGE before MAP

Input:

```m3u8
#EXTM3U
#EXT-X-VERSION:6
#EXT-X-TARGETDURATION:4
#EXT-X-BYTERANGE:10000@24000
#EXT-X-MAP:URI="init.mp4"
#EXTINF:4.000,
main.mp4
#EXT-X-ENDLIST
```

Expected:
- The initialization resource `init.mp4` has no BYTERANGE attribute and is read as the entire resource.
- The following media segment `main.mp4` has byte range `[24000, 34000]`.

Reported parser result:
- `initSegment.byteRange = [24000, 34000]`
- The media fragment also receives the intended range, but the initialization fragment incorrectly retains a duplicate copy of that range.

If consumed as reported, the initialization request can carry a Range header intended for the media resource, while the media request also uses that range. The bug is unintended range inheritance by the init segment, not a missing range on the media fragment.

### Case B — GAP before MAP

Input:

```m3u8
#EXTM3U
#EXT-X-VERSION:6
#EXT-X-TARGETDURATION:4
#EXT-X-MAP:URI="init-1.mp4"
#EXTINF:4,
seg0.mp4
#EXT-X-DISCONTINUITY
#EXT-X-GAP
#EXT-X-MAP:URI="init-2.mp4"
#EXTINF:4,
seg1.mp4
#EXTINF:4,
seg2.mp4
#EXT-X-ENDLIST
```

Expected:
- `fragments[1].gap = true`
- `fragments[1].initSegment.gap` is false / absent.

Reported parser result:
- `fragments[1].gap` is undefined.
- `fragments[1].initSegment.gap = true`.

The report states that FragmentLoader rejects a fragment marked as a GAP, so the initialization resource can be rejected while the media segment that should be skipped is still requested. This downstream consequence follows the reported parser output and loader behavior; it has not been independently replayed here.

## Specification evidence

RFC 8216 provides the relevant scope rules:

- §4.3.2.2: `EXT-X-BYTERANGE` applies only to the next URI line in the playlist.
- §4.3.2.5: `EXT-X-MAP` identifies the Media Initialization Section and applies to following Media Segments.
- The HLS bis draft describes `EXT-X-GAP` as applying only to the next Media Segment.

References:
- RFC 8216 §4.3.2.2: https://www.rfc-editor.org/rfc/rfc8216#section-4.3.2.2
- RFC 8216 §4.3.2.5: https://www.rfc-editor.org/rfc/rfc8216#section-4.3.2.5
- HLS bis draft, EXT-X-GAP: https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis-18
- Apple HLS Authoring Specification: https://developer.apple.com/streaming/hls-authoring-specification-for-apple-devices.html

The specification establishes the tag scopes. It does not establish that AVPlayer shares this hls.js parser defect.

## Source-level evidence

At `1bc83f58`, `src/loader/m3u8-parser.ts` handles `BYTERANGE` by mutating the current `frag` object:

```ts
case 'BYTERANGE':
  if (prevFrag) {
    frag.setByteRange(value1, prevFrag);
  } else {
    frag.setByteRange(value1);
  }
  break;
```

The `GAP` case likewise mutates the same object:

```ts
case 'GAP':
  frag.gap = true;
  frag.tagList.push([tag]);
  break;
```

When `MAP` is encountered before a segment duration, the current branch calls `setInitSegment(frag, ...)`, assigns that object to `currentInitSegment`, then sets `createNextFrag = true`. This is the key object-lifecycle boundary: previously accumulated properties remain on the object that becomes the init segment.

Source:
https://github.com/video-dev/hls.js/blob/1bc83f58/src/loader/m3u8-parser.ts

The helper `setInitSegment` also sets map-specific fields such as URI, optional map BYTERANGE, level, sequence marker, keys, and clears `initSegment`. The issue is not that MAP's own BYTERANGE is invalid; it is that pending segment-scoped state is not isolated before the current fragment is repurposed.

## Proposed upstream change

PR #8238 proposes giving every `EXT-X-MAP` its own `Fragment`, leaving the current `frag` for the next Media Segment. It also removes the previous byte-range and PROGRAM-DATE-TIME hand-off used by the old object-reuse path, and adjusts fragment-hint sequence/level assignment.

The PR author reports:
- Two new parser tests fail on master with the incorrect byte range and GAP placement.
- Those tests pass with the proposed change.
- A third test covers fragment-hint `sn` and `level` when the map is followed only by parts.
- Parser suite: 97 passed with the proposed change.
- Full unit suite: 1,319 passed.
- Lint, type-check, and Prettier checks passed.

These are PR-author-reported results, not independent test execution by this article author. The PR currently has no submitted review or maintainer acceptance in the fetched public record.

PR:
https://github.com/video-dev/hls.js/pull/8238

## Duplicate and resolution audit — 17 December 2026

- Issue #8237: OPEN; updated 11 December 2026; zero issue comments at fetch.
- PR #8238: OPEN; no merge; zero PR conversation comments; no submitted reviews or review threads at fetch.
- Search for the paired `EXT-X-GAP` / `EXT-X-MAP` terms returned #8237 as the only open hls.js issue match. Older related results were closed.
- Search for `BYTERANGE` and `init segment` returned #8237 plus older issues; no second open report matching the same parser state-transfer defect was found.
- #5850 is referenced by the PR as prior BYTERANGE/MAP hand-off context, not as a duplicate of this exact defect.

A later upstream change may alter this status; re-check the issue and PR before relying on this entry.

## Evidence grade and limitations

| Claim | Evidence |
|---|---|
| BYTERANGE scope is the next URI line | RFC 8216, authoritative specification |
| GAP applies to the next Media Segment | HLS bis draft, standards-track work in progress |
| hls.js mutates current fragment for BYTERANGE/GAP | Pinned source at `1bc83f58` |
| MAP-before-EXTINF repurposes current fragment as init segment | Pinned source at `1bc83f58` |
| Parser output differs from expected values | Reporter-provided deterministic reproduction |
| Proposed PR fixes the parser cases | PR-author-reported tests; not independently run |
| Native AVPlayer has the same behavior | Not established |
| Root cause of a native Apple playback failure | Not applicable / unverified |

## Engineering guideline

Treat playlist tags as typed state with explicit scope, not as unstructured properties on a mutable fragment object.

When parser code changes the semantic identity of an object (Media Segment → Initialization Section), either:
1. create a distinct object for the new semantic entity, or
2. explicitly transfer only fields whose scope is valid for the new entity and clear all segment-scoped state.

Regression tests should assert both positive and negative ownership:
- the media segment receives BYTERANGE/GAP;
- the initialization segment does not inherit them;
- map-level BYTERANGE remains attached to the initialization resource;
- fragment hints remain correctly numbered when a playlist contains only parts after MAP;
- tags before the first MAP retain the intended media-playlist behavior.

For a client consuming HLS, preserve the raw playlist and compare parser output against the RFC scope rules before blaming HTTP Range handling, CDN behavior, demuxing, or decoding.

This is an hls.js implementation finding. Do not extrapolate it to AVPlayer without a native Apple reproduction.

## Verification matrix

| Test | Expected assertion |
|---|---|
| BYTERANGE before MAP, MAP has no BYTERANGE | Full init resource; range belongs to next media URI |
| BYTERANGE inside MAP attribute | Range belongs to init resource |
| GAP before MAP | GAP belongs to next Media Segment |
| DISCONTINUITY before MAP | Discontinuity applies at the next media boundary |
| MAP after EXTINF | Existing supported behavior remains unchanged |
| MAP followed only by PART tags | Fragment hint has correct sequence and level |
| Multiple MAP changes | Each init segment is distinct; subsequent media references the active map |

## Copyable specialist prompt

<details>
<summary>Senior HLS parser / iOS reverse-engineering review prompt</summary>

```text
ROLE
Act as a senior HLS protocol engineer, iOS/tvOS AVFoundation reverse engineer, ISO-BMFF specialist, and media-parser reviewer.

PRIMARY CASE
hls.js #8237:
https://github.com/video-dev/hls.js/issues/8237
Proposed PR #8238:
https://github.com/video-dev/hls.js/pull/8238

OBJECTIVE
Independently verify the current eligibility of the issue, the parser's first state divergence, the standards-defined tag scope, and the proposed fix. Determine whether any conclusion can legitimately be transferred to native AVPlayer.

STRICT EVIDENCE HIERARCHY
1. Official Apple documentation and specifications; RFC 8216 and applicable HLS bis specifications; relevant ISO/IETF standards.
2. Commit-pinned hls.js/WebKit/open-source source and security research. Never treat WebKit source as native AVPlayer source.
3. Controlled parser tests, raw playlists, HTTP Range traces, and device experiments.
4. Clearly labeled hypotheses only.

PHASE 0 — ELIGIBILITY
Re-fetch #8237 and #8238. Verify OPEN state, merge status, reviews, maintainer comments, duplicates, follow-ups, releases, and any complete workaround. Reject the case if an accepted fix, merged resolving PR, or authoritative resolution now exists.

PHASE 1 — SPECIFICATION
Verify:
- RFC 8216 §4.3.2.2: EXT-X-BYTERANGE scope.
- RFC 8216 §4.3.2.5: EXT-X-MAP scope.
- HLS bis EXT-X-GAP scope.
Quote only short necessary excerpts and link exact sections.

PHASE 2 — PINNED SOURCE
Inspect hls.js commit 1bc83f58:
src/loader/m3u8-parser.ts
Trace BYTERANGE, GAP, DISCONTINUITY, MAP, setInitSegment, createNextFrag, and fragment-hint construction.
Identify the first point where the current fragment's semantic identity changes while segment-scoped state remains attached.

PHASE 3 — REPRODUCTION
Run the two minimal playlists from #8237 against:
- the pinned master commit,
- the proposed PR commit,
- the current upstream default branch.

Capture exact parsed object fields and generated HTTP Range requests if a loader-level test is available.
Do not claim execution without logs.

PHASE 4 — REGRESSION
Test:
- BYTERANGE before MAP;
- BYTERANGE inside MAP;
- GAP before MAP;
- DISCONTINUITY before MAP;
- MAP after EXTINF;
- multiple MAP transitions;
- MAP followed only by PARTs;
- tags before the first MAP.

Check both correct ownership and absence of unintended inheritance.

PHASE 5 — APPLE APPLICABILITY
Do not infer an AVPlayer defect from hls.js behavior.
If investigating native playback, use a valid HLS asset and a physical Apple device. Record AVPlayerItem status, access/error logs, network Range requests, and playback result. Separate standards compliance from framework implementation.

PHASE 6 — VERDICT
Require a reproducible parser mismatch, direct source path, standards-backed expected behavior, and regression tests. Otherwise state what remains unverified.

DELIVERABLES
Eligibility audit; source references with commit SHA and line ranges; RFC mapping; before/after parser output; test results; native AVPlayer applicability; client-only guidance; and a concise article.
Never invent root causes, test results, citations, or publication status.
```

</details>

## References

- hls.js issue #8237: https://github.com/video-dev/hls.js/issues/8237
- hls.js PR #8238: https://github.com/video-dev/hls.js/pull/8238
- Pinned parser source: https://github.com/video-dev/hls.js/blob/1bc83f58/src/loader/m3u8-parser.ts
- RFC 8216 §4.3.2.2: https://www.rfc-editor.org/rfc/rfc8216#section-4.3.2.2
- RFC 8216 §4.3.2.5: https://www.rfc-editor.org/rfc/rfc8216#section-4.3.2.5
- HLS bis draft: https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis-18
- Apple HLS Authoring Specification: https://developer.apple.com/streaming/hls-authoring-specification-for-apple-devices.html
