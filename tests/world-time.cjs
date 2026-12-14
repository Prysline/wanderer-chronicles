'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname, '../src/world-time.js'), 'utf8');
const scope = vm.createContext({});
vm.runInContext(code, scope);
const call = (name, ...args) => vm.runInContext(name, scope)(...args);
assert.equal(call('minuteAt', 1, 8, 0), 480);
assert.equal(call('minuteAt', 2, 0, 0), 1440);
assert.equal(call('worldDayAt', 1439), 1);
assert.equal(call('worldDayAt', 1440), 2);
assert.equal(call('worldTimeLabel', 480), '第 1 日 08:00');
assert.equal(call('worldTimeLabel', 1440), '第 2 日 00:00');
assert.equal(call('nextWorldMidnight', 1440), 2880);
const events = [];
assert.equal(call('advanceMinuteClock', 1430, 1460, (a,b) => events.push(['segment',a,b]), at => events.push(['day',at])), 2890);
assert.deepEqual(events, [['segment',1430,1440],['day',1440],['segment',1440,2880],['day',2880],['segment',2880,2890]]);
const split = [], whole = [];
call('advanceMinuteClock', 480, 3000, (a,b) => whole.push(b-a), at=>whole.push('day:'+at));
let t = 480;
for (const step of [20, 900, 10, 2070]) t = call('advanceMinuteClock', t, step, (a,b) => split.push(b-a), at=>split.push('day:'+at));
assert.equal(t, 3480);
assert.equal(whole.filter(v=>typeof v==='string').length, 2);
assert.equal(split.filter(v=>typeof v==='string').length, 2);
assert.equal(whole.filter(v=>typeof v==='string').join(','), split.filter(v=>typeof v==='string').join(','));
assert.throws(() => call('minuteAt', 0, 8, 0), /RangeError/);
assert.throws(() => call('minuteAt', 1, 24, 0), /RangeError/);
assert.throws(() => call('advanceMinuteClock', 0, -1, ()=>{}, ()=>{}), /RangeError/);
console.log('world-time: passed');

// Exercise the actual generated game, not a separate simulator.
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function game(initial){
  const memory=new Map(initial?[['wanderer_sandbox_v3',JSON.stringify(initial)]]:[]);
  const c=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},confirm:()=>true});
  vm.runInContext(script,c);if(!initial)c.newGame('時鐘測試','12345');
  return {c,state:()=>JSON.parse(vm.runInContext('JSON.stringify(s)',c)),memory};
}
const g=game();const init=g.state();assert.equal(init.v,3);assert.equal(init.worldMinute,480);assert.equal(init.day,1);
g.c.advanceWorldTime(959);assert.equal(g.state().worldMinute,1439);assert.equal(g.state().day,1);assert.equal(g.state().r,init.r);g.c.save();
const reload=game(g.state());assert.deepEqual(reload.state(),g.state());reload.c.advanceWorldTime(1);g.c.advanceWorldTime(1);assert.deepEqual(reload.state(),g.state());assert.equal(g.state().day,2);
const wholeGame=game(init);wholeGame.c.advanceWorldTime(960);assert.deepEqual(wholeGame.state(),g.state());
const previous=JSON.parse(JSON.stringify(init));previous.v=2;delete previous.worldMinute;assert(!g.c.valid(previous));
assert.equal(call('advanceMinuteClock',1439,30,()=>{},()=>false),1440);
console.log('world-time integration: v3 start, minute state, midnight, deterministic reload and old-format rejection passed');

// Real waiting uses the same clock and saves consistent nodes. A reload pauses, never catches up.
const partial=game();partial.c.advanceWorldTime(930);const beforeWait=partial.state();assert.equal(beforeWait.worldMinute,1410);
assert(partial.c.startWaitActivity(60));assert(partial.c.advanceWaitActivity(15));const checkpoint=partial.state();assert.equal(checkpoint.worldMinute,1425);assert.equal(checkpoint.r,beforeWait.r);assert(partial.c.valid(checkpoint));
const paused=game(checkpoint);assert.equal(paused.state().playerActivity.state,'paused');assert.equal(paused.state().worldMinute,1425);assert.equal(paused.state().r,checkpoint.r);assert.equal(JSON.parse(paused.memory.get('wanderer_sandbox_v3')).playerActivity.state,'running');
const noAction=paused.state();paused.c.trade(0,true);paused.c.toggleFollow(noAction.npcs[0].id);paused.c.heal();assert.deepEqual(paused.state(),noAction);assert(!paused.c.advanceWaitActivity(10));
assert(paused.c.resumeWaitActivity());const done=paused.state();assert.equal(done.worldMinute,1470);assert.equal(done.activityResult.outcome,'completed');assert.equal(done.activityResult.endMinute-done.activityResult.startMinute,60);assert.equal(done.player.food,beforeWait.player.food);assert.equal(done.player.satiety,beforeWait.player.satiety-300);assert.equal(done.player.stamina,beforeWait.player.stamina-120);assert(!done.playerActivity);assert(paused.c.valid(done));
const uninterrupted=game(beforeWait);uninterrupted.c.waitHour();assert.deepEqual(uninterrupted.state(),done);assert.deepEqual(game(done).state(),done);assert(paused.c.dismissActivityResult());assert(!paused.state().activityResult);
const interrupted=game();interrupted.c.startWaitActivity();interrupted.c.advanceWaitActivity(20);interrupted.c.pauseWaitActivity();assert(interrupted.c.endWaitActivity());assert.equal(interrupted.state().activityResult.outcome,'interrupted');assert.equal(interrupted.state().worldMinute,500);assert(interrupted.c.valid(interrupted.state()));
const badActivity={...checkpoint,playerActivity:{...checkpoint.playerActivity,duration:5}};assert(!partial.c.valid(badActivity));
console.log('activity integration: actual wait, midpoint persistence, paused reload, blocked mutations, cross-day deterministic resume and interrupt passed');
