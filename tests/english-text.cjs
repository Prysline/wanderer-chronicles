'use strict';
// English and the language switch: every name and sentence is translated, and the language never changes the game.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.resolve(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],CHINESE=/[\u3400-\u9fff]/;
const copy=x=>JSON.parse(JSON.stringify(x));
// Without a window the page has no browser language to follow and stays in Chinese.
function load({window,stored={}}={}){
  const app={innerHTML:''},root={dataset:{},lang:''},document={title:'',documentElement:root,getElementById:id=>id==='app'?app:null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null,createElement:()=>({click(){}})};
  // Like a real Storage: the stored keys are its own properties.
  const storage=Object.assign(Object.create({getItem(k){return Object.hasOwn(this,k)?this[k]:null;},setItem(k,v){this[k]=String(v);},removeItem(k){delete this[k];}}),stored);
  const run=new Function('document','localStorage','window','confirm','alert',source+`
askConfirm=()=>true;showNotice=()=>{};playLifeActivity=()=>{};return code=>eval(code);`)(document,storage,window,()=>true,()=>{});
  return Object.assign(run,{app,document,storage});
}
{
  const zh=load(),en=load();en("setLanguage('en')");

  const names=en("TEXT_NAMES.en"),ids={place:en('placeDefinitions.map(p=>p.id)'),good:en('goodIds'),gear:en('Object.keys(Equipment.types)'),station:en('Object.keys(DATA.stations)'),
    condition:en('Object.keys(resourceStateNames)'),stamp:en('JOURNEY_GOALS.map(g=>g.id)'),stampGoal:en('JOURNEY_GOALS.map(g=>g.id)')};
  for(const [kind,list] of Object.entries(ids)){
    assert.deepEqual([...Object.keys(names[kind])].sort(),[...list].sort(),kind);
    for(const name of Object.values(names[kind]))assert(name.trim()&&!CHINESE.test(name),name);
  }
  for(const [id,line] of Object.entries(en('TEXT_LANGUAGES.en')))for(const text of typeof line==='string'?[line]:Object.values(line))assert(!CHINESE.test(text),id);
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

  const seen=new Set(),translated=t=>!CHINESE.test(t);
  for(const seed of ['42','7']){
    for(const g of [zh,en])g(`newGame('Traveler','${seed}')`);
    for(let day=0;day<60;day++){
      // The player also trades, works, gathers and rests.
      const act=["trade(0,true)","runLifeActivity('work')","runLifeActivity('food')","runLifeActivity('rest')"][day%4];
      for(const g of [zh,en])g(`if(!s.dead&&!s.battle){try{${act};if(s.playerActivity)advanceLifeActivity(1440);}catch(e){throw e}}advanceWorldDay();render();`);
      assert.deepEqual(copy(en('s')),copy(zh('s')),'seed '+seed+' day '+day);
      for(const e of en('s.log')){const t=en('messageText')(e);assert(translated(t)&&!/undefined|null|NaN|\{/.test(t),t);seen.add(e.m);}
      for(const n of en('s.npcs'))for(const t of [en('personText')(n),en('roleText')(n),en('actionText')(n.action)])assert(translated(t),t);
    }
    assert(en('validRelease')(copy(en('s'))));
  }
  assert(seen.size>30);
  console.log('PASS: the same saves in Chinese and English, '+seen.size+' kinds of entry shown');

  // Changing the language mid-journey redraws the whole page and leaves no text of the other one behind.
  const same=load(),switched=load(),both=code=>{for(const g of [same,switched])g(code);};
  const compare=where=>{
    switched("setLanguage('en')");const english=switched.app.innerHTML;
    switched("setLanguage('zh-Hant')");same('render()');
    assert.equal(switched.app.innerHTML,same.app.innerHTML,where);
    assert.notEqual(english,same.app.innerHTML,where);
    assert.deepEqual(copy(switched('s')),copy(same('s')),where);
    // The switch itself names Chinese in Chinese.
    assert(!CHINESE.test(english.replaceAll('>中文<','><')),where+': '+english.match(/.{60}[\u3400-\u9fff].{0,40}/)?.[0]);
  };
  compare('title');
  both("newGame('Traveler','42')");compare('town');
  for(const outcome of ['victory','fled'])for(const hunt of [true,false]){
    both("newGame('Traveler','42');s.player.gold=500;s.player.gear.items[0]&&(s.player.gear.items[0].durability=1);s.battle={hp:9,max:9,atk:2,hunt:"+hunt+",banditId:s.banditState.groups[0].id};beginBattleRecord("+hunt+");render()");
    compare('fight');
    both("s.player.gold+=7;s.player.herb+=1;s.player.gear.items.forEach(i=>i.durability=0);s.battle=null;endBattleRecord('"+outcome+"','battle.fled');render()");
    assert(same('!!fightView?.result'));compare('result '+outcome);
  }
  console.log('PASS: switching on the title page, in town, in a fight and on its result leaves nothing in the other language');

  const browser=(...languages)=>({navigator:{languages,language:languages[0]},addEventListener(){},scrollTo(){}}),first=(languages,stored)=>load({window:browser(...languages),stored});
  for(const [languages,lang] of [[['zh-TW','en'],'zh-Hant'],[['zh-CN'],'zh-Hant'],[['zh'],'zh-Hant'],[['en-US','zh-TW'],'en'],[['ja'],'en']]){
    const g=first(languages);assert.equal(g('uiPref.lang'),lang,languages[0]);assert.equal(g('textLanguage'),lang);assert.equal(g.document.documentElement.lang,lang);
    assert.equal(g.document.title,lang==='en'?'Traveler’s Chronicle':'旅人紀事');
  }
  // Players from before the switch stay in Chinese; everyone keeps their own choice, and only as a preference.
  const PREF='wanderer_ui_pref_v1',old=JSON.stringify({tab:'town',theme:'night',size:'large',closed:[]});
  assert.equal(first(['en-US'],{[PREF]:old})('uiPref.lang'),'zh-Hant');
  assert.equal(first(['en-US'],{wanderer_sandbox_v5:'x'})('uiPref.lang'),'zh-Hant');
  assert.equal(first(['en-US'],{another_game:'x'})('uiPref.lang'),'en');
  assert.equal(first(['zh-TW'],{[PREF]:JSON.stringify({lang:'xx'})})('uiPref.lang'),'zh-Hant');
  const visitor=first(['en-US']);visitor("newGame('Traveler','42')");
  assert.equal(first(['en-US'],{...visitor.storage})('uiPref.lang'),'en');
  const chooser=first(['en-US']);assert.equal(chooser("setLanguage('xx')"),false);chooser("setLanguage('zh-Hant')");
  assert.equal(first(['en-US'],{...chooser.storage})('uiPref.lang'),'zh-Hant');
  assert(!Object.entries({...visitor.storage}).some(([k,v])=>k!==PREF&&/"lang"/.test(v)));
  console.log('PASS: the first language follows the browser, existing players stay in Chinese and a choice is remembered');
}
