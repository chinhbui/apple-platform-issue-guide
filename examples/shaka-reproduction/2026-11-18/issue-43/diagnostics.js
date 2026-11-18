/* Attach BEFORE player.load. No URLs, certificate, session IDs, init data,
 * license bodies or error.message are read. Save returned rows after stop(). */
(function(root) {
  root.installShakaDiagnostics = function(player, video, options = {}) {
    const rows = [], remove = [], restore = [];
    const clock = options.now || (() => performance.now());
    const record = (kind, data = {}) => rows.push({at: clock(), kind, ...data});
    function listen(target, type, fn) {
      if (!target?.addEventListener) return;
      target.addEventListener(type, fn);
      remove.push(() => target.removeEventListener(type, fn));
    }
    const sessions = new WeakSet();
    function watch(session) {
      if (!session || sessions.has(session)) return;
      sessions.add(session);
      listen(session, "message", e => record("eme.message", {messageType: e.messageType}));
      listen(session, "keystatuseschange", () => {
        const statuses = [];
        session.keyStatuses?.forEach(status => statuses.push(status));
        record("eme.keystatuseschange", {statuses});
      });
    }
    // Optional prototype tracing; disabled by default. Restore when stopped.
    function wrap(proto, name, before, after) {
      const descriptor = proto && Object.getOwnPropertyDescriptor(proto, name);
      if (!descriptor?.value || (!descriptor.writable && !descriptor.configurable)) return;
      const original = descriptor.value;
      function replacement(...args) {
        before?.(this, args);record("api." + name + ".call");
        let result;
        try { result = original.apply(this, args); }
        catch (e) { record("api." + name + ".throw", {name: e.name}); throw e; }
        after?.(result);
        if (result?.then) result.then(() => record("api." + name + ".resolve"),
          e => record("api." + name + ".reject", {name: e.name}));
        return result;
      }
      Object.defineProperty(proto, name, {...descriptor, value: replacement});
      restore.push(() => {if (proto[name] === replacement) Object.defineProperty(proto, name, descriptor);});
    }
    if (options.traceEme) {
      wrap(root.HTMLMediaElement?.prototype, "setMediaKeys");
      wrap(root.MediaKeys?.prototype, "createSession", null, watch);
      wrap(root.MediaKeySession?.prototype, "generateRequest", watch);
      wrap(root.MediaKeySession?.prototype, "update", watch);
    }
    for (const type of ["encrypted", "waitingforkey", "playing", "waiting", "stalled", "seeking", "seeked", "pause", "ended", "loadedmetadata", "error", "webkitcurrentplaybacktargetiswirelesschanged"]) {
      listen(video, type, () => record("media." + type, {
        time: video.currentTime, readyState: video.readyState,
        networkState: video.networkState, paused: video.paused, seeking: video.seeking,
        errorCode: video.error?.code ?? null,
        wireless: video.webkitCurrentPlaybackTargetIsWireless ?? null,
      }));
    }
    listen(player, "buffering", e => record("shaka.buffering", {buffering: e.buffering}));
    listen(player, "error", e => record("shaka.error", {code: e.detail?.code}));
    for (const type of ["connecting", "connect", "disconnect"]) listen(video.remote, type, () => record("remote." + type));
    const engine = player.getNetworkingEngine();
    const request = type => record("network.request", {type});
    const response = (type, value) => record("network.response", {type, status: value.status});
    engine.registerRequestFilter(request);engine.registerResponseFilter(response);
    const sample = () => {
      const ranges=[];
      for(let i=0;i<video.buffered.length;i++)ranges.push([video.buffered.start(i),video.buffered.end(i)]);
      // Presence is useful; never retain raw currentSrc (which may contain tokens).
      record("sample", {time:video.currentTime,paused:video.paused,seeking:video.seeking,
        readyState:video.readyState,networkState:video.networkState,
        sourceKind:video.currentSrc?.startsWith("blob:")?"blob":video.currentSrc?"url":"empty",ranges});
    };
    sample();const timer=setInterval(sample, options.interval || 250);
    let stopped=false;
    return {rows,stop(){if(stopped)return;stopped=true;clearInterval(timer);remove.forEach(fn=>fn());restore.reverse().forEach(fn=>fn());engine.unregisterRequestFilter(request);engine.unregisterResponseFilter(response);record("stopped");}};
  };
})(typeof window !== "undefined" ? window : globalThis);
