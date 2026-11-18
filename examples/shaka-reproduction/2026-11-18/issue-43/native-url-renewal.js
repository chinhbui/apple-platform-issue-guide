/* Opt-in application integration for native HLS, using Shaka 4.3.3 public APIs.
 * A reload may interrupt playback. This does not intercept native HTTP requests.
 * getFreshUrl() must return the SAME asset with authoritative epoch expiresAt.
 * Stop before application load/unload/destroy/asset changes. No error retries.
 */
function createNativeUrlRenewal({player, video, getFreshUrl, initialExpiresAt,
  leadMs = 30000, minValidityMs = 1000, onError,
  now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout}) {
  if (!player || !video || typeof getFreshUrl !== "function" ||
      typeof onError !== "function" || !Number.isFinite(leadMs) || leadMs <= 0 ||
      !Number.isFinite(minValidityMs) || minValidityMs < 0 ||
      !Number.isFinite(initialExpiresAt)) {
    throw new TypeError("Invalid signed URL renewal contract");
  }
  let stopped = false, timer = null, pending = null;
  const clear = () => {if (timer !== null) clearTimer(timer); timer = null;};
  function arm(expiresAt) {
    clear();
    if (stopped) return;
    const delay = Math.max(0, expiresAt - leadMs - now());
    // Browser timers clamp large delays; re-evaluate rather than renew early.
    timer = setTimer(() => {
      timer = null;
      if (expiresAt - leadMs > now()) {arm(expiresAt); return;}
      renewNow().catch(error => {try {onError(error);} catch (_) {/* App owns error UI. */}});
    }, Math.min(delay, 2147483647));
  }
  async function perform() {
    clear();
    const fresh = await getFreshUrl();
    if (stopped) return {status: "stopped"};
    if (!fresh || typeof fresh.url !== "string" || !fresh.url ||
        !Number.isFinite(fresh.expiresAt) ||
        fresh.expiresAt <= now() + leadMs + minValidityMs) {
      throw new Error("Fresh signed URL has missing or insufficient expiry metadata");
    }
    // Capture user intent after URL fetch, immediately before disruptive load.
    const wasPaused = video.paused;
    const time = video.currentTime;
    const wasLive = player.isLive();
    const range = wasLive ? player.seekRange() : null;
    const offset = range && Number.isFinite(range.start) &&
      Number.isFinite(range.end) && range.end > range.start && Number.isFinite(time) ?
      Math.max(0, range.end - time) : null;
    await player.load(fresh.url, wasLive ? null : time);
    if (stopped) return {status: "stopped"};
    if (wasLive && offset !== null) {
      const next = player.seekRange();
      if (next && Number.isFinite(next.start) && Number.isFinite(next.end) &&
          next.start < next.end) {
        video.currentTime = Math.min(next.end, Math.max(next.start, next.end - offset));
      }
    }
    if (wasPaused) video.pause();
    else await video.play(); // Autoplay rejection is surfaced, never hidden/retried.
    if (stopped) return {status: "stopped"};
    if (fresh.expiresAt <= now() + leadMs + minValidityMs) {
      throw new Error("Fresh signed URL expired too close to load completion");
    }
    arm(fresh.expiresAt);
    return {status: "renewed", expiresAt: fresh.expiresAt};
  }
  function renewNow() {
    if (stopped) return Promise.reject(new Error("Signed URL renewal stopped"));
    if (pending) return pending;
    pending = perform().catch(error => {stopped = true; clear(); throw error;})
        .finally(() => {pending = null;});
    return pending;
  }
  arm(initialExpiresAt);
  return {renewNow, stop() {stopped = true; clear();}};
}
if (typeof module !== "undefined") module.exports = {createNativeUrlRenewal};
