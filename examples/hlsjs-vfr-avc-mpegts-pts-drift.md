# [HLS.js] VFR AVC MPEG-TS VOD accumulates video PTS drift across segments

> Investigation date: 18 December 2026  
> Upstream issue: https://github.com/video-dev/hls.js/issues/8221  
> Scope: hls.js MPEG-TS remuxing / timestamp continuity. This is not evidence of an AVPlayer defect.

## Eligibility at selection

- Issue #8221 is OPEN; last updated 4 December 2026.
- The issue has zero conversation comments at the check.
- The report says it supersedes #8220 and notes #7632 as a possibly related symptom.
- No linked resolving PR or accepted fix is identified in the issue record inspected.
- No complete confirmed workaround is reported.
- No authoritative root-cause resolution is present.

Re-check the issue, linked PRs, duplicates and release notes before relying on this status. OPEN alone is not proof of unresolved status.

## Reproduction evidence supplied by reporter

Environment:
- hls.js 1.7.4 stable and 1.7.5 canary.
- Edge 144 / Chromium on macOS 27.2.1.
- Generated continuous VOD, MPEG-TS, variable-frame-rate AVC.
- 12 TS segments, separate audio/video elementary streams.
- The reporter says FFprobe shows equal first audio and video PTS in each source TS.
- Both stable and development hosted demos load the playlist and segments.

Reported result when buffering sequentially from time zero:
- Segment 0 starts aligned.
- Segment 1 video starts 3.600 s later than audio.
- Segment 9 video starts 10.000 s later.
- Segment 11 video starts 11.611 s later.

The same segment 11 opened in a fresh player at start position 110 s reports 0.000 s audio/video start difference.

| Start position | Segment | Audio start | Video start | Difference |
|---:|---:|---:|---:|---:|
| 0 | 0 | 0.000 | 0.000 | 0.000 |
| 0 | 1 | 10.000 | 13.600 | +3.600 |
| 0 | 9 | 90.000 | 100.000 | +10.000 |
| 0 | 11 | 109.989 | 121.600 | +11.611 |
| 110 | 11 | 110.000 | 110.000 | 0.000 |

These are reporter-supplied measurements, not independently reproduced in this investigation.

## First-divergence candidate

The reporter identifies a potentially relevant remuxer path:
https://github.com/video-dev/hls.js/blob/v1.7.4/src/remux/mp4-remuxer.ts#L758-L769

In the first segment, the final two video DTS values are reportedly 3.8 s apart, while the next segment begins 0.2 s after the final frame. If the final sample duration is estimated by reusing the 3.8 s interval, the inferred end can overshoot the next segment boundary by 3.6 s.

That arithmetic matches the first observed offset:

3.8 s - 0.2 s = 3.6 s

Subsequent segments reportedly show a 1.0 s final frame interval and the same 0.2 s boundary spacing. The issue reporter suspects that the last-sample duration estimate and alignment to nextVideoTs propagate this error.

**This is a hypothesis, not an established root cause.** The numerical match is suggestive, but the remuxer source path and intermediate timestamp state must be traced before accepting it.

## Evidence ledger

| Claim | Evidence grade | Status |
|---|---|---|
| Sequential buffering diverges from fresh-start timing | Reporter-provided controlled reproduction | Reported, not independently run |
| Drift is already visible at FRAG_BUFFERED | Reporter states it is measurable there | Reported |
| First segment final DTS interval is 3.8 s and next boundary is 0.2 s later | Reporter-provided source analysis | Needs independent binary inspection |
| Reusing final sample duration explains +3.6 s | Arithmetic plus source-path hypothesis | Hypothesis |
| hls.js remuxer is responsible | Not yet established | Unverified |
| Native AVPlayer has the same defect | No native reproduction | Not established |

## Investigation plan

1. Obtain and hash the attached reproduction archive. Preserve the exact playlist and TS bytes.
2. Run ffprobe per segment and globally. Record stream time base, PTS, DTS, duration, frame rate, packet boundaries, and last two video DTS values.
3. Parse each TS independently and sequentially using the exact reported hls.js versions.
4. Instrument remuxVideo at the last sample-duration calculation and nextVideoTs alignment.
5. Capture, per segment: input DTS/PTS, inferred final sample duration, remuxed tfdt, trun sample durations, output PTS range, and audio/video startPTS.
6. Compare sequential startPosition=0 against fresh startPosition=110 using identical bytes and configuration.
7. Change only the final-sample duration estimate in a local experimental patch. Check whether the drift disappears without introducing gaps, overlap, non-monotonic decode timestamps, or A/V discontinuities.
8. Run a native AVPlayer control with the same compliant stream. Treat any difference as implementation-specific evidence, not proof that AVPlayer shares the hls.js defect.

## Falsification criteria

The current hypothesis is weakened or falsified if:
- the input TS packets do not exhibit the reported final DTS spacing;
- the remuxer does not reuse the previous DTS interval for the final sample;
- the first output divergence occurs before final-sample duration estimation;
- correcting that duration does not remove the cumulative offset;
- the same drift occurs when each segment is parsed/remuxed independently.

## Reusable engineering insight

A media timeline can be locally valid at every segment boundary and still drift during sequential remuxing if the final sample duration is inferred incorrectly. A fresh-start control is particularly useful: it distinguishes source timestamps from state accumulated by the sequential pipeline.

For variable-frame-rate content, do not assume the last observed DTS delta is a safe duration estimate for the final sample. Validate the segment boundary against the next segment's timestamp and inspect the generated fMP4 sample durations.

Do not generalize this hls.js report to AVPlayer, CoreMedia, or VideoToolbox without a native reproduction.

## Specialist prompt

```text
ROLE
Act as a senior media-container engineer, HLS/MPEG-TS reverse engineer, fMP4 remuxing specialist, and senior iOS AVFoundation investigator.

CASE
hls.js #8221:
https://github.com/video-dev/hls.js/issues/8221

OBJECTIVE
Independently determine why sequential buffering of a VFR AVC MPEG-TS VOD reportedly accumulates video PTS drift relative to audio, while opening the same final segment in a fresh player does not.

EVIDENCE HIERARCHY
1. Official Apple documentation and applicable MPEG/ISO/IETF specifications.
2. Commit-pinned hls.js and verified WebKit/open-source source; WebKit is not native AVPlayer source.
3. Controlled byte-level experiments, ffprobe output, TS packet traces, remuxer instrumentation, and device logs.
4. Explicitly labeled hypotheses.

ELIGIBILITY
Re-fetch issue #8221. Verify OPEN status, linked PRs, maintainer comments, duplicates (#8220 and #7632), follow-up issues, accepted fixes, releases, and complete workarounds. Exclude it if a resolution has since been accepted.

INVESTIGATION
- Obtain and hash the exact reproduction archive.
- Inspect TS packet PTS/DTS and per-segment time bases.
- Trace hls.js MP4Remuxer.remuxVideo final-sample duration estimation.
- Trace nextVideoTs alignment and timestamp-offset propagation.
- Capture tfdt, trun durations, remuxed PTS/DTS and per-fragment startPTS/endPTS.
- Compare sequential playback from zero with fresh playback at 110 seconds.
- Determine the earliest divergence, not merely the final 11.611-second symptom.

HYPOTHESIS TO TEST
The first segment reportedly has a 3.8-second final DTS interval but the next segment begins 0.2 seconds later. Reusing 3.8 seconds as the final sample duration could overestimate the end by 3.6 seconds. Verify this from the actual bytes and runtime state; do not assume it is the root cause.

CONTROLLED INTERVENTION
Change only the final-sample duration estimate in an experimental patch. Repeat both sequential and fresh-start tests. Check A/V sync, monotonic DTS, segment continuity, and regressions.

NATIVE APPLE CONTROL
If possible, play the identical compliant stream with AVPlayer and collect AVPlayerItem access/error logs and measured A/V timing. Do not infer native AVPlayer behavior from hls.js.

ROOT CAUSE ACCEPTANCE
Require deterministic reproduction, first causal divergence, direct source evidence, controlled intervention, falsification of alternatives, and regression coverage. Otherwise state ROOT CAUSE UNVERIFIED.

OUTPUT
Eligibility audit; exact source commit and line references; binary/timestamp evidence; timeline diagrams; controlled test results; competing hypotheses; regression tests; native AVPlayer applicability; and an article. Never invent tests, measurements, citations, root causes, or publication status.
```

## References

- Issue #8221: https://github.com/video-dev/hls.js/issues/8221
- Related symptom #7632: https://github.com/video-dev/hls.js/issues/7632
- hls.js v1.7.4 MP4Remuxer: https://github.com/video-dev/hls.js/blob/v1.7.4/src/remux/mp4-remuxer.ts#L758-L769
- hls.js issues: https://github.com/video-dev/hls.js/issues
