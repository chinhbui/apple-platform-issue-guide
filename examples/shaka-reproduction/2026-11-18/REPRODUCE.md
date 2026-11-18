# Reconstruct the scenes and verify the solutions

Run from this directory. Requirements: Node 24+, npm, Git, tar, uv and installed Google Chrome. Java 21 is additionally needed for a compiled Shaka build. Safari/FairPlay/AirPlay controls require a Mac and, for handoff, an actual receiver.

Install the kit's pinned development dependencies:

    npm ci

## Actual-source unit regressions

For issues 41, 45, 52, 53 and 55, prepare the baseline while retaining the regression tests, then run it. A nonzero test exit is expected for the documented bug. Prepare the fixed state and run again:

    node prepare.mjs 53 --red
    node reproduce.mjs 53
    node prepare.mjs 53
    node reproduce.mjs 53

Substitute the issue number. Preparation downloads an exact source archive, changes only the bounded production files, installs that source's locked dependencies and generates its test boot files. It creates ignored source directories and must not be pointed at an existing developer checkout.

| Issue | Observed regression | Supplied solution |
|---|---|---|
| 55 | Retry redelivers prefix/late bytes; 4 red → 4 green | Pinned NetworkingEngine patch |
| 54 | Five implicit-IV high-sequence corruptions | Modulo/division IV derivation; standalone actual-source WebCrypto test |
| 53 | Rejected generateRequest leaves an unclosed session | Close the dropped session; 121-test DrmEngine scope |
| 52 | Actual Apple MP4 path omits the sample-description flag | Full five-file production patch; 84-test scope. This does not eliminate the newer Safari residual decode/recovery observation. |
| 45 | Refreshed LL-HLS partial references are discarded | Merge rebuilt known live references |
| 41 | Contiguous AAC append recalculates timestampOffset | Preserve offset for bounded contiguous audio jitter |
| 38 | Empty native IDs/duplicate metadata leave incorrect active tracks | Stable Shaka identity plus explicit deactivation |

Small seams can run without a whole Shaka checkout:

    node prepare.mjs 38
    node reproduce.mjs 38
    node prepare.mjs 43
    node reproduce.mjs 43
    node reproduce.mjs 54
    node issue-43/native-url-renewal-test.cjs
    node issue-46/spinner-test.cjs

The 38/43 harnesses parse the actual pinned methods with Babel; collaborators/native track objects are mocked. The AES harness executes the actual source functions with Node WebCrypto and an independent BigInt IV reference. These are not Safari/device playback claims.

## Complete HEVC candidate: issue 56

The exact generated AVC and HEVC TS fixture bytes are included under issue-56/fixtures. Encoder argv and byte/NAL audits are retained there. The complete five-file candidate applies on top of ed8e14db624bea92239f46ec24fa319149e20699.

    node prepare.mjs 56
    node reproduce.mjs 56
    cd issue-56/private-source
    uv run build/build.py --name hevc-continuity --skip-ts +@complete -@ui
    cd ..
    node ../public-fairplay/download-players.mjs 5.2.12
    mkdir -p sources
    cp ../public-fairplay/.cache/shaka-5.2.12.js sources/shaka-5.2.12.js
    SHAKA_FIXED_BUNDLE=private-source/dist/shaka-player.hevc-continuity.js SHAKA_TEST_REPORT=logs/browser-hevc-compiled.json node browser-fixed.mjs
    node verify-hevc-compiled.cjs

Expected bounded result: old AVC reports 3018; candidate AVC and HEVC each render 100 frames with continuous [0.08,4.08] buffers; AVC seek controls pass. The supplied recorded run has 136 passing codec/parser/MSE tests and matching 100 decoded picture hashes. See [HEVC-FOLLOWUP.md](issue-56/HEVC-FOLLOWUP.md) for interventions and limits.

To verify the two slice-retention regressions are red, use a disposable prepared source: node prepare.mjs 56 --red, then run the H265 RASL filter through Karma. Restore the candidate with node prepare.mjs 56 before other controls. The baseline retains only the codec regression tests; the reviewed MSE lifecycle tests are part of the complete candidate.

## Safari, public FairPlay and actual AirPlay

    node public-fairplay/prepare.cjs
    node public-fairplay/download-players.mjs
    node public-fairplay/server.cjs

Open the localhost URLs in [the public lab guide](public-fairplay/README.md) and click Run. Use a fresh page per modern/legacy cell, the same asset and receiver, and a unique run label. Explicit legacy installation occurs before Player construction. Public manifest/certificate/license access was verified during the recorded run; services can change.

Run node public-fairplay/verify-results.cjs to verify the 13 recorded evidence assertions. It deliberately expects the modern AirPlay 6006 and the recovered MSE decode error; an advancing media clock or a historical raw state label is insufficient for a clean pass. Inspect actual event records before interpreting a new run.
