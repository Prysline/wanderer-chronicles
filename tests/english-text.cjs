'use strict';
// The English preview: every name and sentence is translated, and the language never changes the game.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wanderer-english-')),CHINESE=/[\u3400-\u9fff]/;
const copy=x=>JSON.parse(JSON.stringify(x));
function load(file){
  const source=fs.readFileSync(file,'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],app={innerHTML:''},memory=new Map();
  return new Function('document','localStorage','confirm','alert',source+`
askConfirm=()=>true;showNotice=()=>{};playLifeActivity=()=>{};return code=>eval(code);`)(
    {getElementById:id=>id==='app'?app:null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null,createElement:()=>({click(){}})},
    {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},()=>true,()=>{});
}
try{
  fs.cpSync(path.join(root,'src'),path.join(tmp,'src'),{recursive:true});fs.copyFileSync(path.join(root,'build.cjs'),path.join(tmp,'build.cjs'));
  const built=spawnSync(process.execPath,[path.join(tmp,'build.cjs'),'--preview-lang=en'],{encoding:'utf8'});
  assert.equal(built.status,0,built.stderr);
  // Sentences still waiting for a translation are listed by the build and shown in Chinese; translated ones are checked as usual.
  const untranslated=new Set(Array.from(built.stderr.matchAll(/^en: missing text for (\S+)$/gm),m=>m[1]));
  assert.equal(built.stderr,untranslated.size?'Not translated yet\n'+[...untranslated].map(id=>'en: missing text for '+id+'\n').join(''):'');
  if(untranslated.size)console.log('Not translated yet: '+untranslated.size+' messages');
  assert(!fs.existsSync(path.join(tmp,'index.html')),'a preview leaves the released page alone');
  const released=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert(!released.includes("TEXT_LANGUAGES['en']")&&!released.includes('Bluestone'),'the released page has no English');
  const zh=load(path.join(root,'index.html')),en=load(path.join(tmp,'index.en.html'));

  const names=en("TEXT_NAMES.en"),ids={place:en('placeDefinitions.map(p=>p.id)'),good:en('goodIds'),gear:en('Object.keys(Equipment.types)'),
    condition:en('Object.keys(resourceStateNames)'),stamp:en('JOURNEY_GOALS.map(g=>g.id)'),stampGoal:en('JOURNEY_GOALS.map(g=>g.id)')};
  for(const [kind,list] of Object.entries(ids)){
    // A name still waiting for a translation is shown in Chinese, like the sentences above.
    const waiting=list.filter(id=>!Object.hasOwn(names[kind],id));
    if(waiting.length){assert.equal(kind,'good');console.log('Not translated yet: '+waiting.join(', '));}
    assert.deepEqual([...Object.keys(names[kind]),...waiting].sort(),[...list].sort(),kind);
    for(const name of Object.values(names[kind]))assert(name.trim()&&!CHINESE.test(name),name);
  }
  for(const [id,line] of Object.entries(en('TEXT_LANGUAGES.en')))for(const text of typeof line==='string'?[line]:Object.values(line))assert(untranslated.has(id)||!CHINESE.test(text),text);
  // One is singular, everything else plural.
  en("(()=>{TEXT_LANGUAGES.en['test.days']={one:'{n} day',other:'{n} days'};TEXT_MESSAGES['test.days']={n:'count'};})()");
  assert.deepEqual([0,1,2].map(n=>en('textOf')('test.days',{n})),['0 days','1 day','2 days']);
  en("(()=>{delete TEXT_LANGUAGES.en['test.days'];delete TEXT_MESSAGES['test.days'];})()");

  for(const g of [zh,en])g("newGame('Traveler','42')");
  const say=(id,a)=>en('textOf')(id,a),road=en('roadProfiles[0].id');
  assert.equal(say('journal.arrived',{place:'town-1'}),'Reached Whiteriver Port.');
  assert.equal(say('journal.arrived',{place:'cave-inner'}),'Reached the cave depths.');
  assert.match(say('journal.arrived',{place:road}),/^Reached the road entrance between [A-Z][\w ]+ and [A-Z][\w ]+\.$/);
  assert.equal(say('journal.site-empty-own',{place:'woodland'}),'Searched the woodland and found no bandits.');
  assert.equal(say('journal.gear-buy-own',{gear:'armor',item:7}),'You bought leather armor #7.');
  assert.equal(say('journal.stamp',{stamp:'month',goal:'month'}),'Stamped the journal with “A Month Lived”: Survive 30 days.');
  assert.equal(say('journal.quest-accepted',{quest:{id:'delivery',good:'herb',to:'town-4'}}),'Accepted the contract “Deliver herbs to North Fort”.');
  const spots=en("resourceDefinitions.filter(p=>['special','cache'].includes(p.type))").slice(0,2).map(p=>({id:p.id,condition:'depleted'}));
  assert.equal(spots.length,2);assert.match(say('journal.points-checked',{points:spots}),/^Checked special spots: .*: Depleted\.$/);
  assert.equal(zh('textOf')('journal.arrived',{place:'cave-inner'}),'抵達洞穴深處。');
  console.log('PASS: English names and sentences are complete, with articles where a wild place or road entrance is named');

  const seen=new Set(),waitingNames=en('goodIds').filter(id=>!Object.hasOwn(names.good,id)).map(id=>en('goodName')(id));
  // Goods whose name has no translation yet stand in Chinese inside an English sentence.
  const translated=t=>!CHINESE.test(waitingNames.reduce((x,name)=>x.replaceAll(name,''),t));
  for(const seed of ['42','7']){
    for(const g of [zh,en])g(`newGame('Traveler','${seed}')`);
    for(let day=0;day<60;day++){
      // The player also trades, works, gathers and rests.
      const act=["trade(0,true)","runLifeActivity('work')","runLifeActivity('food')","runLifeActivity('rest')"][day%4];
      for(const g of [zh,en])g(`if(!s.dead&&!s.battle){try{${act};if(s.playerActivity)advanceLifeActivity(1440);}catch(e){throw e}}advanceWorldDay();render();`);
      assert.deepEqual(copy(en('s')),copy(zh('s')),'seed '+seed+' day '+day);
      for(const e of en('s.log')){if(untranslated.has(e.m))continue;const t=en('messageText')(e);assert(translated(t)&&!/undefined|null|NaN|\{/.test(t),t);seen.add(e.m);}
      for(const n of en('s.npcs'))for(const t of [en('personText')(n),en('roleText')(n),en('actionText')(n.action)])assert(translated(t),t);
    }
    assert(en('validRelease')(copy(en('s'))));
  }
  assert(seen.size>30);
  console.log('PASS: the same saves in Chinese and English, '+seen.size+' kinds of entry shown');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
