# Residual HEVC gap: two independent client defects isolated

The custom candidate in `hevc-continuity-fix.patch`, applied on top of pinned Shaka `ed8e14db624bea92239f46ec24fa319149e20699`, plays the exact original HEVC bytes to completion with **100 frames and one continuous [0.08,4.08] buffered range** in Chrome 158. Both the complete uncompiled path and a freshly compiled release-mode Player/transmuxer build pass. It is additional local work, not an upstream merged or released fix.

Two independent changes are necessary. `H265.parseFrame` discards all four RASL slices (NAL types 8/9) from the fixture, while AUD units still cause four samples to be emitted. Keeping those slices changes direct MSE playback at a fixed offset from 96 to 100 frames. FFmpeg decodes the original concatenated TS and patched generated MP4 into 100 pictures with identical per-picture MD5 hashes, in the same order.

At the CRA in segment 2, MediaSourceEngine also changes timestampOffset from -1.4 to -1.24 seconds, aborting/resetting the SourceBuffer. That reset prevents continuous decoding of leading pictures and creates the [1.92,2.24] gap. Preserving decoder state across that continuous CRA append removes the gap. The fixture has 21/25/25/29 pictures at 25 fps but EXTINF 1/1/1/1.16; playlist-grid timing therefore differs from its continuous sample clock. This packaging discrepancy helps trigger offset correction; it does not explain the four slices discarded before MSE.

The candidate only treats CRA as continuation when a successfully appended full video segment has the same stream ID and discontinuity sequence and its playlist end matches this start within 1 ms. Cold entry, stream switch, discontinuity and nonconsecutive references keep the prior keyframe/reset interpretation. Existing seek/adaptation flags and a discrepancy of at least one segment still force correction. State clears on init, chunked input, failure and decoder abort. An append-generation guard prevents an older pending append from restoring continuity after a newer invalidating operation. IDR interpretation remains unchanged; CRA still counts as a keyframe for the transmuxer and default parser callers.

| Intervention | Full Player frames | Buffer |
|---|---:|---|
| Original pinned source | 91–92 | gap [1.92,2.24] |
| Retain RASL only | 92 | same gap |
| Preserve CRA offset only | 96 | continuous |
| Both | 100 | continuous |

The baseline browser counter varies by one picture around the gap, so the regression asserts its exact structural gap and byte omission, not a stable baseline display count. Fixed 100-frame playback and byte/pixel assertions are deterministic in the recorded runs.

Re-run from this directory:

```sh
rtk proxy node hevc-source.mjs before # expected exit 1, four missing RASL slices
rtk proxy node hevc-source.mjs after  # expected exit 0, zero missing slices
rtk proxy node hevc-mse.mjs
rtk proxy node hevc-player.mjs
rtk proxy node verify-hevc.mjs
```

The last command also checks the saved FFmpeg pixel hashes. To regenerate those after source changes, concatenate generated hevc-after init/media files into a private MP4 and run FFmpeg framemd5 against it and the concatenated original TS. Paths and exact bytes are preserved here.

Final scoped verification: **136 H265/TsParser/MediaSourceEngine Jasmine tests pass**, including seek/large-jump/adaptation controls, synchronous and asynchronous append failure, queued init/chunked input, decoder abort and two new real-code RASL regression cases. Those RASL cases fail against the baseline codec (2 FAILED) and pass with the candidate. The lifecycle regression log preserves 6 failures before the review fixes. ESLint passes on all five changed files. Run within private-source:

```sh
rtk proxy node node_modules/karma/bin/karma start --single-run --port 9879 --settings '{"browsers":["ChromeHeadless"],"quick":true,"filter":"^(H265|TsParser|MediaSourceEngine)","random":false,"log_level":"error"}'
```

Evidence: logs/hevc-before-nal.json, logs/hevc-after-nal.json, logs/hevc-mse.json, logs/hevc-player.json, logs/hevc-controls.log, logs/hevc-original.md5 and logs/hevc-after.md5. The real-source browser gate controls assert cold=false, contiguous=true, switched-stream=false, discontinuity=false, nonconsecutive=false. The reference/frame preservation check uses actual captured fixture NALs, not a modeled parser.

Compiled artifact: `private-source/dist/shaka-player.hevc-continuity.js`, with standalone transmuxer worker. Build command: `rtk proxy uv run build/build.py --name hevc-continuity --skip-ts +@complete -@ui`. From this issue directory, run `SHAKA_FIXED_BUNDLE=private-source/dist/shaka-player.hevc-continuity.js SHAKA_TEST_REPORT=logs/browser-hevc-compiled.json rtk proxy node browser-fixed.mjs`, then `rtk proxy node verify-hevc-compiled.cjs`. AVC and HEVC both render 100 frames, both buffers are continuous, AVC cold-load/buffered-seek controls pass, and the old release still reports 3018. `logs/hevc-compiled-verification.json` pins bundle/worker/patch/source hashes; the reported package version is not release-containment evidence.

The complete five-file patch was checked for forward application against the exact base and reverse application against the candidate. The on-demand source setup is documented in ../REPRODUCE.md. Earlier partial intervention patches are not substitutes for the complete reviewed patch.

Limitations: no Safari/physical-device HEVC run, HEVC cold random-access decode or decoder-picture-buffer instrumentation. The retained RASL bytes are required for continuous playback; this does not promise display of pre-CRA leading pictures on cold entry. Wider CRA/RADL/BLA variants, actual LL-HLS chunked playback and ABR stress still need coverage. Original shared lab sources and logs were not modified.
