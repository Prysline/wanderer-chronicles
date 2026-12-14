'use strict';
const assert=require('node:assert/strict');
// Test-only fixture construction. Production must reject the historical v2 input.
function clockFixture(v2){assert.equal(v2.v,2);return {...v2,v:3,worldMinute:(v2.day-1)*1440+480};}
function setFixtureDay(world,day){world.worldMinute=(day-1)*1440+world.worldMinute%1440;}
module.exports={clockFixture,setFixtureDay};
