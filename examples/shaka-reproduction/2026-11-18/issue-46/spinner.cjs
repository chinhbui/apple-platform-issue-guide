// Optional UI mitigation, not a Shaka buffering-state or FairPlay fix.
// Monotonic sampled times in milliseconds. Intended cadence: 250 ms.
function createSpinnerState() {
 let previous=null,progressSince=null;
 return s => {
  const active=!s.paused&&!s.seeking&&!s.ended&&s.playbackRate>0;
  const progressed=active&&previous&&s.now>previous.now&&s.now-previous.now<=1000&&s.currentTime>previous.currentTime+0.001&&s.currentTime-previous.currentTime<2;
  if(!progressed)progressSince=null;
  else if(progressSince===null)progressSince=previous.now;
  const sustained=progressSince!==null&&s.now-progressSince>=1000;
  previous={now:s.now,currentTime:s.currentTime};
  return active&&s.reportedBuffering&&!sustained;
 };
}
module.exports={createSpinnerState};
