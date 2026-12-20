// Looks up a message by ID in the current language and fills in its variables.
// Game rules compare IDs, never the wording.
const TEXT_FORMAT=1;
let textLanguage='zh-Hant';
function hasText(group,id){return typeof id==='string'&&Object.hasOwn(TEXT_MESSAGES,group+'.'+id);}
const TEXT_VARIABLES={
  place:{valid:v=>!!placeById(v),show:v=>placeById(v).name},
  goal:{valid:v=>hasText('goal',v),show:v=>textOf('goal.'+v)},
  good:{valid:v=>['food','herb'].includes(v),show:v=>goods[v==='food'?0:1]},
  text:{valid:v=>typeof v==='string',show:v=>v}
};
function textOf(id,values={}){
  return TEXT_LANGUAGES[textLanguage][id].replace(/\{(\w+)\}/g,(_,key)=>TEXT_VARIABLES[TEXT_MESSAGES[id][key]].show(values[key]));
}
// Only the player has no role; that name is the player's own words.
function personText(n){return Object.hasOwn(n,'role')?n.nameText??textOf('person.'+n.name):n.name;}
function validPersonText(n){return Object.hasOwn(n,'nameText')?typeof n.nameText==='string'&&!Object.hasOwn(n,'name'):hasText('person',n.name);}
function roleText(n){return textOf('role.'+n.role);}
function actionText(action){return textOf('action.'+action.id,action);}
function validAction(action){
  if(!action||typeof action!=='object'||Array.isArray(action)||!hasText('action',action.id))return false;
  const kinds=Object.entries(TEXT_MESSAGES['action.'+action.id]);
  return Object.keys(action).length===kinds.length+1&&kinds.every(([key,kind])=>Object.hasOwn(action,key)&&TEXT_VARIABLES[kind].valid(action[key]));
}
function resultReasonText(r){return r.reasonText??(r.reason?textOf('reason.'+r.reason):'');}
function validResultReason(r){return Object.hasOwn(r,'reasonText')?r.reason===''&&typeof r.reasonText==='string'&&!!r.reasonText:r.reason===''||hasText('reason',r.reason);}
