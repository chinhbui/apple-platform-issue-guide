// Exercises the actual MSE workaround entry point in both pinned revisions.
// Synthetic BMFF metadata fixture; does not claim Safari playback validation.
describe('AppleTransitionRegression', () => {
  it('selects clear sample description and preserves media payload', () => {
    spyOn(shaka.util.Platform, 'isApple').and.returnValue(true);
    const name = text => Array.from(text, c => c.charCodeAt(0));
    const media = new Uint8Array([
      0,0,0,52, ...name('moof'),
      0,0,0,44, ...name('traf'),
      0,0,0,16, ...name('tfhd'), 0,0,0,0, 0,0,0,1,
      0,0,0,20, ...name('trun'), 0,0,0,1, 0,0,0,0, 0,0,0,1,
      0,0,0,12, ...name('mdat'), 10,20,30,40,
    ]);
    const state = {
      sourceBufferTypes_: new Map([['audio', 'audio/mp4']]),
      expectedEncryption_: new Map([['audio', true]]),
      playerInterface_: {getKeySystem: () => 'com.apple.fps'},
      config_: {insertFakeEncryptionInInit: true},
    };
    const reference = {
      startTime: 0, initSegmentReference: {encrypted: false},
      getUris: () => ['fixture.mp4'],
    };
    const fn = shaka.media.MediaSourceEngine.prototype.workAroundBrokenPlatforms_;
    // The merged patch changes this private method's argument shape.
    const result = fn.length === 5 ?
      fn.call(state, {}, media, 0, 'audio', 'fixture.mp4') :
      fn.call(state, {}, media, reference, 'audio');
    const bytes = shaka.util.BufferUtils.toUint8(result);
    const view = shaka.util.BufferUtils.toDataView(bytes);
    expect(view.getUint32(24) & 2).toBe(2); // tfhd desc-present flag
    expect(view.getUint32(32)).toBe(2); // clear sample description
    expect(view.getUint32(52)).toBe(5); // trun offset grows four bytes
    expect(Array.from(bytes.slice(-4))).toEqual([10,20,30,40]);
  });
});
