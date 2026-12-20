// A bounded history, not a character archive. Identity references never retain actors.
function journalEntry(parts,category,warning=false){
  let t='';const refs=[];
  for(const part of parts){
    if(typeof part==='string'){t+=part;continue}
    if(!part||!Number.isSafeInteger(part.id))continue;
    const name=String(personText(part)),start=t.length;t+=name;
    if(name.length)refs.push({id:part.id,start,end:t.length});
  }
  const entry={day:s.day,t};
  if(CONFIG.journal.categorized){entry.category=category||(parts.some(p=>p===s.player)?'player':'world');if(refs.length)entry.refs=refs;if(warning)entry.warning=true}
  return entry;
}
function pushJournal(entry){
  s.log.unshift(entry);
  if(!CONFIG.journal.categorized){s.log=s.log.slice(0,CONFIG.journal.maxEntries);return}
  const counts={player:0,world:0,legacy:0};
  s.log=s.log.filter(e=>++counts[e.category||'legacy']<=CONFIG.journal.maxEntries);
}
function log(t,category='player',warning=false){pushJournal(journalEntry([t],category,warning))}
function logPeople(parts,category,warning=false){pushJournal(journalEntry(parts,category,warning))}
function logTrade(parts,key,cost,sign='',category='player'){
  const prev=s.log[0],old=prev?.trade;
  if(!CONFIG.journal.categorized){logPeople([...parts,' ×1，'+sign+cost+' G。'],category);return}
  let qty=1,total=cost,min=cost,max=cost;
  if(prev?.day===s.day&&prev.category===category&&old?.key===key&&Number.isSafeInteger(old.qty+1)&&Number.isSafeInteger(old.total+cost)){
    qty=old.qty+1;total=old.total+cost;min=Math.min(old.min,cost);max=Math.max(old.max,cost);s.log.shift();
  }
  const e=journalEntry([...parts,' ×'+qty+'，'+sign+total+' G。'+(qty>1?'（單價 '+(min===max?min:min+'～'+max)+' G）':'')],category);
  e.trade={key,qty,total,min,max};pushJournal(e);
}
function logMarketTrade(g,buy,cost){logTrade([(buy?'購入':'出售')+goods[g]],JSON.stringify(['market',s.player.loc,g,buy]),cost,buy?'−':'+')}
function logPersonalGoods(seller,buyer,g,source,purpose,cost){
  const parts=[buyer,'向',seller,'購買'+(purpose==='herb'?'並使用':'')+goods[g]];
  logTrade(parts,JSON.stringify(['person',seller.loc,seller.id,buyer.id,g,source,purpose]),cost,'',seller===s.player||buyer===s.player?'player':'world');
}
function beginBattleRecord(hunt,loc=s.player.loc){
  if(CONFIG.journal.categorized)s.battleRecord={day:s.day,loc,hunt,outcome:'active',lines:[]};
}
function battleMessage(t,warning=false){
  if(!CONFIG.journal.categorized){log(t);return}
  if(!s.battleRecord||s.battleRecord.outcome!=='active'){
    beginBattleRecord(!!s.battle?.hunt,s.battle?.district??s.player.loc);s.battleRecord.lines.push('舊存檔：先前戰鬥細節仍保留於原旅程紀錄。');
  }
  const b=s.battleRecord;
  if(warning||b.warningLines){if(!b.warningLines)b.warningLines=b.lines.map(()=>false);b.warningLines.push(!!warning);b.warningLines=b.warningLines.slice(-CONFIG.journal.battleMax)}
  b.lines.push(t);b.lines=b.lines.slice(-CONFIG.journal.battleMax);
}
function endBattleRecord(outcome,t){
  if(!CONFIG.journal.categorized)return;
  battleMessage(t,outcome==='dead');s.battleRecord.outcome=outcome;
  if(outcome==='victory')countChronicle('won');else if(outcome==='fled')countChronicle('fled');
}
function validJournal(w){
  const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
  const counts={player:0,world:0};
  for(const e of w.log){
    if(Object.hasOwn(e,'warning')&&(e.warning!==true||!e.category))return false;
    if(Object.hasOwn(e,'category')&&(!['player','world'].includes(e.category)||++counts[e.category]>CONFIG.journal.maxEntries))return false;
    if(Object.hasOwn(e,'refs')){
      if(!e.category||!Array.isArray(e.refs))return false;
      let end=0;
      for(const r of e.refs){
        if(!r||!int(r.id,1,w.nextCharacterId-1)||!int(r.start,end,e.t.length-1)||!int(r.end,r.start+1,e.t.length))return false;
        end=r.end;
      }
    }
    if(Object.hasOwn(e,'trade')){
      const t=e.trade;
      if(!t||!e.category||typeof t.key!=='string'||!int(t.qty,1,Number.MAX_SAFE_INTEGER)||!int(t.total,1,Number.MAX_SAFE_INTEGER)||!int(t.min,1,t.total)||!int(t.max,t.min,t.total)||t.total/t.qty<t.min||t.total/t.qty>t.max)return false;
    }
  }
  if(Object.hasOwn(w,'battleRecord')){
    const b=w.battleRecord;
    if(!b||!int(b.day,1,w.day)||!int(b.loc,0,towns.length-1)||typeof b.hunt!=='boolean'||!['active','victory','fled','dead'].includes(b.outcome)||!Array.isArray(b.lines)||b.lines.length>CONFIG.journal.battleMax||!b.lines.every(t=>typeof t==='string'))return false;
    if(Object.hasOwn(b,'warningLines')&&(!Array.isArray(b.warningLines)||b.warningLines.length!==b.lines.length||!b.warningLines.every(v=>typeof v==='boolean')))return false;
    if(b.outcome==='active'&&(!w.battle||w.battle.hunt!==b.hunt||(!minuteNpcEnabled()&&b.day!==w.day)||b.loc!==(w.battle.district??w.player.loc)))return false;
    if(w.battle&&b.outcome!=='active')return false;
  }
  return true;
}
