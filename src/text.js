// Looks up a message by ID in the current language and fills in its variables.
// Game rules compare IDs, never the wording.
const TEXT_FORMAT=1;
let textLanguage='zh-Hant';
function hasText(group,id){return typeof id==='string'&&Object.hasOwn(TEXT_MESSAGES,group+'.'+id);}
// Saved stocks and cargo keep one number per good, in this order: only add at the end.
const goodIds=['food','herb',...(MATERIAL_GOODS?['iron','fur']:[]),...(WOOD_GOODS?['wood']:[]),...(CRAFT_GOODS?['salve','barrel']:[]),...(WORKSHOP_GOODS?['pot']:[])];
// The rules of a material or crafted good; nothing for food and herbs.
function materialRule(g){return CONFIG.materials[goodIds[g]]??null;}
function validGood(g){return Number.isSafeInteger(g)&&g>=0&&g<goodIds.length;}
function townId(i){return 'town-'+i;}
// A name in the current language, or the game data's Chinese name.
function nameOf(kind,id,name){return TEXT_NAMES[textLanguage]?.[kind]?.[id]??name;}
// The start of a line on screen; sentences keep names as they are written.
function upperStart(text){return TEXT_NAMES[textLanguage]?.capital?text.charAt(0).toUpperCase()+text.slice(1):text;}
function withArticle(name){return (TEXT_NAMES[textLanguage]?.the??'')+name;}
// A place on its own, as in a heading or list; placeText is for the middle of a sentence.
function placeName(id){return upperStart(nameOf('place',id,placeById(id).name));}
function placeText(id){const name=nameOf('place',id,placeById(id).name);return placeById(id).kind==='town'?name:withArticle(name);}
// How each kind of variable is checked in a save (w) and shown.
const wholeNumber={valid:v=>Number.isSafeInteger(v)&&v>=0,show:String};
const TEXT_VARIABLES={
  place:{valid:v=>!!placeById(v),show:placeText},
  entry:{valid:v=>!!(placeById(v)||roadById(v)),show:v=>{const r=roadById(v);return r?withArticle(textOf('entry.road',{a:townId(r.a),b:townId(r.b)})):placeText(v);}},
  goal:{valid:v=>hasText('goal',v),show:v=>textOf('goal.'+v)},
  good:{valid:v=>goodIds.includes(v),show:v=>nameOf('good',v,goods[goodIds.indexOf(v)])},
  gear:{valid:v=>typeof v==='string'&&Object.hasOwn(Equipment.types,v),show:v=>nameOf('gear',v,Equipment.types[v].name)},
  // Something made: a good, or a kind of gear.
  product:{valid:v=>['good','gear'].some(k=>TEXT_VARIABLES[k].valid(v)),show:v=>TEXT_VARIABLES[isGearKind(v)?'gear':'good'].show(v)},
  station:{valid:v=>typeof v==='string'&&Object.hasOwn(DATA.stations,v),show:v=>nameOf('station',v,DATA.stations[v])},
  quest:{valid:v=>validCoded('quest',v),show:v=>textOf('quest.'+v.id,v)},
  // The player is an ID alone; others keep the name they had, even after leaving.
  person:{valid:validPersonValue,show:v=>v.nameText??(v.name?textOf('person.'+v.name):s.player.name)},
  count:wholeNumber,
  money:wholeNumber,
  // Stamina is saved in sixtieths of a percent.
  stamina:{valid:v=>Number.isSafeInteger(v),show:v=>(v>0?'+':'')+(v/60).toFixed(1).replace(/\.0$/,'')+'%'},
  stamp:{valid:v=>JOURNEY_GOALS.some(g=>g.id===v),show:v=>nameOf('stamp',v,JOURNEY_GOALS.find(g=>g.id===v).stamp)},
  stampGoal:{valid:v=>JOURNEY_GOALS.some(g=>g.id===v),show:v=>nameOf('stampGoal',v,JOURNEY_GOALS.find(g=>g.id===v).name)},
  condition:{valid:v=>typeof v==='string'&&Object.hasOwn(resourceStateNames,v),show:v=>nameOf('condition',v,resourceStateNames[v])},
  resources:{valid:validPointList,show:list=>list.map(pointText).join(textOf('list.separator'))},
  // A hidden herb spot or leftover goods, by name alone.
  point:{valid:v=>typeof v==='string'&&['special','cache'].includes(resourceById(v)?.type),show:v=>{const d=resourceById(v);return d.type==='special'?textOf('point.name-special'):textOf('point.name-cache',{good:d.kind});}},
  role:{valid:v=>hasText('role',v),show:v=>textOf('role.'+v)},
  // A place or a whole road.
  area:{valid:v=>!!(placeById(v)||roadById(v)),show:v=>{const r=roadById(v);return r?textOf('rumor.road',{a:townId(r.a),b:townId(r.b)}):placeText(v);}},
  // Every good once; no price means there was none left.
  prices:{valid:validPriceList,show:list=>list.map(p=>p.price===null?textOf('rumor.sold-out',{good:p.good}):textOf('rumor.price',p)).join(textOf('list.separator'))},
  // What someone carries: every good they have some of, once.
  goods:{valid:validGoodsList,show:list=>list.map(x=>textOf('list.good',x)).join(textOf('list.separator'))},
  text:{valid:v=>typeof v==='string',show:v=>v}
};
function validPersonValue(v,w){
  if(!v||typeof v!=='object'||Array.isArray(v)||!Number.isSafeInteger(v.id)||v.id<1||v.id>=w.nextCharacterId)return false;
  return v.id===w.player.id?Object.keys(v).length===1:Object.keys(v).length===2&&validPersonText(v);
}
function validPriceList(list){
  return Array.isArray(list)&&list.length>0&&new Set(list.map(p=>p?.good)).size===list.length&&
    list.every(p=>p&&typeof p==='object'&&Object.keys(p).length===2&&TEXT_VARIABLES.good.valid(p.good)&&(p.price===null||Number.isSafeInteger(p.price)&&p.price>0));
}
function validGoodsList(list){
  return Array.isArray(list)&&list.length>0&&new Set(list.map(x=>x?.good)).size===list.length&&
    list.every(x=>x&&typeof x==='object'&&Object.keys(x).length===2&&TEXT_VARIABLES.good.valid(x.good)&&Number.isSafeInteger(x.qty)&&x.qty>0);
}
function validPointList(list){
  return Array.isArray(list)&&list.length>0&&new Set(list.map(p=>p?.id)).size===list.length&&
    list.every(p=>p&&typeof p==='object'&&Object.keys(p).length===2&&['special','cache'].includes(resourceById(p.id)?.type)&&TEXT_VARIABLES.condition.valid(p.condition));
}
function pointText(p){const d=resourceById(p.id);return textOf('point.'+d.type,{good:d.kind,condition:p.condition});}
function validValues(id,values,w){
  const kinds=Object.entries(TEXT_MESSAGES[id]);
  return Object.keys(values).length===kinds.length&&kinds.every(([key,kind])=>Object.hasOwn(values,key)&&TEXT_VARIABLES[kind].valid(values[key],w));
}
// {id, ...variables}, where the ID belongs to one group.
function validCoded(group,v){
  if(!v||typeof v!=='object'||Array.isArray(v)||!hasText(group,v.id))return false;
  const {id,...values}=v;return validValues(group+'.'+id,values);
}
// A language may give {one, other} instead of one sentence; the message's only count picks the form.
function sentenceOf(id,values){
  const line=TEXT_LANGUAGES[textLanguage][id];if(typeof line==='string')return line;
  const count=Object.keys(TEXT_MESSAGES[id]).find(k=>TEXT_MESSAGES[id][k]==='count');
  return Number(values[count])===1?line.one:line.other;
}
// The sentence in order: plain text, and {id, text} wherever a person is named.
function textPieces(id,values={}){
  return sentenceOf(id,values).split(/\{(\w+)\}/).map((part,i,parts)=>{
    if(i%2===0)return part;
    const kind=TEXT_MESSAGES[id][part],shown=TEXT_VARIABLES[kind].show(values[part]);
    // Screen text is always a line of its own; other messages may sit inside a sentence.
    const text=i===1&&!parts[0]&&id.startsWith('ui.')&&['good','gear','product','station','place'].includes(kind)?upperStart(shown):shown;
    return kind==='person'?{id:values[part].id,text}:text;
  });
}
function textOf(id,values){return textPieces(id,values).map(p=>p.text??p).join('');}
// Whole sentences shown one after another; some languages put a space between them.
function joinSentences(...sentences){return sentences.filter(Boolean).join(TEXT_NAMES[textLanguage]?.gap??'');}
// Only the player has no role; that name is the player's own words.
function personText(n){return Object.hasOwn(n,'role')?n.nameText??textOf('person.'+n.name):n.name;}
function validPersonText(n){return Object.hasOwn(n,'nameText')?typeof n.nameText==='string'&&!Object.hasOwn(n,'name'):hasText('person',n.name);}
function roleText(n){return textOf('role.'+n.role);}
function actionText(action){return textOf('action.'+action.id,action);}
function validAction(action){return validCoded('action',action);}
function resultReasonText(r){return r.reasonText??(r.reason?textOf('reason.'+r.reason):'');}
function validResultReason(r){return Object.hasOwn(r,'reasonText')?r.reason===''&&typeof r.reasonText==='string'&&!!r.reasonText:r.reason===''||hasText('reason',r.reason);}
