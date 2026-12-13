# [HLS.js / MSE] AAC edit-list priming can create a false trailing gap and prevent VOD end-of-stream

> Research draft — 12 December 2026  
> Upstream: [video-dev/hls.js #8194](https://github.com/video-dev/hls.js/issues/8194)  
> Draft status: evidence-backed upstream investigation; not an Apple AVPlayer defect report.

## Verdict

The upstream hls.js issue is **OPEN**. Its proposed resolving PR, [#8195](https://github.com/video-dev/hls.js/pull/8195), is **CLOSED and NOT MERGED**. The maintainer explicitly rejected that PR's trailing-gap traversal as the first fix and identified the false gap as the problem to address. The reporter supplied a hosted reproduction on 8 December; the issue remained open when checked on 12 December 2026.

The reported failure is reproducible in hls.js 1.7.4 with an fMP4 VOD, separate AAC audio, an `elst` edit-list priming offset, and a final audio segment containing one AAC frame. The player stalls just before the end: audio `BUFFER_EOS` is not emitted, `MediaSource.readyState` remains `open`, and the media element does not fire `ended`.

**Scope boundary:** this is an hls.js + Media Source Extensions (MSE) report. The reporter also describes related behavior reproduced in WebKit for a short video-only trailing segment, but the exact AAC edit-list sample was reported against Chromium MSE. This evidence does **not** establish a native AVPlayer/AVFoundation defect. Native AVPlayer applicability remains unverified.

## Source and eligibility audit

- Original issue: https://github.com/video-dev/hls.js/issues/8194
- Reporter reproduction: https://hlsjs-dev.video-dev.org/demo/?src=https%3A%2F%2Fxixa.github.io%2Fhlsjs-8194-repro%2Fstream%2Fmaster.m3u8
- Reproduction source/build script: https://github.com/xixa/hlsjs-8194-repro
- Proposed PR: https://github.com/video-dev/hls.js/pull/8195

Eligibility checked on 12 December 2026:

| Gate | Evidence | Result |
| --- | --- | --- |
| Issue state | GitHub reports #8194 OPEN | Pass |
| Accepted fix | Maintainer says the proposed trailing-gap traversal is not the intended first fix; false-gap handling should be addressed first | Pass |
| Merged resolving PR | #8195 is CLOSED, `merged=false`, `merged_at=null` | Pass |
| Complete workaround | The local `_streamEnded()` workaround is proposed, but does not correct the false fragment classification; the maintainer did not accept it as the resolution | No confirmed complete workaround |
| Reproduction | Reporter supplied a hosted sample and version comparison on 8 December | Pass |
| Duplicate/follow-up search | Searches for #8194, `elst`, `AAC priming`, and `false gap` found #8194 as the current matching open report; #7797, #7941, #8045 and #8025 are related implementation history, not demonstrated duplicates | No duplicate resolution found |

The PR's closed/unmerged status is important: an issue can remain OPEN while a proposed PR exists, but a closed, unmerged PR that maintainers explicitly decline is not an accepted fix.

## Environment and observable behavior

Reporter environment:

- hls.js 1.7.4; also reported on 1.7.3 and 1.7.5-0.canary.12111.
- Chrome 157 on macOS 26.7; reproduced in Playwright Chromium.
- Default hls.js configuration.
- fMP4 VOD with separate video and audio playlists.
- AAC at 48 kHz with an edit list whose `media_time` is 2048 samples.
- Final audio segment contains one or two AAC frames.

The reporter's 6-second synthetic sample behaves as follows:

| Player version | Observed result |
| --- | --- |
| 1.7.4 | Stalls at approximately 5.952 s; no audio `BUFFER_EOS`; MSE remains open; no `ended` |
| 1.7.5-0.canary.12129 | Same reported stall |
| 1.6.15 | Plays to the end and fires `ended` |

These are reporter-supplied results. This repository has not independently run the sample.

## Evidence and first divergence

### 1. Timing relationship

At 48 kHz:

- AAC frame: 1024 samples = 21.333 ms.
- Edit-list priming: 2048 samples = 42.667 ms.
- A final one-frame AAC fragment is shorter than the priming offset.

The reporter's sample gives these values:

| Timeline | Final audio fragment |
| --- | --- |
| hls.js expected interval | [6.0160, 6.0243] s |
| Browser buffered interval after edit-list application | [5.9733, 5.9817] s |

The ranges do not overlap. The reporter states that MSE applies the edit-list offset to the buffered range, while hls.js compares that range with fragment timestamps that have not had the same offset applied.

### 2. hls.js source path

Pinned to hls.js v1.7.4:

1. `FragmentTracker.detectPartialFragments()` compares the fragment's parsed PTS range with the browser's `SourceBuffer.buffered` range.
2. The minimum accepted append span is `Math.min(0.004, frag.duration)`.
3. When the overlap is absent or below that threshold, the fragment is treated as a dropped append and `addAsGap(frag)` is called.
4. `addAsGap()` sets `frag.gap = true`, removes the fragment from normal tracking, and records it as a gap.
5. `bufferedEnd()` only records an end-list fragment when `endList && !frag.gap`.
6. The audio stream controller's end check depends on `isEndListAppended('audio')`. Because the final audio fragment was removed from end-list tracking as a gap, the audio end condition remains false.

Source references:

- [v1.7.4 fragment-tracker.ts](https://github.com/video-dev/hls.js/blob/v1.7.4/src/controller/fragment-tracker.ts#L273-L308)
- [v1.7.4 base-stream-controller.ts](https://github.com/video-dev/hls.js/blob/v1.7.4/src/controller/base-stream-controller.ts#L313-L316)
- [Current master fragment-tracker.ts](https://github.com/video-dev/hls.js/blob/master/src/controller/fragment-tracker.ts)
- [Current master base-stream-controller.ts](https://github.com/video-dev/hls.js/blob/master/src/controller/base-stream-controller.ts)

The current master source inspected on 12 December still contains the relevant small-append gap classification and the `endList && !frag.gap` condition. The current end check still relies on `isEndListAppended`. This source inspection supports the conclusion that the reported code path has not obviously disappeared from master; it is not a substitute for running the reproduction against the exact current commit.

### 3. Maintainer response and proposed PR

PR #8195 proposed making `_streamEnded()` walk backwards over contiguous trailing gap fragments and return true if the preceding non-gap fragment was fully buffered.

The maintainer rejected that approach as the first fix:

> The root cause of #8195 is false gap. That should be addressed first.

The PR is closed and not merged. The reporter subsequently supplied a hosted sample demonstrating the false gap and agreed that the false gap should be fixed first.

This is why #8194 remains eligible even though a workaround-shaped patch was proposed: the patch did not become an accepted upstream fix, and the underlying incorrect fragment classification remains the issue under investigation.

## Evidence grade

- **Reproduced by reporter:** hosted synthetic stream, stable/dev version comparison, exact buffered-range measurements.
- **Source corroborated:** v1.7.4 code path and current master code inspected.
- **Maintainer position:** false-gap classification should be fixed before relaxing end-of-stream detection.
- **Not independently reproduced here:** no browser session or sample execution was performed during this investigation.
- **Not Apple Confirmed:** no Apple statement or Apple documentation identifies this as an AVPlayer defect.

## Competing hypotheses and falsification

| Hypothesis | Evidence needed |
| --- | --- |
| H1 — edit-list priming is not represented in hls.js fragment timing | Parse `elst`, `tfdt`, `trun` and hls.js PTS values; show the constant 42.667 ms discrepancy |
| H2 — MSE buffered ranges are shifted by the edit list | Capture `SourceBuffer.buffered` before/after append and compare with raw fragment timestamps |
| H3 — the 4 ms partial-append threshold misclassifies the final fragment | Replay with controlled final-fragment durations around the threshold and inspect `FragmentState` |
| H4 — end-of-stream bookkeeping alone is defective | Compare a genuinely unappendable trailing gap with a false gap; demonstrate whether the same end-state failure occurs |
| H5 — packaging creates invalid timing | Validate the fMP4 edit list and fragment timeline independently with a parser; compare with a conforming asset |

Do not collapse H1–H5 into a single explanation until the timing and state transitions are observed in the same run.

## Verification plan

1. Download the reporter's reproduction repository and record the exact commit and asset hashes.
2. Run the sample with hls.js 1.7.4, the exact canary cited by the reporter, 1.6.15, and a pinned current master commit.
3. Log raw `elst` media time, `tfdt`, sample durations, parsed fragment PTS/DTS, and `SourceBuffer.buffered` after every append.
4. Log `frag.gap`, FragmentTracker state, `endListFragments`, `isEndListAppended`, audio/video `BUFFER_EOS`, `MediaSource.readyState`, and the media element's `ended`/ `waiting` events.
5. Change one variable at a time: priming offset, final AAC frame count, final fragment duration, separate versus multiplexed audio, and explicit trailing `EXT-X-GAP`.
6. Compare a correction that makes fragment timing and MSE buffered timing use the same edit-list timeline against a correction that only changes EOS bookkeeping.
7. Add regression coverage for both false gaps caused by priming and legitimate trailing gap fragments. Verify that media-error recovery does not prematurely mark a mid-stream playlist as ended.

No experiments in this plan have been executed by the author of this draft.

## Engineering guideline

Do not treat a tiny or non-overlapping final audio buffer range as proof that the media segment was absent until the edit-list timeline has been reconciled with the browser's buffered timeline.

For native AVPlayer, do not transplant hls.js's `FragmentTracker` workaround. First establish whether the same asset stalls under native HLS playback. Capture the downloaded package, playlist, fMP4 box structure, AVPlayer error/access logs, item status, time-control state, and actual end-of-item behavior. The current evidence does not show that AVPlayer shares this MSE code path.

## References

- [hls.js #8194](https://github.com/video-dev/hls.js/issues/8194)
- [hls.js PR #8195 — closed, not merged](https://github.com/video-dev/hls.js/pull/8195)
- [hls.js v1.7.4 FragmentTracker](https://github.com/video-dev/hls.js/blob/v1.7.4/src/controller/fragment-tracker.ts)
- [hls.js v1.7.4 BaseStreamController](https://github.com/video-dev/hls.js/blob/v1.7.4/src/controller/base-stream-controller.ts)
- [W3C Media Source Extensions](https://www.w3.org/TR/media-source-2/)
- [Apple HLS Authoring Specification](https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices/)
- [Apple AVPlayer documentation](https://developer.apple.com/documentation/avfoundation/avplayer)

## Second-AI investigation prompt

<details>
<summary>Senior media pipeline / iOS reverse-engineering review</summary>

Act as a senior iOS reverse engineer, AVFoundation/CoreMedia engineer, ISO-BMFF/fMP4 specialist, HLS implementation investigator, and media timing researcher.

Investigate hls.js issue #8194:
https://github.com/video-dev/hls.js/issues/8194

Mandatory eligibility:
- Re-fetch the issue and verify it remains OPEN.
- Inspect all comments, PRs, merged commits, release notes, duplicates and follow-ups.
- PR #8195 was CLOSED and NOT MERGED when checked on 2026-12-12. Re-check before relying on that status.
- Do not treat the proposed trailing-gap traversal as an accepted fix.
- If a complete workaround or authoritative resolution has since appeared, reject the candidate.

Evidence hierarchy:
1. Official Apple documentation/specifications and applicable media standards.
2. Pinned hls.js/WebKit/open-source code and independently verified security research.
3. Controlled traces and experiments.
4. Explicitly labeled, falsifiable hypotheses.

Trace the timing from ISO-BMFF `elst`, `tfdt`, `trun`, AAC sample durations, parsed PTS/DTS, MSE SourceBuffer ranges, FragmentTracker state, and end-of-stream callbacks.

Establish the first divergence. Compare the exact reporter reproduction across pinned hls.js versions. Do not claim to have run the sample unless you actually run it and preserve the logs.

Separate:
- incorrect fragment timing,
- false gap classification,
- end-of-stream bookkeeping,
- legitimate trailing GAP semantics,
- browser/MSE behavior,
- native AVPlayer behavior.

Do not infer that native AVPlayer shares the hls.js/MSE defect. If testing AVPlayer, use the same authorized asset and compare native HLS with the MSE path.

Deliver:
- current eligibility audit,
- evidence ledger,
- source references with commit and line numbers,
- synchronized timing table,
- first-divergence analysis,
- controlled experiment results,
- regression-test design,
- client-only recommendations,
- article review comments.

If root cause is not experimentally established, label it ROOT CAUSE UNVERIFIED. Never invent tests, citations, source behavior, or publication status.

</details>

## Current status

This is a research draft on a separate branch. It is not merged into the default branch and is not represented as a published Apple platform finding.

## Verification update — 13 December 2026

### Current upstream status

Re-fetched the issue through GitHub on 13 December 2026:

- #8194 remains **OPEN**; no close timestamp is present.
- The issue still has three comments. The maintainer's latest response asks for a hosted reproduction and says the false-gap classification should be fixed first.
- The reporter supplied the hosted six-second synthetic sample on 8 December, including the `elst media_time = 2048` setup and a stable/dev version comparison.
- The only matching resolving PR found for #8194 is [#8195](https://github.com/video-dev/hls.js/pull/8195). It is **CLOSED and NOT MERGED**. No accepted or merged resolving PR was found.
- The issue's GitHub Development section shows no linked branches or pull requests.
- A fresh repository search for the issue number, `BUFFER_EOS`, `edit list`, `elst`, and AAC priming did not surface a separate accepted resolution or duplicate.

### Workaround qualification

One other reporter said a local build containing the #8195 change fixed a related short, silent trailing-video-segment reproduction. This is useful corroborating evidence for the end-of-stream symptom, but it does not establish a complete workaround for the primary AAC edit-list false-gap reproduction.

The #8195 approach changes end-of-stream eligibility while leaving the final fragment incorrectly classified as a gap. The maintainer explicitly requested fixing the false gap first. Therefore, the primary defect remains eligible under the strict gate: the limited local patch is not treated as a complete resolution of the false-gap defect.

### Scope and evidence correction

The current report remains an **hls.js + MSE** defect, not a demonstrated native AVPlayer defect. The primary AAC edit-list reproduction was reported in Chromium MSE. The second reporter's broader cross-browser result concerns a related short trailing video-only segment and should not be conflated with the exact AAC priming reproduction.

### New evidence still required

The reporter's sample is hosted and described, but this investigation has not downloaded or executed it. Next work must capture, in one synchronized run:

- parsed fragment `startPTS` / `endPTS`;
- raw `elst`, `tfdt`, `trun`, and AAC sample durations;
- `SourceBuffer.buffered` immediately after each append;
- `FragmentTracker` state and `frag.gap`;
- `endListFragments` / `isEndListAppended('audio')`;
- audio/video `BUFFER_EOS`, `MediaSource.readyState`, and media-element `ended`.

Do not claim independent reproduction until those artifacts are captured.

### Apple documentation relevance

Apple's [Preparing Audio for HTTP Live Streaming](https://developer.apple.com/documentation/http-live-streaming/preparing-audio-for-http-live-streaming) explains AAC encoder priming and the need to account for it when preparing synchronized HLS audio. This is authoritative background for why priming exists; it does **not** document or confirm the hls.js/MSE false-gap behavior.

**Status as of 13 December 2026:** upstream eligibility remains verified; technical mechanism is supported by reporter traces and pinned hls.js source; independent execution and native AVPlayer applicability remain unverified. Article remains a draft on this branch and is not published or merged.
