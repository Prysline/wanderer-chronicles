'use strict';
const assert=require('node:assert/strict');
// Test-only fixture construction. Production must reject the historical v2 input.
function clockFixture(v2){assert.equal(v2.v,2);return {...v2,v:3,worldMinute:(v2.day-1)*1440+480,player:{...v2.player,satiety:6000,stamina:6000,starvationMinutes:0,recoveryRemainder:0,foodShortage:false,lifeProgress:{loc:v2.player.loc,food:0,herb:0,work:0,gatherPractice:0,workPractice:0}}};}
function setFixtureDay(world,day){world.worldMinute=(day-1)*1440+world.worldMinute%1440;}
module.exports={clockFixture,setFixtureDay};
