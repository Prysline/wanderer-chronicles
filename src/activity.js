// v0.4-A: first persisted activity. The wait uses the shared world clock;
// daily survival is still the legacy settlement until the life rules are converted.
function validPlayerActivity(w){
  const a=w.playerActivity,r=w.activityResult,whole=n=>Number.isSafeInteger(n)&&n>=0;
  const base=x=>x&&typeof x==='object'&&!Array.isArray(x)&&x.kind==='wait'&&
    whole(x.startMinute)&&whole(x.duration)&&x.duration>0&&Number.isSafeInteger(x.startMinute+x.duration)&&
    Number.isSafeInteger(x.loc)&&x.loc>=0&&x.loc<towns.length;
  if(Object.hasOwn(w,'playerActivity')){
    if(!base(a)||w.dead||w.battle||a.loc!==w.player.loc||!['running','paused'].includes(a.state)||
      a.startMinute>w.worldMinute||w.worldMinute-a.startMinute>=a.duration||Object.hasOwn(w,'activityResult'))return false;
  }
  if(Object.hasOwn(w,'activityResult')){
    if(!base(r)||!whole(r.endMinute)||r.endMinute<r.startMinute||r.endMinute>w.worldMinute||
      r.endMinute-r.startMinute>r.duration||!['completed','interrupted','failed'].includes(r.outcome))return false;
    if(r.outcome==='completed'&&r.endMinute-r.startMinute!==r.duration)return false;
    if(r.outcome==='interrupted'&&r.endMinute-r.startMinute>=r.duration)return false;
    if(r.outcome==='failed'&&!w.dead)return false;
  }
  return true;
}
function hydrateJourney(w){
  attachWorldClock(w);
  // No offline simulation, RNG use or extra cost. A successful saved checkpoint is resumed explicitly.
  if(w.playerActivity)w.playerActivity.state='paused';
  return w;
}
function startWaitActivity(duration=60){
  if(!s||blocked()||!Number.isSafeInteger(duration)||duration<1||!Number.isSafeInteger(s.worldMinute+duration))return false;
  delete s.activityResult;
  s.playerActivity={kind:'wait',state:'running',startMinute:s.worldMinute,duration,loc:s.player.loc};
  commit();return true;
}
function finishWaitActivity(outcome){
  const a=s.playerActivity;
  s.activityResult={kind:a.kind,startMinute:a.startMinute,endMinute:s.worldMinute,duration:a.duration,loc:a.loc,outcome};
  delete s.playerActivity;
}
function advanceWaitActivity(minutes){
  const a=s?.playerActivity;
  if(!a||a.state!=='running'||!Number.isSafeInteger(minutes)||minutes<1)return false;
  const end=a.startMinute+a.duration,target=s.worldMinute+Math.min(minutes,end-s.worldMinute);
  // Checkpoint at each midnight and at the requested node. No per-minute writes.
  while(s.playerActivity&&s.worldMinute<target){
    const next=Math.min(target,nextWorldMidnight(s.worldMinute));
    advanceWorldTime(next-s.worldMinute,settleLegacyDay);
    if(s.dead)finishWaitActivity('failed');
    else if(s.worldMinute===end)finishWaitActivity('completed');
    commit();
  }
  return true;
}
function pauseWaitActivity(){
  if(s?.playerActivity?.state!=='running')return false;
  s.playerActivity.state='paused';commit();return true;
}
function resumeWaitActivity(){
  const a=s?.playerActivity;
  if(!a||a.state!=='paused')return false;
  a.state='running';commit();
  return advanceWaitActivity(a.startMinute+a.duration-s.worldMinute);
}
function endWaitActivity(){
  if(!s?.playerActivity||!confirm('結束目前活動？已經過的時間及消耗不會退回。'))return false;
  finishWaitActivity('interrupted');commit();return true;
}
function dismissActivityResult(){
  if(!s?.activityResult)return false;
  delete s.activityResult;commit();return true;
}
function waitHour(){if(startWaitActivity(60))advanceWaitActivity(60)}
