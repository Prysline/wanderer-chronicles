'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const fixtureContext=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}}});
vm.runInContext(source,fixtureContext);
function placeFixture(w){
  fixtureContext.fixture=w;
  return JSON.parse(vm.runInContext('JSON.stringify(convertSaveText(initializePlaceState(fixture)))',fixtureContext));
}
// Test-only fixture construction. Production must reject the historical v2 input.
function clockFixture(v2){assert.equal(v2.v,2);const npc=n=>({...n,satiety:6000,stamina:6000,npcGoal:'補給',npcProgress:{loc:n.loc,food:0,herb:0,work:0,gatherPractice:0,workPractice:0}});return placeFixture({...v2,npcs:v2.npcs.map(npc),...(v2.dormantVisitors?{dormantVisitors:v2.dormantVisitors.map(npc)}:{}),v:5,worldMinute:(v2.day-1)*1440+480,player:{...v2.player,satiety:6000,stamina:6000,starvationMinutes:0,recoveryRemainder:0,foodShortage:false,lifeProgress:{loc:v2.player.loc,food:0,herb:0,work:0,gatherPractice:0,workPractice:0}}});}
function setFixtureDay(world,day){world.worldMinute=(day-1)*1440+world.worldMinute%1440;}
module.exports={clockFixture,setFixtureDay};
