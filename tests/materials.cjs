'use strict';
// Iron and fur: older saves gain them safely, every piece is accounted for, and a shortage stops nobody.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const copy=x=>JSON.parse(JSON.stringify(x)),KEY='wanderer_sandbox_v6';
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
assert.equal(source.split("RELEASE_MODEL='bandit-v24'").length,2);
// The page as a browser opens it, with what is already stored. An earlier model plays with food and herbs only.
function load({model='bandit-v24',stored={},extra='',calls={}}={}){
  const app={innerHTML:''},memory=new Map(Object.entries(stored)),fields={name:{value:'旅人'},seed:{value:'42'}};
  const g=new Function('document','localStorage','confirm','alert','calls',source.replace("RELEASE_MODEL='bandit-v24'",`RELEASE_MODEL='${model}'`)+extra+'\nreturn {run(code){return eval(code)},get s(){return s},set s(v){s=v}};')(
    {getElementById:id=>id==='app'?app:fields[id]??null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null},
    {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},()=>true,()=>{},calls);
  return Object.assign(g,{app,memory});
}

function conversion(){
  const now=load(),open=now.run('(i=>goodIds.slice(2).map(k=>CONFIG.materials[k].opening[i]))');
  assert.deepEqual(now.run('goodIds'),['food','herb','iron','fur']);
  const seen={dormant:0,costs:0,known:0};
  for(const model of ['bandit-v22','bandit-v23'])for(const seed of ['1','42']){
    const old=load({model});assert.deepEqual(old.run('goodIds'),['food','herb']);
    old.run('newGame')('舊旅程',seed);
    for(let day=0;day<40;day++){
      old.run("(()=>{const v=s.npcs.find(isVisitor);if(v&&retainedCount(s)<CONFIG.visitor.maxRetained)v.followed=true;})()");old.run('advanceWorldDay()');
      if(day%8!==7)continue;
      const was=copy(old.s),text=JSON.stringify(was),w=now.run('upgradeRelease')(was);
      assert(now.run('validRelease')(copy(w)),`${model} seed ${seed} day ${day}`);assert.equal(JSON.stringify(was),text,'input untouched');
      assert.equal(w.banditState.model,'bandit-v24');assert.equal(w.v,6);
      // Only the new places differ: take them out again and the old save is back.
      const back=copy(w);back.banditState.model=model;
      for(const k of ['iron','fur']){assert.equal(back.player[k],0);delete back.player[k];}
      const cut=(list,more)=>{assert.equal(list.length,4);assert.deepEqual(list.splice(2),more);};
      back.towns.forEach((t,i)=>cut(t.stock,open(i)));
      for(const n of [...back.npcs,...(back.dormantVisitors??[])]){
        cut(n.cargo,[0,0]);if(n.cargoCosts){seen.costs++;cut(n.cargoCosts,[[],[]]);}
        for(const [i,o] of Object.entries(n.marketKnowledge??{})){seen.known++;cut(o.stock,open(i));cut(o.bids,[[],[]]);if(o.incoming)cut(o.incoming,[0,0]);}
      }
      for(const x of back.externalEconomy.rows)for(const k of ['imports','exports','importGold','exportGold'])cut(x[k],['0','0']);
      for(const x of back.publicNews)x.stocks.forEach((stock,i)=>cut(stock,open(i)));
      assert.deepEqual(back,was);seen.dormant+=(was.dormantVisitors??[]).length;
      // Opening the page converts in memory; the next save stores it. A converted save is left as it is.
      const page=load({stored:{[KEY]:text}});assert(page.s);assert.equal(page.memory.get(KEY),text,'nothing is written before the next save');
      page.run('save()');const again=JSON.parse(page.memory.get(KEY));assert.equal(again.banditState.model,'bandit-v24');assert.equal(now.run('upgradeRelease')(again),again);
      if(day!==15&&day!==39)continue;
      // Anything wrong: the save comes back as it was, and the stored one stays.
      for(const [name,change] of [
        ['gold',x=>{x.player.gold=-1}],['short stock',x=>{x.towns[3].stock.pop()}],['long stock',x=>{x.towns[3].stock.push(0)}],['no stock',x=>{delete x.towns[0].stock}],
        ['long cargo',x=>{x.npcs[0].cargo.push(0)}],['short imports',x=>{x.externalEconomy.rows[2].imports.pop()}],['no rows',x=>{delete x.externalEconomy}],
        ['news',x=>{x.publicNews[0].stocks[1].push(3)}],['player iron',x=>{x.player.iron=5}],['only the name changed',x=>{x.banditState.model='bandit-v24'}]]){
        const bad=copy(was);change(bad);const raw=JSON.stringify(bad);
        assert.equal(now.run('upgradeRelease')(bad),bad,name);assert.equal(JSON.stringify(bad),raw,name);assert.equal(now.run('validRelease')(bad),false,name);
        const refused=load({stored:{[KEY]:raw}});assert.equal(refused.s,null,name);assert.equal(refused.memory.get(KEY),raw,name);
      }
      // The converted journey goes on.
      now.s=now.run('hydrateJourney')(copy(w));for(let d=0;d<20;d++){now.run('advanceWorldDay()');assert(now.run('validRelease')(copy(now.s)),`${name(model,seed)} after ${d}`);}
    }
  }
  assert(seen.dormant&&seen.costs&&seen.known,JSON.stringify(seen));
  console.log('PASS: v22 and v23 saves gain iron and fur, damaged ones are refused and kept',JSON.stringify(seen));
}
const name=(...x)=>x.join(' ');
conversion();
