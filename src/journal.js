// A bounded history, not a character archive. Identity references never retain actors.
// An entry keeps a message ID and its variables. Entries with a whole sentence (t) come from older saves.
function journalMessage(id,values={}){
  const a={};
  for(const [key,kind] of Object.entries(TEXT_MESSAGES[id]))a[key]=kind==='person'?personValue(values[key]):values[key];
  return Object.keys(a).length?{m:id,a}:{m:id};
}
function personValue(n){return n.id===s.player.id?{id:n.id}:{id:n.id,...(Object.hasOwn(n,'nameText')?{nameText:n.nameText}:{name:n.name})};}
function journalEntry(id,values,category,warning=false){
  const entry={day:s.day,...journalMessage(id,values)};
  if(CONFIG.journal.categorized){
    const people=Object.entries(TEXT_MESSAGES[id]).filter(([,kind])=>kind==='person').map(([key])=>values[key]);
    entry.category=category||(!people.length||people.includes(s.player)?'player':'world');if(warning)entry.warning=true;
  }
  return entry;
}
function messagePieces(e){return typeof e==='string'?[e]:e.m?textPieces(e.m,e.a):[e.t];}
function messageText(e){return messagePieces(e).map(p=>p.text??p).join('');}
function validMessage(e,groups,w){
  if(typeof e.m!=='string'||!Object.hasOwn(TEXT_MESSAGES,e.m)||!groups.includes(e.m.split('.')[0]))return false;
  if(!Object.keys(TEXT_MESSAGES[e.m]).length)return !Object.hasOwn(e,'a');
  return !!e.a&&typeof e.a==='object'&&!Array.isArray(e.a)&&validValues(e.m,e.a,w);
}
function pushJournal(entry){
  s.log.unshift(entry);
  if(!CONFIG.journal.categorized){s.log=s.log.slice(0,CONFIG.journal.maxEntries);return}
  const counts={player:0,world:0,legacy:0};
  s.log=s.log.filter(e=>++counts[e.category||'legacy']<=CONFIG.journal.maxEntries);
}
// Without a category, an entry that names only other people is world news.
function log(id,values,category,warning){pushJournal(journalEntry(id,values,category,warning))}
// Repeating the same trade on one day becomes one entry: a single trade, several at one price, or a price range.
function logTrade(id,values,key,cost,category='player'){
  const prev=s.log[0],old=prev?.a;
  let qty=1,total=cost,min=cost,max=cost;
  if(CONFIG.journal.categorized&&prev?.m&&prev.trade===key&&prev.day===s.day&&prev.category===category&&Number.isSafeInteger(old.qty+1)&&Number.isSafeInteger(old.total+cost)){
    qty=old.qty+1;total=old.total+cost;min=Math.min(old.min??old.price??old.total,cost);max=Math.max(old.max??old.price??old.total,cost);s.log.shift();
  }
  const e=journalEntry(id+(qty===1?'':min===max?'-same':'-range'),{...values,qty,total,price:min,min,max},category);
  if(CONFIG.journal.categorized)e.trade=key;
  pushJournal(e);
}
function validTrade(e){
  if(!e.m.startsWith('trade.'))return !Object.hasOwn(e,'trade');
  if(e.category?typeof e.trade!=='string':Object.hasOwn(e,'trade'))return false;
  const {qty,total,price,min=price,max=price}=e.a;
  if(min===undefined)return qty===1&&total>0;
  return qty>1&&min>0&&(price!==undefined||min<max)&&total/qty>=min&&total/qty<=max;
}
function logMarketTrade(g,buy,cost){logTrade(buy?'trade.market-buy':'trade.market-sell',{good:goodIds[g]},JSON.stringify(['market',s.player.loc,g,buy]),cost)}
function logPersonalGoods(seller,buyer,g,source,purpose,cost){
  logTrade(purpose==='herb'?'trade.person-herb-use':'trade.person',{buyer,seller,good:goodIds[g]},JSON.stringify(['person',seller.loc,seller.id,buyer.id,g,source,purpose]),cost,seller===s.player||buyer===s.player?'player':'world');
}
function beginBattleRecord(hunt,loc=s.player.loc){
  if(CONFIG.journal.categorized)s.battleRecord={day:s.day,loc,hunt,outcome:'active',lines:[]};
}
function battleMessage(id,values,warning=false){
  if(!CONFIG.journal.categorized){log(id,values);return}
  if(!s.battleRecord||s.battleRecord.outcome!=='active'){
    beginBattleRecord(!!s.battle?.hunt,s.battle?.district??s.player.loc);s.battleRecord.lines.push(journalMessage('battle.earlier-save'));
  }
  const b=s.battleRecord;
  if(warning||b.warningLines){if(!b.warningLines)b.warningLines=b.lines.map(()=>false);b.warningLines.push(!!warning);b.warningLines=b.warningLines.slice(-CONFIG.journal.battleMax)}
  b.lines.push(journalMessage(id,values));b.lines=b.lines.slice(-CONFIG.journal.battleMax);
}
function endBattleRecord(outcome,id,values){
  if(!CONFIG.journal.categorized)return;
  battleMessage(id,values,outcome==='dead');s.battleRecord.outcome=outcome;
  if(outcome==='victory')countChronicle('won');else if(outcome==='fled')countChronicle('fled');
}
function validJournal(w){
  const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
  const counts={player:0,world:0};
  for(const e of w.log){
    if(Object.hasOwn(e,'m')&&(Object.hasOwn(e,'refs')||!validMessage(e,['journal','battle','trade'],w)||!validTrade(e)))return false;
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
    if(Object.hasOwn(e,'trade')&&!Object.hasOwn(e,'m')){
      const t=e.trade;
      if(!t||!e.category||typeof t.key!=='string'||!int(t.qty,1,Number.MAX_SAFE_INTEGER)||!int(t.total,1,Number.MAX_SAFE_INTEGER)||!int(t.min,1,t.total)||!int(t.max,t.min,t.total)||t.total/t.qty<t.min||t.total/t.qty>t.max)return false;
    }
  }
  if(Object.hasOwn(w,'battleRecord')){
    const b=w.battleRecord;
    if(!b||!int(b.day,1,w.day)||!int(b.loc,0,towns.length-1)||typeof b.hunt!=='boolean'||!['active','victory','fled','dead'].includes(b.outcome)||!Array.isArray(b.lines)||b.lines.length>CONFIG.journal.battleMax||!b.lines.every(t=>typeof t==='string'||t&&typeof t==='object'&&validMessage(t,['battle'],w)))return false;
    if(Object.hasOwn(b,'warningLines')&&(!Array.isArray(b.warningLines)||b.warningLines.length!==b.lines.length||!b.warningLines.every(v=>typeof v==='boolean')))return false;
    if(b.outcome==='active'&&(!w.battle||w.battle.hunt!==b.hunt||(!minuteNpcEnabled()&&b.day!==w.day)||b.loc!==(w.battle.district??w.player.loc)))return false;
    if(w.battle&&b.outcome!=='active')return false;
  }
  return true;
}
