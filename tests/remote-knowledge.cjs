'use strict';
// What other people find or do in the wild stays unknown unless the player is at the same site.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
new Function('document','localStorage','confirm','alert','assert',source+`
askConfirm=()=>true;render=()=>{};commit=()=>{};save=()=>{};
const told=()=>s.log.map(e=>e.m),SITE=BANDIT_SITES[0].placeId;
// A mercenary about to raid a known site, with the player there or still in town.
function scene(present){
  newGame('旁觀','42');const n=s.npcs.find(n=>n.role==='mercenary'),p=s.player;
  n.loc=banditSiteTowns(BANDIT_SITES[0])[0];n.npcLocal={placeId:SITE,home:n.loc,purpose:'explore',returning:false,visited:[],surveyed:[]};delete n.npcActivity;
  observePlace(s,n,SITE);observePlace(s,p,SITE);
  if(present)p.loc=n.loc,s.playerLocal={placeId:SITE};
  s.banditState.groups=[{...(s.banditState.groups[0]??{id:1}),site:0,strength:4}];s.log=[];
  return {n,g:s.banditState.groups[0]};
}
for(const present of [false,true]){
  let {n,g}=scene(present);
  assert(s.player.placeKnowledge.places[SITE].located,'the player knows the place either way');
  assert.equal(playerSees(n),present);
  assert(observeBanditSite(s,n));assert.equal(n.banditSeen[SITE].id,g.id,'the searcher remembers');
  assert.deepEqual(told(),present?['journal.site-bandits']:[]);
  s.log=[];s.banditState.groups=[];observeBanditSite(s,n);assert.equal(n.banditSeen[SITE].id,null);
  assert.deepEqual(told(),present?['journal.site-empty']:[]);
  ({n,g}=scene(present));n.action={id:'prepare-hunt'};
  const shown=npcRow(n)+personInfoMarkup(n);
  assert.equal(shown.includes(placeById(SITE).name),present);assert.equal(shown.includes('準備清剿匪徒'),present);
  if(!present)assert.equal(contractPlace(n),'野外');
  n.followed=true;assert.equal(roster().includes(placeById(SITE).name),present);assert.equal(roster().includes('準備清剿匪徒'),present);
  const dice=rng,chance=mercChance,cash=settleTownCash,budget=townOperatingBudget;
  rng=()=>0;mercChance=()=>1;settleTownCash=()=>true;townOperatingBudget=()=>({defense:1e6});
  assert(resolveNpcBanditHunt(n,{banditId:g.id}));
  rng=dice;mercChance=chance;settleTownCash=cash;townOperatingBudget=budget;
  const won=s.log.find(e=>e.m===(present?'journal.raid-won':'journal.bandits-cleared'));assert(won,told().join());
  if(!present){assert.equal(won.a.town,'town-'+n.loc);assert(!told().some(m=>/site-|raid-won/.test(m)));assert(!journalText(won).includes(placeById(SITE).name));}
}
// On the way between wild places, nobody's path is shown either; people in towns and the player's own searches are unchanged.
{
  const {n}=scene(false),link=localLinks.find(l=>l.a.kind==='place'||l.b.kind==='place');
  s.player.placeKnowledge.routes.push(link.id);n.npcLocal={...n.npcLocal,path:{roadId:link.id}};assert.equal(contractPlace(n),'野外');
  delete n.npcLocal;assert.equal(contractPlace(n),towns[n.loc].n);n.action={id:'prepare-hunt'};assert(npcRow(n).includes('準備清剿匪徒'));
  scene(true);observeBanditSite(s,s.player);assert.deepEqual(told(),['journal.site-bandits-own']);
}
// Hiding the reports changes nothing else: same world, same saves apart from the journal.
// Old entries are dropped from a full journal, so the sentences are counted as they are written.
const seen=playerSees,write=log;let hidden=0;
for(const seed of ['1','42']){
  const run=open=>{
    playerSees=open?()=>true:seen;newGame('對照',seed);const written=[];log=(id,...rest)=>{written.push(id);write(id,...rest)};
    for(let day=0;day<30;day++){advanceWorldDay();assert(validRelease(s));}
    log=write;const {log:journal,...world}=s;return {written,world:JSON.stringify(world)};
  };
  const open=run(true),closed=run(false);playerSees=seen;
  assert.equal(closed.world,open.world,'seed '+seed);
  const remote=l=>l.filter(id=>['journal.site-bandits','journal.site-empty','journal.raid-won'].includes(id)).length;
  hidden+=remote(open.written);assert.equal(remote(closed.written),0);
}
assert(hidden>0,'the comparison covers real searches');
console.log('PASS: remote searches, raids and wild positions stay hidden; the world is unchanged');
`)({getElementById:id=>id==='app'?{innerHTML:''}:null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null},{getItem:()=>null,setItem(){},removeItem(){}},()=>true,()=>{},assert);
