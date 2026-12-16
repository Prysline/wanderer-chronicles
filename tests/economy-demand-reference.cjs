'use strict';
// Reproduce frozen demand observation; does not run in the normal candidate gate.
const fs=require('node:fs'),crypto=require('node:crypto');
const [file,output]=process.argv.slice(2);
if(!file||!output)throw Error('usage: node tests/economy-demand-reference.cjs reference.html output.json');
const bytes=fs.readFileSync(file),blob=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if(blob!=="68276ef6360ab85d7bac0a31e524b56bbafba040")throw Error('Wrong fixed reference HTML');
const src=bytes.toString('utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const anchor="    s.worldMinute+=step;\n    if(s.v===6)delete s.workDeniedAt;";
if(src.split(anchor).length!==2)throw Error('observer anchor');
function observeDemand(seed,days){
  commit=()=>{};newGame('需求時間觀測',String(seed));s.v=6;
  if(!initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)))throw Error('opening');
  const blank=()=>({presence:0,short:0,urgent:0,urgentUnaffordable:0,missingUnitMinutes:0,affordableUnitMinutes:0,pendingUnitMinutes:0});
  const rows=towns.map(t=>({name:t.n,residents:blank(),visitors:blank()}));
  // Expose callback only inside the instrumented engine.
  observeDemandStep=step=>{
    for(const n of s.npcs){
      if(!workTownPosition(s,n)||isVisitor(n)&&s.day>=n.visitorUntil)continue;
      const i=n.loc,d=personFoodOfferDemand(n,price(i,0));if(!d)continue;
      const t=rows[i][isVisitor(n)?'visitors':'residents'],urgent=Math.max(0,step-d.dueMinutes);
      t.presence+=step;t.short+=d.missing?step:0;t.urgent+=urgent;t.urgentUnaffordable+=d.affordable===0?urgent:0;
      t.missingUnitMinutes+=step*d.missing;t.affordableUnitMinutes+=step*d.uncommittedAffordable;t.pendingUnitMinutes+=step*d.pending;
    }
  };
  for(let d=0;d<days;d++){advanceWorldDay();if(!valid(s,6))throw Error('invalid '+seed+' day '+(d+1));}
  return {rows,state:JSON.stringify(s)};
}
const harness='\nlet observeDemandStep;\n'+observeDemand.toString()+'\nreturn observeDemand(seed,days);';
const run=source=>new Function('document','localStorage','confirm','alert','seed','days',source+harness);
const a=run(src.replace(anchor,'    observeDemandStep(step);\n'+anchor)),b=run(src),args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
const seeds=[1,42,12345,20261208,4294967295],days=30,runs=[];
for(const seed of seeds){const r=a(...args,seed,days);if(r.state!==b(...args,seed,days).state)throw Error('observer changed world '+seed);runs.push({seed,days,rows:r.rows});}
const total=JSON.parse(JSON.stringify(runs[0].rows));for(const run of runs.slice(1))run.rows.forEach((t,i)=>{for(const group of ['residents','visitors'])for(const k of Object.keys(t[group]))total[i][group][k]+=t[group][k];});
fs.writeFileSync(output,JSON.stringify({referenceCommit:"200a22581d24cc3db4d05a1f11512ca9268b474c",htmlBlob:blob,scope:"Funded v6 read-only demand observation, not final balance. At each shared-clock step, actual town NPCs only. Presence, short, urgent and urgentUnaffordable are person-minutes; short is reserve target deficit at node start, not hunger. Urgency integrates time after first unsupported meal within the step. Unit-minutes weight node-start reserve deficits and purchasing capacity at then-current posted market quote, not unique orders, sales, or willingness to pay. Pending accepted food orders separated; no PC intent or offsite actors. Observer vs uninstrumented final full JSON equal for each seed.",runs,total},null,2)+'\n');
console.log('PASS: 150 observed days and 150 matched uninstrumented days');
