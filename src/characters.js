// Visitors arrive from outside the simulated region with their own purse, empty cargo.
// Departure carries remaining assets outward; completed world effects are not rolled back.
function isVisitor(n){return Object.hasOwn(n,'visitorUntil')}
function dormantVisitors(world=s){return world.dormantVisitors||[]}
function retainedCount(world=s){return dormantVisitors(world).length+world.npcs.filter(n=>isVisitor(n)&&n.followed===true).length}
function removeDormant(id){s.dormantVisitors=dormantVisitors().filter(n=>n.id!==id);if(!s.dormantVisitors.length)delete s.dormantVisitors}
function toggleFollow(id){
  if(!s||s.dead)return;
  const n=s.npcs.find(n=>n.id===id);
  if(n){
    if(n.followed===true)delete n.followed;
    else{
      if(isVisitor(n)&&n.loc!==s.player.loc)return;
      if(isVisitor(n)&&retainedCount()>=CONFIG.visitor.maxRetained){alert('保留訪客名額已滿，請先管理人物名冊。');return}
      n.followed=true;
    }
  }else{
    const d=dormantVisitors().find(n=>n.id===id);
    if(!d||!confirm('解除關注後，此已離開人物的保留資料將永久移除，無法恢復。確定？'))return;
    removeDormant(id);
  }
  commit();
}
// 僅用現有道路距離判定資格，不模擬離開期間的行動或資源。
function roadDistance(from,to){
  let seen=new Set([from]),front=[from],distance=0;
  while(front.length){
    if(front.includes(to))return distance;
    const next=[];
    for(const i of front)for(const j of adj(i))if(!seen.has(j)){seen.add(j);next.push(j)}
    front=next;distance++;
  }
  return Infinity;
}
function eligibleForReunion(n,loc){return s.day-n.visitorUntil>=CONFIG.visitor.reunionDays+roadDistance(n.loc,loc)}
function expireVisitors(){
  s.npcs=s.npcs.filter(n=>{
    if(!isVisitor(n)||s.day<n.visitorUntil)return true;
    log(n.name+'（訪客 #'+n.id+'）帶著 '+n.gold+' G、糧食 '+n.cargo[0]+'、藥草 '+n.cargo[1]+(CONFIG.life.enabled?'、自用糧食 '+personalFood(n):'')+' 離開地區。');
    // 在休眠池中，visitorUntil 記錄原活動結束日（即離開日）。
    if(n.followed===true){(s.dormantVisitors??=[]).push({...n,visitorUntil:s.day});log(n.name+'（訪客 #'+n.id+'）的資料已保留於人物名冊。')}
    return false;
  });
}
function spawnVisitor(){const c=CONFIG.visitor,loc=s.player.loc;if(s.npcs.filter(isVisitor).length>=c.maxActive||s.npcs.some(n=>isVisitor(n)&&n.loc===loc)||s.nextCharacterId>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(s.day+c.stayDays))return;
  const eligible=dormantVisitors().filter(n=>eligibleForReunion(n,loc));
  if(eligible.length&&rng()<c.reunionChance){
    const n=eligible[rand(0,eligible.length-1)];
    removeDormant(n.id);
    s.npcs.push({...n,loc,visitorUntil:s.day+c.stayDays,action:'再次抵達城鎮'});
    log(n.name+'（訪客 #'+n.id+'）再次抵達'+towns[loc].n+'。');
    return;
  }
  const n=createCharacter(s,DATA.visitorNames[rand(0,DATA.visitorNames.length-1)],loc,rand(...CONFIG.npc.initialGold),{role:roles[rand(0,roles.length-1)],bold:rand(...CONFIG.npc.initialBold),cargo:[0,0],wins:0,action:'初抵城鎮',visitorUntil:s.day+c.stayDays});s.npcs.push(n);log(n.name+'（訪客 #'+n.id+'）從外地抵達'+towns[loc].n+'。')}
