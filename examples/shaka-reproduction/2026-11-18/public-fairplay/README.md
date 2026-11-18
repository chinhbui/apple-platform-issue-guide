# Public FairPlay regression lab

## Final review — 18 November 2026

Use [reviewed-results.json](reviewed-results.json), produced by `rtk proxy node shaka-triage/public-fairplay/verify-results.cjs`, for conclusions. Some historical raw state labels were too permissive. The verifier checks 13 factual outcomes, including intentional failures; it does not claim 13 successful playback runs.

- Real AirPlay A/B on Shaka 4.16.11, Safari 26.3.1, the same SingleKey asset and Apple TV: [modern](results-airplay-41611-modern-handoff.json) emits **6006 twice**, despite an advancing local clock and its incorrect historical airplay-progress label. [Legacy](results-airplay-41611-legacy-handoff.json) has no Shaka/media errors in the 30 s wireless window, progresses with initial delay, and native controls continue advancing. Both routes were returned to Mac. See [issue 47](../issue-47/REPORT.md).
- The longer [clear→encrypted MSE run](results-clear-encrypted-512-long.json) has **media error 3 followed by recovery**. Its raw playback-progress label is not a clean pass. [Native legacy](results-clear-encrypted-512-native-legacy.json) crosses without errors in 30 s, with startup/key delay; no seamless-playback claim.
- [4.16.6 legacy](results-multikey-4166-legacy-30.json) completes **30 load/play cycles**, 90 license HTTP 200 responses, no Shaka errors. The similarly named modern -30 file contains only one stalled attempt.
- [5.0.4 modern](results-multikey-504-modern.json) captures 3016 and one license response; [same-version legacy](results-multikey-504-legacy.json) plays. Track-level first divergence of the original multi-key report remains unverified.
- [Native generated live 5.1.0](results-live-510-native.json) progresses and fires buffering=false. [Forced MSE](results-live-510-mse.json) fails load with 4040, HLS_MSE_ENCRYPTED_MP2T_NOT_SUPPORTED. This is an encrypted MPEG-TS public control, not the original provider's live stream.

The rows and short-window outcomes below preserve the earlier investigation stage and must be read with these longer controls and corrections.

Actual Safari 26.3.1 playback controls for local issues 52, 34/48 and 36. Public assets originate from Shaka's Axinom demo definitions and the original [mixed clear/encrypted #8335 report](https://github.com/shaka-project/shaka-player/issues/8335). `prepare.cjs` extracts Axinom configuration from pinned upstream `5e16349ab38819107597506066de9f2e3f0f6a82/demo/common/assets.js` via Babel AST. Public demonstration authorization is retained in fixtures.json; it is not logged in browser results.

`http-audit.json` records successful public master/audio/video/certificate HTTP fetches, byte counts and SHA256 hashes. The MultiKey fixture has distinct hashed audio/video SKD references. The mixed playlists have discontinuities around **120 s encrypted→clear** and **372.35 s clear→encrypted**. Hashes identify fetched playlist/certificate bytes, not every downloaded media segment. `provenance.json` hashes the actual local player bundles and gives upstream distribution references; it does not assert an independently verified download chain.

From the lab root:

```sh
rtk node shaka-triage/public-fairplay/prepare.cjs
rtk node shaka-triage/public-fairplay/audit.cjs
rtk node shaka-triage/public-fairplay/server.cjs
```

Open the following localhost URLs in Safari and click **Run FairPlay control**. Each page has one test run; reload to create a new control. Server listens on 127.0.0.1:9895. Use distinct `run` labels to preserve separate result files.

| Control | URL |
| --- | --- |
| Original encrypted→clear, affected 4.10.0 | `http://localhost:9895/?version=4.10.0&fixture=2&mse=1&start=116&run=mixed-410-modern` |
| Same public stream, 5.2.12 | `http://localhost:9895/?version=old&fixture=2&mse=1&start=116&run=mixed-512-modern` |
| Reverse clear→encrypted, 5.2.12 | `http://localhost:9895/?version=old&fixture=3&mse=1&start=368&run=clear-encrypted-512-modern` |
| SingleKey modern EME/native HLS | `http://localhost:9895/?version=old&fixture=0&run=axinom-single-modern` |
| SingleKey legacy Apple EME/native HLS | `http://localhost:9895/?version=old&fixture=0&legacy=1&run=axinom-single-legacy` |
| MultiKey same-title unload/load | `http://localhost:9895/?version=old&fixture=1&sequence=1&run=axinom-multi-modern` |
| 4.14.10 SingleKey→MultiKey | `http://localhost:9895/?version=4.14.10&fixture=0&legacy=1&sequence=1&next=1&duration=3000&run=second-title-414-legacy` |

The historical `version=old` server label maps to the **5.2.12** distribution, not 4.10.0. Always inspect `version` in the saved result. The server's `fixed` bundle is a separate issue-10703 experiment and is not the isolated PR #8354 build; use explicit version controls above for this investigation. The isolated #8354 source regression is instead `../issue-52/rerun.sh`.

The initial `results-multikey-4166-30.json` contains **one incomplete attempted trial**, not 30 completed trials. It stalled at startup after two successful license responses and usable key status; it did not reproduce a missing request. Additional bounded trials may be recorded separately. A requested trial count is not a measured count.

`run.js` captures event kinds/timestamps, Shaka numeric errors, media state, networking request categories/status and usable-key status. It records neither SPC/CKC/initData payloads, content keys nor authorization headers. Request type 2 is LICENSE. Native HLS playlist/segment traffic may bypass Shaka's networking filter; absence from these rows is not proof that a native request was absent. Legacy EME can bypass the standard MediaKeys instrumentation. Key-status callbacks may repeat; event count is not a distinct-key count. No license request is issued by the HTTP audit without a legitimate browser SPC.

Recorded Safari outcomes: affected mixed 4.10.0 fails with 3016/media error 3; 5.2.12 crosses both public mixed boundaries in short controls. Axinom SingleKey modern/legacy, MultiKey reload and 4.14.10 second-title sequence pass. These are real FairPlay playback results, but browser version comparison changes multiple player components. They do not independently isolate a particular patch or establish native AVPlayer behavior. All videos were muted; audible continuity is unmeasured.

Safari was driven through CUA. An earlier WebDriver attempt was refused because remote automation is disabled; that refusal is retained at `../issue-48/public/safari-session.json`. No Safari security/automation setting was changed. No physical-device/native AVPlayer test was executed.
