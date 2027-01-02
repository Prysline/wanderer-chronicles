"""Release candidate acceptance: real Chromium, actual UI and file IO."""
import copy
import json
import os
import re
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright, Locator, expect as playwright_expect

ROOT = Path(__file__).resolve().parents[1]
LIVE_HTML = ROOT / "index.html"
HTML = LIVE_HTML
FIX = ROOT / "baseline/v0.1/fixtures"
OUT = ROOT / "acceptance-results"
OUT.mkdir(exist_ok=True)
# A new player gets the language of the browser; these checks read the Chinese page.
LOCALE = "zh-TW"
legacy_initial = json.loads((FIX / "seed12345_initial.json").read_text(encoding="utf-8"))

def player_life_fixture(loc):
    return dict(satiety=6000, stamina=6000, starvationMinutes=0, recoveryRemainder=0, foodShortage=False,
                lifeProgress=dict(loc=loc, food=0, herb=0, work=0, gatherPractice=0, workPractice=0))

def npc_life_fixture(n):
    return dict(n, satiety=6000, stamina=6000, npcGoal='補給', npcProgress=dict(loc=n['loc'], food=0, herb=0, work=0, gatherPractice=0, workPractice=0))

def expected_v4(old):
    x = copy.deepcopy(old)
    p = {k: x.pop(k) for k in ("name", "loc", "gold", "hp", "maxhp", "food", "herb", "xp", "level", "rep")}
    p["id"] = 1
    p["food"] = 6
    p.update(player_life_fixture(p["loc"]))
    x["player"] = p
    for i, n in enumerate(x["npcs"], 2):
        n["name"] = n.pop("n")
        n["id"] = i
        n.update(npc_life_fixture(n))
    x["v"] = 4
    x["worldMinute"] = (x["day"] - 1) * 1440 + 480
    x["nextCharacterId"] = len(x["npcs"]) + 2
    return x

def fixture_v5(page, x):
    return page.evaluate("w=>convertSaveText(initializePlaceState({...w,v:5}))", x)

def clock_fixture(page, x):
    # Test-only construction; the game must reject the unmodified v2 fixture.
    assert x['v'] == 2
    return fixture_v5(page, dict(x, v=5, worldMinute=(x['day'] - 1)*1440 + 480,
                player=dict(x['player'], **player_life_fixture(x['player']['loc'])),
                npcs=[npc_life_fixture(n) for n in x['npcs']],
                **({'dormantVisitors':[npc_life_fixture(n) for n in x['dormantVisitors']]} if 'dormantVisitors' in x else {})))

initial = expected_v4(legacy_initial)
results = []

def passed(label):
    results.append(label)
    print("PASS:", label, flush=True)

def shown_name(page, person):
    """Saves hold a name ID; pages show the name."""
    return page.evaluate("n => personText(n)", person)

def state(page):
    return page.evaluate("JSON.parse(JSON.stringify(s))")

def equipped_initial(page):
    actual = state(page)
    projected = copy.deepcopy(actual)
    projected.pop("equipment")
    assert actual["v"] == 5 and "placeState" in actual
    projected.pop("placeState")
    projected["v"] = 4
    # The original save holds wording; this one holds IDs. Five names were reworded later.
    assert projected.pop("textFormat") == 1
    for n in projected["npcs"]:
        n.update(page.evaluate("n=>({name:Object.keys(SAVED_TEXT.people).find(t=>SAVED_TEXT.people[t]===n.name),role:roleText(n),action:actionText(n.action),npcGoal:textOf('goal.'+n.npcGoal)})", n))
    assert all(e.get('category')=='player' for e in projected['log'])
    for e in projected['log']:
        e.pop('category')
        e['t']=page.evaluate("e=>messageText(e)",e)
        for key in ('m','a'):
            e.pop(key,None)
    for actor in [projected["player"], *projected["npcs"]]:
        actor.pop("gear")
        actor.pop("placeKnowledge")
    # New deliveries deliberately change destination, commodity, reward and deadline.
    # Keep the original initial-state comparison for all other fields and verify
    # the new delivery values against the immutable initial market and road graph.
    assert len(projected['quests']) == len(initial['quests'])
    for q, old in zip(projected['quests'], initial['quests']):
        if q['type'] == 'delivery':
            dist = page.evaluate('q=>roadDistance(q.from,q.to)', q)
            assert dist in (1,2)
            assert q['until'] == projected['day']+7+dist-1
            stock = projected['towns'][q['to']]['stock']
            assert q['g'] == (0 if stock[0]<stock[1] else 1)
            market = page.evaluate('q=>price(q.to,q.g)',q)
            assert 9 <= q['reward']-market*q['qty']-5*(dist-1) <= 15
            for key in ('to','g','reward','until'):
                q[key]=old[key]
    # New food market values are intentional; identity, RNG and every unrelated initial field are retained.
    if page.evaluate('minuteNpcEnabled()'):
        for t, old_t in zip(projected['towns'], initial['towns']):
            assert 16 <= t['stock'][0] <= 40
            t['stock'][0] = old_t['stock'][0]
    assert projected == initial
    assert actual == storage(page)
    assert actual["player"]["gear"]["items"][0]["type"] == "sword"
    assert actual["player"]["gear"]["slots"]["weapon"] == actual["player"]["gear"]["items"][0]["id"]
    assert page.evaluate("valid(s)")
    return actual

def open_tab(page, key):
    """Open a tab with its real control: the book tab, the player's name or 設定."""
    page.locator(f'[data-tab="{key}"]:visible').first.click()

def reveal(locator):
    """Go to the tab holding a control, as a player would, before using it.

    Only the route changes: a control that is hidden, disabled or covered inside its
    own tab still fails the original check.
    """
    if not locator.count():
        return
    # A resize reaches the page as an event; wait until the book has followed it.
    locator.page.wait_for_function("""()=>{
        const pages=[...document.querySelectorAll('.page')];
        const lines=document.querySelector('#page-fight:not([hidden])')?1:0;
        return !pages.length||pages.filter(p=>!p.hidden).length===(matchMedia('(min-width:821px)').matches?2:1+lines);
    }""")
    # A finished fight stays on screen until the player goes on with the journey.
    if locator.first.evaluate("e=>!!document.querySelector('#fight-result')&&!!e.closest('.page[hidden]')&&!['self','set'].includes(e.closest('.page').dataset.page)"):
        locator.page.locator("#fight-result button").dispatch_event("click")
        if not locator.count():
            return
    key = locator.first.evaluate("e=>document.querySelector('dialog[open]')?null:e.closest('.page[hidden]')?.dataset.page??null")
    if key:
        open_tab(locator.page, key)

def through_tab(method):
    def run(self, *args, **kwargs):
        reveal(self)
        return method(self, *args, **kwargs)
    return run

for name in ("click", "tap", "press", "hover", "focus", "fill", "select_option", "screenshot", "bounding_box", "scroll_into_view_if_needed"):
    setattr(Locator, name, through_tab(getattr(Locator, name)))

def expect(target, *args):
    if isinstance(target, Locator):
        reveal(target)
    return playwright_expect(target, *args)

def button(page, name):
    visible = page.get_by_role("button", name=name, exact=True)
    if not visible.count():
        reveal(page.get_by_role("button", name=name, exact=True, include_hidden=True))
    return visible

def storage(page):
    return page.evaluate("JSON.parse(localStorage.getItem(KEY))")

def assert_player_wording(page):
    text = page.title() + page.locator("body").inner_text()
    for old in ("城鎮工作", "交談", "原型", "開發版", "API", "NPC", "抽象", "v:"):
        assert old not in text, old

def start(page, seed=12345):
    if page.evaluate("!!s"):
        button(page, "新旅程").click()
    page.locator("#name").fill("基準旅人")
    page.locator("#title-advanced summary").click()
    page.locator("#seed").fill(str(seed))
    button(page, "踏上旅途").click()

def wait_until_next_day(page):
    day = state(page)['day']
    for _ in range(24):
        button(page, '等待').click()
        page.wait_for_function('!s.playerActivity')
        if state(page)['day'] > day:
            return
        assert not state(page)['dead']
    raise AssertionError('hourly waits did not reach the next day')

def download(page):
    with page.expect_download() as d:
        button(page, "匯出存檔").click()
    return json.loads(Path(d.value.path()).read_text(encoding="utf-8"))

def upload(page, obj, dialogs, expected, accept=True):
    path = OUT / "temporary-import.json"
    path.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
    answer(page, dialogs, accept)
    dialogs["messages"].clear()
    with page.expect_file_chooser() as fc:
        button(page, "匯入").click()
    fc.value.set_files(path)
    wait_for_message(page, dialogs)
    # Compare parsed structures, not key order or Playwright argument serialization.
    # Allow the asynchronous File.text() / confirm handler to finish.
    import time
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        actual, persisted = state(page), storage(page)
        if actual == expected and persisted == expected:
            break
        page.wait_for_timeout(50)
    else:
        changed = [k for k in expected if actual.get(k) != expected[k]]
        stored_changed = [k for k in expected if persisted.get(k) != expected[k]]
        raise AssertionError(f"import mismatch: dialogs={dialogs['messages']}, state fields={changed}, storage fields={stored_changed}")
    assert state(page) == expected and storage(page) == expected
    print("Import dialog:", dialogs["messages"], flush=True)
    answer(page, dialogs, True)
    path.unlink()

def attach(page, errors, dialogs, legacy_npc=False):
    # The historical UI regression scenarios deliberately assert the previous daily NPC outcomes.
    # Current shared-clock and live playback are covered separately without this flag.
    if legacy_npc:
        page.add_init_script('''(() => {const read=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k==='wanderer_sandbox_v5'){CONFIG.minuteLife.npcEnabled=false;Storage.prototype.getItem=read;}return read.call(this,k);};})()''')
    page.set_default_timeout(10000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    # The game asks inside the page only; a browser dialog is a defect.
    def native(dialog):
        errors.append("native dialog: " + dialog.message)
        dialog.dismiss()
    page.on("dialog", native)
    page.expose_function("recordPageDialog", lambda kind, text: dialogs["messages"].append((kind, text)))
    # Press the real button of each question as soon as it opens.
    page.add_init_script("""(() => {
        window.pageAnswer=true;const show=HTMLDialogElement.prototype.showModal;
        HTMLDialogElement.prototype.showModal=function(){
            show.call(this);if(this.id!=='page-confirm')return;
            const notice=this.querySelector('[data-answer=ok]');
            window.recordPageDialog(notice?'alert':'confirm',this.querySelector('p').textContent);
            queueMicrotask(()=>(notice??this.querySelector(window.pageAnswer?'[data-answer=yes]':'[data-answer=no]')).click());
        };
    })()""")


def answer(page, dialogs, accept):
    """Choose how the following page questions are answered; a reload restores yes."""
    dialogs["accept"] = accept
    page.evaluate("value=>{window.pageAnswer=value;}", accept)


def wait_for_message(page, dialogs):
    for _ in range(200):
        if dialogs["messages"]:
            return
        page.wait_for_timeout(50)
    raise AssertionError("no question or notice appeared")


def assert_local_people(page, journey):
    panel = page.locator("#local-people")
    reveal(panel)
    expected = [n["id"] for n in journey["npcs"] if n["loc"] == journey["player"]["loc"] and n.get("npcActivity",{}).get("kind")!="travel"]
    actual = panel.locator(".person-row .person-name").evaluate_all(
        "buttons=>buttons.map(b=>Number(b.getAttribute('onclick').match(/openPerson\\((\\d+)\\)/)[1]))")
    assert actual == expected, (actual, expected)
    expect(panel.get_by_role("heading", name=f"當地人物（{len(expected)}）", exact=True)).to_be_visible()
    assert panel.evaluate("el=>el.parentElement.id==='page-people' && el.parentElement.firstElementChild===el && el.nextElementSibling.id==='world-people'")
    assert panel.locator(".person-row").count() == len(expected)
    assert state(page) == storage(page) == journey
    return panel


def personal_trade_checks(p):
    """Actual local UI actions and rendered trade screens before legacy date checks."""
    browser = p.chromium.launch()
    page = browser.new_page(locale=LOCALE,viewport={"width": 1280, "height": 800})
    errors = []
    dialogs = {"accept": True, "messages": []}
    attach(page, errors, dialogs, legacy_npc=True)
    try:
        page.goto(HTML.as_uri())
        start(page)
        page.evaluate("""() => {
            const n=s.npcs[0]; n.loc=s.player.loc; n.food=0; n.gold=120;
            n.cargo=[0,2]; delete n.name; n.nameText='伊蓮・長途商旅'; s.player.gold=120; s.player.food=6;
            const first=Equipment.grant(s,n,'sword'), spare=Equipment.grant(s,n,'sword');
            Equipment.equip(s,n,first.id);
            commit();
        }""")
        raw=state(page)
        nid=raw["npcs"][0]["id"]
        local_panel=assert_local_people(page,raw)
        d=page.locator("#person-dialog")
        local_panel.locator(f'button[onclick="openLocalTrade({nid})"]').click()
        expect(d.get_by_role("button",name="關閉",exact=True)).to_be_visible()
        expect(d.get_by_role("tab")).to_have_count(0)
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":600})
            d.screenshot(path=OUT/f"direct-trade-{width}.png")
        page.set_viewport_size({"width":1280,"height":800})
        assert state(page)==storage(page)==raw
        d.get_by_role("button",name="關閉",exact=True).click()
        expect(d).to_be_hidden()
        local_panel.locator(f'button[onclick="openPerson({nid})"]').click()
        d.get_by_role("button",name="交易",exact=True).click()
        expect(d.get_by_role("heading",name="對方願意出售")).to_be_visible()
        expect(d.get_by_role("heading",name="對方願意購買")).to_be_visible()
        assert state(page)==storage(page)==raw
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert d.evaluate("(el)=>el.scrollWidth<=el.clientWidth+1")
            assert d.locator(".person-trade-list").evaluate("(el)=>el.scrollWidth<=el.clientWidth+1")
            assert d.locator(".person-trade-group").evaluate_all("""groups=>groups.every(g=>{
                const rows=[...g.querySelectorAll('.person-trade-row')]; if(rows.length<2)return true;
                const rect=el=>[...el.children].map(c=>[c.getBoundingClientRect().left,c.getBoundingClientRect().width]);
                const h=rect(rows[0]);return rows.slice(1).every(r=>rect(r).every((v,i)=>Math.abs(v[0]-h[i][0])<1&&Math.abs(v[1]-h[i][1])<1));
            })""")
            gear_amount=d.locator('[data-trade-kind="gear"] .trade-amount').first
            expect(gear_amount).to_have_text("100/100")
            assert gear_amount.evaluate("(el)=>el.getBoundingClientRect().height < 1.6*parseFloat(getComputedStyle(el).lineHeight || getComputedStyle(el).fontSize) || el.getBoundingClientRect().height <= 22")
            d.screenshot(path=OUT / f"person-trade-{width}.png")
        sell=d.locator('[data-trade-side="sell"][data-trade-id="0"][data-trade-purpose="food"] button')
        expect(sell).to_be_enabled()
        sell.click()
        after=state(page)
        assert after["day"]==raw["day"] and after["r"]==raw["r"]
        assert after["player"]["food"]==raw["player"]["food"]-1
        assert after["npcs"][0]["food"]==1
        assert after["player"]["gold"]+after["npcs"][0]["gold"]==240
        assert after==storage(page)
        d.locator('[data-trade-side="buy"][data-trade-id="1"][data-trade-source="cargo"] button').click()
        bought=state(page)
        assert bought["player"]["herb"]==after["player"]["herb"]+1
        assert bought["npcs"][0]["cargo"][1]==1
        assert bought["day"]==raw["day"] and bought["r"]==raw["r"]
        gear_row=d.locator('[data-trade-side="buy"][data-trade-kind="gear"]').first
        gear_id=int(gear_row.get_attribute("data-trade-id"))
        gear_row.get_by_role("button",name="購買").click()
        geared=state(page)
        assert any(i["id"]==gear_id and i["durability"]==100 for i in geared["player"]["gear"]["items"])
        assert not any(i["id"]==gear_id for i in geared["npcs"][0]["gear"]["items"])
        assert geared["day"]==raw["day"] and geared["r"]==raw["r"]
        d.get_by_role("button",name="返回",exact=True).click()
        expect(d.get_by_role("tab",name="基礎屬性")).to_have_attribute("aria-selected","true")
        d.get_by_role("tab",name="物品").click()
        d.locator("#person-items select").select_option("good")
        d.get_by_role("button",name="交易",exact=True).click()
        page.keyboard.press("Escape")
        expect(d.get_by_role("tab",name="物品")).to_have_attribute("aria-selected","true")
        expect(d.locator("#person-items select")).to_have_value("good")
        d.get_by_role("button",name="關閉人物資訊").click()
        page.locator(f'#local-people button[onclick="openLocalTrade({nid})"]').click()
        d.locator('[data-trade-side="buy"][data-trade-id="1"][data-trade-source="cargo"] button').click()
        expect(d.get_by_role("button",name="關閉",exact=True)).to_be_visible()
        page.keyboard.press("Escape")
        expect(d).to_be_hidden()
        page.evaluate("""() => {
            const n=s.npcs[0]; n.loc=s.player.loc; n.cargo=[0,0]; n.food=3;
            n.role='mercenary'; delete n.herbNeedDay; commit();
        }""")
        page.locator(f'button[onclick="openPerson({nid})"]').first.click()
        d.get_by_role("button",name="交易",exact=True).click()
        expect(d.get_by_text("目前沒有可出售物品。",exact=True)).to_be_visible()
        d.screenshot(path=OUT / "person-trade-empty-320.png")
        d.get_by_role("button",name="返回",exact=True).click()
        d.get_by_role("button",name="關閉人物資訊").click()
        page.evaluate("""() => {
            const n=s.npcs[0]; n.cargo=[0,1]; s.player.gold=0; commit();
        }""")
        page.locator(f'button[onclick="openPerson({nid})"]').first.click()
        d.get_by_role("button",name="交易",exact=True).click()
        expect(d.locator('[data-trade-side="buy"][data-trade-id="1"] button')).to_be_disabled()
        d.screenshot(path=OUT / "person-trade-disabled-320.png")
        d.get_by_role("button",name="返回",exact=True).click()
        d.get_by_role("button",name="關閉人物資訊").click()
        page.evaluate("s.npcs[0].loc=1;commit()")
        assert_local_people(page,state(page))
        expect(local_panel.locator(f'button[onclick="openPerson({nid})"]')).to_have_count(0)
        page.locator(f'#world-people button[onclick="openPerson({nid})"]').first.click()
        expect(d.get_by_role("button",name="交易",exact=True)).to_have_count(0)
        assert not errors, errors
        passed("personal trade: consent, buy/sell transfer, no time/RNG changes, return/filter, read-only remote, desktop and narrow rendered rows")
    finally:
        browser.close()


def personal_contract_checks(p):
    browser = p.chromium.launch()
    page = browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors, dialogs = [], {"accept":True,"messages":[]}
    attach(page,errors,dialogs,legacy_npc=True)
    try:
        page.goto(HTML.as_uri())
        start(page)
        page.evaluate("""() => {
            const p=s.player; p.food=6;
            const n=s.npcs[0],m=s.npcs[1];
            for(const a of s.npcs){a.cargo=[0,0];a.food=0;delete a.personTradeRoute}
            for(const a of [n,m]){a.loc=p.loc;a.role='mercenary';a.action={id:'patrol'};a.food=1;a.gold=120}
            delete n.name;n.nameText='伊蓮・遠方長途旅人';s.towns[p.loc].stock[0]=0;
            publishPersonContracts();commit();
        }""")
        raw=state(page)
        issuer=raw["npcs"][0]
        q=next(q for q in raw["personalQuests"] if q["issuer"]==issuer["id"])
        nid,qid=issuer["id"],q["id"]
        panel=page.locator("#quest-board")
        board=page.locator("#quest-board")
        todo=page.locator("#todo")
        row=page.locator(f'.fold-section [data-contract-id="{qid}"]')
        def counts():
            w=state(page)
            town=sum(q['from']==w['player']['loc'] and q['status']=='open' and q['until']>=w['day'] for q in w['quests'])
            local={n['id'] for n in w['npcs'] if n['loc']==w['player']['loc']}
            personal=sum(q['carrier'] is None and q['issuer'] in local and q['until']>=w['day'] for q in w.get('personalQuests',[]))
            ongoing=sum(q['status']=='active' for q in w['quests'])+sum(q['carrier']==w['player']['id'] for q in w.get('personalQuests',[]))
            expect(page.locator('#quest-board-title button')).to_have_text(f'委託（城鎮 {town}・個人 {personal}）收合')
            expect(page.locator('#todo-title button')).to_have_text(f'待辦（{ongoing}）收合')
        counts()
        expect(board.locator(f'[data-contract-id="{qid}"]')).to_have_count(1)
        expect(todo.locator(f'[data-contract-id="{qid}"]')).to_have_count(0)
        expect(row.get_by_role("button",name="承接")).to_be_enabled()
        assert state(page)==storage(page)==raw
        page.locator(f'#local-people button[onclick="openPerson({nid})"]').click()
        d=page.locator("#person-dialog")
        expect(d.get_by_role("heading",name="發布的個人委託")).to_be_visible()
        drow=d.locator(f'[data-contract-id="{qid}"]')
        expect(drow.get_by_text("採購糧食 ×1",exact=True)).to_be_visible()
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert d.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            d.screenshot(path=OUT / f"personal-contract-person-{width}.png")
        drow.get_by_role("button",name="承接").click()
        after=state(page)
        accepted=next(x for x in after["personalQuests"] if x["id"]==qid)
        assert accepted["carrier"]==raw["player"]["id"] and accepted["escrow"]==q["reward"]
        assert after["npcs"][0]["gold"]==issuer["gold"]-q["reward"]
        assert after["day"]==raw["day"] and after["r"]==raw["r"] and after==storage(page)
        d.get_by_role("button",name="關閉人物資訊").click()
        counts()
        # Accepted work leaves the board and appears in the to-do section.
        expect(board.locator(f'[data-contract-id="{qid}"]')).to_have_count(0)
        expect(todo.locator(f'[data-contract-id="{qid}"]')).to_have_count(1)
        expect(todo.get_by_role("heading",name="個人委託（1/"+str(page.evaluate("CONFIG.personQuest.playerMax"))+"）",exact=True)).to_be_visible()
        expect(row.get_by_text("進行中 · 報酬已預留",exact=False)).to_be_visible()
        row.locator("summary").click()
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert todo.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            todo.screenshot(path=OUT / f"personal-contract-board-{width}.png")
        page.reload()
        assert state(page)==storage(page)==after
        row.get_by_role("button",name="交付").click()
        done=state(page)
        assert done["player"]["food"]==raw["player"]["food"]-1
        assert done["player"]["gold"]==raw["player"]["gold"]+q["reward"]
        assert done["npcs"][0]["food"]==2
        assert not any(x["id"]==qid for x in done["personalQuests"])
        assert done["day"]==raw["day"] and done["r"]==raw["r"] and done==storage(page)
        expect(row).to_have_count(0)
        counts()
        expect(board.get_by_role("heading",name="可接城鎮委託",exact=True)).to_be_visible()
        assert state(page)==storage(page)==done
        page.evaluate("for(const n of s.npcs)n.food=3;refreshPersonContracts();commit()")
        expect(todo.get_by_text("目前沒有待辦。",exact=True)).to_be_visible()
        expect(board.get_by_text("目前沒有可接的個人委託。",exact=True)).to_be_visible()
        counts()
        expect(page.locator('#quest-board-title button')).to_contain_text('個人 0）')
        page.set_viewport_size({"width":320,"height":760})
        panel.screenshot(path=OUT / "personal-contract-empty-320.png")
        assert not errors,errors
        passed("personal contracts: actual publication, shared person/board record, escrow, same-day delivery, reload and compact desktop/narrow screens")
    finally:
        browser.close()


def fold_section_checks(p):
    """To-do, contract board and market sections: contents, order, folding remembered outside the save, focus and scroll."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    pref=lambda:page.evaluate("JSON.parse(localStorage.getItem('wanderer_ui_pref_v1'))")
    expanded=lambda sid:page.locator(f"#{sid}-title button").get_attribute("aria-expanded")
    try:
        page.goto(HTML.as_uri())
        start(page,42)
        town=page.locator("#page-town")
        # Order on the town page: to-do above the market, the market above the board.
        order=town.locator(".fold-section").evaluate_all("e=>e.map(x=>x.id)")
        assert order==["todo","town-market","quest-board"],order
        assert all(expanded(x)=="true" for x in order)
        expect(town.locator("#todo")).to_contain_text("目前沒有待辦。")
        w=state(page)
        q=next(q for q in w["quests"] if q["from"]==w["player"]["loc"] and q["status"]=="open" and q["until"]>=w["day"])
        expect(town.locator(f'#quest-board [data-town-quest-id="{q["id"]}"]')).to_have_count(1)
        expect(town.locator("#town-market .goods-market-row").first).to_be_visible()
        expect(town.locator("#town-market").get_by_role("button",name="裝備市集與維修")).to_be_visible()
        # Accepting moves the contract from the board to the to-do section.
        town.locator(f'button[onclick="accept({q["id"]})"]').click()
        expect(town.locator(f'#todo [data-town-quest-id="{q["id"]}"]')).to_have_count(1)
        expect(town.locator(f'#quest-board [data-town-quest-id="{q["id"]}"]')).to_have_count(0)
        expect(town.locator("#todo-title button")).to_have_text("待辦（1）收合")
        expect(town.locator("#todo").get_by_role("heading",name=f"城鎮委託（1/{page.evaluate('CONFIG.quest.activeMax')}）",exact=True)).to_be_visible()
        saved=storage(page)
        # Folding by keyboard keeps focus on the same heading button and the page where it was.
        page.set_viewport_size({"width":390,"height":760})
        open_tab(page,"town")
        toggle=town.locator("#town-market-title button")
        toggle.scroll_into_view_if_needed()
        page.evaluate("window.scrollBy(0,-120)")
        top=toggle.evaluate("e=>e.getBoundingClientRect().top")
        toggle.focus()
        page.keyboard.press("Enter")
        expect(town.locator("#town-market-body")).to_be_hidden()
        assert expanded("town-market")=="false"
        expect(toggle).to_have_text("市集展開")
        expect(toggle).to_be_focused()
        assert abs(toggle.evaluate("e=>e.getBoundingClientRect().top")-top)<=1
        assert pref()["closed"]==["market"]
        # Closed sections still show their counts; folding never touches the journey or its save.
        toggle_todo=town.locator("#todo-title button")
        toggle_todo.click()
        expect(toggle_todo).to_have_text("待辦（1）展開")
        expect(town.locator("#todo-body")).to_be_hidden()
        expect(toggle_todo).to_be_focused()
        assert sorted(pref()["closed"])==["market","todo"]
        assert storage(page)==saved==state(page)
        page.reload()
        open_tab(page,"town")
        assert expanded("town-market")=="false" and expanded("todo")=="false" and expanded("quest-board")=="true"
        expect(town.locator("#quest-board-body")).to_be_visible()
        assert storage(page)==saved
        for width in (390,320):
            page.set_viewport_size({"width":width,"height":760})
            open_tab(page,"town")
            assert town.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            town.screenshot(path=OUT / f"fold-sections-closed-{width}.png")
        # Opening again restores the section; unknown stored keys are ignored.
        town.locator("#town-market-title button").click()
        expect(town.locator("#town-market-body")).to_be_visible()
        assert pref()["closed"]==["todo"]
        page.evaluate("localStorage.setItem('wanderer_ui_pref_v1',JSON.stringify({tab:'town',theme:'paper',size:'normal',closed:['quests','bogus',5,'quests']}))")
        page.reload()
        assert page.evaluate("uiPref.closed")==["quests"]
        open_tab(page,"town")
        assert expanded("quest-board")=="false" and expanded("todo")=="true" and expanded("town-market")=="true"
        page.set_viewport_size({"width":1280,"height":800})
        town.screenshot(path=OUT / "fold-sections-1280.png")
        assert not errors,errors
        passed("to-do above market and contract board, accepted work moves to to-do, folding by keyboard keeps focus and scroll, remembered after reload outside the save")
    finally:
        browser.close()


def custom_order_checks(p):
    """Market tabs and gear made to order through real controls: placing asks first, the window keeps its tab, the order sits in the to-do section, collecting is free."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    try:
        # Orders exist only in the current v:6 release, whatever page the other checks use.
        page.goto(LIVE_HTML.as_uri())
        start(page,42)
        d=page.locator("#person-dialog")
        town=page.locator("#page-town")
        before=state(page)
        button(page,"裝備市集與維修").click()
        expect(d.get_by_role("tab")).to_have_text(["購買","我的裝備","訂做","製作場所"])
        expect(d.get_by_role("tab",name="購買",exact=True)).to_have_attribute("aria-selected","true")
        expect(d.locator("#market-own")).to_be_hidden()
        # Arrow keys and End move between tabs, as in the character window.
        d.get_by_role("tab",name="購買",exact=True).focus()
        page.keyboard.press("ArrowRight")
        expect(d.get_by_role("tab",name="我的裝備",exact=True)).to_be_focused()
        expect(d.locator("#market-own")).to_be_visible()
        page.keyboard.press("End")
        expect(d.locator("#market-station")).to_be_visible()
        page.keyboard.press("ArrowLeft")
        panel=d.locator("#market-order")
        expect(panel).to_be_visible()
        expect(d.locator("#market-buy")).to_be_hidden()
        assert state(page)==storage(page)==before
        row=panel.locator(".order-row").filter(has_text="勞作工具")
        expect(row).to_contain_text("需補買鐵料 ×1，材料費")
        place=row.get_by_role("button",name=re.compile(r"^訂做 \d+ G$"))
        # Refusing the question changes nothing.
        answer(page,dialogs,False)
        place.click()
        assert state(page)==storage(page)==before
        answer(page,dialogs,True)
        place.click()
        placed=state(page)
        o=placed["customOrders"][0]
        assert o["type"]=="workTool" and o["town"]==placed["player"]["loc"] and o["told"]=="making" and o["ready"]==placed["day"]+2,o
        assert placed["day"]==before["day"] and placed["player"]["gold"]<before["player"]["gold"] and storage(page)==placed
        # The window opens again on the same tab with the new order in it.
        expect(d.get_by_role("tab",name="訂做",exact=True)).to_have_attribute("aria-selected","true")
        expect(panel.locator(f'[data-order-id="{o["id"]}"]')).to_contain_text(f'製作中，預定第 {o["ready"]} 日完成。')
        expect(panel).to_contain_text("本城訂單（總計 1/3）")
        button(page,"關閉裝備市集").click()
        expect(town.locator(f'#todo [data-order-id="{o["id"]}"]')).to_contain_text("製作中")
        expect(town.locator("#todo-title button")).to_have_text("待辦（1）收合")
        expect(town.locator("#todo").get_by_role("heading",name="訂單（1/3）",exact=True)).to_be_visible()
        # Ready after its days; the player in town hears of it at once.
        page.evaluate("n=>{for(let i=0;i<n;i++)advanceWorldDay();commit();render();}",o["ready"]-placed["day"])
        ready=state(page)
        assert ready["customOrders"][0]["told"]=="ready"
        expect(town.locator(f'#todo [data-order-id="{o["id"]}"]')).to_contain_text("可以取貨")
        button(page,"裝備市集與維修").click()
        expect(d.get_by_role("tab",name="購買",exact=True)).to_have_attribute("aria-selected","true")
        d.get_by_role("tab",name="訂做",exact=True).click()
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":700})
            assert d.evaluate("el=>el.scrollWidth<=el.clientWidth+1"),width
            d.screenshot(path=OUT / f"custom-order-{width}.png")
        page.set_viewport_size({"width":1280,"height":800})
        panel.locator(f'[data-order-id="{o["id"]}"]').get_by_role("button",name="取貨",exact=True).click()
        got=state(page)
        assert "customOrders" not in got and got["player"]["gold"]==ready["player"]["gold"]
        assert any(i["id"]==o["id"] for i in got["player"]["gear"]["items"]) and storage(page)==got
        expect(panel).to_contain_text("你在這座城沒有訂單。")
        button(page,"關閉裝備市集").click()
        expect(town.locator("#todo")).to_contain_text("目前沒有待辦。")
        assert page.evaluate("validRelease(JSON.parse(JSON.stringify(s)))")
        assert not errors,errors
        passed("market tabs by mouse and keyboard, an order placed after a question, kept tab, to-do row, told when ready, collected free, no overflow at 1280/390/320")
    finally:
        browser.close()


def workshop_checks(p):
    """Renting a place and making things in it through real controls: the tab, the reasons, the warning that offers more time, the to-do row and giving up."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    try:
        page.goto(LIVE_HTML.as_uri())
        start(page,42)
        page.evaluate("()=>{for(const n of s.npcs){n.food=30;delete n.npcActivity;startNpcActivity(n,'wait','unknown',20000);}s.player.iron=5;s.player.wood=2;s.player.food=20;commit();}")
        d,town,actions=page.locator("#person-dialog"),page.locator("#page-town"),page.locator("#life-actions")
        pot=actions.get_by_role("button",name="製作鐵鍋",exact=True)
        expect(pot).to_be_disabled()
        expect(pot).to_contain_text("先到裝備市集租用鍛造爐")
        expect(actions.get_by_role("button",name="製作皮甲",exact=True)).to_have_count(0)
        before=state(page)
        button(page,"裝備市集與維修").click()
        d.get_by_role("tab",name="製作場所",exact=True).click()
        panel=d.locator("#market-station")
        expect(panel).to_contain_text("空位 1/1")
        panel.get_by_role("button",name="租用 4 小時 4 G",exact=True).click()
        rented=state(page)
        assert rented["rentals"]==[dict(by=rented["player"]["id"],town=0,kind="forge",until=before["worldMinute"]+240)],rented["rentals"]
        assert rented["player"]["gold"]==before["player"]["gold"]-4 and rented["worldMinute"]==before["worldMinute"] and storage(page)==rented
        expect(d.get_by_role("tab",name="製作場所",exact=True)).to_have_attribute("aria-selected","true")
        expect(panel).to_contain_text("剩 4 小時")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":700})
            assert d.evaluate("el=>el.scrollWidth<=el.clientWidth+1"),width
            d.screenshot(path=OUT / f"workshop-{width}.png")
        page.set_viewport_size({"width":1280,"height":800})
        button(page,"關閉裝備市集").click()
        expect(town.locator("#todo-rental")).to_contain_text("青石鎮・鍛造爐")
        # A sword takes six hours: the page says so before starting, and offers four more.
        actions.get_by_role("button",name="製作短劍",exact=True).click()
        warning=page.locator("#life-warning-dialog")
        expect(warning).to_contain_text("鍛造爐的租期只剩 4 小時")
        assert state(page)["player"]["iron"]==5
        warning.get_by_role("button",name="續租 4 小時（4 G）並開始",exact=True).click()
        page.evaluate("()=>{if(s.playerActivity)skipLifePlayback();}")
        page.wait_for_function("!s.playerActivity",timeout=30000)
        made=state(page)
        assert made["player"]["iron"]==3 and made["player"]["gear"]["items"][-1]["type"]=="sword" and "craft" not in made["player"],made["player"]
        assert made["worldMinute"]-before["worldMinute"]==360 and made["rentals"][0]["until"]==before["worldMinute"]+480
        # Giving up asks first.
        button(page,"裝備市集與維修").click()
        d.get_by_role("tab",name="製作場所",exact=True).click()
        answer(page,dialogs,False)
        panel.get_by_role("button",name="放棄租用",exact=True).click()
        assert state(page)==made
        answer(page,dialogs,True)
        panel.get_by_role("button",name="放棄租用",exact=True).click()
        left=state(page)
        assert "rentals" not in left and left["player"]["gold"]==made["player"]["gold"] and storage(page)==left
        button(page,"關閉裝備市集").click()
        expect(town.locator("#todo-rental")).to_have_count(0)
        assert page.evaluate("validRelease(JSON.parse(JSON.stringify(s)))")
        assert not errors,errors
        passed("a forge rented from its tab, a warning that offers more time, a sword made, the to-do row, giving up after a question, no overflow at 1280/390/320")
    finally:
        browser.close()


def long_delivery_checks(p):
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs,legacy_npc=True)
    try:
        page.goto(HTML.as_uri())
        # Fixed seed 77777 genuinely generates a two-road delivery from town 0.
        start(page,77777)
        w=state(page)
        q=next(q for q in w["quests"] if q["from"]==0 and q["type"]=="delivery")
        assert page.evaluate("q=>roadDistance(q.from,q.to)",q)==2
        assert q["until"]==w["day"]+8
        assert page.evaluate("q=>q.reward-price(q.to,q.g)*q.qty",q) in range(14,21)
        before=state(page)
        expect(page.locator('#quest-board-title button')).to_have_text(f'委託（城鎮 {sum(x["from"]==0 and x["status"]=="open" for x in w["quests"])}・個人 0）收合')
        row=page.locator(f'button[onclick="accept({q["id"]})"]').locator("xpath=ancestor::div[@class='quest']")
        expect(row).to_contain_text("最短移動 2 日")
        panel=page.locator("#quest-board")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            panel.screenshot(path=OUT / f"long-delivery-{width}.png")
        assert before==state(page)==storage(page)
        row.get_by_role("button",name="接受",exact=True).click()
        active=state(page)
        expect(page.locator(f'#todo [data-town-quest-id="{q["id"]}"]')).to_contain_text("距交付地 2 日")
        expect(page.locator('#quest-board-title button')).to_contain_text(f'委託（城鎮 {sum(x["from"]==0 and x["status"]=="open" for x in active["quests"])}・')
        prepared=copy.deepcopy(active)
        prepared["player"]["food"]=10
        prepared["player"]["herb"]=5
        for t in prepared["towns"]:
            t["danger"]=0
        upload(page,prepared,dialogs,prepared)
        page.reload()
        assert state(page)==storage(page)==prepared
        for step in range(2):
            nxt=page.evaluate("to=>adj(s.player.loc).find(n=>roadDistance(n,to)<roadDistance(s.player.loc,to))",q["to"])
            page.locator(f'button[onclick="travel({nxt})"]').click()
            for _ in range(10):
                if not state(page)["battle"]:
                    break
                button(page,"逃跑").click()
            assert not state(page)["dead"] and not state(page)["battle"]
            expect(page.locator(f'[data-town-quest-id="{q["id"]}"]')).to_contain_text("距交付地 1 日" if step==0 else "已抵達交付地")
        prior=state(page)
        assert prior["player"]["loc"]==q["to"]
        assert prior["day"]==prepared["day"]+2
        page.locator(f'button[onclick="complete({q["id"]})"]').click()
        done=state(page)
        assert done["player"]["gold"]==prior["player"]["gold"]+q["reward"]
        assert done["player"]["food" if q["g"]==0 else "herb"]==prior["player"]["food" if q["g"]==0 else "herb"]-q["qty"]
        assert next(x for x in done["quests"] if x["id"]==q["id"])["status"]=="done"
        assert done==storage(page)
        assert not errors,errors
        passed("count tabs, generated two-road delivery, distance reward and deadline, two-day route, save reload and exact settlement")
    finally:
        browser.close()


def polish_checks(p):
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs,legacy_npc=True)
    try:
        page.goto(HTML.as_uri())
        start(page)
        page.evaluate("s.player.gold=200;s.towns[0].stock[0]=15;commit()")
        before=state(page)
        buy=page.locator('button[onclick="trade(0,true)"]')
        for _ in range(4):
            buy.click()
        after=state(page)
        assert after["log"][0]["a"]["qty"]==4
        assert after["log"][0]["a"]["total"]==before["player"]["gold"]-after["player"]["gold"]
        expect(page.get_by_text(f'持有 {after["player"]["food"]} · 庫存',exact=False)).to_be_visible()
        assert page.evaluate("document.activeElement.getAttribute('onclick')")=="trade(0,true)"
        expect(page.locator("#journey-journal .log").get_by_text("購入糧食 ×4",exact=False)).to_be_visible()
        heading=page.locator("h3").filter(has_text="市集")
        market_row=buy.locator("xpath=ancestor::div[contains(concat(' ',normalize-space(@class),' '),' row ')]")
        herb_row=page.locator('button[onclick="trade(1,true)"]').locator("xpath=ancestor::div[contains(concat(' ',normalize-space(@class),' '),' row ')]")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            heading.evaluate("el=>el.scrollIntoView({block:'start'})")
            h=heading.bounding_box()
            a=market_row.bounding_box()
            b=herb_row.bounding_box()
            assert h and a and b
            assert a["width"]<=width and b["width"]<=width
            x=min(h["x"],a["x"],b["x"])
            y=h["y"]
            right=max(h["x"]+h["width"],a["x"]+a["width"],b["x"]+b["width"])
            page.screenshot(path=OUT / f"polish-market-{width}.png",clip={"x":x,"y":y,"width":right-x,"height":b["y"]+b["height"]-y})
            page.locator("#journey-journal").screenshot(path=OUT / f"polish-player-history-{width}.png")
        assert state(page)==storage(page)==after
        page.evaluate("spawnVisitor();commit()")
        visitor=next(n for n in state(page)["npcs"] if "visitorUntil" in n)
        vid=visitor["id"]
        button(page,"世界動態").click()
        journal=page.locator("#journey-journal")
        link=journal.locator(f'button[onclick="openPerson({vid})"]').first
        expect(link).to_be_visible()
        link.click()
        d=page.locator("#person-dialog")
        expect(d.locator("#person-title")).to_have_text(shown_name(page, visitor))
        d.get_by_role("button",name="關閉人物資訊").click()
        page.locator(f'#local-people button[onclick="toggleFollow({vid})"]').click()
        page.evaluate("id=>{s.worldMinute=(s.npcs.find(n=>n.id===id).visitorUntil-1)*1440+s.worldMinute%1440;expireVisitors();commit()}",vid)
        assert any(n["id"]==vid for n in state(page)["dormantVisitors"])
        journal.locator(f'button[onclick="openPerson({vid})"]').first.click()
        expect(d.get_by_text("已離開",exact=False).first).to_be_visible()
        d.get_by_role("button",name="關閉人物資訊").click()
        page.locator(f'button[onclick="toggleFollow({vid})"]').click()
        expect(journal.locator(f'button[onclick="openPerson({vid})"]')).to_have_count(0)
        expect(journal.locator(".historical-person").filter(has_text=shown_name(page, visitor)).first).to_be_visible()
        # Force only the fixture's generated name pool, then restore it. The recorded
        # arrival itself must contain the identical name without changing an actor later.
        page.evaluate("""name=>{const names=DATA.visitorNames;try{DATA.visitorNames=names.map(()=>name);spawnVisitor()}finally{DATA.visitorNames=names}commit()}""",visitor["name"])
        replacement=next(n for n in state(page)["npcs"] if "visitorUntil" in n)
        assert replacement["id"]!=vid
        expect(journal.locator(f'button[onclick="openPerson({replacement["id"]})"]')).to_have_count(1)
        expect(journal.locator(f'button[onclick="openPerson({vid})"]')).to_have_count(0)
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert journal.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            journal.screenshot(path=OUT / f"polish-history-{width}.png")
        button(page,"我的旅程").click()
        expect(journal.get_by_text("購入糧食 ×4",exact=False)).to_be_visible()
        q=next(q for q in state(page)["quests"] if q["from"]==0 and q["type"]=="delivery" and q["status"]=="open")
        page.locator(f'button[onclick="accept({q["id"]})"]').click()
        row=page.locator(f'[data-town-quest-id="{q["id"]}"]')
        expect(row.locator(".action-reason")).to_contain_text("尚未抵達")
        raw=state(page)
        answer(page,dialogs,False)
        row.get_by_role("button",name="放棄",exact=True).click()
        assert state(page)==storage(page)==raw
        answer(page,dialogs,True)
        panel=page.locator("#todo")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            panel.screenshot(path=OUT / f"polish-quest-{width}.png")
        row.get_by_role("button",name="放棄",exact=True).click()
        abandoned=state(page)
        assert next(x for x in abandoned["quests"] if x["id"]==q["id"])["status"]=="abandoned"
        assert abandoned["player"]["rep"]==raw["player"]["rep"]-1
        assert abandoned["day"]==raw["day"] and abandoned["r"]==raw["r"]
        expect(row).to_have_count(0)
        page.evaluate("startBattle(false);commit()")
        popup=page.locator("#page-fight")
        popup.get_by_role("button",name="攻擊",exact=True).click()
        expect(page.locator("#page-lines .battle-lines").get_by_text("你造成",exact=False)).to_be_visible()
        combat=state(page);assert combat["battleRecord"]["outcome"]=="active"
        assert not any(x["m"]=="battle.hit" for x in combat["log"])
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            popup.screenshot(path=OUT / f"polish-battle-{width}.png")
        page.reload()
        assert state(page)==storage(page)==combat
        for _ in range(30):
            if not state(page)["battle"]:
                break
            popup.get_by_role("button",name="逃跑",exact=True).click()
        assert not state(page)["battle"]
        page.locator("#recent-battle summary").click()
        expect(page.locator("#recent-battle .battle-lines")).to_be_visible()
        assert not errors,errors
        passed("journal stable IDs through expiry, dormancy, removal and same-name visitor; actual trade grouping, own stock, town abandon, saved battle detail")
        # Exercise actual personal gear delivery via the board, with and without a spare.
        for spare in (True,False):
            start(page)
            ids=page.evaluate("""spare=>{
                const p=s.player,n=s.npcs.find(n=>n.role==='mercenary');
                n.loc=p.loc;n.food=3;n.gold=200;n.action={id:'patrol'};
                s.equipment.markets[n.loc]=s.equipment.markets[n.loc].filter(i=>i.type!=='armor');
                publishPersonContracts();
                const q=personalQuests().find(q=>q.issuer===n.id&&q.type==='armor');
                if(!q)throw Error('fixture has no gear contract');
                const worn=Equipment.grant(s,p,'armor');worn.durability=80;Equipment.equip(s,p,worn.id);
                const other=spare?Equipment.grant(s,p,'armor'):null;
                if(other)other.durability=100;
                commit();return {qid:q.id,nid:n.id,worn:worn.id,chosen:other?.id||worn.id}
            }""",spare)
            # The board sits on the town page, which a narrow screen keeps behind its tab.
            open_tab(page,"town")
            row=page.locator(f'.fold-section [data-contract-id="{ids["qid"]}"]')
            row.get_by_role("button",name="承接",exact=True).click()
            expect(row).to_contain_text(f'預計交付 #{ids["chosen"]}')
            expect(row).to_contain_text("耐久 ≥")
            accepted=state(page)
            for width in (1280,390,320):
                page.set_viewport_size({"width":width,"height":760})
                assert row.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
                row.screenshot(path=OUT / f"polish-gear-{'spare' if spare else 'equipped'}-{width}.png")
            if not spare:
                expect(row).to_contain_text("已裝備")
                answer(page,dialogs,False)
                row.get_by_role("button",name="交付",exact=True).click()
                assert state(page)==storage(page)==accepted
                assert dialogs["messages"][-1][0]=="confirm" and "已裝備" in dialogs["messages"][-1][1]
                answer(page,dialogs,True)
            row.get_by_role("button",name="交付",exact=True).click()
            done=state(page)
            assert done["player"]["gear"]["slots"]["armor"]==(ids["worn"] if spare else None)
            assert any(i["id"]==ids["chosen"] for n in done["npcs"] if n["id"]==ids["nid"] for i in n["gear"]["items"])
            assert done==storage(page) and page.evaluate("valid(s)")
        assert not errors,errors
        passed("actual gear-contract board: spare first, explicit equipped-transfer confirmation, declined action unchanged")
    finally:
        browser.close()


def interaction_refinement_checks(p):
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs,legacy_npc=True)
    try:
        page.goto(HTML.as_uri())
        start(page)
        ids=page.evaluate("""()=>{
            const p=s.player; p.gold=0;p.herb=0;
            const knife=Equipment.grant(s,p,'huntingKnife'),herb=Equipment.grant(s,p,'herbKnife'),broken=Equipment.grant(s,p,'workTool'),armor=Equipment.grant(s,p,'armor');
            broken.durability=0;commit();
            return {knife:knife.id,herb:herb.id,broken:broken.id,armor:armor.id}
        }""")
        before=state(page)
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            open_tab(page,"town")
            page.evaluate("window.scrollTo(0,Math.min(500,document.documentElement.scrollHeight-innerHeight))")
            hud=page.locator("#player-hud")
            assert hud.evaluate("el=>{const r=el.getBoundingClientRect();return Math.abs(r.top)<=1&&r.height<110&&r.right<=innerWidth&&r.left>=0}")
            assert page.locator("#page-town h2").first.evaluate("el=>el.getBoundingClientRect().bottom<=0")
            assert hud.locator(".stat>small").all_text_contents()==["生命","飽食","體力","財產","糧食","藥草"]
            assert hud.evaluate("""el=>{
                const center=r=>(r.top+r.bottom)/2;
                return [...el.querySelectorAll('.stat')].every(s=>{
                    const r=s.getBoundingClientRect();
                    return getComputedStyle(s).backgroundColor==='rgba(0, 0, 0, 0)' &&
                        [...s.children].every(c=>Math.abs(center(c.getBoundingClientRect())-center(r))<=1)
                }) && [...el.querySelectorAll('.hud-primary,.hud-secondary')].every(g=>{
                    const children=[...g.children].map(c=>c.getBoundingClientRect());
                    return children.every((r,i)=>children.slice(i+1).every(b=>r.right<=b.left+1||b.right<=r.left+1||r.bottom<=b.top+1||b.bottom<=r.top+1))
                });
            }""")
            assert page.locator(".goods-market-row").evaluate_all("""rows=>rows.every(row=>{
                const info=row.querySelector('.goods-market-info'),actions=row.querySelector('.actions');
                const a=info.getBoundingClientRect(),b=actions.getBoundingClientRect(),r=row.getBoundingClientRect();
                const reason=info.querySelector('.action-reason'),c=reason.getBoundingClientRect();
                const range=document.createRange();range.selectNodeContents(reason);
                const lines=[...range.getClientRects()];
                return Math.abs(a.left-r.left)<=1&&Math.abs(b.right-r.right)<=1&&
                    a.right<=b.left&&b.left-a.right<=10.5&&
                    Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<=1&&
                    Math.abs(c.right-a.right)<=1&&Math.abs(c.width-a.width)<=1&&
                    Math.abs(lines.at(-1).right-c.right)<=1.5&&
                    getComputedStyle(row).flexWrap==='nowrap'&&
                    getComputedStyle(reason).textAlign==='right'&&row.scrollWidth<=row.clientWidth+1;
            })""")
            page.screenshot(path=OUT / f"refinement-hud-{width}.png")
            hud.screenshot(path=OUT / f"compact-hud-{width}.png")
            for i,row in enumerate(page.locator(".goods-market-row").all()):
                row.screenshot(path=OUT / f"compact-market-{i}-{width}.png")
        assert state(page)==storage(page)==before
        button(page,"人物能力").click()
        d=page.locator("#person-dialog")
        d.get_by_role("tab",name="裝備",exact=True).click()
        tool=d.locator('button[onclick="openGearPicker(\'tool\')"]')
        tool.click()
        picker=d.locator("#gear-picker")
        expect(picker).to_be_visible()
        expect(picker.get_by_role("button",name="裝備",exact=True)).to_have_count(2)
        expect(picker).to_contain_text("獵刀")
        expect(picker).to_contain_text("採藥刀")
        expect(picker).not_to_contain_text("勞作工具")
        expect(picker).not_to_contain_text("皮甲")
        # The same button folds the list, Escape leaves in two steps and the close button in one.
        expect(picker.get_by_role("button",name="返回",exact=True)).to_have_count(0)
        expect(tool).to_have_attribute("aria-expanded","true")
        tool.click()
        expect(picker).to_be_hidden()
        expect(tool).to_have_attribute("aria-expanded","false")
        tool.press("Enter")
        expect(picker).to_be_visible()
        assert page.evaluate("document.activeElement.getAttribute('onclick')")=="openGearPicker('tool')"
        page.keyboard.press("Escape")
        expect(picker).to_be_hidden()
        expect(d).to_be_visible()
        tool.click()
        d.get_by_role("button",name="關閉人物資訊",exact=True).click()
        expect(d).to_be_hidden()
        button(page,"人物能力").click()
        d.get_by_role("tab",name="裝備",exact=True).click()
        expect(picker).to_be_hidden()
        tool.click()
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert d.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            d.screenshot(path=OUT / f"refinement-picker-{width}.png")
        page.keyboard.press("Escape")
        expect(picker).to_be_hidden()
        assert state(page)==storage(page)==before
        tool.click()
        picker.locator(f'button[onclick="chooseGear(\'tool\',{ids["knife"]})"]').click()
        assert state(page)["player"]["gear"]["slots"]["tool"]==ids["knife"]
        expect(d.get_by_role("tab",name="裝備",exact=True)).to_have_attribute("aria-selected","true")
        expect(tool).to_have_text("更換")
        tool.click()
        picker.locator(f'button[onclick="chooseGear(\'tool\',{ids["herb"]})"]').click()
        assert state(page)["player"]["gear"]["slots"]["tool"]==ids["herb"]
        d.get_by_role("tab",name="物品",exact=True).click()
        items=d.locator("#person-items")
        items.locator("select").select_option("gear")
        items.locator('button[onclick="playerGearAction(\'unequip\',\'tool\',3)"]').click()
        assert state(page)["player"]["gear"]["slots"]["tool"] is None
        expect(items.locator("select")).to_have_value("gear")
        expect(d.get_by_role("tab",name="物品",exact=True)).to_have_attribute("aria-selected","true")
        assert state(page)["log"][0]["m"]=="journal.gear-unequip-own" and state(page)["log"][0]["a"]["gear"]=="herbKnife"
        assert state(page)["day"]==before["day"] and state(page)["r"]==before["r"]
        assert state(page)["player"]["gold"]==before["player"]["gold"]
        d.screenshot(path=OUT / "refinement-items-320.png")
        page.keyboard.press("Escape")
        # Real battle action, not fabricated journal messages: wear out the equipped sword.
        page.evaluate("s.player.gear.items.find(i=>i.type==='sword').durability=1;startBattle(false);commit()")
        popup=page.locator("#page-fight")
        popup.get_by_role("button",name="攻擊",exact=True).click()
        expect(page.locator("#page-lines .battle-lines .journal-warning").filter(has_text="短劍")).to_be_visible()
        for _ in range(2):
            if not state(page)["battle"]: break
            popup.get_by_role("button",name="攻擊",exact=True).click()
        combat=state(page)
        assert combat["battle"] and len(combat["battleRecord"]["lines"])>3
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            lines=page.locator("#page-lines .battle-lines")
            # The newest message is in view: last on the facing page, first on a narrow screen.
            assert lines.evaluate("""el=>{const r=el.lastElementChild.getBoundingClientRect(),m=document.querySelector('.fight-moves').getBoundingClientRect();
                return r.top>=0&&r.bottom<=(innerWidth>820?innerHeight:m.top)}"""),width
            popup.screenshot(path=OUT / f"refinement-battle-{width}.png")
        page.reload()
        assert state(page)==storage(page)==combat
        assert page.evaluate("valid(s)")
        for _ in range(30):
            if not state(page)["battle"]: break
            popup.get_by_role("button",name="逃跑",exact=True).click()
        assert not state(page)["battle"]
        button(page,"我的旅程").click()
        expect(page.locator("#journey-journal .journal-warning").filter(has_text="短劍").first).to_be_visible()
        assert not errors,errors
        passed("sticky compact HUD, market alignment, slot picker/filter/replacement and inventory unequip, named warnings and newest battle line in view")
    finally:
        browser.close()

def minute_life_ui_checks(p):
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    try:
        page.goto(HTML.as_uri())
        start(page)
        initial=state(page)
        adjust=button(page,"調整採集糧食")
        adjust.click()
        expect(page.locator("#life-adjust")).to_be_visible()
        adjust.click()
        expect(page.locator("#life-adjust")).to_have_count(0)
        assert state(page)==storage(page)==initial
        adjust.click()
        page.get_by_role("combobox",name="停止方式").select_option("amount")
        page.locator('#life-adjust input[name="target"]').fill("1")
        page.locator('#life-adjust input[name="limit"]').fill("60")
        page.evaluate("s.player.stamina=0;save()")
        button(page,"開始活動").click()
        page.get_by_role("dialog",name="活動產出提醒").get_by_role("button",name="仍要開始",exact=True).click()
        button(page,"略過進度").click()
        limited=state(page)
        assert limited["activityResult"]["outcome"]=="stopped"
        assert limited["activityResult"]["reason"]=="time-limit"
        assert limited["player"]["lifeProgress"]["food"]==3000
        assert state(page)==storage(page)
        button(page,"調整採集糧食").click()
        expect(page.get_by_role("combobox",name="停止方式")).to_have_value("amount")
        expect(page.locator('#life-adjust input[name="limit"]')).to_have_value("60")
        button(page,"調整採集糧食").click()
        page.reload()
        button(page,"調整採集糧食").click()
        expect(page.get_by_role("combobox",name="停止方式")).to_have_value("amount")
        expect(page.locator('#life-adjust input[name="target"]')).to_have_value("1")
        expect(page.locator('#life-adjust input[name="limit"]')).to_have_value("60")
        button(page,"調整採集糧食").click()
        page.evaluate("s.player.hp=29;s.player.stamina=5900;commit()")
        button(page,"調整一般休息").click()
        expect(page.get_by_role("combobox",name="停止方式")).to_have_value("time")
        page.get_by_role("combobox",name="停止方式").select_option("condition")
        page.get_by_role("combobox",name="恢復條件").select_option("both")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert page.locator("#life-actions").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            page.locator("#life-actions").screenshot(path=OUT/f"life-adjust-{width}.png")
        before=state(page)
        button(page,"開始活動").click()
        button(page,"略過進度").click()
        done=state(page)
        assert done["worldMinute"]==before["worldMinute"]+60
        assert done["player"]["hp"]==30 and done["player"]["stamina"]==6000
        assert done["activityResult"]["outcome"]=="completed"
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            page.evaluate("window.scrollTo(0,Math.min(700,document.documentElement.scrollHeight-innerHeight))")
            sticky=page.locator("#journey-status")
            assert sticky.evaluate("e=>{const r=e.getBoundingClientRect();return Math.abs(r.top)<=1&&r.right<=innerWidth&&r.height<190}")
            assert page.locator("#player-hud").evaluate("e=>e.getBoundingClientRect().height<100")
            expect(page.locator(".hud-location")).to_have_text("青石鎮")
            sticky.screenshot(path=OUT/f"life-result-{width}.png")
        page.reload()
        assert state(page)==storage(page)==done
        button(page,"收起結果").click()
        expect(page.get_by_label("活動結果")).to_have_count(0)
        assert not errors,errors
        passed("minute-life adjustment, amount limit, recovery condition, two-row normal HUD and sticky result at three widths")
    finally:
        browser.close()

def life_preference_ui_checks(p):
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    try:
        page.goto(HTML.as_uri())
        start(page,42)
        page.evaluate("""() => {
            CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;
            for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}
            s.player.stamina=0;s.player.lifeProgress.food=0;s.towns[s.player.loc].stock[0]=20;
            playLifeActivity=()=>true;commit();
        }""")
        before=state(page)
        warning=page.get_by_role("dialog",name="活動產出提醒")
        help_button=page.locator("#life-actions .date-hint-trigger")
        help_tip=page.locator("#date-tip-life-actions")
        expect(help_tip).to_be_hidden()
        expect(page.locator("#life-actions")).not_to_contain_text("體力低時效率下降；旅館固定時長")
        # Reflow/resize events are asynchronous. Verify the existing open hint
        # settles to a legal position (or closes) before opening it afresh at
        # each width; a hidden zero-sized rectangle must never pass the actual
        # visible-layout screenshot check.
        bounds = """() => {
            const t=document.getElementById('date-tip-life-actions'),r=t.getBoundingClientRect();
            return !t.hidden && r.width>0 && r.height>0 &&
                   r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
        }"""
        settled = """() => {
            const t=document.getElementById('date-tip-life-actions'),
                  b=document.querySelector('#life-actions .date-hint-trigger'),
                  r=t.getBoundingClientRect();
            return t.hidden ? b.getAttribute('aria-expanded')==='false' :
                r.width>0 && r.height>0 && r.left>=0 && r.right<=innerWidth &&
                r.top>=0 && r.bottom<=innerHeight;
        }"""
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            page.wait_for_function(settled)
            if help_tip.is_visible():
                page.keyboard.press("Escape")
                expect(help_tip).to_be_hidden()
            help_button.scroll_into_view_if_needed()
            help_button.click()
            expect(help_tip).to_be_visible()
            expect(help_tip).to_contain_text("收入超額全付")
            page.wait_for_function(bounds)
            page.screenshot(path=OUT/f"life-help-{width}.png")
            assert page.evaluate(bounds)
        page.keyboard.press("Escape")
        expect(help_tip).to_be_hidden()
        assert state(page)==storage(page)==before
        expect(button(page,"採集糧食").locator("small.alert")).to_contain_text("糧食 0 份")
        button(page,"採集糧食").click()
        expect(warning).to_be_visible()
        expect(warning.locator(".alert")).to_have_text("採集糧食 0 份")
        expect(warning.locator("#life-warning-estimate")).to_have_text("預估耗時 2 小時，採集糧食 0 份。")
        assert state(page)==storage(page)==before
        expect(warning.get_by_role("button",name="取消",exact=True)).to_be_focused()
        page.keyboard.press("Escape")
        expect(warning).to_have_count(0)
        assert state(page)==storage(page)==before
        assert not dialogs["messages"]
        button(page,"調整採集糧食").click()
        page.get_by_label("停止方式").select_option("amount")
        expect(page.get_by_label("停止方式").locator("option:checked")).to_have_text("指定糧食數量")
        page.locator('#life-adjust input[name="target"]').fill("2")
        page.locator('#life-adjust input[name="limit"]').fill("60")
        expect(page.locator("#life-estimate .alert")).to_have_text("採集糧食 0 份")
        expect(page.locator("#life-estimate")).to_contain_text("1 小時")
        button(page,"開始活動").click()
        expect(warning).to_be_visible()
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert warning.evaluate("e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&e.scrollWidth<=e.clientWidth+1}")
            warning.screenshot(path=OUT/f"life-warning-{width}.png")
        warning.get_by_role("button",name="取消",exact=True).click()
        expect(warning).to_have_count(0)
        assert state(page)==storage(page)==before
        assert page.evaluate("localStorage.getItem(LIFE_ADJUST_PREF_KEY)") is None
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert page.locator("#life-actions").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            page.locator("#life-actions").screenshot(path=OUT/f"life-zero-{width}.png")
        button(page,"開始活動").click()
        warning.get_by_role("button",name="仍要開始",exact=True).click()
        assert state(page)["playerActivity"]["stop"]=={"mode":"amount","target":2}
        page.evaluate("advanceLifeActivity(60)")
        expect(button(page,"採集糧食")).to_contain_text("採集糧食 2 份 · 上限 1 小時")
        page.reload()
        expect(button(page,"採集糧食")).to_contain_text("採集糧食 2 份 · 上限 1 小時")
        page.evaluate("playLifeActivity=()=>true")
        button(page,"採集糧食").click()
        warning.get_by_role("button",name="仍要開始",exact=True).click()
        a=state(page)["playerActivity"]
        assert a["stop"]=={"mode":"amount","target":2} and a["duration"]==60
        page.evaluate("advanceLifeActivity(60)")
        button(page,"調整採集糧食").click()
        frozen=state(page)
        button(page,"恢復預設").click()
        assert state(page)==storage(page)==frozen
        expect(button(page,"採集糧食")).to_contain_text("2 小時")
        expect(page.get_by_label("停止方式")).to_have_value("time")
        page.evaluate("s.player.stamina=6000;s.towns[s.player.loc].stock[0]=20;commit()")
        button(page,"調整打零工").click()
        page.get_by_label("停止方式").select_option("amount")
        expect(page.get_by_label("停止方式").locator("option:checked")).to_have_text("指定工作次數")
        page.locator('#life-adjust input[name="target"]').fill("2")
        page.locator('#life-adjust input[name="limit"]').fill("1501")
        expect(page.locator("#life-estimate")).to_contain_text("4 小時")
        expect(page.locator("#life-estimate")).to_contain_text("完成工作 2 次")
        expect(page.locator("#life-estimate")).to_contain_text("剩餘工作需求")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert page.locator("#life-actions").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            page.locator("#life-actions").screenshot(path=OUT/f"life-work-{width}.png")
        rate=page.evaluate("workWage(s.player.loc)")
        goal=rate*2+1
        page.get_by_label("停止方式").select_option("income")
        expect(page.get_by_label("停止方式").locator("option:checked")).to_have_text("指定收入")
        page.locator('#life-adjust input[name="income"]').fill(str(goal))
        page.locator('#life-adjust input[name="limit"]').fill("")
        expect(page.locator("#life-estimate")).to_contain_text("完成工作 3 次")
        expect(page.locator("#life-estimate")).to_contain_text(f"收入 {rate*3} G")
        expect(page.locator("#life-estimate .alert")).to_have_count(0)
        page.locator('#life-adjust input[name="limit"]').fill("120")
        expect(page.locator("#life-estimate .alert")).to_have_text(f"預估低於目標 {goal-rate} G。")
        page.locator('#life-adjust input[name="limit"]').fill("")
        expect(page.locator("#life-estimate .alert")).to_have_count(0)
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            assert page.locator("#life-actions").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            page.locator("#life-actions").screenshot(path=OUT/f"life-income-{width}.png")
            page.screenshot(path=OUT/f"life-income-context-{width}.png")
        gold=state(page)["player"]["gold"]
        button(page,"開始活動").click()
        assert state(page)["playerActivity"]["stop"]=={"mode":"income","target":goal}
        page.evaluate("advanceLifeActivity(120)")
        expect(page.get_by_label("目前活動")).to_contain_text(f"收入 {rate} / {goal} G")
        checkpoint=state(page)
        page.reload()
        assert state(page)["playerActivity"]["state"]=="paused"
        page.evaluate("playLifeActivity=()=>true")
        button(page,"續行活動").click()
        page.evaluate("advanceLifeActivity(600)")
        done=state(page)
        assert done["activityResult"]["outcome"]=="completed"
        assert done["activityResult"]["produced"]==3 and done["activityResult"]["wage"]==rate*3
        assert done["player"]["gold"]==gold+rate*3 and page.evaluate("valid(s)")
        expect(page.get_by_label("活動結果")).to_contain_text(f"報酬 {rate*3} G（目標至少 {goal} G）")
        expect(button(page,"打零工")).to_contain_text(f"收入至少 {goal} G")
        page.reload()
        expect(button(page,"打零工")).to_contain_text(f"收入至少 {goal} G")
        button(page,"調整打零工").click()
        expect(page.get_by_label("停止方式")).to_have_value("income")
        expect(page.locator('#life-adjust input[name="income"]')).to_have_value(str(goal))
        button(page,"調整打零工").click()
        page.evaluate("s.player.stamina=0;playLifeActivity=()=>true;commit()")
        button(page,"前往白河港").click()
        page.get_by_label("移動方式",exact=True).select_option("rush")
        page.get_by_label("接觸意願",exact=True).select_option("avoid")
        button(page,"開始旅行").click()
        page.evaluate("advanceLifeActivity(1)")
        assert state(page)["playerActivity"]["road"]["mode"]=="stopgo"
        assert page.evaluate("readRoadPreference()")=={"mode":"rush","contact":"avoid"}
        start(page,123)
        button(page,"前往白河港").click()
        expect(page.get_by_label("移動方式",exact=True)).to_have_value("rush")
        expect(page.get_by_label("接觸意願",exact=True)).to_have_value("avoid")
        page.get_by_label("移動方式",exact=True).select_option("carriage")
        button(page,"取消").click()
        assert page.evaluate("readRoadPreference()")=={"mode":"rush","contact":"avoid"}
        assert not errors,errors
        passed("remembered life actions and road preferences, specific production estimates, zero warning decline/accept, reset, and readable durations")
    finally:
        browser.close()

def npc_life_ui_checks(p):
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    try:
        page.goto(HTML.as_uri())
        start(page)
        first=state(page)
        assert all(16<=t["stock"][0]<=40 for t in first["towns"])
        assert all(n["satiety"]==6000 and n["stamina"]==6000 for n in first["npcs"])
        assert page.evaluate("marketCap(0)===60&&marketCap(1)===30")
        assert first["npcs"] and page.locator("#local-people .person-row").count()>0
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            page.locator("#local-people").screenshot(path=OUT/f"npc-populated-{width}.png")
        page.set_viewport_size({"width":1280,"height":800})
        button(page,"等待").click()
        expect(button(page,"略過進度")).to_be_visible()
        page.wait_for_function("s.worldMinute>480")
        button(page,"人物能力").click()
        frozen=state(page)
        page.wait_for_timeout(250)
        assert state(page)==frozen
        d=page.locator("#person-dialog")
        d.get_by_role("tab",name="裝備",exact=True).click()
        expect(d.locator("#person-gear").get_by_role("button",name="卸下",exact=True).first).to_be_disabled()
        expect(d.locator("#person-gear").get_by_text("活動進行中，僅可查看",exact=True)).to_be_visible()
        button(page,"關閉人物資訊").click()
        button(page,"裝備市集與維修").click()
        frozen_market=state(page)
        expect(d.locator("#equipment-market").get_by_role("button",name="購買裝備").first).to_be_disabled()
        page.wait_for_timeout(250)
        assert state(page)==frozen_market
        button(page,"關閉裝備市集").click()
        expect(button(page,"略過進度")).to_be_visible()
        button(page,"略過進度").click()
        done=state(page)
        assert done["worldMinute"]==540
        assert any(n.get("npcActivity") for n in done["npcs"])
        assert any(n["stamina"]<6000 for n in done["npcs"])
        assert page.evaluate("valid(s)") and done==storage(page)
        page.evaluate("CONFIG.world.travelEncounterPerDanger=0")
        button(page,"前往白河港").click()
        expect(page.get_by_label("旅行設定")).to_be_visible()
        page.get_by_label("接觸意願",exact=True).select_option("avoid")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            page.get_by_label("旅行設定").screenshot(path=OUT/f"travel-setup-{width}.png")
        button(page,"開始旅行").click()
        expect(page.get_by_label("目前活動")).to_be_visible()
        assert state(page)["player"]["loc"]==0
        expect(page.locator(".hud-location")).to_have_text("青石鎮 → 白河港（途中）")
        expect(button(page,"結束活動")).to_have_count(0)
        expect(button(page,"途中停留")).to_be_visible()
        page.wait_for_function("s.worldMinute>540")
        page.evaluate("clearLifePlayback()") # Capture an actual stable simulation checkpoint.
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            page.locator("#journey-status").screenshot(path=OUT/f"travel-running-{width}.png")
        page.reload()
        checkpoint=state(page)
        assert checkpoint["playerActivity"]["state"]=="paused" and checkpoint["player"]["loc"]==0
        page.evaluate("CONFIG.world.travelEncounterPerDanger=0")
        button(page,"續行活動").click()
        button(page,"略過進度").click()
        arrived=state(page)
        assert arrived["worldMinute"]==1020 and arrived["player"]["loc"]==1
        assert arrived["activityResult"]["kind"]=="travel"
        expect(page.locator(".hud-location")).to_have_text("白河港")
        assert page.evaluate("valid(s)") and arrived==storage(page)
        assert_local_people(page,arrived)
        # Exercise the new setup, stop and turn controls without relying on real-time playback speed.
        button(page,"前往青石鎮").click()
        page.get_by_label("移動方式",exact=True).select_option("carriage")
        page.get_by_label("接觸意願",exact=True).select_option("avoid")
        gold=state(page)["player"]["gold"]
        button(page,"開始旅行").click()
        page.evaluate("clearLifePlayback();advanceLifeActivity(20)")
        button(page,"途中停留").click()
        parked=state(page)
        assert parked["playerRoad"]["road"]["mode"]=="carriage"
        assert parked["player"]["gold"]==gold-8
        assert page.evaluate("valid(s)") and parked==storage(page)
        expect(button(page,"裝備市集與維修")).to_have_count(0)
        onward=button(page,"繼續前往青石鎮");back=page.get_by_role("button",name=re.compile(r"^回頭前往白河港（加付 \d+ G）$"))
        expect(onward).to_be_visible();expect(back).to_be_visible()
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            panel=page.locator("#road-navigation")
            assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            panel.screenshot(path=OUT/f"travel-parked-{width}.png")
        page.reload()
        assert state(page)==parked
        # Turning back leaves at once; no second press is needed.
        back.click()
        assert state(page)["playerActivity"]["to"]==1
        button(page,"略過進度").click()
        assert state(page)["player"]["loc"]==1 and "playerRoad" not in state(page)
        assert page.evaluate("valid(s)")
        header=page.locator("#local-people-title button")
        header.click()
        expect(page.locator("#local-people-body")).to_be_hidden()
        header.press("Enter")
        expect(page.locator("#local-people-body")).to_be_visible()
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            page.locator("#local-people").screenshot(path=OUT/f"npc-local-{width}.png")
        # A six-hour hunt preparation is not a battle victory.
        page.evaluate("""() => {
            CONFIG.world.dangerRiseChance=0;
            // Isolate this battle fixture from already running wild excursions.
            for(const n of s.npcs){delete n.npcActivity;delete n.npcLocal;resetNpcLocationProduction(n);n.food=6;startNpcActivity(n,'wait','unknown',1200)}
            s.towns[s.player.loc].danger=2;commit();
        }""")
        button(page,"討伐匪徒").click()
        expect(page.get_by_label("目前活動")).to_contain_text("討伐準備")
        button(page,"略過進度").click()
        expect(page.locator("#page-fight")).to_be_visible()
        expect(page.get_by_label("活動結果")).to_contain_text("討伐準備完成")
        expect(page.get_by_label("活動結果")).to_contain_text("尚未取得戰果")
        expect(page.get_by_text("討伐匪徒完成",exact=True)).to_have_count(0)
        assert state(page)["battle"] and page.evaluate("valid(s)")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            page.screenshot(path=OUT/f"hunt-prepared-{width}.png")
        assert not errors,errors
        passed("default NPC shared-clock, modal freeze, travel reload/arrival, HUD location, local fold and hunt preparation")
    finally:
        browser.close()


def road_mode_ui_checks(p):
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":760})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    try:
        page.goto(HTML.as_uri())
        start(page,42)
        # Manual core checkpoints remove the wall-clock animation race; all
        # mode/route/contact controls and trade actions use the actual UI.
        page.evaluate("""() => {
            CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;
            for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}
            s.player.stamina=600;playLifeActivity=()=>true;commit();
        }""")
        button(page,"前往白河港").click()
        page.get_by_label("移動方式",exact=True).select_option("rush")
        page.get_by_label("接觸意願",exact=True).select_option("avoid")
        button(page,"開始旅行").click()
        assert state(page)["playerActivity"]["road"]["mode"]=="rush"
        assert page.evaluate("readRoadPreference().mode")=="rush"
        page.get_by_label("移動方式",exact=True).select_option("stopgo")
        assert page.evaluate("readRoadPreference().mode")=="stopgo"
        page.evaluate("advanceLifeActivity(30)")
        stopped=state(page)
        assert stopped["playerActivity"]["road"]["resting"] and stopped["playerActivity"]["road"]["distance"]==0
        expect(page.get_by_label("目前活動")).to_contain_text("正在恢復體力")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":600})
            page.locator("#journey-status").screenshot(path=OUT/f"travel-short-rest-{width}.png")
        page.evaluate("advanceLifeActivity(121)")
        assert state(page)["playerActivity"]["road"]["distance"]>0
        assert page.evaluate("valid(s)")
        # Getting off a carriage and walking keeps the carriage as the choice in town.
        start(page,42)
        page.evaluate("""() => {
            CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;
            s.player.gold=1000;playLifeActivity=()=>true;commit();
        }""")
        button(page,"前往白河港").click()
        page.get_by_label("移動方式",exact=True).select_option("carriage")
        button(page,"開始旅行").click()
        assert page.evaluate("readRoadPreference().mode")=="carriage"
        page.get_by_label("移動方式",exact=True).select_option("steady")
        page.wait_for_function("s.playerActivity.road.mode==='steady'")
        assert page.evaluate("readRoadPreference().mode")=="carriage"
        page.evaluate("rememberRoadPreference({mode:'stopgo'})")
        start(page,123)
        page.evaluate("""() => {
            CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;
            for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}
            const n=s.npcs[0];delete n.npcActivity;n.loc=1;n.npcProgress.loc=1;n.food=6;n.cargo=[0,2];n.gold=100;
            startNpcTravel(n,0,'patrol',{deadline:s.worldMinute+2000});
            playLifeActivity=()=>true;commit();
        }""")
        button(page,"前往白河港").click()
        expect(page.get_by_label("移動方式",exact=True)).to_have_value("stopgo")
        expect(page.get_by_label("接觸意願",exact=True)).to_have_value("avoid")
        page.get_by_label("移動方式",exact=True).select_option("steady")
        page.get_by_label("接觸意願",exact=True).select_option("active")
        button(page,"開始旅行").click()
        button(page,"略過進度").click()
        raw=state(page)
        assert raw.get("playerRoad") and len(page.evaluate("playerRoadContacts()"))==1
        nid=raw["npcs"][0]["id"]
        panel=page.locator("#local-people")
        expect(panel).to_contain_text("途中相遇（1）")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":600})
            panel.screenshot(path=OUT/f"travel-contact-{width}.png")
            result=page.get_by_label("活動結果",exact=True)
            expect(result).to_contain_text("道路相遇")
            forward=result.get_by_role("button",name="繼續前進",exact=True)
            expect(forward).to_be_enabled()
            expect(result.get_by_role("button",name="收起結果",exact=True)).to_be_visible()
            page.locator("#journey-status").screenshot(path=OUT/f"travel-contact-result-{width}.png")
        page.reload()
        assert state(page)==raw==storage(page)
        assert page.evaluate("readRoadPreference()")=={"mode":"steady","contact":"active"}
        d=page.locator("#person-dialog")
        button(page,"人物能力").click()
        expect(d.locator(".person-modal-heading small")).to_have_text("玩家角色 · 青石鎮 → 白河港（停留）")
        button(page,"關閉人物資訊").click()
        panel.locator(f'button[onclick="openPerson({nid})"]').click()
        expect(d.locator(".person-modal-heading small")).to_contain_text("活動中 · 白河港 → 青石鎮（途中）")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":600})
            d.screenshot(path=OUT/f"travel-person-{width}.png")
        button(page,"關閉人物資訊").click()
        assert state(page)==raw==storage(page)
        panel.locator(f'button[onclick="openLocalTrade({nid})"]').click()
        expect(d.locator(".person-modal-heading small")).to_contain_text("白河港 → 青石鎮（途中）")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":600})
            d.screenshot(path=OUT/f"travel-trade-{width}.png")
        d.locator('[data-trade-side="buy"][data-trade-id="1"][data-trade-source="cargo"] button').click()
        after=state(page)
        assert after["worldMinute"]==raw["worldMinute"] and after["r"]==raw["r"]
        assert after["player"]["herb"]==raw["player"]["herb"]+1
        assert after["npcs"][0]["cargo"][1]==raw["npcs"][0]["cargo"][1]-1
        assert after["player"]["gold"]+after["npcs"][0]["gold"]==raw["player"]["gold"]+raw["npcs"][0]["gold"]
        assert page.evaluate("valid(s)") and after==storage(page)
        d.get_by_role("button",name="關閉",exact=True).click()
        button(page,"結束接觸").click()
        expect(panel).to_contain_text("途中相遇（0）")
        # Also exercise continuing directly from an open encounter, without
        # requiring the separate refusal button or scrolling to the map.
        page.evaluate("(saved)=>{installJourney(saved);playLifeActivity=()=>true;commit();}",after)
        assert state(page)==after and len(page.evaluate("playerRoadContacts()"))==1
        result=page.get_by_label("活動結果",exact=True)
        result.get_by_role("button",name="繼續前進",exact=True).click()
        resumed=state(page)
        assert resumed["worldMinute"]==after["worldMinute"] and resumed["r"]==after["r"]
        assert resumed["player"]==after["player"] and resumed["npcs"]==after["npcs"]
        assert resumed["playerActivity"]["kind"]=="travel" and resumed["playerActivity"]["road"]==after["playerRoad"]["road"]
        assert resumed["playerActivity"]["risk"]==after["playerRoad"]["risk"]
        assert resumed["playerActivity"]["cost"]==after["playerRoad"]["cost"]
        assert not page.evaluate("playerRoadContacts().length") and "playerRoad" not in resumed and "activityResult" not in resumed
        assert page.evaluate("valid(s)") and resumed==storage(page)
        expect(page.get_by_role("button",name="繼續前進",exact=True)).to_have_count(0)
        # A roadside activity broken off by an encounter offers itself again, not the journey.
        for kind,label,stop in (("food","採集糧食",{"mode":"time"}),("food","採集糧食",{"mode":"amount","target":9}),("rest","一般休息",{"mode":"time"}),("rest","一般休息",{"mode":"condition","condition":"stamina"})):
            start(page,123)
            page.evaluate("""([kind,stop]) => {
                CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;
                for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',20000);}
                playLifeActivity=()=>true;
                startLifeActivity('travel',lifeConfig.roadMinutes,{mode:'time'},1,'steady','active');
                advanceLifeActivity(120);stopRoadTravel();
                if(stop.mode==='condition')s.player.stamina=1000;
                const n=s.npcs[0];delete n.npcActivity;n.loc=1;n.npcProgress.loc=1;n.food=6;n.cargo=[0,2];n.gold=100;
                startNpcTravel(n,0,'patrol',{deadline:s.worldMinute+5000});
                if(!startLifeActivity(kind,600,stop))throw Error('roadside activity did not start');
                advanceLifeActivity(600);
            }""",[kind,stop])
            broken=state(page)
            outcome=broken["activityResult"]
            assert (outcome["kind"],outcome["outcome"],outcome["reason"])==(kind,"interrupted","road-meeting"),outcome
            spent=outcome["endMinute"]-outcome["startMinute"]
            assert 0<spent<600
            result=page.get_by_label("活動結果",exact=True)
            expect(result.get_by_role("button",name="繼續前進",exact=True)).to_have_count(0)
            resume=result.get_by_role("button",name="繼續"+label,exact=True)
            for width in (1280,390,320):
                page.set_viewport_size({"width":width,"height":600})
                expect(resume).to_be_visible()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.locator("#journey-status").screenshot(path=OUT/f"interrupted-{kind}-{stop['mode']}-320.png")
            expect(page.get_by_role("button",name=re.compile("^繼續前往"))).to_be_visible()
            resume.click()
            again=state(page)
            activity=again["playerActivity"]
            assert (activity["kind"],activity["duration"])==(kind,600-spent)
            assert activity["stop"]=={**stop,**({"target":9-outcome["food"]} if stop["mode"]=="amount" else {})}
            # Looking at the same resource again only refreshes when it was last seen.
            for seen in (broken,again):
                for x in seen["player"]["placeKnowledge"]["resources"].values(): x.pop("observedAt")
            # Position, gathered progress, people, money and time are exactly as they were left.
            assert again["playerRoad"]==broken["playerRoad"] and again["player"]==broken["player"] and again["npcs"]==broken["npcs"]
            assert again["worldMinute"]==broken["worldMinute"] and again["r"]==broken["r"]
            assert not page.evaluate("playerRoadContacts().length") and "activityResult" not in again
            assert page.evaluate("valid(s)") and state(page)==storage(page)
            page.evaluate("advanceLifeActivity(5)")
            assert state(page)["playerActivity"]["kind"]==kind
        assert not errors,errors
        passed("road UI: rush, stopgo recovery, actual contact reload, physical trade conservation, refusal, direct continuation and compact screenshots")
    finally:
        browser.close()


def map_ui_checks(p):
    browser=p.chromium.launch()
    errors=[]
    known="""() => [...document.querySelectorAll('#road-map [data-map]')].map(e=>e.dataset.map).sort()"""
    prepare="""() => {
        CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;
        CONFIG.placeExploration.activeChance=0;CONFIG.placeExploration.passiveChance=0;
        playLifeActivity=()=>true;commit();
    }"""
    learn="""ids => {
        for(const id of ids){if(!s.player.placeKnowledge.routes.includes(id))s.player.placeKnowledge.routes.push(id);
            for(const e of [localLinkById(id).a,localLinkById(id).b])if(e.kind==='place')s.player.placeKnowledge.places[e.placeId]??={located:true,visited:false,observedAt:null};}
        commit();
    }"""
    dot="() => {const e=document.getElementById('road-player-dot');return [Number(e.getAttribute('cx')),Number(e.getAttribute('cy'))];}"
    try:
        for width,way in ((1280,"mouse"),(1280,"keyboard"),(390,"touch"),(320,"keyboard")):
            context=browser.new_context(locale=LOCALE,viewport={"width":width,"height":760},has_touch=way=="touch")
            page=context.new_page()
            attach(page,errors,{"accept":True,"messages":[]})
            page.goto(HTML.as_uri())
            start(page,12345)
            page.evaluate(prepare)
            node=lambda key:page.locator(f'#road-map [data-map="{key}"]')
            def go(key,press="Enter"):
                target=node(key)
                expect(target).to_have_attribute("role","button")
                if way=="keyboard":
                    target.focus()
                    page.keyboard.press(press)
                elif way=="touch":
                    target.tap()
                else:
                    target.click()
            assert page.evaluate("validRelease(s)")
            # A new traveller sees towns only; nothing hints at undiscovered places.
            towns=[f"town-{i}" for i in range(5)]
            assert page.evaluate(known)==towns
            markup=page.locator("#road-map").evaluate("e=>e.outerHTML")
            hidden=page.evaluate("DATA.placeSites.flatMap(p=>[p.id,p.name]).concat(DATA.placeLinks.map(l=>l.id))")
            assert not [x for x in hidden if x in markup]
            assert page.locator("#road-map .map-trail").count()==0
            expect(node("town-0")).to_have_class(re.compile(r"\bhere\b"))
            # A town without a direct road answers with the way there instead of starting a trip.
            before=state(page)
            expect(node("town-3")).not_to_have_class(re.compile(r"\breachable\b"))
            go("town-3")
            expect(page.locator("#map-route")).to_have_text("灰岩城無法一次抵達，依已知的路要經過：白河港 → 灰岩城。")
            expect(page.locator(".road-setup")).to_have_count(0)
            assert state(page)==before
            # Choosing a town opens the same setup as its text button and does not move yet.
            go("town-1")
            expect(page.locator(".road-setup")).to_contain_text("前往 白河港")
            expect(button(page,"前往白河港")).to_be_visible()
            assert state(page)==before
            if way=="keyboard":
                assert page.evaluate("document.activeElement.dataset.map")=="town-1"
            button(page,"開始旅行").click()
            assert page.locator('#road-map [role="button"]').count()==0
            first=page.evaluate(dot)
            page.evaluate("advanceLifeActivity(120)")
            second=page.evaluate(dot)
            assert second[0]>first[0]
            page.evaluate("advanceLifeActivity(120)")
            button(page,"途中停留").click()
            page.evaluate(learn,["path-woodland-entry"])
            assert {"entry-path-woodland-entry","woodland"}<=set(page.evaluate(known))
            assert page.locator("#road-map.zoom").count()==1
            # Nothing outside the close-up leaves a stray name at the edge.
            assert page.evaluate("""() => {const b=document.getElementById('road-map').getBoundingClientRect();
                return [...document.querySelectorAll('#road-map .map-node')].every(g=>{const r=g.querySelector('.map-mark').getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
                    return x>b.left&&x<b.right&&y>b.top&&y<b.bottom;});}""")
            go("woodland"," ")
            assert state(page)["playerActivity"]["kind"]=="localTravel"
            first=page.evaluate(dot)
            page.evaluate("advanceLifeActivity(20)")
            assert page.evaluate(dot)!=first
            # Stopping on a path keeps the exact spot; the map can turn back or carry on.
            button(page,"結束活動").click()
            expect(node("entry-path-woodland-entry")).to_have_attribute("role","button")
            distance=state(page)["playerLocal"]["path"]["distance"]
            go("woodland")
            assert state(page)["playerLocal"]["path"]["distance"]==distance
            page.evaluate("advanceLifeActivity(999)")
            expect(page.locator(".hud-location")).to_have_text("林地")
            expect(node("woodland")).to_have_class(re.compile(r"\bhere\b"))
            # Arrival reveals openly visible trails only; the map draws exactly what the traveller knows.
            exact="""() => {
                const k=s.player.placeKnowledge,want=Object.keys(k.places).filter(id=>k.places[id].located);
                for(const id of k.routes.filter(localLinkById))if([localLinkById(id).a,localLinkById(id).b].some(e=>e.kind==='road'))want.push('entry-'+id);
                return want.sort();
            }"""
            assert set(page.evaluate(known))<=set(page.evaluate(exact)) and "stream" in page.evaluate(known)
            assert "cave" not in page.evaluate(known)
            assert "洞穴" not in page.locator("#road-map").evaluate("e=>e.outerHTML")
            page.evaluate(learn,["path-woodland-cave","path-woodland-stream"])
            expect(node("town-0")).not_to_have_class(re.compile(r"\breachable\b"))
            fits="""() => {
                const box=document.getElementById('road-map').getBoundingClientRect();
                return [...document.querySelectorAll('#road-map .map-node')].filter(g=>{const r=g.querySelector('.map-mark').getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
                    return x>box.left&&x<box.right&&y>box.top&&y<box.bottom;}).every(g=>{const t=g.querySelector('text')?.getBoundingClientRect();
                    return !t||t.left>=box.left-2&&t.right<=box.right+2&&t.top>=box.top-2&&t.bottom<=box.bottom+2;});
            }"""
            assert page.evaluate(fits),(width,"names cut off")
            small=page.evaluate("Math.min(...[...document.querySelectorAll('#road-map text')].map(e=>parseFloat(getComputedStyle(e).fontSize)*e.getScreenCTM().a))")
            assert small>=11,(width,small)
            for key in ("cave","stream"):
                hit=node(key).locator(".map-hit").bounding_box()
                assert min(hit["width"],hit["height"])>=34,(width,key,hit)
            page.locator("#road-map").screenshot(path=OUT/f"map-wild-{way}-{width}.png")
            go("cave")
            page.evaluate("advanceLifeActivity(999)")
            expect(page.locator(".hud-location")).to_have_text("洞穴")
            assert set(page.evaluate(known))<=set(page.evaluate(exact)) and "cave-inner" in page.evaluate(known)
            go("woodland")
            page.evaluate("advanceLifeActivity(999)")
            go("entry-path-woodland-entry")
            page.evaluate("advanceLifeActivity(999)")
            assert state(page)["playerRoad"]["road"]["roadId"]=="road-0-1"
            # On the road the far town continues and the near town turns back.
            go("town-0")
            assert state(page)["playerActivity"]["to"]==0
            page.evaluate("advanceLifeActivity(9999)")
            assert state(page)["player"]["loc"]==0
            assert page.evaluate("validRelease(s)") and state(page)==storage(page)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if width==1280 and way=="mouse":
                # The trip page stays in view while the facing page scrolls.
                page.evaluate("document.querySelector('.page[data-page=town]').style.minHeight='3000px';scrollTo(0,1500)")
                box=page.locator("#page-trip").evaluate("e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom,innerHeight];}")
                assert box[0]<box[2]/2 and box[1]>box[2]/2,box
            context.close()
        assert not errors,errors
        passed("hand-drawn map: mouse, touch and keyboard travel, path stops and returns, live position, hidden places, readable names and pinned trip page")
    finally:
        browser.close()

def road_entrance_checks(p):
    """Known entrances on adjoining roads are chosen from a town just like the town at the far end."""
    browser=p.chromium.launch()
    errors=[]
    try:
        for width,way in ((1280,"keyboard"),(390,"touch"),(320,"touch")):
            context=browser.new_context(locale=LOCALE,viewport={"width":width,"height":760},has_touch=way=="touch")
            page=context.new_page()
            attach(page,errors,{"accept":True,"messages":[]})
            page.goto(LIVE_HTML.as_uri())
            page.evaluate("""()=>{
                playLifeActivity=()=>true;newGame('入口驗收旅人','12345');CONFIG.world.travelEncounterPerDanger=0;
                CONFIG.placeExploration.activeChance=0;CONFIG.placeExploration.passiveChance=0;
                for(const n of s.npcs){n.food=20;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
                s.player.loc=4;s.player.food=30;observePlace(s,s.player,'town-4');reconcileLifeProgress();commit();
            }""")
            learn=lambda ids:page.evaluate("""ids=>{for(const id of ids){const l=localLinkById(id);if(!s.player.placeKnowledge.routes.includes(id))s.player.placeKnowledge.routes.push(id);
                for(const e of [l.a,l.b])if(e.kind==='place')s.player.placeKnowledge.places[e.placeId]??={located:true,visited:false,observedAt:null};}commit();}""",ids)
            node=lambda key:page.locator(f'#road-map [data-map="{key}"]')
            nav=page.locator("#road-navigation")
            def go(key):
                expect(node(key)).to_have_attribute("role","button")
                if way=="touch":
                    node(key).tap()
                else:
                    node(key).focus()
                    page.keyboard.press("Enter")
            def advance(minutes):
                page.evaluate("m=>advanceLifeActivity(m)",minutes)
                assert page.evaluate("validRelease(s)") and state(page)==storage(page)
            # Nothing shows before the entrance is known.
            assert "礦坑" not in nav.evaluate("e=>e.outerHTML")
            learn(["path-mine-entry","path-woodland-entry","path-woodland-cave"])
            before=state(page)
            for key in ("abandoned-mine","entry-path-mine-entry"):
                go(key)
                expect(nav.locator(".road-setup")).to_contain_text("前往 廢棄礦坑入口")
                expect(node("entry-path-mine-entry")).to_have_class(re.compile(r"\bchosen\b"))
                button(page,"取消").click()
            expect(button(page,"前往廢棄礦坑入口")).to_be_visible()
            # Half a road: half the distance and the time shown is the time it takes.
            button(page,"前往廢棄礦坑入口").click()
            page.get_by_label("移動方式",exact=True).select_option("carriage")
            expect(nav.locator(".road-setup")).to_contain_text("車資以全程計算，離開道路即結束搭乘")
            page.get_by_label("移動方式",exact=True).select_option("steady")
            page.get_by_label("接觸意願",exact=True).select_option("avoid")
            full=page.evaluate("roadBetween(4,3).length/ROAD_UNIT")
            at=page.evaluate("localLinks.find(l=>l.id==='path-mine-entry').a.distance/ROAD_UNIT")
            expect(nav.locator(".road-setup")).to_contain_text(f"路程 {full-at:g} ")
            assert state(page)==before
            page.screenshot(path=OUT/f"entrance-setup-{width}.png")
            minutes=page.evaluate("roadLegMinutes({road:roadDeparture(4,3,'steady'),entryTarget:'path-mine-entry'})")
            button(page,"開始旅行").click()
            assert state(page)["playerActivity"]["entryTarget"]=="path-mine-entry"
            expect(page.locator(".hud-location")).to_have_text("北境要塞 → 廢棄礦坑入口（途中）")
            # A meeting on the way resumes towards the entrance, also after a reload.
            advance(30)
            page.evaluate("()=>{parkPlayerRoad('road-meeting');commit();}")
            page.reload()
            page.evaluate("()=>{playLifeActivity=()=>true;CONFIG.world.travelEncounterPerDanger=0;CONFIG.placeExploration.activeChance=0;CONFIG.placeExploration.passiveChance=0;}")
            button(page,"繼續前進").click()
            assert state(page)["playerActivity"]["entryTarget"]=="path-mine-entry"
            advance(9999)
            stopped=state(page)
            assert abs(stopped["worldMinute"]-before["worldMinute"]-minutes)<=2,(stopped["worldMinute"],minutes)
            assert stopped["playerRoad"]["road"]["distance"]==page.evaluate("localLinks.find(l=>l.id==='path-mine-entry').a.distance")
            # From the entrance the same mark leads inside.
            go("abandoned-mine")
            advance(9999)
            expect(page.locator(".hud-location")).to_have_text("廢棄礦坑")
            # Places farther away tell the known way, and the message leaves with the traveller.
            if node("town-4").count():
                go("town-4")
                expect(page.locator("#map-route")).to_have_text("北境要塞無法一次抵達，依已知的路要經過：廢棄礦坑入口 → 北境要塞。")
            go("entry-path-mine-entry")
            advance(9999)
            expect(page.locator("#map-route")).to_have_count(0)
            go("town-4")
            advance(9999)
            assert state(page)["player"]["loc"]==4
            go("cave")
            expect(page.locator("#map-route")).to_have_text("洞穴無法一次抵達，依已知的路要經過：白河港 → 林地入口 → 林地 → 洞穴。")
            page.screenshot(path=OUT/f"entrance-route-{width}.png")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            # Approached from the other end the entrance is the same point.
            page.evaluate("()=>{s.player.loc=3;observePlace(s,s.player,'town-3');reconcileLifeProgress();commit();}")
            go("abandoned-mine")
            expect(nav.locator(".road-setup")).to_contain_text(f"路程 {at:g} ")
            button(page,"開始旅行").click()
            advance(9999)
            assert state(page)["playerRoad"]["road"]["distance"]==stopped["playerRoad"]["road"]["distance"]
            # Unknown entrances are refused even when called directly.
            assert page.evaluate("""()=>{const a=JSON.stringify(s);s.playerRoad=null;delete s.playerRoad;s.player.loc=1;delete s.activityResult;
                const r=startLifeActivity('travel',lifeConfig.roadMinutes,{mode:'time'},3,'steady','avoid',null,null,'path-riverbank-entry');installJourney(JSON.parse(a));return r===false;}""")
            context.close()
        assert not errors,errors
        passed("road entrances chosen from towns: hidden until known, setup, time, resume after a meeting, both directions, entering and known-way messages")
    finally:
        browser.close()

def place_exploration_ui_checks(p):
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":760},accept_downloads=True)
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    try:
        page.goto(HTML.as_uri())
        start(page,12345)
        page.evaluate("""() => {
            CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;
            for(const n of s.npcs){n.food=8;startNpcActivity(n,'wait','unknown',5000);}
            playLifeActivity=()=>true;commit();
        }""")
        nav=page.locator("#road-navigation")
        known=nav.locator("#known-places")
        known.locator("summary").click()
        expect(known).not_to_contain_text("林地")
        expect(button(page,"採集藥草")).to_have_count(0)
        expect(button(page,"探索")).to_have_count(0)
        button(page,"前往白河港").click()
        page.get_by_label("移動方式",exact=True).select_option("steady")
        page.get_by_label("接觸意願",exact=True).select_option("avoid")
        button(page,"開始旅行").click()
        page.evaluate("advanceLifeActivity(240)")
        button(page,"途中停留").click()
        expect(button(page,"前往林地")).to_be_visible()
        expect(known).to_contain_text("林地")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            nav.screenshot(path=OUT/f"place-entry-{width}.png")
        button(page,"前往林地").click()
        page.evaluate("advanceLifeActivity(20)")
        partial=state(page)
        assert partial["playerLocal"]["path"]["distance"]>0
        assert page.evaluate("valid(s)")
        page.reload()
        assert state(page)["playerActivity"]["state"]=="paused"
        page.evaluate("playLifeActivity=()=>true")
        button(page,"續行活動").click()
        button(page,"略過進度").click()
        expect(page.locator(".hud-location")).to_have_text("林地")
        expect(button(page,"探索")).to_be_visible()
        expect(button(page,"打零工")).to_have_count(0)
        expect(button(page,"前往洞穴")).to_have_count(0)
        expect(page.locator(".goods-market-row")).to_have_count(0)
        # A search without finds still tells the player what happened, without hinting at what is left.
        arrived=state(page)
        page.evaluate("CONFIG.placeExploration.activeChance=0")
        button(page,"探索").click()
        page.evaluate("advanceLifeActivity(60)")
        expect(page.get_by_label("目前活動")).to_contain_text("尚無新發現")
        rolls=state(page)
        button(page,"略過進度").click()
        cost=page.evaluate("(s.activityResult.staminaChange/60).toFixed(1).replace(/\\.0$/,'')")
        assert float(cost)<0
        quiet=f"你在林間來回走了一陣，只見樹影與落葉，沒有新的發現，體力 {cost}%。"
        result=page.get_by_label("活動結果",exact=True)
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            expect(result).to_contain_text(quiet)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.locator("#journey-status").screenshot(path=OUT/f"place-quiet-{width}.png")
        expect(result).not_to_contain_text("洞穴")
        assert result.inner_text().count("體力")==1
        assert page.evaluate("t=>s.log.filter(e=>messageText(e)===t).length",quiet)==1
        assert state(page)["player"]["placeKnowledge"]["routes"]==rolls["player"]["placeKnowledge"]["routes"]
        assert page.evaluate("valid(s)") and state(page)==storage(page)
        # Every wilderness place and the roadside have their own words; finds and early stops have none.
        texts=page.evaluate("""() => {
            const keep=s.playerLocal,text=a=>{const id=quietExploration(a);return id&&textOf(id,{stamina:a.staminaChange});},r={kind:'explore',outcome:'completed',staminaChange:-480};
            const all=DATA.placeSites.map(p=>{s.playerLocal={placeId:p.id};return text(r);});
            delete s.playerLocal;all.push(text(r));s.playerLocal=keep;
            return {all,none:[{...r,discoveries:1},{...r,outcome:'interrupted'},{...r,outcome:'failed'},{...r,kind:'wait'}].map(text)};
        }""")
        assert len(set(texts["all"]))==7 and all(x.endswith("沒有新的發現，體力 -8%。") for x in texts["all"]) and not any(texts["none"])
        page.evaluate("saved=>{installJourney(saved);playLifeActivity=()=>true;CONFIG.placeExploration.activeChance=1;commit();}",arrived)
        button(page,"探索").click()
        assert state(page)["playerActivity"]["kind"]=="explore"
        page.evaluate("advanceLifeActivity(60)")
        expect(page.get_by_label("目前活動")).to_contain_text("發現")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            page.locator("#journey-status").screenshot(path=OUT/f"place-exploring-{width}.png")
        button(page,"略過進度").click()
        expect(button(page,"前往洞穴")).to_be_visible()
        if known.get_attribute("open") is None:
            known.locator("summary").click()
        expect(known).to_contain_text("特殊點")
        expect(known).to_contain_text("曾造訪")
        button(page,"調整採集藥草").click()
        page.get_by_label("採集目標",exact=True).select_option("point-woodland-herb")
        form=page.locator("#life-adjust")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":760})
            nav.screenshot(path=OUT/f"place-known-{width}.png")
            page.locator("#life-actions").screenshot(path=OUT/f"place-target-{width}.png")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        form.get_by_role("button",name="開始活動",exact=True).click()
        assert state(page)["playerActivity"]["resourceId"]=="point-woodland-herb"
        before=page.evaluate("resourceStock(s,'point-woodland-herb')")
        button(page,"略過進度").click()
        assert page.evaluate("resourceStock(s,'point-woodland-herb')")<before
        assert page.evaluate("resourceStock(s,'woodland:herb')===12")
        assert page.evaluate("valid(s)") and state(page)==storage(page)
        start(page,12345)
        page.evaluate("""() => {
            CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.equipment.enabled=false;
            for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}
            const n=s.npcs[0];delete n.npcActivity;n.loc=0;n.npcProgress.loc=0;n.stamina=6000;
            trainAbility(n,'food');trainAbility(s.player,'food');
            n.ability.attrs.fill(200);n.ability.skills.fill(200);s.player.ability.attrs.fill(200);s.player.ability.skills.fill(200);
            s.placeState.stocks['town-0:food']=1;
            startLifeActivity('food',120);startNpcActivity(n,'food','provision');
            s.player.lifeProgress.food=n.npcProgress.food=11975;
            const original=rand,rolls=[50,50];rand=(a,b)=>a===1&&b===100&&rolls.length?rolls.shift():original(a,b);
            advanceLifeActivity(120);rand=original;
        }""")
        pending=state(page)
        assert pending["gatherDecision"]["kind"]=="gatherTie"
        dialog=page.locator("#life-warning-dialog")
        expect(dialog).to_be_visible()
        expect(dialog).to_contain_text("爭議資源尚未分配")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":600})
            dialog.screenshot(path=OUT/f"place-tie-{width}.png")
        page.keyboard.press("Escape")
        expect(dialog).to_be_visible()
        assert state(page)==pending
        page.evaluate("CONFIG.equipment.enabled=true")
        page.reload()
        expect(dialog).to_be_visible()
        assert state(page)==pending
        button(page,"結束採集").click()
        expect(dialog).to_be_hidden()
        assert state(page)["worldMinute"]==pending["worldMinute"]
        assert state(page)["r"]==pending["r"]
        assert page.evaluate("resourceStock(s,'town-0:food')===1&&valid(s)")
        assert not errors,errors
        passed("v0.4-C actual entry, unknown route hidden, local reload, exploration, known-place list, special resource choice, shared tie modal and three-width screenshots")
    finally:
        browser.close()

def offline_checks(p):
    errors = []
    dialogs = {"accept": True, "messages": []}
    with tempfile.TemporaryDirectory() as profile:
        def open_context():
            c = p.chromium.launch_persistent_context(profile, locale=LOCALE, headless=True, accept_downloads=True)
            c.set_offline(True)
            return c
        context = open_context()
        page = context.pages[0] if context.pages else context.new_page()
        attach(page, errors, dialogs, legacy_npc=True)
        try:
            page.goto(HTML.as_uri())
            raw = json.dumps(legacy_initial, ensure_ascii=False)
            page.evaluate("(raw) => localStorage.setItem('wanderer_sandbox_v1', raw)", raw)
            page.reload()
            assert state(page) is None and storage(page) is None
            assert button(page, "轉換舊版存檔").count() == 0
            assert page.evaluate("localStorage.getItem('wanderer_sandbox_v1')") == raw
            raw_v2 = json.dumps(dict(expected_v4(legacy_initial), v=2), ensure_ascii=False)
            raw_v3 = json.dumps(dict(expected_v4(legacy_initial), v=3), ensure_ascii=False)
            raw_v4 = json.dumps(expected_v4(legacy_initial), ensure_ascii=False)
            page.evaluate("(raw) => localStorage.setItem(\'wanderer_sandbox_v4\', raw)", raw_v4)
            page.evaluate("(raw) => localStorage.setItem('wanderer_sandbox_v3', raw)", raw_v3)
            assert page.evaluate("localStorage.getItem('wanderer_sandbox_v3')") == raw_v3
            page.evaluate("(raw) => localStorage.setItem('wanderer_sandbox_v2', raw)", raw_v2)
            page.reload()
            assert state(page) is None and storage(page) is None
            assert page.evaluate("localStorage.getItem('wanderer_sandbox_v2')") == raw_v2
            assert page.evaluate("localStorage.getItem('wanderer_sandbox_v3')") == raw_v3
            assert page.evaluate("localStorage.getItem(\'wanderer_sandbox_v4\')") == raw_v4
            passed("v1/v2/v3/v4 local saves ignored without deletion")
            start(page)
            initial = equipped_initial(page)
            # Real recovery controls, from a checkpoint created by the formal activity core.
            page.evaluate('startWaitActivity(60);advanceWaitActivity(30)')
            checkpoint = state(page)
            assert checkpoint['worldMinute'] == initial['worldMinute'] + 30
            page.reload()
            assert state(page)['playerActivity']['state'] == 'paused'
            assert state(page)['worldMinute'] == checkpoint['worldMinute']
            button(page, '續行活動').click()
            assert state(page)['activityResult']['outcome'] == 'completed'
            assert state(page)['worldMinute'] == initial['worldMinute'] + 60
            button(page, '收起結果').click()
            assert 'activityResult' not in state(page)
            upload(page, initial, dialogs, initial)
            passed('actual waiting checkpoint, reload pause, resume and result dismissal')
            assert_local_people(page,initial)
            assert [initial["player"]["id"]] + [n["id"] for n in initial["npcs"]] == list(range(1, 12))
            assert initial["nextCharacterId"] == 12
            passed("offline launch, fixed seed, unique IDs and autosave")
            button(page, "買 1").first.click()
            assert state(page)["player"]["gold"] < 60 and state(page)["player"]["food"] == 7
            button(page, "賣 1").first.click()
            assert (state(page)["player"]["gold"], state(page)["day"], state(page)["player"]["food"]) == (58, 1, 6)
            button(page, "旅館休息 · 5 G").click()
            rested = state(page)
            assert rested["worldMinute"] == initial["worldMinute"] + 720 and rested["player"]["hp"] == 30
            assert rested["player"]["gold"] == 53 and rested["player"]["food"] == 5
            assert rested["activityResult"]["cost"] == 5
            wait_until_next_day(page)
            visitors = [n for n in state(page)["npcs"] if "visitorUntil" in n]
            assert len(visitors) == 1 and visitors[0]["loc"] == 0
            assert_local_people(page,state(page))
            expect(page.get_by_text(f'訪客 #{visitors[0]["id"]}', exact=False).first).to_be_visible()
            local = state(page)
            page.reload()
            assert state(page) == storage(page) == local
            passed("visitor appears after day advance; UI and reload preserve identity")
            fid = visitors[0]["id"]
            page.locator(f'button[onclick="toggleFollow({fid})"]').first.click()
            assert state(page)["day"] == local["day"] and state(page)["r"] == local["r"]
            open_tab(page,"people")
            expect(page.get_by_role("heading", name="人物名冊")).to_be_visible()
            expect(page.get_by_text("保留訪客 1/20 名", exact=False)).to_be_visible()
            followed = state(page)
            page.reload()
            assert state(page) == storage(page) == followed
            for _ in range(3):
                wait_until_next_day(page)
            dormant = state(page)
            assert any(n["id"] == fid for n in dormant["dormantVisitors"])
            assert not any(n["id"] == fid for n in dormant["npcs"])
            assert_local_people(page,dormant)
            expect(page.get_by_text("最後已知：", exact=False)).to_be_visible()
            page.reload()
            assert state(page) == storage(page) == dormant == download(page)
            upload(page, dormant, dialogs, dormant)
            answer(page,dialogs,False)
            page.locator(f'button[onclick="toggleFollow({fid})"]').click()
            assert state(page) == dormant
            answer(page,dialogs,True)
            page.locator(f'button[onclick="toggleFollow({fid})"]').click()
            assert not state(page).get("dormantVisitors")
            expect(page.get_by_text("保留訪客 0/20 名", exact=False)).to_be_visible()
            upload(page, local, dialogs, local)
            passed("follow roster, dormancy, export/reload/import, cancel/remove and A/B-format continuation")
            button(page, "前往白河港").click()
            assert (state(page)["player"]["loc"], state(page)["day"], state(page)["player"]["food"]) == (1, 3, 2)
            assert_local_people(page,state(page))
            assert state(page)["npcs"] != initial["npcs"]
            assert [n["id"] for n in state(page)["npcs"] if "visitorUntil" not in n] == [n["id"] for n in initial["npcs"]]
            assert any("visitorUntil" in n for n in state(page)["npcs"])
            assert state(page)["player"]["id"] == initial["player"]["id"]
            passed("trade, rest, travel and NPC update")
            before = state(page)
            page.reload()
            assert state(page) == storage(page) == before
            context.close()
            context = open_context()
            page = context.pages[0] if context.pages else context.new_page()
            attach(page, errors, dialogs, legacy_npc=True)
            page.goto(HTML.as_uri())
            assert state(page) == storage(page) == before
            passed("reload and full browser restart")
            exported = download(page)
            assert exported == before
            upload(page, initial, dialogs, before, accept=False)
            assert dialogs["messages"][0][0] == "confirm"
            upload(page, legacy_initial, dialogs, before)
            assert dialogs["messages"][0][0] == "alert" and "不支援 v:1" in dialogs["messages"][0][1]
            upload(page, dict(initial, v=2), dialogs, before)
            assert dialogs["messages"][0][0] == "alert" and "不支援 v:2" in dialogs["messages"][0][1]
            upload(page, dict(initial, v=3), dialogs, before)
            assert dialogs["messages"][0][0] == "alert" and "不支援 v:3" in dialogs["messages"][0][1]
            upload(page, dict(initial, v=4), dialogs, before)
            assert dialogs["messages"][0][0] == "alert" and "不支援 v:4" in dialogs["messages"][0][1]
            assert page.evaluate("localStorage.getItem(\'wanderer_sandbox_v4\')") == raw_v4
            assert page.evaluate("localStorage.getItem('wanderer_sandbox_v2')") == raw_v2
            upload(page, initial, dialogs, initial)
            upload(page, exported, dialogs, before)
            assert download(page) == before
            assert page.evaluate("localStorage.getItem('wanderer_sandbox_v1')") == raw
            assert page.evaluate("localStorage.getItem('wanderer_sandbox_v3')") == raw_v3
            passed("JSON download, cancel, v1 rejection, v5 roundtrip and original bytes preserved")
            for mutate in (lambda x: x["player"].update(gold=-1),
                           lambda x: x["towns"][0]["stock"].__setitem__(0, -1),
                           lambda x: x.update(npcs=[{}]),
                           lambda x: x["npcs"][0].update(id=x["player"]["id"]),
                           lambda x: x.update(nextCharacterId=11),
                           lambda x: x["player"].update(ability={"attrs": []})):
                bad = copy.deepcopy(before)
                mutate(bad)
                upload(page, bad, dialogs, before)
                assert dialogs["messages"] == [("alert", "存檔無法讀取或格式不符。")]
                page.reload()
                assert state(page) == storage(page) == before
            passed("D rejections and invalid identity preserve state and persistent save")
            legacy = fixture_v5(page, expected_v4(legacy_initial))
            upload(page, legacy, dialogs, legacy)
            q = next(q for q in legacy["quests"] if q["from"] == 0 and q["type"] == "delivery")
            page.locator(f'button[onclick="accept({q["id"]})"]').click()
            while state(page)["player"]["herb" if q["g"] else "food"] < q["qty"] + (q["g"] == 0):
                button(page, "買 1").nth(q["g"]).click()
            page.locator(f'button[onclick="travel({q["to"]})"]').click()
            for _ in range(10):
                if not state(page)["battle"]:
                    break
                button(page, "逃跑").click()
            prior = state(page)
            assert not prior["dead"] and not prior["battle"]
            delivery = page.locator(f'button[onclick="complete({q["id"]})"]')
            delivery.click()
            after = state(page)
            assert after["player"]["gold"] == prior["player"]["gold"] + q["reward"] and after["player"]["rep"] == prior["player"]["rep"] + 2
            assert next(x for x in after["quests"] if x["id"] == q["id"])["status"] == "done"
            assert delivery.count() == 0
            passed("accept, travel, deliver and remove completed quest UI")
            # A deadline is inclusive: the last day is still available.
            countdown_save = copy.deepcopy(legacy)
            countdown = next(q for q in countdown_save["quests"] if q["from"] == 0 and q["type"] == "delivery")
            countdown["until"] = countdown_save["day"] + 2
            upload(page, countdown_save, dialogs, countdown_save)
            accept_countdown = page.locator(f'button[onclick="accept({countdown["id"]})"]')
            open_entry = accept_countdown.locator("xpath=ancestor::div[@class='quest']")
            countdown_tip = open_entry.get_by_role("button", name="剩餘 2 天", exact=True)
            exact_date = open_entry.locator(".date-hint-popup")
            reveal(open_entry)
            expect(countdown_tip).to_be_visible()
            expect(exact_date).to_be_hidden()
            expect(countdown_tip).to_have_attribute("aria-expanded", "false")
            # Start with the quest below the viewport: hover must survive the
            # browser's auto-scroll and any deferred scroll event.
            page.evaluate("window.scrollTo(0, 0)")
            page.mouse.move(0, 0)
            countdown_tip.hover()
            expect(exact_date).to_be_visible()
            expect(exact_date).to_have_text(f'第 {countdown["until"]} 日截止')
            expect(countdown_tip).to_have_attribute("aria-expanded", "true")
            # A scroll notification while the anchor is still visible must
            # reposition, not dismiss the open tooltip.
            page.evaluate("document.dispatchEvent(new Event('scroll'))")
            expect(exact_date).to_be_visible()
            assert exact_date.evaluate("e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}")
            assert state(page) == storage(page) == countdown_save
            page.screenshot(path=OUT / "date-quest-desktop.png")
            page.mouse.move(0, 0)
            expect(exact_date).to_be_hidden()
            countdown_tip.focus()
            expect(exact_date).to_be_visible()
            # The quest sits higher on its own page, so use a short window to move it out of view.
            full_size = page.viewport_size
            page.set_viewport_size({"width": full_size["width"], "height": 400})
            countdown_tip.scroll_into_view_if_needed()
            page.evaluate("window.scrollTo(0,0)")
            expect(exact_date).to_be_hidden()
            page.set_viewport_size(full_size)
            countdown_tip.blur()
            countdown_tip.focus()
            expect(exact_date).to_be_visible()
            page.keyboard.press("Escape")
            expect(exact_date).to_be_hidden()
            expect(countdown_tip).to_be_focused()
            assert state(page) == storage(page) == countdown_save
            accept_countdown.click()
            entry = page.locator(f'button[onclick="complete({countdown["id"]})"]').locator("xpath=ancestor::div[@class='quest']")
            expect(entry).to_contain_text("剩餘 2 天")
            wait_until_next_day(page)
            expect(entry.locator(".alert")).to_have_text("剩餘 1 天")
            expect(entry.locator(".date-hint-popup")).to_be_hidden()
            entry.get_by_role("button", name="剩餘 1 天", exact=True).focus()
            expect(entry.locator(".date-hint-popup")).to_have_text(f'第 {countdown["until"]} 日截止')
            expect(entry.locator(".date-hint-popup")).to_be_visible()
            page.keyboard.press("Escape")
            wait_until_next_day(page)
            expect(entry.locator(".alert")).to_have_text("今日截止")
            assert next(q for q in state(page)["quests"] if q["id"] == countdown["id"])["status"] == "active"
            page.reload()
            expect(entry.locator(".alert")).to_have_text("今日截止")
            wait_until_next_day(page)
            expect(entry).to_have_count(0)
            assert next(q for q in state(page)["quests"] if q["id"] == countdown["id"])["status"] == "expired"
            passed("quest countdown for open and active quests, inclusive deadline, reload and expiry")
            # Enter naturally generated combat through the UI, no state or RNG mutation.
            for seed in (20261208,):
                start(page, seed)
                if button(page, "討伐匪徒").is_enabled():
                    button(page, "討伐匪徒").click()
                if state(page)["battle"]:
                    break
            battle = state(page)
            assert battle["battle"], "No battle reached using fixed seeds"
            assert battle["battle"]["hunt"]
            assert page.locator("#local-people button.person-name").first.evaluate("b=>b.disabled&&!!b.closest('.page[hidden]')")
            expect(button(page, "人物能力")).to_be_disabled()
            assert page.locator("#person-dialog").count() == 0
            page.evaluate("openPerson(s.player.id)")
            assert state(page) == storage(page) == battle
            popup = page.locator("#page-fight")
            button(page, "回到戰鬥").click()
            expect(popup).to_be_visible()
            expect(page.locator("#page-tabs")).to_have_count(0)
            expect(popup.get_by_role("heading", name="討伐匪徒", exact=True)).to_be_visible()
            expect(popup.get_by_text("你找到一夥匪徒。", exact=True)).to_be_visible()
            expect(popup.locator(".fight-name").nth(1)).to_contain_text(f'生命 {battle["player"]["hp"]}/{battle["player"]["maxhp"]}')
            popup.get_by_role("button", name="攻擊", exact=True).click()
            attacked = state(page)
            assert attacked["battle"] and attacked["battle"]["hp"] < battle["battle"]["hp"]
            assert attacked["player"]["hp"] < battle["player"]["hp"]
            popup.get_by_role("button", name="使用藥草", exact=True).click()
            healed = state(page)
            assert healed["player"]["herb"] == attacked["player"]["herb"] - 1 and healed["battle"]
            assert healed["day"] == battle["day"]
            saved_battle = download(page)
            page.reload()
            assert state(page) == saved_battle == storage(page)
            expect(popup).to_be_visible()
            for _ in range(10):
                if not state(page)["battle"]:
                    break
                popup.get_by_role("button", name="逃跑", exact=True).click()
            assert not state(page)["battle"] and not state(page)["dead"]
            expect(page.get_by_role("dialog")).to_have_count(0)
            upload(page, saved_battle, dialogs, saved_battle)
            expect(popup).to_be_visible()
            for _ in range(12):
                if not state(page)["battle"]:
                    break
                popup.get_by_role("button", name="攻擊", exact=True).click()
            assert not state(page)["dead"] and not state(page)["battle"]
            assert state(page)["player"]["xp"] == saved_battle["player"]["xp"]
            assert state(page)["player"]["level"] == saved_battle["player"]["level"]
            assert state(page)["player"]["maxhp"] == saved_battle["player"]["maxhp"]
            assert state(page)["player"]["gold"] > saved_battle["player"]["gold"]
            expect(page.get_by_role("dialog")).to_have_count(0)
            passed("hunt popup, attack, herb, flee, reload/import and victory")
            # Fixed seed, real travel action: the same popup uses the travel context.
            start(page, 3)
            expect(page.locator("#page-fight")).to_have_count(0)
            button(page, "前往白河港").click()
            travel_battle = state(page)
            assert travel_battle["day"] == 2 and travel_battle["player"]["loc"] == 1
            assert travel_battle["battle"] and not travel_battle["battle"]["hunt"]
            popup = page.locator("#page-fight")
            expect(popup).to_be_visible()
            expect(popup.get_by_role("heading", name="途中遭遇匪徒", exact=True)).to_be_visible()
            expect(popup.get_by_text("途中遭遇匪徒襲擊！", exact=True)).to_be_visible()
            expect(popup.locator(".fight-name").nth(1)).to_contain_text("生命 30/30")
            page.set_viewport_size({"width": 390, "height": 844})
            box = popup.locator(".fight-moves").bounding_box()
            assert box and box["x"] == 0 and box["width"] == 390
            assert abs(box["y"] + box["height"] - 844) <= 1
            assert state(page) == storage(page) == travel_battle
            page.reload()
            assert state(page) == travel_battle
            expect(popup).to_be_visible()
            popup.get_by_role("button", name="攻擊", exact=True).click()
            after_attack = state(page)
            assert after_attack["battle"] and after_attack["battle"]["hp"] < travel_battle["battle"]["hp"]
            assert after_attack["player"]["hp"] < travel_battle["player"]["hp"]
            expect(popup.locator(".fight-name").nth(1)).to_contain_text(f'生命 {after_attack["player"]["hp"]}/{after_attack["player"]["maxhp"]}')
            for _ in range(12):
                if not state(page)["battle"]:
                    break
                popup.get_by_role("button", name="逃跑", exact=True).click()
            assert not state(page)["battle"] and not state(page)["dead"]
            expect(popup.locator("#fight-result")).to_be_visible()
            popup.get_by_role("button", name="繼續旅程", exact=True).click()
            expect(popup).to_have_count(0)
            page.set_viewport_size({"width": 1280, "height": 720})
            upload(page, travel_battle, dialogs, travel_battle)
            expect(popup).to_be_visible()
            for _ in range(12):
                if not state(page)["battle"]:
                    break
                popup.get_by_role("button", name="攻擊", exact=True).click()
            assert not state(page)["dead"] and not state(page)["battle"]
            expect(popup.locator("#fight-result")).to_be_visible()
            popup.get_by_role("button", name="繼續旅程", exact=True).click()
            expect(popup).to_have_count(0)
            assert state(page)["day"] == travel_battle["day"]
            passed("travel encounter popup, mobile bounds, reload/import, flee and victory")
            start(page, 12345)
            before_life = state(page)
            ability_view = page.locator("#person-dialog")
            player_ability = button(page, "人物能力")
            for width in (1920, 1280, 701, 390, 320):
                page.set_viewport_size({"width": width, "height": 720})
                expect(page.locator("#player-hud .hud-name")).to_be_enabled()
                page.locator("#player-hud .hud-name").click()
                expect(player_ability).to_be_visible()
                expect(player_ability).to_be_enabled()
                assert player_ability.evaluate("""b => {
                    const r=b.getBoundingClientRect(), h=b.closest('#self-panel').getBoundingClientRect();
                    return r.width>=80 && r.left>=h.left-1 && r.right<=h.right+1 &&
                        r.top>=h.top-1 && r.bottom<=h.bottom+1 && r.bottom<=innerHeight;
                }"""), width
            page.set_viewport_size({"width": 1280, "height": 720})
            player_ability.click()
            expect(ability_view).to_be_visible()
            expect(ability_view.get_by_role("heading", name=before_life["player"]["name"], exact=True)).to_be_visible()
            expect(ability_view.locator(".attribute-card")).to_have_count(6)
            expect(ability_view.get_by_role("tab", name="基礎屬性")).to_have_attribute("aria-selected", "true")
            ability_view.get_by_role("tab", name="專業技能").click()
            expect(ability_view.locator(".skill-row")).to_have_count(5)
            expect(ability_view.locator("#person-skill")).to_be_visible()
            expect(ability_view.locator("#person-attr")).to_be_hidden()
            assert state(page) == storage(page) == before_life
            page.keyboard.press("Escape")
            expect(ability_view).to_be_hidden()
            expect(player_ability).to_be_focused()
            player_ability.click()
            expect(ability_view).to_be_visible()
            ability_view.get_by_role("button", name="關閉人物資訊").click()
            expect(ability_view).to_be_hidden()
            expect(player_ability).to_be_focused()
            assert state(page) == storage(page) == before_life
            passed("explicit player ability button visible at five widths, same modal as name, focus and battle priority")
            initial_profile = page.evaluate("abilitiesFor(s.player)")
            button(page, "採集糧食").click()
            first_food = state(page)
            assert first_food["worldMinute"] == before_life["worldMinute"] + 120
            assert first_food["player"]["food"] == before_life["player"]["food"] + 1
            assert "ability" not in first_food["player"]
            button(page, "採集糧食").click()
            food = state(page)
            assert food["worldMinute"] == before_life["worldMinute"] + 240
            assert food["player"]["food"] == before_life["player"]["food"] + 2
            assert food["player"]["ability"]["skills"][2] > initial_profile["skills"][2]
            assert food["player"]["ability"]["attrs"][4] > initial_profile["attrs"][4]
            assert food["player"]["ability"]["attrs"][0] == initial_profile["attrs"][0]
            player_ability.click()
            expect(ability_view.get_by_text("最近成長：第 1 日", exact=True)).to_be_visible()
            expect(ability_view.locator(".attribute-card .ability-gain").first).to_be_visible()
            # Actual layout at wide, mobile and short viewports; both tabs, visible gains,
            # native modal isolation, and no mutations of the journey or persistent bytes.
            raw_save = page.evaluate("localStorage.getItem('wanderer_sandbox_v5')")
            for width, height in ((1920, 1080), (1280, 720), (701, 600), (390, 844), (320, 480)):
                page.set_viewport_size({"width": width, "height": height})
                for tab in ("基礎屬性", "專業技能"):
                    ability_view.get_by_role("tab", name=tab).click()
                    problems = ability_view.evaluate("""d => {
                        const r=d.getBoundingClientRect(), bad=[];
                        if(r.width>441||r.left<11||r.right>innerWidth-11||r.top<11||r.bottom>innerHeight-11||Math.abs(r.left+r.width/2-innerWidth/2)>1)bad.push('modal bounds');
                        if(d.scrollWidth>d.clientWidth+1)bad.push('modal horizontal overflow');
                        const g=d.querySelector('.attribute-grid');
                        if(!g.closest('[hidden]')){
                            if(getComputedStyle(g).gridTemplateColumns.split(' ').length!==(innerWidth<=360?2:3))bad.push('attribute columns');
                            for(const card of g.children)if(card.scrollWidth>card.clientWidth+1)bad.push('attribute overflow');
                        }else{
                            const list=d.querySelector('.skill-list');
                            if(list.scrollWidth>list.clientWidth+1||list.clientHeight>281)bad.push('skill list bounds');
                            for(const row of list.children){
                                const a=row.children[0].getBoundingClientRect(), b=row.children[1].getBoundingClientRect(), c=row.children[2].getBoundingClientRect();
                                if(a.right>b.left+1||b.right>c.left+1||b.right-a.left>145||row.scrollWidth>row.clientWidth+1)bad.push('skill label/value spacing');
                            }
                        }
                        return bad;
                    }""")
                    assert not problems, (width, height, tab, problems)
                    assert state(page) == storage(page) == food
                    assert page.evaluate("localStorage.getItem('wanderer_sandbox_v5')") == raw_save
                    if width in (1920, 320):
                        ability_view.screenshot(path=OUT / f"person-{width}-{'attrs' if tab == '基礎屬性' else 'skills'}.png")
            ability_view.get_by_role("button", name="關閉人物資訊", exact=True).click()
            expect(ability_view).to_be_hidden()
            page.set_viewport_size({"width": 1280, "height": 720})
            player_ability.click()
            expect(ability_view.get_by_role("tab", name="基礎屬性")).to_have_attribute("aria-selected", "true")
            ability_view.get_by_role("tab", name="基礎屬性").press("ArrowRight")
            expect(ability_view.get_by_role("tab", name="專業技能")).to_have_attribute("aria-selected", "true")
            page.mouse.click(5, 5)
            expect(ability_view).to_be_hidden()
            player_ability.click()
            page.reload()
            expect(ability_view).to_be_hidden()
            assert state(page) == storage(page) == food
            passed("PC modal, compact attributes and scrollable skills at five viewport sizes, tab keyboard, close, reload and unchanged save")
            wait_until_next_day(page)
            daily = state(page)
            assert any("food" in n for n in daily["npcs"])
            assert any(e["day"] == daily["day"] and e.get("m") == "journal.herb-used" for e in daily["log"])
            button(page,"世界動態").click()
            expect(page.locator("#journey-journal .log").get_by_text("購買並使用藥草", exact=False).first).to_be_visible()
            button(page, "一般休息").click()
            herb_start = state(page)
            button(page, "採集藥草").click()
            herbs = state(page)
            assert herbs["worldMinute"] == herb_start["worldMinute"] + 240
            assert herbs["player"]["herb"] == herb_start["player"]["herb"] + 1
            start(page, 12345)
            prior_work = state(page)
            assert button(page, "打零工").is_enabled()
            button(page, "打零工").click()
            worked = state(page)
            assert worked["worldMinute"] == prior_work["worldMinute"] + 120
            assert worked["player"]["gold"] > prior_work["player"]["gold"]
            assert worked["towns"][0]["stock"][0] == prior_work["towns"][0]["stock"][0] + 1
            page.reload()
            assert state(page) == storage(page) == worked == download(page)
            upload(page, initial, dialogs, initial)
            upload(page, worked, dialogs, worked)
            c_save = clock_fixture(page, json.loads((ROOT / "tests/fixtures/v0.2-c-life-save.json").read_text(encoding="utf-8")))
            upload(page, c_save, dialogs, c_save)
            expect(page.get_by_text("最後已知：", exact=False)).to_be_visible()
            button(page, "採集糧食").click()
            assert state(page)["worldMinute"] == c_save["worldMinute"] + 120
            assert state(page)["player"]["id"] == c_save["player"]["id"]
            assert state(page) == storage(page)
            passed("gather food and herbs, town work, NPC provisions, reload and synthetic C-derived v5 fixture")
            # Narrow side panel, mobile, long names/assets and both follow labels.
            layout_save = copy.deepcopy(c_save)
            resident = next(n for n in layout_save["npcs"] if "visitorUntil" not in n)
            visitor = next(n for n in layout_save["npcs"] if "visitorUntil" in n)
            del resident["name"]  # a name without an ID keeps its saved wording
            resident.update(nameText="長姓名的旅人測試" * 3, gold=123456789, food=123456, followed=True)
            visitor["followed"] = True
            layout_save["player"]["loc"] = visitor["loc"]
            resident["loc"] = visitor["loc"]
            upload(page, layout_save, dialogs, layout_save)
            open_tab(page,"people")
            expect(page.get_by_role("heading", name="人物名冊")).to_be_visible()
            rows = page.locator(".person-row")
            local_panel = assert_local_people(page,layout_save)
            local_count = sum(n["loc"] == layout_save["player"]["loc"] for n in layout_save["npcs"])
            # Residents beside the player are listed once, in the local panel.
            near = {n["id"] for n in layout_save["npcs"] if n["loc"] == layout_save["player"]["loc"] and "visitorUntil" not in n}
            remote = next(n for n in layout_save["npcs"] if "visitorUntil" not in n and n["id"] not in near)
            assert resident["id"] in near
            expect(rows).to_have_count(10 - len(near) + local_count + 3)
            # Every entry location: world, local resident/visitor, active and dormant roster.
            world_panel = page.locator("#world-people")
            roster_panel = page.locator("#world-people + .panel")
            sleeping = layout_save["dormantVisitors"][0]
            for entry, person, dormant in (
                (world_panel.locator(f'button[onclick="openPerson({remote["id"]})"]'), remote, False),
                (local_panel.locator(f'button[onclick="openPerson({resident["id"]})"]'), resident, False),
                (local_panel.locator(f'button[onclick="openPerson({visitor["id"]})"]'), visitor, False),
                (roster_panel.locator(f'button[onclick="openPerson({resident["id"]})"]'), resident, False),
                (roster_panel.locator(f'button[onclick="openPerson({sleeping["id"]})"]'), sleeping, True),
            ):
                entry.click()
                expect(ability_view).to_be_visible()
                expect(ability_view.get_by_role("heading", name=shown_name(page, person), exact=True)).to_be_visible()
                expect(ability_view.locator(".person-summary")).to_contain_text(f'財產 {person["gold"]} G')
                expect(ability_view.locator(".person-summary")).not_to_contain_text("體力")
                expect(ability_view.locator(".person-summary")).not_to_contain_text("聲望")
                expect(ability_view.locator(".person-modal-heading")).to_contain_text("已離開" if dormant else "活動中")
                ability_view.get_by_role("tab", name="專業技能").click()
                expect(ability_view.locator(".skill-row")).to_have_count(5)
                assert state(page) == storage(page) == layout_save
                ability_view.get_by_role("button", name="關閉人物資訊").click()
                expect(ability_view).to_be_hidden()
                expect(entry).to_be_focused()
            # Same modal for long NPC names on narrow viewports.
            expect(world_panel.locator(f'button[onclick="openPerson({resident["id"]})"]')).to_have_count(0)
            local_panel.locator(f'button[onclick="openPerson({resident["id"]})"]').click()
            page.set_viewport_size({"width": 320, "height": 480})
            expect(ability_view).to_be_visible()
            assert ability_view.evaluate("d=>d.scrollWidth<=d.clientWidth+1")
            ability_view.get_by_role("tab", name="專業技能").click()
            ability_view.screenshot(path=OUT / "npc-person-mobile.png")
            page.keyboard.press("Escape")
            assert state(page) == storage(page) == layout_save
            page.set_viewport_size({"width": 1280, "height": 720})
            passed("resident, local visitor, followed and dormant person modal entries, shared tabs and no fabricated fields")
            for width in (1280, 701, 390, 320):
                page.set_viewport_size({"width": width, "height": 844})
                problems = rows.evaluate_all("""rows => rows.flatMap((row, i) => {
                    const info=row.querySelector('.person-info'), button=row.querySelector(':scope > .local-person-actions, :scope > button');
                    if(!info||!button)return [{i, reason:'missing column'}];
                    const r=row.getBoundingClientRect(), a=info.getBoundingClientRect(), b=button.getBoundingClientRect();
                    return a.right>b.left+1 || b.right>r.right+1 || b.left<r.left ||
                        a.left<r.left-1 || info.scrollWidth>info.clientWidth+1 ||
                        button.scrollWidth>button.clientWidth+1 || (!button.classList.contains('local-person-actions')&&b.width<80) ||
                        Math.abs(b.right-r.right)>1 ? [{i, r:r.toJSON(), a:a.toJSON(), b:b.toJSON()}] : [];
                })""")
                assert not problems, (width, problems)
                assert_local_people(page,layout_save)
                if width in (1280,390,320):
                    local_panel.screenshot(path=OUT / f"local-people-{width}.png")
            page.set_viewport_size({"width": 1280, "height": 720})
            world_panel = page.locator("#world-people")
            away = world_panel.locator(f'button[onclick="toggleFollow({remote["id"]})"]')
            expect(away).to_have_text("關注")
            away.click()
            expect(away).to_have_text("解除關注")
            followed = copy.deepcopy(layout_save)
            next(n for n in followed["npcs"] if n["id"] == remote["id"])["followed"] = True
            assert state(page) == storage(page) == followed
            away.click()
            assert state(page) == storage(page) == layout_save
            follow = local_panel.locator(f'button[onclick="toggleFollow({resident["id"]})"]')
            expect(follow).to_have_text("解除關注")
            follow.click()
            expect(follow).to_have_text("關注")
            unfollowed = copy.deepcopy(layout_save)
            del next(n for n in unfollowed["npcs"] if n["id"] == resident["id"])["followed"]
            assert state(page) == storage(page) == unfollowed
            follow.click()
            assert state(page) == storage(page) == layout_save
            world_panel.screenshot(path=OUT / "npc-layout.png")
            expect(local_panel.locator(f'button[onclick="toggleFollow({resident["id"]})"]')).to_have_text("解除關注")
            local_panel.locator(f'button[onclick="toggleFollow({resident["id"]})"]').click()
            expect(follow).to_have_text("關注")
            assert_local_people(page,unfollowed)
            local_panel.locator(f'button[onclick="toggleFollow({resident["id"]})"]').click()
            expect(follow).to_have_text("解除關注")
            assert_local_people(page,layout_save)
            # Empty local panel must not hide the world or the tracked people.
            empty = copy.deepcopy(layout_save)
            other = (empty["player"]["loc"] + 1) % len(empty["towns"])
            for n in empty["npcs"]:
                n["loc"] = other
            upload(page,empty,dialogs,empty)
            page.set_viewport_size({"width":320,"height":844})
            assert_local_people(page,empty)
            expect(local_panel.get_by_text("目前沒有其他人物在此地。",exact=True)).to_be_visible()
            expect(world_panel.locator(".person-row")).to_have_count(10)
            expect(roster_panel.locator(".person-row")).to_have_count(3)
            local_panel.screenshot(path=OUT / "local-people-empty-320.png")
            upload(page,layout_save,dialogs,layout_save)
            page.set_viewport_size({"width":1280,"height":720})
            passed("local people exact same-town membership, resident and visitor entry, travel/expiry, synchronized follow, empty state and desktop/narrow layout")
            passed("NPC and roster layout at desktop/narrow/mobile widths, compact name links, long text and follow toggles")
            # Equipment lifecycle through actual user controls, at narrow and wide widths.
            start(page, 12345)
            equipment_start = state(page)
            market = page.locator("#equipment-market")
            button(page, "裝備市集與維修").click()
            knife = next(i for i in equipment_start["equipment"]["markets"][0] if i["type"] == "huntingKnife")
            market.locator(".gear-row").filter(has_text="獵刀").get_by_role("button", name="獵刀", exact=True).click()
            expect(ability_view.locator("#item-title")).to_have_text("獵刀")
            expect(ability_view.locator(".item-detail-fields")).to_contain_text("採糧 +1")
            expect(ability_view.locator(".item-detail-fields")).to_contain_text("20 G")
            assert state(page) == storage(page) == equipment_start
            ability_view.get_by_role("button", name="返回", exact=True).click()
            expect(market).to_be_visible()
            assert ability_view.get_attribute("aria-labelledby")=="market-title"
            market.locator(".gear-row").filter(has_text="獵刀").get_by_role("button", name="購買裝備").click()
            bought = state(page)
            assert bought["day"] == equipment_start["day"] and bought["r"] == equipment_start["r"]
            assert any(i["id"] == knife["id"] for i in bought["player"]["gear"]["items"])
            expect(market).to_be_visible()
            button(page, "關閉裝備市集").click()
            button(page, "人物能力").click()
            ability_view.get_by_role("tab", name="物品", exact=True).click()
            item_panel = ability_view.locator("#person-items")
            item_panel.get_by_role("combobox", name="物品分類").select_option("good")
            expect(item_panel.get_by_role("button", name="糧食", exact=True)).to_be_visible()
            expect(item_panel.get_by_role("button", name="獵刀", exact=True)).to_be_hidden()
            item_panel.get_by_role("button", name="藥草", exact=True).click()
            expect(ability_view.locator("#item-title")).to_have_text("藥草")
            expect(ability_view.locator(".item-detail-fields")).to_contain_text("恢復 3 生命")
            expect(ability_view.locator(".item-detail-fields")).not_to_contain_text("耐久")
            assert state(page) == storage(page) == bought
            page.keyboard.press("Escape")
            expect(item_panel.get_by_role("combobox")).to_have_value("good")
            expect(ability_view.get_by_role("tab", name="物品", exact=True)).to_have_attribute("aria-selected", "true")
            item_panel.get_by_role("combobox").select_option("gear")
            expect(item_panel.get_by_role("button", name="糧食", exact=True)).to_be_hidden()
            item_panel.get_by_role("button", name="獵刀", exact=True).click()
            expect(ability_view.locator(".item-detail-fields")).to_contain_text("每 4 小時有效使用損耗")
            for width in (1280, 390, 320):
                page.set_viewport_size({"width": width, "height": 600})
                assert ability_view.evaluate("d=>d.scrollWidth<=d.clientWidth+1")
            ability_view.get_by_role("button", name="返回", exact=True).click()
            expect(item_panel.get_by_role("combobox")).to_have_value("gear")
            assert state(page) == storage(page) == bought
            page.set_viewport_size({"width": 1280, "height": 720})
            ability_view.locator(".gear-row").filter(has_text="獵刀").get_by_role("button", name="裝備", exact=True).click()
            expect(ability_view.get_by_role("tab", name="物品", exact=True)).to_have_attribute("aria-selected", "true")
            ability_view.get_by_role("tab", name="裝備", exact=True).click()
            expect(ability_view.locator("#person-gear")).to_contain_text("獵刀")
            for width in (1280, 390, 320):
                page.set_viewport_size({"width": width, "height": 600})
                assert ability_view.evaluate("d=>d.scrollWidth<=d.clientWidth+1")
            page.keyboard.press("Escape")
            page.set_viewport_size({"width": 1280, "height": 720})
            before_food = state(page)
            button(page, "採集糧食").click()
            after_food = state(page)
            assert after_food["player"]["food"] == before_food["player"]["food"] + 1
            assert next(i for i in after_food["player"]["gear"]["items"] if i["id"] == knife["id"])["durability"] == 100
            button(page, "採集糧食").click()
            after_food = state(page)
            assert after_food["player"]["food"] == before_food["player"]["food"] + 3
            assert next(i for i in after_food["player"]["gear"]["items"] if i["id"] == knife["id"])["durability"] == 92
            page.reload()
            assert state(page) == storage(page) == after_food == download(page)
            # A repair is only useful once durability falls below the reduced cap.
            button(page, "採集糧食").click()
            button(page, "採集糧食").click()
            button(page, "裝備市集與維修").click()
            expect(market).to_be_visible()
            # Repair and sale sit on their own tab; the window keeps it after each action.
            ability_view.get_by_role("tab", name="我的裝備", exact=True).click()
            expect(market.locator("#market-own")).to_be_visible()
            for width in (1280,390,320):
                page.set_viewport_size({"width":width,"height":760})
                assert ability_view.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
                # Each note stays inside its own row, level with or just above the buttons it names.
                notes=market.evaluate("""m=>[...m.querySelectorAll('.gear-notes')].map(n=>{const r=n.getBoundingClientRect(),row=n.closest('.gear-row'),
                    b=row.querySelector(':scope>.actions,:scope>button').getBoundingClientRect(),q=row.getBoundingClientRect(),line=row.querySelector('.gear-line').getBoundingClientRect();
                    return [n.textContent,r.top>=line.bottom-1&&r.bottom<=q.bottom&&(r.right<=b.left+1||r.bottom<=b.top+1)];})""")
                assert any("維修：" in t for t,_ in notes) and all(ok for _,ok in notes),(width,notes)
                ability_view.screenshot(path=OUT/f"equipment-market-{width}.png")
                page.set_viewport_size({"width":width,"height":480})
                # Each tab is short on its own; the first one taller than the window shows the body scrolling under a fixed title.
                for tab in ability_view.get_by_role("tab").all():
                    tab.click()
                    if market.evaluate("el=>el.scrollHeight>el.clientHeight+1"):
                        break
                heading=ability_view.locator(".person-modal-heading")
                top_before=heading.bounding_box()["y"]
                market.evaluate("el=>el.scrollTop=el.scrollHeight")
                assert market.evaluate("el=>el.scrollTop>0"),"market body not scrollable"
                assert abs(heading.bounding_box()["y"]-top_before)<1,"market title moved while scrolling"
                expect(button(page,"關閉裝備市集")).to_be_in_viewport()
                assert ability_view.evaluate("el=>el.scrollTop===0")
                ability_view.screenshot(path=OUT/f"equipment-market-scrolled-{width}.png")
                market.evaluate("el=>el.scrollTop=0")
                ability_view.get_by_role("tab", name="我的裝備", exact=True).click()
            page.set_viewport_size({"width":1280,"height":720})
            own_row = market.locator(".gear-row").filter(has_text="獵刀").filter(has=page.get_by_role("button", name="維修 10 G", exact=True))
            own_row.get_by_role("button", name="維修 10 G", exact=True).click()
            repaired = state(page)
            assert next(i for i in repaired["player"]["gear"]["items"] if i["id"] == knife["id"])["maxDurability"] == 90
            expect(market).to_be_visible()
            answer(page,dialogs,False)
            own_row.get_by_role("button", name="出售 9 G", exact=True).click()
            assert state(page) == storage(page) == repaired
            assert dialogs["messages"][-1][0] == "confirm" and "已裝備" in dialogs["messages"][-1][1]
            answer(page,dialogs,True)
            own_row.get_by_role("button", name="出售 9 G", exact=True).click()
            sold = state(page)
            assert sold["player"]["gear"]["slots"]["tool"] is None
            assert any(i["id"] == knife["id"] for i in sold["equipment"]["markets"][0])
            assert page.evaluate("valid(s)") and sold == storage(page)
            button(page, "關閉裝備市集").click()
            d_save = clock_fixture(page, json.loads((ROOT / "tests/fixtures/v0.2-d-equipment-save.json").read_text(encoding="utf-8")))
            upload(page, d_save, dialogs, d_save)
            button(page, "人物能力").click()
            ability_view.get_by_role("tab", name="裝備", exact=True).click()
            expect(ability_view.locator("#person-gear")).to_contain_text("短劍")
            assert state(page) == storage(page) == d_save
            page.keyboard.press("Escape")
            button(page, "採集糧食").click()
            assert page.evaluate("valid(s)") and "equipment" in state(page)
            npc = state(page)["npcs"][0]
            page.locator(f'#page-people button[onclick="openPerson({npc["id"]})"]').first.click()
            ability_view.get_by_role("tab", name="物品", exact=True).click()
            npc_items = ability_view.locator("#person-items")
            expect(npc_items).to_contain_text("自用口糧")
            expect(npc_items).to_contain_text("商貨")
            expect(npc_items.get_by_role("button", name="裝備", exact=True)).to_have_count(0)
            expect(npc_items.get_by_role("button", name="藥草", exact=True)).to_have_count(1)
            page.keyboard.press("Escape")
            passed("equipment market, equip, action wear, repair, resale identity, compact category filters and read-only shared item details, NPC cargo and synthetic D-derived v5 fixture")
            # Actual rendered screenshots using synthetic, valid journey data, not a player's save.
            start(page, 12345)
            page.evaluate("""() => {
                const p=s.player;
                for (const type of ['sword','armor','huntingKnife','herbKnife','workTool']){
                    const i=Equipment.grant(s,p,type);
                    if(type==='armor'||type==='workTool')Equipment.equip(s,p,i.id);
                }
                p.food=19;p.herb=22;
                const npc=s.npcs[0];npc.food=3;npc.cargo=[2,1];Equipment.grant(s,npc,'sword');
                p.gear.items[0].durability=92;
                p.gear.items.find(i=>i.type==='armor').durability=96;
                p.gear.items.find(i=>i.type==='workTool').durability=84;
                if(!valid(s))throw Error('invalid visual fixture');
                commit();
            }""")
            visual_save=state(page)
            button(page, "人物能力").click()
            ability_view.get_by_role("tab", name="物品", exact=True).click()
            item_panel=ability_view.locator("#person-items")
            expect(item_panel.locator(".inventory-main")).to_have_text(["裝備","消耗品"])
            expect(item_panel.locator(".inventory-sub")).to_have_text(["武器","防具","工具","食物","藥品"])
            expect(ability_view.locator(".person-summary")).to_be_hidden()
            expect(ability_view.locator(".person-growth")).to_be_hidden()
            expect(ability_view.locator(".person-close-bottom")).to_have_count(0)
            for width,height in ((1280,720),(390,600),(320,480)):
                page.set_viewport_size({"width":width,"height":height})
                problems=item_panel.evaluate("""p=>{
                    const rows=[...p.querySelectorAll('.inventory-row')],h=p.querySelector('.inventory-head');
                    const cols=['.inventory-name','.inventory-effect','.inventory-value','.inventory-action'];
                    const bad=[];
                    for(const r of rows)for(const c of cols){
                        const a=r.querySelector(c).getBoundingClientRect(),b=h.querySelector(c).getBoundingClientRect();
                        if(Math.abs(a.left-b.left)>1||Math.abs(a.right-b.right)>1)bad.push(c);
                    }
                    const list=p.querySelector('.inventory-list'),m=p.querySelector('.inventory-main'),sub=p.querySelector('.inventory-sub'),name=p.querySelector('.inventory-row .inventory-name');
                    if(getComputedStyle(m).paddingLeft!=='0px'||getComputedStyle(sub).paddingLeft!=='10px'||getComputedStyle(name).paddingLeft!=='20px')bad.push('indent');
                    if(list.scrollWidth>list.clientWidth+1)bad.push('list overflow');
                    for(const r of rows){
                        const name=r.querySelector('.item-name'),effect=r.querySelector('.inventory-effect');
                        for(const e of [name,effect])if(e.getBoundingClientRect().height>parseFloat(getComputedStyle(e).lineHeight)+1)bad.push('fixture name/effect wraps: '+e.textContent);
                    }
                    const tabs=[...p.closest('dialog').querySelectorAll('[role=tab]')];
                    if(tabs.some(t=>Math.abs(t.getBoundingClientRect().top-tabs[0].getBoundingClientRect().top)>1))bad.push('tabs wrap');
                    return bad;
                }""")
                assert not problems,(width,problems)
                assert ability_view.evaluate("d=>d.scrollWidth<=d.clientWidth+1")
                ability_view.screenshot(path=OUT / f"inventory-{width}.png")
                if width==320:
                    item_panel.locator(".inventory-list").evaluate("e=>e.scrollTop=e.scrollHeight")
                    ability_view.screenshot(path=OUT / "inventory-320-scroll.png")
                    scroll=item_panel.locator(".inventory-list").evaluate("e=>e.scrollTop")
                    item_panel.get_by_role("button",name="藥草",exact=True).click()
                    ability_view.screenshot(path=OUT / "item-detail-320.png")
                    ability_view.get_by_role("button",name="返回",exact=True).click()
                    assert abs(item_panel.locator(".inventory-list").evaluate("e=>e.scrollTop")-scroll)<=1
                ability_view.get_by_role("tab",name="裝備",exact=True).click()
                expect(ability_view.locator(".person-growth")).to_be_hidden()
                assert ability_view.evaluate("d=>d.scrollWidth<=d.clientWidth+1")
                ability_view.screenshot(path=OUT / f"equipment-{width}.png")
                if width==320:
                    ability_view.locator("#person-gear").get_by_role("button",name="短劍",exact=True).click()
                    expect(ability_view.locator(".item-detail-fields")).to_contain_text("16 G")
                    ability_view.screenshot(path=OUT / "gear-detail-320.png")
                    ability_view.get_by_role("button",name="返回",exact=True).click()
                ability_view.get_by_role("tab",name="物品",exact=True).click()
                item_panel.locator(".inventory-list").evaluate("e=>e.scrollTop=0")
            page.keyboard.press("Escape")
            assert state(page)==storage(page)==visual_save
            page.locator(f'#page-people button[onclick="openPerson({visual_save["npcs"][0]["id"]})"]').first.click()
            ability_view.get_by_role("tab",name="物品",exact=True).click()
            ability_view.screenshot(path=OUT / "npc-inventory-320.png")
            page.keyboard.press("Escape")
            page.set_viewport_size({"width":1280,"height":720})
            passed("fixed inventory column geometry, three-level indentation, compact tabs and scroll return; representative screenshots generated")
            # Actual valid synthetic saves: active visitor countdown, roster and modal,
            # history unchanged, touch and viewport-safe exact-date hints.
            date_save = copy.deepcopy(layout_save)
            date_visitor = next(n for n in date_save["npcs"] if "visitorUntil" in n)
            date_visitor["visitorUntil"] = date_save["day"] + 3
            vid = date_visitor["id"]
            exact = f'第 {date_visitor["visitorUntil"]} 日離開地區'
            upload(page, date_save, dialogs, date_save)
            local_hint = page.locator(f'#date-tip-visitor-local-{vid}').locator("xpath=preceding-sibling::button")
            roster_hint = page.locator(f'#date-tip-visitor-roster-{vid}').locator("xpath=preceding-sibling::button")
            for hint in (local_hint, roster_hint):
                expect(hint).to_have_text("3 天後離開")
                tip = hint.locator("xpath=following-sibling::span")
                expect(tip).to_be_hidden()
                hint.hover()
                expect(tip).to_be_visible()
                expect(tip).to_have_text(exact)
                page.mouse.move(0, 0)
                expect(tip).to_be_hidden()
            sleep_id = date_save["dormantVisitors"][0]["id"]
            sleeping_row = page.locator(f'#page-people .person-row button[onclick="openPerson({sleep_id})"]').locator("xpath=ancestor::div[contains(@class,'person-row')]")
            expect(sleeping_row).to_contain_text(f'已離開 · 第 {date_save["dormantVisitors"][0]["visitorUntil"]} 日')
            expect(sleeping_row.locator(".date-hint")).to_have_count(0)
            date_visitor["visitorUntil"] = date_save["day"] + 1
            upload(page, date_save, dialogs, date_save)
            expect(local_hint).to_have_text("明日離開")
            expect(local_hint).to_have_class("date-hint-trigger alert")
            expect(roster_hint).to_have_text("明日離開")
            for width in (1280, 390, 320):
                page.set_viewport_size({"width": width, "height": 600})
                local_hint.hover()
                local_tip = local_hint.locator("xpath=following-sibling::span")
                expect(local_tip).to_be_visible()
                assert local_tip.evaluate("e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}")
                page.screenshot(path=OUT / f"date-visitor-{width}.png")
                page.mouse.move(0, 0)
                page.locator(f'#local-people button[onclick="openPerson({vid})"]').click()
                modal_hint = ability_view.get_by_role("button", name="明日離開", exact=True)
                modal_hint.focus()
                modal_tip = ability_view.locator(".date-hint-popup")
                expect(modal_tip).to_have_text(f'第 {date_visitor["visitorUntil"]} 日離開地區')
                expect(modal_tip).to_be_visible()
                assert modal_tip.evaluate("e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}")
                page.screenshot(path=OUT / f"date-person-{width}.png")
                page.keyboard.press("Escape")
                expect(modal_tip).to_be_hidden()
                expect(ability_view).to_be_visible()
                page.keyboard.press("Escape")
                expect(ability_view).to_be_hidden()
                assert state(page)==storage(page)==date_save
            page.set_viewport_size({"width":1280,"height":720})
            today = copy.deepcopy(date_save)
            today["dead"] = True
            today["player"]["hp"] = 0
            next(n for n in today["npcs"] if n["id"]==vid)["visitorUntil"] = today["day"]
            upload(page, today, dialogs, today)
            expect(local_hint).to_have_text("今日離開")
            expect(local_hint).to_have_class("date-hint-trigger alert")
            expect(roster_hint).to_have_text("今日離開")
            local_hint.focus()
            expect(local_hint.locator("xpath=following-sibling::span")).to_be_visible()
            page.screenshot(path=OUT / "date-visitor-today.png")
            page.keyboard.press("Escape")
            assert state(page)==storage(page)==today
            # Real touch events in a separate mobile Chromium context.
            touch_browser = p.chromium.launch()
            touch_context = touch_browser.new_context(locale=LOCALE,has_touch=True, is_mobile=True, viewport={"width":320,"height":600})
            touch_context.set_offline(True)
            touch_page = touch_context.new_page()
            attach(touch_page, errors, dialogs, legacy_npc=True)
            try:
                touch_page.goto(HTML.as_uri())
                touch_page.evaluate("(obj)=>localStorage.setItem('wanderer_sandbox_v5',JSON.stringify(obj))", date_save)
                touch_page.reload()
                touch_hint = touch_page.locator(f'#date-tip-visitor-local-{vid}').locator("xpath=preceding-sibling::button")
                touch_tip = touch_page.locator(f'#date-tip-visitor-local-{vid}')
                expect(touch_tip).to_be_hidden()
                touch_hint.tap()
                expect(touch_tip).to_be_visible()
                expect(touch_tip).to_have_text(f'第 {date_visitor["visitorUntil"]} 日離開地區')
                touch_page.screenshot(path=OUT / "date-touch-320.png")
                touch_page.locator("#local-people-title").tap()
                expect(touch_tip).to_be_hidden()
                touch_quest = touch_page.locator(".quest .date-hint-trigger").first
                touch_quest.tap()
                expect(touch_quest.locator("xpath=following-sibling::span")).to_be_visible()
                touch_page.screenshot(path=OUT / "date-quest-touch-320.png")
                assert state(touch_page)==storage(touch_page)==date_save
            finally:
                touch_context.close()
                touch_browser.close()
            passed("shared exact date hints: quest and visitor wording, active roster and person modal, historical dates, hover, keyboard Escape, touch, viewport bounds, save unchanged")
            assert not errors, errors
            page.screenshot(path=OUT / "offline.png", full_page=True)
        finally:
            (OUT / "offline-errors.json").write_text(json.dumps(errors, ensure_ascii=False), encoding="utf-8")
            context.close()

def pages_checks(p):
    browser = p.chromium.launch()
    page = browser.new_page(locale=LOCALE)
    errors = []
    dialogs = {"accept": True, "messages": []}
    attach(page, errors, dialogs)
    try:
        url = "https://prysline.github.io/wanderer-chronicles/?acceptance=" + os.environ.get("GITHUB_SHA", "local")
        response = page.goto(url, wait_until="load")
        assert response and response.ok
        assert response.body() == HTML.read_bytes(), "Pages response differs from checked-out candidate"
        start(page)
        initial = equipped_initial(page)
        button(page, "買 1").first.click()
        wait_until_next_day(page)
        assert any("visitorUntil" in n for n in state(page)["npcs"])
        assert_local_people(page,state(page))
        before = state(page)
        page.reload()
        assert state(page) == before == download(page)
        upload(page, initial, dialogs, initial)
        upload(page, before, dialogs, before)
        upload(page, legacy_initial, dialogs, before)
        assert dialogs["messages"][0][0] == "alert" and "不支援 v:1" in dialogs["messages"][0][1]
        assert not errors, errors
        page.screenshot(path=OUT / "pages.png", full_page=True)
        passed("Pages exact HTML, online UI, reload, v5 export/import and v1 rejection")
    finally:
        browser.close()

def fight_page_checks(p):
    """Hunt, road encounter, reload, flight and death on the full-page fight of the released game."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    shown=lambda:page.locator(".page:visible").evaluate_all("e=>e.map(x=>x.dataset.page)")
    fight=page.locator("#page-fight")
    def shots(name):
        for width,height,theme in ((1280,800,"paper"),(390,760,"paper"),(320,640,"night")):
            page.set_viewport_size({"width":width,"height":height})
            page.evaluate("t=>setDisplay('theme',t)",theme)
            page.wait_for_function("n=>document.querySelector('.fight-moves')===null||(getComputedStyle(document.querySelector('.fight-moves')).position==='fixed')===n",arg=width<821)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(name,width)
            page.screenshot(path=OUT/f"fight-{name}-{width}.png")
            if page.locator(".fight-moves").count():
                page.evaluate("scrollTo(0,document.documentElement.scrollHeight)")
                # The moves stay on screen and never cover the end of the messages.
                assert page.evaluate("""()=>{const m=document.querySelector('.fight-moves').getBoundingClientRect(),l=document.querySelector('#page-lines').lastElementChild.getBoundingClientRect();
                    return m.left>=0&&m.right<=innerWidth&&[...document.querySelectorAll('.fight-moves button')].every(b=>b.getBoundingClientRect().height>=44)&&
                        (innerWidth>820||Math.abs(m.bottom-innerHeight)<=1&&l.bottom<=m.top+1)}"""),(name,width)
                page.evaluate("scrollTo(0,0)")
        page.evaluate("setDisplay('theme','paper')")
        page.set_viewport_size({"width":1280,"height":800})
        page.wait_for_function("!document.querySelector('.fight-moves')||getComputedStyle(document.querySelector('.fight-moves')).position==='static'")
    def move(name):
        before=state(page)
        fight.get_by_role("button",name=name,exact=True).click()
        after=state(page)
        assert after["worldMinute"]==before["worldMinute"]+5 and after==storage(page) and page.evaluate("validRelease(s)"),name
        return before,after
    def hunt():
        page.evaluate("()=>{if(!startLifeActivity('hunt',lifeConfig.huntMinutes))throw Error('hunt');advanceLifeActivity(s.playerActivity.duration);}")
        assert state(page)["battle"]["hunt"]
    try:
        page.goto(LIVE_HTML.as_uri())
        page.evaluate("""()=>{
            playLifeActivity=()=>true;newGame('戰鬥驗收旅人','42');CONFIG.placeExploration.activeChance=1;
            for(const n of s.npcs){n.food=20;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
            const g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,2);g.strength=2;syncBanditThreat(s);makeBanditHuntOffer(0);
            const q=s.quests.find(x=>x.type==='hunt'&&x.banditId===g.id);s.player.loc=q.from;observePlace(s,s.player,'town-'+q.from);reconcileLifeProgress();accept(q.id);
            s.player.loc=2;s.player.food=30;observePlace(s,s.player,'town-2');reconcileLifeProgress();
            const go=id=>{if(!startLocalJourney(id))throw Error(id);advanceLifeActivity(s.playerActivity.duration);},look=()=>{if(!startLifeActivity('explore',120))throw Error('explore');advanceLifeActivity(120);};
            go('path-stream-village');go('path-woodland-stream');look();go('path-woodland-cave');go('path-cave-inner');look();commit();
            if(!validRelease(s)||!banditKnownHere(s,s.player))throw Error('fixture');
        }""")
        ready=state(page)
        open_tab(page,"diary")
        hunt()
        # The fight takes the whole book: both sides and the moves beside the messages.
        assert shown()==["fight","lines"]
        left,right=fight.bounding_box(),page.locator("#page-lines").bounding_box()
        assert left["x"]+left["width"]<=right["x"]+1 and abs(left["y"]-right["y"])<=1
        expect(page.locator("#page-tabs")).to_have_count(0)
        expect(fight.get_by_role("heading",name="討伐匪徒",exact=True)).to_be_focused()
        expect(page.locator("#player-hud .stat").filter(has_text="生命")).to_be_hidden()
        herb=fight.get_by_role("button",name="使用藥草",exact=True)
        expect(herb).to_be_disabled()
        expect(herb).to_contain_text("生命已滿")
        shots("hunt")
        fight.get_by_role("button",name="攻擊",exact=True).focus()
        page.keyboard.press("Enter")
        expect(fight.get_by_role("button",name="攻擊",exact=True)).to_be_focused()
        hit=state(page)
        assert hit["player"]["hp"]<30 and hit["battle"]["hp"]<hit["battle"]["max"]
        before,after=move("使用藥草")
        assert after["player"]["herb"]==before["player"]["herb"]-1
        expect(herb).to_contain_text("藥草不足")
        shots("exchange")
        # Own page and settings open beside the fight, with a way back on a narrow screen.
        page.set_viewport_size({"width":390,"height":760})
        for key in ("self","set"):
            open_tab(page,key)
            assert shown()==[key]
            expect(page.locator("#player-hud .stat").filter(has_text="生命")).to_be_visible()
            button(page,"回到戰鬥").click()
            assert shown()==["fight","lines"]
        page.set_viewport_size({"width":1280,"height":800})
        page.wait_for_function("getComputedStyle(document.querySelector('.fight-moves')).position==='static'")
        open_tab(page,"set")
        assert shown()==["fight","set"]
        assert download(page)==state(page)
        button(page,"回到戰鬥").click()
        assert shown()==["fight","lines"]
        # A reload resumes the same fight; the result then omits the unknown starting values.
        middle=state(page)
        page.reload()
        assert state(page)==storage(page)==middle and shown()==["fight","lines"]
        page.evaluate("()=>{playLifeActivity=()=>true;window.keepRng=rng;rng=()=>0;}")
        while state(page)["battle"]:
            move("攻擊")
        page.evaluate("()=>{rng=window.keepRng;}")
        result=page.locator("#fight-result")
        expect(result.get_by_role("heading",name="擊敗匪徒",exact=True)).to_be_focused()
        end=state(page)
        expect(result).to_contain_text(f'{end["player"]["gold"]-middle["player"]["gold"]} G')
        assert "→" not in result.locator(".row").first.inner_text() and "歷時" not in result.inner_text()
        expect(result).to_contain_text("人數減少，尚未清除")
        expect(result).to_contain_text("尚未完成")
        result.get_by_role("button",name="繼續旅程",exact=True).click()
        # The journey goes on where it was, on the tab chosen before the fight.
        assert shown()==["trip","diary"] and state(page)==end
        # Second fight in one go: the group is cleared and the notice can be handed in.
        hunt()
        start_state=state(page)
        page.evaluate("()=>{window.keepRng=rng;rng=()=>0;}")
        while state(page)["battle"]:
            move("攻擊")
        page.evaluate("()=>{rng=window.keepRng;}")
        end=state(page)
        rows=dict(result.locator(".row").evaluate_all("r=>r.map(x=>[x.querySelector('dt').textContent,x.querySelector('dd').textContent])"))
        assert rows["生命"]==f'{start_state["player"]["hp"]} → {end["player"]["hp"]}／30',rows
        sword=lambda j:next(i["durability"] for i in j["player"]["gear"]["items"] if i["type"]=="sword")
        assert next(v for k,v in rows.items() if k.startswith("短劍"))==f"耐久 {sword(start_state)} → {sword(end)}／100",rows
        assert rows["盜匪"]=="已清除" and "已完成討伐，回青石鎮交付" in rows["委託"],rows
        expect(result).to_contain_text(f'戰鬥歷時 {end["worldMinute"]-start_state["worldMinute"]} 分鐘')
        shots("victory")
        # A fight on the road, left by fleeing; the hint about the group is not given away.
        page.evaluate("""saved=>{installJourney(saved);playLifeActivity=()=>true;commit();}""",ready)
        assert shown()==["trip","diary"]
        page.evaluate("""()=>{s.player.hp=20;s.playerRoad=null;delete s.playerRoad;s.battle={hp:12,max:12,atk:2,hunt:false,banditId:s.banditState.groups[0].id};beginBattleRecord(false);render();window.keepRng=rng;rng=()=>0;}""")
        expect(fight.get_by_role("heading",name="途中遭遇匪徒",exact=True)).to_be_visible()
        fight.get_by_role("button",name="逃跑",exact=True).click()
        page.evaluate("()=>{rng=window.keepRng;}")
        expect(result.get_by_role("heading",name="成功脫離戰鬥",exact=True)).to_be_visible()
        assert "盜匪" not in result.inner_text()
        shots("fled")
        result.get_by_role("button",name="繼續旅程",exact=True).click()
        # Death: the ending replaces the trip controls, everything else can still be read.
        page.evaluate("saved=>{installJourney(saved);playLifeActivity=()=>true;commit();}",ready)
        hunt()
        page.evaluate("()=>{s.player.hp=1;render();}")
        expect(fight.locator(".bar.low")).to_have_count(1)
        move("攻擊")
        dead=state(page)
        assert dead["dead"] and dead["battle"] is None
        ending=page.locator("#journey-end")
        assert shown()==["trip","diary"]
        expect(ending).to_contain_text("在戰鬥中倒下")
        expect(ending.get_by_role("heading",name="旅程結束",exact=True)).to_be_focused()
        recap=page.locator("#diary-recap")
        expect(recap).to_be_visible()
        expect(recap).to_contain_text("在戰鬥中倒下")
        expect(page.locator("#life-actions,.end-notice:visible")).to_have_count(0)
        shots("death")
        page.locator('[data-diary-view="log"]').click()
        expect(page.locator("#recent-battle .battle-lines")).to_be_visible()
        page.set_viewport_size({"width":390,"height":760})
        open_tab(page,"trip")
        expect(page.locator(".end-notice")).to_be_hidden()
        ending.get_by_role("button",name="人生回顧",exact=True).click()
        assert shown()==["diary"]
        expect(recap).to_be_visible()
        open_tab(page,"people")
        expect(page.locator(".end-notice")).to_be_visible()
        page.reload()
        assert state(page)==storage(page)==dead
        open_tab(page,"trip")
        expect(ending).to_be_visible()
        answer(page,dialogs,False)
        ending.get_by_role("button",name="建立新旅程",exact=True).click()
        assert state(page)==dead
        with page.expect_download():
            ending.get_by_role("button",name="匯出紀錄",exact=True).click()
        # Hunger is told apart from a fight.
        page.evaluate("()=>{delete s.battleRecord;render();}")
        expect(ending).to_contain_text("因飢餓倒下")
        assert not errors,errors
        passed("full-page hunt and road fight, herb reasons, side pages, reload, result rows, flight, death and hunger endings")
    except Exception:
        page.screenshot(path=OUT/"fight-page-failure.png",full_page=True)
        raise
    finally:
        browser.close()


def page_content_checks(p):
    """What each tab lists, from town to road to a wild place, on the released game."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":900})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    people=lambda scope:page.locator(f"{scope} button.person-name").evaluate_all("b=>b.map(x=>Number(x.getAttribute('onclick').match(/\\d+/)[0]))")
    def shots(name,key):
        for width,theme in ((1280,"paper"),(390,"paper"),(320,"night")):
            page.set_viewport_size({"width":width,"height":900})
            open_tab(page,key)
            page.evaluate("t=>setDisplay('theme',t)",theme)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(name,width)
            page.screenshot(path=OUT/f"page-{name}-{width}.png",full_page=True)
        page.evaluate("setDisplay('theme','paper')")
        page.set_viewport_size({"width":1280,"height":900})
        open_tab(page,key)
    try:
        page.goto(LIVE_HTML.as_uri())
        start(page,42)
        page.evaluate("""()=>{
            CONFIG.world.travelEncounterPerDanger=0;playLifeActivity=()=>true;
            for(const n of s.npcs){n.food=8;startNpcActivity(n,'wait','unknown',20000);}
            commit();
        }""")
        assert page.evaluate("validRelease(s)")
        # Town: money stays in the status bar; accounts start closed and stay as the player left them.
        open_tab(page,"town")
        town=page.locator("#page-town")
        money=page.evaluate("s.player.gold+' G'")
        expect(page.locator("#player-hud")).to_contain_text(money)
        assert "財產" not in town.inner_text()
        accounts=page.locator("#external-economy")
        expect(accounts.locator("small")).to_be_hidden()
        accounts.locator("summary").click()
        expect(accounts).to_contain_text("產業收入")
        page.evaluate("render()")
        expect(accounts.locator("small")).to_be_visible()
        accounts.locator("summary").click()
        duties=page.locator("#security-duties .row")
        expect(duties).to_have_count(1+page.evaluate("adj(s.player.loc).length"))
        expect(button(page,"承接城鎮警戒")).to_be_enabled()
        # A shared reason is stated once; a reason of one duty stays beside that duty.
        page.evaluate("()=>{const q=securityReasons;window.keepReasons=q;securityReasons=t=>t==='guard'?['今日名額已滿']:[];render();}")
        expect(duties.first.locator(".action-reason")).to_have_text("今日名額已滿")
        expect(button(page,"承接城鎮警戒")).to_be_disabled()
        expect(page.locator("#security-duties .action-reason")).to_have_count(1)
        page.evaluate("()=>{securityReasons=()=>['城鎮預算不足'];render();}")
        expect(page.locator("#security-duties > .action-reason")).to_have_text("城鎮預算不足")
        expect(page.locator("#security-duties .action-reason")).to_have_count(1)
        page.evaluate("()=>{securityReasons=window.keepReasons;render();}")
        shots("town","town")
        # People: everybody is listed once and every row of one list has the same actions.
        open_tab(page,"people")
        near,far=people("#local-people"),people("#world-people")
        assert near and far and not set(near)&set(far)
        assert sorted(near+far)==sorted(page.evaluate("s.npcs.map(n=>n.id)"))
        expect(page.locator("#world-people .local-person-actions")).to_have_count(0)
        assert page.locator("#world-people .person-row").evaluate_all("r=>new Set(r.map(x=>x.querySelectorAll('button').length)).size")==1
        shots("people","people")
        # Self: equipment with its own actions, next to the attributes.
        open_tab(page,"self")
        gear=page.locator("#self-gear")
        expect(gear.locator(".self-gear-row")).to_have_count(3)
        expect(gear).to_contain_text("短劍")
        expect(gear.get_by_role("button",name="選擇工具",exact=True)).to_have_count(0)
        saved=state(page)
        page.evaluate("()=>{s.player.gold+=500;if(!Equipment.buy(s,s.player,s.equipment.markets[0].find(i=>Equipment.types[i.type].slot==='tool').id))throw Error('tool');render();}")
        gear.get_by_role("button",name="選擇工具",exact=True).click()
        picker=page.locator("#gear-picker")
        expect(picker).to_be_visible()
        minute=page.evaluate("s.worldMinute")
        picker.get_by_role("button",name="裝備",exact=True).click()
        page.keyboard.press("Escape")
        expect(gear.locator(".self-gear-row").nth(2)).to_contain_text("耐久")
        assert page.evaluate("s.worldMinute")==minute and page.evaluate("!!s.player.gear.slots.tool")
        shots("self","self")
        # Road: the tab follows the player and says only what is known.
        page.evaluate("saved=>{installJourney(saved);playLifeActivity=()=>true;commit();}",saved)
        button(page,"前往白河港").click()
        button(page,"開始旅行").click()
        page.evaluate("advanceLifeActivity(60)")
        expect(page.locator("#page-tabs [data-tab=town]")).to_have_text("道路")
        open_tab(page,"self")
        expect(gear).to_contain_text("活動進行中，僅可查看")
        open_tab(page,"town")
        outside=page.locator("#outside-panel")
        expect(outside).to_contain_text("還沒有在這裡發現小徑。")
        expect(page.locator("#page-town #local-people")).to_contain_text("途中相遇")
        expect(page.locator("#page-people #local-people")).to_have_count(0)
        expect(page.locator(".goods-market-row")).to_have_count(0)
        expect(page.get_by_text("當地委託",exact=True)).to_have_count(0)
        # On the road only the to-do section appears, above the people met on the way.
        expect(page.locator("#quest-board")).to_have_count(0)
        expect(page.locator("#page-town #todo")).to_have_count(1)
        assert page.evaluate("(()=>{const t=document.querySelector('#page-town #todo'),p=document.querySelector('#page-town #local-people');return !!(t.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING)})()")
        assert "林地" not in outside.inner_text()
        page.evaluate("advanceLifeActivity(180)")
        page.evaluate("()=>{stopRoadTravel();commit();}")
        expect(outside).to_contain_text("通往林地")
        expect(outside).to_contain_text("還沒去過")
        shots("road","town")
        button(page,"前往林地").click()
        page.evaluate("advanceLifeActivity(10)")
        expect(outside.locator("h2")).to_have_text("小徑上")
        page.evaluate("advanceLifeActivity(999)")
        expect(outside.locator("h2")).to_have_text("林地")
        expect(page.locator("#page-tabs [data-tab=town]")).to_have_text("場所")
        # Only observed resources, own sightings and discovered trails; each trail once.
        text=outside.inner_text()
        known=page.evaluate("Object.keys(s.player.placeKnowledge.resources).filter(r=>resourceById(r).scope==='woodland').length")
        trails=page.evaluate("s.player.placeKnowledge.routes.map(localLinkById).filter(l=>l&&[l.a,l.b].some(e=>e.placeId==='woodland')).length")
        assert known and trails and outside.locator(".row").count()==known+trails,text
        assert "盜匪情報" not in text and "洞穴" not in text
        assert page.evaluate("validRelease(s)") and state(page)==storage(page)
        # Synthetic sighting: the page reports the player's own observation, including an empty one.
        page.evaluate("()=>{s.player.banditSeen={woodland:{id:7,observedAt:s.worldMinute}};render();}")
        expect(outside).to_contain_text("發現盜匪群體 #7")
        page.evaluate("()=>{s.player.banditSeen.woodland.id=null;render();}")
        expect(outside).to_contain_text("沒有發現盜匪")
        expect(button(page,"承接受聘搜索")).to_have_count(1)
        # Someone at the same place appears here, with trade, and leaves the list of people elsewhere.
        met=page.evaluate("""()=>{delete s.player.banditSeen;const n=s.npcs.find(n=>!isVisitor(n));delete n.npcActivity;n.npcLocal=structuredClone(s.playerLocal);render();return n.id;}""")
        assert people("#page-town #local-people")==[met] and met not in people("#world-people")
        expect(page.locator("#local-people .local-person-actions button").first).to_have_text("交易")
        shots("place","town")
        assert not errors,errors
        passed("town, people, own, road and place pages: no repeated money or people, duty reasons, equipment entry, known places only")
    except Exception:
        page.screenshot(path=OUT/"page-content-failure.png",full_page=True)
        raise
    finally:
        browser.close()


def journey_diary_checks(p):
    """Goals, recap and surveys of the released game, including a save from before they existed."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    goals,recap=page.locator("#diary-goals"),page.locator("#diary-recap")
    def view(key):
        open_tab(page,"diary")
        page.locator(f'[data-diary-view="{key}"]').click()
        assert page.locator("[data-diary]:visible").evaluate_all("e=>e.map(x=>x.dataset.diary)")==[key]
        assert page.locator('[data-diary-view][aria-pressed="true"]').get_attribute("data-diary-view")==key
    def shots(name):
        for width,height,theme,size in ((1280,800,"paper","normal"),(390,760,"paper","normal"),(320,640,"night","large")):
            page.set_viewport_size({"width":width,"height":height})
            page.evaluate("([t,s])=>{setDisplay('theme',t);setDisplay('size',s)}",[theme,size])
            page.wait_for_function("n=>document.querySelectorAll('.page:not([hidden])').length===n",arg=2 if width>820 else 1)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(name,width)
            page.screenshot(path=OUT/f"diary-{name}-{width}.png",full_page=True)
        page.evaluate("()=>{setDisplay('theme','paper');setDisplay('size','normal')}")
        page.set_viewport_size({"width":1280,"height":800})
    try:
        page.goto(LIVE_HTML.as_uri())
        start(page)
        view("goals")
        expect(goals.locator(".goal")).to_have_count(10)
        expect(goals.locator(".goal-stamp.done")).to_have_count(0)
        assert "野外場所" in goals.inner_text() and "洞穴" not in goals.inner_text()
        view("recap")
        expect(recap).to_contain_text("還沒有完成的旅程目標")
        assert "*" not in recap.inner_text()
        shots("new")
        # Finish a real job; the open page follows the running activity, and views do not touch the journey.
        view("goals")
        page.evaluate("()=>{for(const n of s.npcs){n.food=20;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}if(!startLifeActivity('work'))throw Error('work');advanceLifeActivity(s.playerActivity.duration-1,true);}")
        page.evaluate("()=>{advanceLifeActivity(1);}")
        work=goals.locator(".goal").filter(has_text="第一次打零工")
        expect(work).to_contain_text("第 1 日完成")
        expect(goals.locator(".goal-stamp.done")).to_have_count(1)
        before=state(page)
        for key in ("log","goals","recap","log"):
            view(key)
        assert state(page)==before==storage(page)
        expect(page.locator("#journey-journal .log").get_by_text("手札蓋上「零工」印章",exact=False)).to_be_visible()
        page.reload()
        assert state(page)==before
        # Surveys at a wild place, shown where the traveller stands.
        page.evaluate("""()=>{
            playLifeActivity=()=>true;dismissActivityResult();
            const id=placeDefinitions.find(p=>p.kind==='site').id;observePlace(s,s.player,id);s.playerLocal={placeId:id};
            for(const l of localLinks)if([l.a,l.b].some(e=>e.placeId===id))discoverLink(s,s.player,l);
            commit();}""")
        survey=page.locator("#survey-record")
        expect(survey).to_contain_text("還沒有在這裡探索過")
        assert "更新前" not in survey.inner_text()
        page.evaluate("""()=>{const keep=CONFIG.placeExploration.activeChance;
            for(let i=0;i<6;i++){CONFIG.placeExploration.activeChance=i===3?1:0;s.player.satiety=s.player.stamina=6000;if(!startLifeActivity('explore',60))throw Error('explore');advanceLifeActivity(60);dismissActivityResult();}
            CONFIG.placeExploration.activeChance=keep;}""")
        assert page.evaluate("validRelease(s)")
        expect(survey).to_contain_text("共 6 次")
        expect(survey.locator(".row")).to_have_count(5)
        assert "項新發現" in survey.locator(".row").nth(2).inner_text()
        open_tab(page,"town")
        shots("survey")
        # A save from before the diary keeps everything and says where its tallies begin.
        old=state(page)
        old.pop("chronicle")
        page.evaluate("x=>{localStorage.setItem(KEY,JSON.stringify(x))}",old)
        page.reload()
        opened=state(page)
        assert opened.pop("chronicle")["stamps"]=={"wild":0} and opened==old
        view("goals")
        expect(goals.locator(".goal").filter(has_text="走進野外場所")).to_contain_text("更新前已達成")
        view("recap")
        expect(recap).to_contain_text("更新後開始累計")
        shots("older-save")
        open_tab(page,"town")
        expect(survey).to_contain_text("更新前的探索沒有留下紀錄")
        # Every stamp at once, with a long name.
        page.evaluate("()=>{s.player.name='長名稱'.repeat(8);for(const [i,g] of JOURNEY_GOALS.entries())s.chronicle.stamps[g.id]=i%2?s.day:0;for(const p of placeDefinitions)observePlace(s,s.player,p.id);render();}")
        view("goals")
        expect(goals.locator(".goal-stamp.done")).to_have_count(10)
        shots("goals-full")
        view("recap")
        expect(recap.get_by_role("img",name="走遍五城",exact=True)).to_be_visible()
        shots("recap-full")
        # A new journey starts with an empty page.
        button(page,"新旅程").click()
        page.locator("#name").fill("第二位旅人")
        button(page,"踏上旅途").click()
        assert state(page)["chronicle"]["stamps"]=={}
        expect(page.locator("#diary-log")).to_have_count(1)
        assert page.evaluate("diaryView")=="log"
        assert not errors,errors
        passed("journey goals, stamps, recap, survey records, older v6 save, reload and new journey")
    except Exception:
        page.screenshot(path=OUT/"diary-failure.png",full_page=True)
        raise
    finally:
        browser.close()


def rumor_ui_checks(p):
    """Asking in town and talking to people with real clicks, the rumors page, and an older save."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    rumors,reply=page.locator("#rumors"),page.locator(".rumor-reply")
    def shots(name):
        for width,height,theme,size in ((1280,800,"paper","normal"),(390,760,"paper","normal"),(320,640,"night","large")):
            page.set_viewport_size({"width":width,"height":height})
            page.evaluate("([t,s])=>{setDisplay('theme',t);setDisplay('size',s)}",[theme,size])
            page.wait_for_function("n=>document.querySelectorAll('.page:not([hidden])').length===n",arg=2 if width>820 else 1)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(name,width)
            page.screenshot(path=OUT/f"rumors-{name}-{width}.png",full_page=True)
        page.evaluate("()=>{setDisplay('theme','paper');setDisplay('size','normal')}")
        page.set_viewport_size({"width":1280,"height":800})
    def view():
        open_tab(page,"diary")
        page.locator('[data-diary-view="rumors"]').click()
        expect(rumors).to_be_visible()
    try:
        page.goto(LIVE_HTML.as_uri())
        start(page)
        page.evaluate("""()=>{s.player.food=30;const n=s.npcs.find(n=>n.role==='merchant');n.loc=s.player.loc;delete n.npcActivity;delete n.npcLocal;n.food=40;
            for(const x of s.npcs){x.food=40;x.stamina=6000;startNpcActivity(x,'wait','unknown',20000);}
            observePlace(s,n,'town-'+n.loc);n.placeKnowledge.places['cave-inner']={located:true,visited:true,observedAt:0};n.banditSeen={'cave-inner':{id:s.banditState.groups[0].id,observedAt:0}};window.MET=n.id;commit();}""")
        # Town: the answer appears beside the button and in the journal, thirty minutes later.
        open_tab(page,"town")
        before=state(page)["worldMinute"]
        ask=page.locator('button[onclick="askTown()"]')
        ask.click()
        assert state(page)["worldMinute"]==before+30 and state(page)==storage(page)
        expect(reply).to_be_visible()
        assert page.evaluate("s.log[0].m.startsWith('journal.rumor-')")
        shots("town")
        # A person: names the place they saw, which is marked without a route.
        open_tab(page,"people")
        talk=page.locator('#local-people button[onclick="talkTo('+str(page.evaluate("MET"))+')"]')
        talk.click()
        assert state(page)["worldMinute"]==before+40
        expect(reply).to_contain_text("洞穴深處")
        assert state(page)["player"]["placeKnowledge"]["places"]["cave-inner"]=={"located":True,"visited":False,"observedAt":None}
        shots("person")
        view()
        expect(rumors.locator(".rumor-group").filter(has_text="洞穴深處")).to_have_count(1)
        assert "#" not in rumors.inner_text()
        rumors.locator(".person-name").first.click()
        expect(page.locator("#person-dialog")).to_be_visible()
        page.keyboard.press("Escape")
        # During an activity nobody can be asked.
        page.evaluate("()=>{playLifeActivity=()=>true;startLifeActivity('wait',60);render();}")
        open_tab(page,"town")
        expect(ask).to_be_disabled()
        page.evaluate("()=>{advanceLifeActivity(60);dismissActivityResult();}")
        # Met on the road: the hint to trade first, then the meeting ends.
        page.evaluate("""()=>{const n=s.npcs.find(n=>n.id===MET);
            delete n.npcActivity;if(!startNpcTravel(n,1,'seek-chance',{mode:'steady'}))throw Error('npc travel');
            if(!startLifeActivity('travel',480,{mode:'time'},1,'steady'))throw Error('travel');advanceLifeActivity(60);if(!parkPlayerRoad())throw Error('park');
            n.npcActivity.road.distance=s.playerRoad.road.distance;refreshRoadEta(n);if(!validNpcLife(s))throw Error('npc');
            s.roadContacts=[{a:s.player.id,b:n.id,roadId:s.playerRoad.road.roadId,range:ROAD_UNIT,at:s.worldMinute,status:'open'}];render();}""")
        open_tab(page,"town")
        expect(page.locator(".rumor-hint")).to_be_visible()
        shots("road")
        talk.click()
        assert page.evaluate("!playerRoadContacts().length&&validRelease(s)")
        view()
        shots("page")
        # A save from before rumors opens with an empty page and can start asking.
        old=state(page)
        for key in ("rumors","publicNews"):
            old.pop(key)
        page.evaluate("x=>{localStorage.setItem(KEY,JSON.stringify(x))}",old)
        page.reload()
        opened=state(page)
        assert opened.pop("rumors")==[] and len(opened.pop("publicNews"))==1 and opened==old
        view()
        shots("older-save")
        assert not errors,errors
        passed("rumors: asking in town, talking in town and on the road, the rumors page and an older save")
    except Exception:
        page.screenshot(path=OUT/"rumors-failure.png",full_page=True)
        raise
    finally:
        browser.close()


def page_question_checks(p):
    """Every question and notice is part of the page, also in an embedded viewer that refuses browser dialogs."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1000,"height":800})
    errors=[];native=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("dialog",lambda d:(native.append(d.message),d.accept()))
    live=LIVE_HTML.read_text(encoding="utf-8")
    frame_html='<iframe id="game" src="/game" style="border:0;width:980px;height:780px" sandbox="allow-scripts allow-same-origin"></iframe>'
    page.route("http://viewer.test/**",lambda r:r.fulfill(content_type="text/html; charset=utf-8",body=live if r.request.url.endswith("/game") else frame_html))
    page.goto("http://viewer.test/")
    frame=page.wait_for_selector("#game").content_frame()
    frame.wait_for_function("typeof newGame==='function'")
    frame.evaluate("()=>{newGame('確認','42');ensureEquipment();commit();}")
    ask=frame.locator("#page-confirm")
    sword=frame.evaluate("s.player.gear.slots.weapon")
    # Town market: refusing keeps the sword, agreeing sells it once.
    frame.evaluate("openEquipmentMarket();marketTab(1)")
    sell=frame.locator(f"#equipment-market button[onclick=\"runMarketGearAction('sell',{sword})\"]")
    before=frame.evaluate("JSON.stringify(s)")
    sell.click()
    expect(ask).to_contain_text("已裝備的短劍")
    expect(ask.get_by_role("button",name="取消",exact=True)).to_be_focused()
    page.screenshot(path=OUT/"page-confirm.png")
    ask.get_by_role("button",name="取消",exact=True).click()
    playwright_expect(ask).to_have_count(0)
    assert frame.evaluate("JSON.stringify(s)")==before
    sell.click();page.keyboard.press("Escape")
    playwright_expect(ask).to_have_count(0)
    assert frame.evaluate("JSON.stringify(s)")==before
    value=frame.evaluate("id=>Equipment.sellPrice(s.player.gear.items.find(i=>i.id===id))",sword)
    gold=frame.evaluate("s.player.gold")
    sell.click();ask.get_by_role("button",name="確定",exact=True).click()
    playwright_expect(sell).to_have_count(0)
    assert frame.evaluate("[s.player.gold,s.player.gear.slots.weapon,confirmedMessages.length]")==[gold+value,None,0]
    expect(frame.locator("#equipment-market")).to_be_visible()
    # A market without money says so instead of offering a button that does nothing.
    frame.evaluate("""saved=>{document.getElementById('person-dialog').close();installJourney(JSON.parse(saved));
        s.economy.accounts[0].gold-=1;s.economy.accounts[s.player.loc].gold=0;commit();openEquipmentMarket();marketTab(1);}""",before)
    expect(sell).to_be_disabled()
    expect(sell.locator("xpath=../..")).to_contain_text("市集收購資金不足")
    # Person to person: the same question, the same result.
    person=frame.evaluate("""saved=>{document.getElementById('person-dialog').close();installJourney(JSON.parse(saved));
        const id=s.player.gear.slots.weapon;
        for(const n of s.npcs){if(!personPair(n,s.player))continue;n.gear.items=n.gear.items.filter(i=>Equipment.types[i.type].slot!=='weapon');n.gear.slots.weapon=null;n.gold+=300;n.food=30;
            if(personGearQuote(s.player,n,id,'bid')){commit();openPerson(n.id);openPersonTrade(n.id);return n.id;}}
        return null;}""",before)
    assert person is not None
    offer=frame.locator(f".person-trade-row[data-trade-side=sell][data-trade-kind=gear][data-trade-id='{sword}']")
    expect(offer).to_contain_text("已裝備")
    offer.get_by_role("button",name="出售",exact=True).click()
    expect(ask).to_contain_text("已裝備的短劍")
    gold=frame.evaluate("s.player.gold")
    ask.get_by_role("button",name="確定",exact=True).click()
    playwright_expect(offer).to_have_count(0)
    assert frame.evaluate("s.player.gold")>gold and frame.evaluate("s.player.gear.slots.weapon") is None
    assert frame.evaluate("([id,i])=>s.npcs.find(n=>n.id===id).gear.items.some(x=>x.id===i)",[person,sword])
    frame.evaluate("document.getElementById('person-dialog').close()")
    # A carriage stopped at the woodland entrance: the button, the map symbol,
    # the mode list, turning back and a long activity all ask, then really happen.
    frame.evaluate("""()=>{newGame('馬車','42');s.player.gold=300;s.player.food=30;s.player.loc=1;observePlace(s,s.player,'town-1');reconcileLifeProgress();
        for(const l of localLinks)if(!s.player.placeKnowledge.routes.includes(l.id))discoverLink(s,s.player,l);
        for(const g of s.banditState.groups.slice())while(banditGroupById(s,g.id))loseBanditStrength(s,g.id);
        const e=townRoadEntrances().find(e=>e.town===0);
        if(!startLifeActivity('travel',480,{mode:'time'},0,'carriage','avoid',null,null,e.id))throw Error('carriage');
        for(let k=0;s.playerActivity&&k<400;k++)advanceLifeActivity(30);commit();
        if(s.playerRoad?.road.mode!=='carriage')throw Error('not stopped');window.stopped=JSON.stringify(s);}""")
    again=lambda:frame.evaluate("()=>{installJourney(JSON.parse(window.stopped));}")
    yes=lambda text:(expect(ask).to_contain_text(text),ask.get_by_role("button",name="確定",exact=True).click(),playwright_expect(ask).to_have_count(0))
    again();frame.get_by_role("button",name="前往林地",exact=True).click()
    page.screenshot(path=OUT/"page-confirm-carriage.png")
    yes("提前下車");assert frame.evaluate("s.playerActivity?.kind")=="localTravel" and not frame.evaluate("!!s.playerRoad")
    again();symbol=frame.get_by_role("button",name="在地圖上前往林地",exact=True)
    symbol.focus();page.keyboard.press("Enter");yes("提前下車");assert frame.evaluate("s.playerActivity?.kind")=="localTravel"
    again();frame.get_by_label("移動方式",exact=True).select_option("steady")
    expect(ask).to_contain_text("改為徒步");ask.get_by_role("button",name="取消",exact=True).click()
    expect(frame.get_by_label("移動方式",exact=True)).to_have_value("carriage")
    frame.get_by_label("移動方式",exact=True).select_option("steady")
    yes("改為徒步");assert frame.evaluate("[s.playerRoad.road.mode,!!s.playerRoad.carriage]")==["steady",False]
    again();frame.get_by_role("button",name=re.compile("^回頭前往")).click()
    yes("馬車折返追加");assert frame.evaluate("[s.playerActivity?.kind,s.playerActivity?.to]")==["travel",1]
    # Without the extra fare the button says so instead of doing nothing.
    again();frame.evaluate("s.player.gold=0;render()")
    expect(frame.get_by_role("button",name=re.compile("^回頭前往"))).to_be_disabled()
    expect(frame.locator("#road-navigation")).to_contain_text("車資不足")
    again();frame.locator("#life-actions .life-main").filter(has_text="等待").click()
    yes("短停額度");assert frame.evaluate("s.playerActivity?.kind")=="wait" and not frame.evaluate("!!s.playerRoad?.carriage")
    # Time stands still while the question to end an activity is open.
    frame.evaluate("()=>{newGame('暫停','42');s.player.food=30;commit();runLifeActivity('wait',1440);}")
    frame.locator("button[onclick='endWaitActivity()']").click()
    expect(ask).to_contain_text("結束目前活動")
    minute=frame.evaluate("s.worldMinute");page.wait_for_timeout(400)
    assert frame.evaluate("s.worldMinute")==minute
    ask.get_by_role("button",name="取消",exact=True).click()
    frame.wait_for_function("m=>s.worldMinute>m",arg=minute)
    frame.locator("button[onclick='endWaitActivity()']").click();yes("結束目前活動")
    assert frame.evaluate("!s.playerActivity")
    # Notices are page dialogs too: an unreadable save changes nothing.
    open_tab(frame,"set");kept=frame.evaluate("JSON.stringify(s)")
    with page.expect_file_chooser() as fc:
        button(frame,"匯入").click()
    broken=OUT/"page-notice-import.json";broken.write_text("{}",encoding="utf-8");fc.value.set_files(broken)
    expect(ask).to_contain_text("存檔無法讀取或格式不符")
    expect(ask.get_by_role("button")).to_have_count(1)
    page.screenshot(path=OUT/"page-notice.png")
    ask.get_by_role("button",name="知道了",exact=True).click();playwright_expect(ask).to_have_count(0)
    assert frame.evaluate("JSON.stringify(s)")==kept
    good=OUT/"page-question-import.json";good.write_text(kept,encoding="utf-8");frame.evaluate("()=>{s.player.name='之後';commit();}")
    with page.expect_file_chooser() as fc:
        button(frame,"匯入").click()
    fc.value.set_files(good);yes("匯入存檔取代")
    assert frame.evaluate("JSON.stringify(s)")==kept
    broken.unlink();good.unlink()
    # Every other confirmation uses the same question, such as starting over.
    frame.evaluate("()=>{clearLifePlayback();newGame('結束','42');commit();}")
    frame.evaluate("""()=>{const b=document.createElement('button');b.id='reset-probe';b.setAttribute('onclick','resetGame()');document.getElementById('app').append(b);b.click();}""")
    expect(ask).to_contain_text("建立新旅程")
    ask.get_by_role("button",name="確定",exact=True).click()
    assert frame.evaluate("s===null")
    assert not native and not errors,(native,errors)
    browser.close()
    passed("Page questions and notices: gear sale in market and person trade, refusal, poor market, leaving a carriage, paused time, import, new journey")

def resource_observation_ui_checks(p):
    """At a known special point the player checks it on purpose, and plans only with what they last saw."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    page.goto(LIVE_HTML.as_uri())
    start(page,42)
    page.evaluate("""()=>{s.player.food=30;for(const l of localLinks)if(!s.player.placeKnowledge.routes.includes(l.id))discoverLink(s,s.player,l);
        s.playerLocal={placeId:'woodland'};observePlace(s,s.player,'woodland');reconcileLifeProgress();commit();}""")
    check=page.get_by_role("button",name="查看特殊點",exact=True)
    playwright_expect(check).to_have_count(0)
    page.evaluate("()=>{discoverResource(s,s.player,resourceById('point-woodland-herb'));s.worldMinute+=1;s.placeState.stocks['point-woodland-herb']=1;commit();}")
    expect(check).to_contain_text("1 分鐘")
    page.get_by_role("button",name="調整採集藥草",exact=True).click()
    target=page.get_by_label("採集目標",exact=True)
    expect(target).to_contain_text("隱蔽藥草點（上次看到充足")
    target.select_option("point-woodland-herb")
    expect(page.locator("#life-estimate")).to_contain_text("上次看到充足")
    # An empty point may have regrown by the next day; the button still reports what was seen, like the list.
    page.evaluate("""()=>{rememberLifeAdjustment(lifeAdjust);const r=s.player.placeKnowledge.resources['point-woodland-herb'];
        window.seen={...r,minute:s.worldMinute};r.condition='depleted';s.worldMinute+=1440;s.day=worldDayAt(s.worldMinute);render();}""")
    expect(target).to_contain_text("上次看到暫無")
    herb=page.locator("#life-actions .life-main").filter(has_text="隱蔽藥草點")
    expect(herb.locator(".resource-condition")).to_have_text("上次暫無，可能已恢復")
    for width in (1280,390,320):
        page.set_viewport_size({"width":width,"height":800})
        assert page.locator("#life-actions").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        page.locator("#life-actions").screenshot(path=OUT/f"special-point-empty-{width}.png")
    page.set_viewport_size({"width":1280,"height":800})
    page.evaluate("()=>{const {minute,...r}=window.seen;s.player.placeKnowledge.resources['point-woodland-herb']=r;s.worldMinute=minute;s.day=worldDayAt(minute);localStorage.removeItem(LIFE_ADJUST_PREF_KEY);lifeAdjustPrefs={};render();}")
    page.get_by_role("button",name="調整採集藥草",exact=True).click()
    page.get_by_role("button",name="調整探索",exact=True).click()
    stop=page.get_by_label("停止方式",exact=True)
    stop.select_option("condition")
    expect(stop).to_contain_text("已確認所有已知特殊點")
    expect(page.locator("#life-estimate")).to_contain_text("預估 1 分鐘")
    for width in (1280,390,320):
        page.set_viewport_size({"width":width,"height":800})
        assert page.locator("#life-actions").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        page.locator("#life-actions").screenshot(path=OUT/f"special-point-{width}.png")
    page.set_viewport_size({"width":1280,"height":800})
    minute=page.evaluate("s.worldMinute")
    check.click()
    page.wait_for_function("!!s.activityResult")
    result=page.get_by_label("活動結果",exact=True)
    expect(result).to_contain_text("隱蔽藥草點（藥草）稀少")
    assert page.evaluate("s.worldMinute")==minute+1
    page.screenshot(path=OUT/"special-point-checked.png")
    before=state(page);page.reload()
    assert state(page)==storage(page)==before
    assert not errors,errors
    browser.close()
    passed("Known special point: checked on purpose, last sight in planning, search stop condition")

def playtest_fix_ui_checks(p):
    """Close-up map is named and can be widened; standing at an entrance says so; gathering shows the known condition."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    page.goto(LIVE_HTML.as_uri())
    start(page,42)
    nav=page.locator("#road-navigation")
    heading=nav.locator("h2")
    card=lambda name:page.locator("#life-actions .life-main").filter(has_text=name)
    expect(heading).to_have_text("世界地圖")
    playwright_expect(nav.get_by_role("button",name="看全圖",exact=True)).to_have_count(0)
    # In town: the ordinary resource shows what the traveller sees now, and only scarcity is highlighted.
    expect(card("採集糧食").locator(".resource-condition")).to_have_text("充足")
    playwright_expect(card("採集糧食").locator(".resource-condition.alert")).to_have_count(0)
    page.evaluate("""()=>{const d=resourceDefinitions.find(d=>d.scope==='town-0'&&d.kind==='food');window.before=s.placeState.stocks[d.id];
        for(let i=before;i>0&&resourceCondition(s,d.id)!=='scarce';i--)s.placeState.stocks[d.id]=i;commit();}""")
    expect(card("採集糧食").locator(".resource-condition.alert")).to_have_text("稀少")
    page.locator("#life-actions").screenshot(path=OUT/"gather-condition.png")
    # Towns offer no hunt; a full-health herb stays with its reason because that can change.
    names=lambda:page.evaluate("[...document.querySelectorAll('#life-actions .life-main')].map(e=>e.getAttribute('aria-label'))")
    assert not [n for n in names() if "討伐" in n],names()
    assert [n for n in names() if "打零工" in n] and [n for n in names() if "旅館" in n]
    expect(card("使用藥草")).to_be_disabled()
    expect(card("使用藥草")).to_contain_text("生命已滿")
    # Stop exactly at the woodland entrance.
    page.evaluate("""()=>{CONFIG.world.travelEncounterPerDanger=0;CONFIG.placeExploration.passiveChance=0;CONFIG.visitor.maxActive=0;
        s.player.food=30;discoverLink(s,s.player,localLinkById('path-woodland-entry'));commit();}""")
    page.evaluate("()=>{playLifeActivity=()=>true;openRoadDeparture(1,'path-woodland-entry')}")
    button(page,"開始旅行").click()
    page.evaluate("()=>{for(let i=0;i<40&&s.playerActivity;i++)advanceLifeActivity(60);render();}")
    assert page.evaluate("!!s.playerRoad&&playerTrip().road.distance===240*ROAD_UNIT"),page.evaluate("JSON.stringify([s.playerRoad,s.playerActivity])")
    assert not [n for n in names() if any(x in n for x in ("討伐","打零工","旅館"))],names()
    for name in ("探索","一般休息","等待","使用藥草"):
        expect(card(name)).to_have_count(1)
    before=state(page)
    expect(heading).to_have_text("附近地圖")
    entry=page.locator('#road-map [data-map="entry-path-woodland-entry"]')
    expect(entry).to_have_attribute("aria-label","查看林地入口")
    for press in ("Enter"," "):
        entry.focus();page.keyboard.press(press)
        expect(page.locator("#map-route")).to_have_text("你現在就在林地入口。")
    # Widening is display only and keeps keyboard focus on the same control.
    toggle=nav.get_by_role("button",name=re.compile("^看(全圖|附近)$"))
    toggle.focus();page.keyboard.press("Enter")
    expect(heading).to_have_text("世界地圖")
    expect(page.locator("#road-map")).to_have_attribute("viewBox","20 0 770 430")
    expect(toggle).to_have_text("看附近")
    assert page.evaluate("document.activeElement.textContent")=="看附近"
    for width in (1280,390,320):
        page.set_viewport_size({"width":width,"height":800})
        assert nav.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        nav.screenshot(path=OUT/f"whole-map-{width}.png")
    toggle.click()
    expect(heading).to_have_text("附近地圖")
    assert page.locator("#road-map.zoom").count()==1
    nav.screenshot(path=OUT/"close-up-320.png")
    assert state(page)==before
    # A special point only reports the last sight, even after its stock changed.
    page.set_viewport_size({"width":1280,"height":800})
    page.evaluate("""()=>{s.playerLocal={placeId:'woodland'};delete s.playerRoad;observePlace(s,s.player,'woodland');discoverResource(s,s.player,resourceById('point-woodland-herb'));
        s.placeState.stocks['point-woodland-herb']=1;localStorage.setItem(LIFE_ADJUST_PREF_KEY,JSON.stringify({herb:{...readLifeAdjustment('herb'),resourceId:'point-woodland-herb'}}));render();}""")
    expect(card("採集藥草").locator(".resource-condition")).to_have_text("上次充足")
    # The hunt appears once the traveller has found bandits at the site itself.
    playwright_expect(card("討伐匪徒")).to_have_count(0)
    page.evaluate("""()=>{const g=s.banditState.groups[0],place=BANDIT_SITES[g.site].placeId;s.playerLocal={placeId:place};observePlace(s,s.player,place);
        (s.player.banditSeen??={})[place]={id:g.id,observedAt:s.worldMinute};render();}""")
    expect(card("討伐匪徒")).to_be_enabled()
    assert not errors,errors
    browser.close()
    passed("Playtest fixes: close-up map heading and whole view, standing at an entrance, known resource condition on gathering")

def journey_stress_checks(p):
    """Keyboard-only play keeps its place; long names and full lists fit narrow phones."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    focused=lambda:page.evaluate("document.activeElement===document.body?null:(document.activeElement.getAttribute('aria-label')||document.activeElement.textContent).trim()")
    def tab_to(name):
        for _ in range(80):
            page.keyboard.press("Tab")
            if focused()==name:
                return
        raise AssertionError("Tab does not reach "+name)
    uncovered="""()=>{const e=document.activeElement,r=e.getBoundingClientRect();
        return [.2,.8].every(f=>e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height*f)));}"""
    try:
        page.goto(LIVE_HTML.as_uri())
        start(page,42)
        for width in (1280,390):
            page.set_viewport_size({"width":width,"height":740})
            page.evaluate("setTab('trip')")
            tab_to("等待")
            page.keyboard.press("Enter")
            page.wait_for_function("s.playerActivity?.state==='running'")
            tab_to("略過進度")
            page.keyboard.press("Enter")
            page.wait_for_function("!s.playerActivity")
            assert focused()=="等待" and page.evaluate(uncovered),(width,focused())
            # The same holds when the activity ends by itself.
            page.keyboard.press("Enter")
            page.wait_for_function("!!s.playerActivity")
            page.wait_for_function("!s.playerActivity")
            assert focused()=="等待" and page.evaluate(uncovered),(width,focused())
            tab_to("收起結果")
            page.keyboard.press("Enter")
            assert focused()=="等待",(width,focused())
            tab_to("前往白河港")
            page.keyboard.press("Enter")
            expect(button(page,"開始旅行")).to_be_visible()
            tab_to("取消")
            page.keyboard.press("Enter")
            expect(button(page,"開始旅行")).to_have_count(0)
            assert focused()=="前往白河港",(width,focused())
            # A mouse or touch player is left alone.
            button(page,"等待").click()
            button(page,"略過進度").click()
            page.wait_for_function("!s.playerActivity")
            assert focused() is None,(width,focused())
            button(page,"收起結果").click()
        passed("keyboard play returns to the control used, also after the activity ends by itself, clear of the fixed bars")
        # Synthetic display fixture: every list at or above its limit, never saved.
        page.evaluate("""()=>{
            const p=s.player,long='長名稱'.repeat(8);p.name=long;
            for(const q of s.quests.filter(q=>q.from===p.loc&&q.status==='open').slice(0,CONFIG.questLimit??3))accept(q.id);
            const g=p.gear.items[0];for(const type of Object.keys(Equipment.types))for(let i=0;i<5;i++)p.gear.items.push({...g,id:900+p.gear.items.length,type});
            for(const n of s.npcs){n.followed=true;n.gear.items.push({...g,id:800+n.id,type:'labortool' in Equipment.types?'labortool':Object.keys(Equipment.types).at(-1)});}
            s.dormantVisitors=Array.from({length:CONFIG.visitor.maxRetained},(_,i)=>({...structuredClone(s.npcs[i%s.npcs.length]),id:5000+i,visitorUntil:s.day,followed:true}));
            for(let i=0;i<90;i++)pushJournal({day:s.day,t:long+'在漫長旅程中的第 '+i+' 則紀錄',category:'player'});
            p.gold=99999999;render();
        }""")
        for width in (1280,985,830,390,320):
            page.set_viewport_size({"width":width,"height":740})
            for size in ("normal","large"):
                page.evaluate("z=>setDisplay('size',z)",size)
                page.evaluate("setTab('trip')")
                # Action names stay on one line however narrow the facing page is.
                grid=page.evaluate("""()=>{const g=document.querySelector('.life-actions-grid');return {
                    columns:getComputedStyle(g).gridTemplateColumns.split(' ').length,
                    wrapped:[...g.querySelectorAll('.life-main strong')].filter(e=>e.getBoundingClientRect().height>parseFloat(getComputedStyle(e).fontSize)*1.3*1.5*(document.documentElement.dataset.size==='large'?1.12:1)).map(e=>e.textContent)};}""")
                assert grid["columns"]>=2 and not grid["wrapped"],(width,size,grid)
                page.locator("#life-actions").screenshot(path=OUT/f"journey-actions-{size}-{width}.png")
                for key in ("trip","town","people","self","diary"):
                    page.evaluate("k=>setTab(k)",key)
                    wide=page.evaluate("""()=>[document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.page:not([hidden]) button')].filter(b=>b.getClientRects().length&&b.scrollWidth>b.clientWidth+1).map(b=>b.textContent)]""")
                    assert wide[0]<=0 and len(wide)==1,(width,size,key,wide)
                    if width!=390:
                        page.screenshot(path=OUT/f"journey-stress-{key}-{size}-{width}.png")
                for person in (0,page.evaluate("s.npcs[0].id")):
                    page.evaluate("id=>openPerson(id||s.player.id)",person)
                    tabs=page.locator("#person-dialog [role=tab]")
                    for i in range(tabs.count()):
                        tabs.nth(i).click()
                        bad=page.evaluate("""()=>{
                            const d=document.querySelector('#person-dialog'),r=document.createRange(),out=[];
                            for(const b of d.querySelectorAll('[role=tab]')){r.selectNodeContents(b);const t=r.getBoundingClientRect(),q=b.getBoundingClientRect();if(t.left<q.left||t.right>q.right)out.push(b.textContent);}
                            for(const e of d.querySelectorAll('.inventory-row .inventory-effect')){
                                if(!e.getClientRects().length)continue;r.selectNodeContents(e);const t=r.getBoundingClientRect(),v=e.nextElementSibling;
                                const w=document.createRange();w.selectNodeContents(v);if(t.right>w.getBoundingClientRect().left||t.height>parseFloat(getComputedStyle(e).lineHeight)*1.6*(innerWidth<=360?1.12:2.3))out.push(e.textContent);}
                            return [d.scrollWidth-d.clientWidth,...new Set(out)];}""")
                        assert bad[0]<=0 and len(bad)==1,(width,size,person,i,bad)
                        if width==320 and size=="large":
                            page.screenshot(path=OUT/f"journey-stress-person-{person}-{i}.png")
                    page.evaluate("closePerson()")
        assert not errors,errors
        passed("long names, full rosters, packs, journals and action names at five widths and both text sizes")
    finally:
        browser.close()

def language_checks(p):
    """The language switch on the title page and in the settings, and the language a new player starts in."""
    browser=p.chromium.launch()
    errors,dialogs=[],{"accept":True,"messages":[]}
    pref=lambda page:page.evaluate("JSON.parse(localStorage.getItem('wanderer_ui_pref_v1'))?.lang")
    shown=lambda page:page.evaluate("[document.documentElement.lang,document.title]")
    chinese,english=["zh-Hant","旅人紀事"],["en","Traveler’s Chronicle"]
    try:
        for locale,expected in (("zh-TW",chinese),("zh-CN",chinese),("en-US",english),("ja-JP",english)):
            page=browser.new_page(locale=locale,viewport={"width":390,"height":760})
            page.goto(LIVE_HTML.as_uri())
            assert shown(page)==expected,(locale,shown(page))
            page.close()
        page=browser.new_page(locale="en-US",viewport={"width":320,"height":760})
        attach(page,errors,dialogs)
        page.goto(LIVE_HTML.as_uri())
        page.locator("#name").fill("Ada")
        page.locator("#title-advanced summary").click()
        page.locator("#seed").fill("42")
        page.get_by_role("button",name="中文",exact=True).click()
        assert shown(page)==chinese and pref(page)=="zh-Hant"
        assert page.locator("#name").input_value()=="Ada" and page.locator("#seed").input_value()=="42"
        assert page.evaluate("document.activeElement.dataset.lang")=="zh-Hant"
        page.reload()
        assert shown(page)==chinese
        page.get_by_role("button",name="English",exact=True).click()
        page.locator("#name").fill("Ada")
        page.get_by_role("button",name="Set Out",exact=True).click()
        before=state(page)
        page.evaluate("setTab('set')")
        for name,expected in (("中文",chinese),("English",english)):
            page.locator("#settings-panel").get_by_role("button",name=name,exact=True).click()
            assert shown(page)==expected and state(page)==before
            assert page.evaluate("document.activeElement.dataset.lang")==expected[0]
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.reload()
        assert shown(page)==english and state(page)==before
        assert not errors,errors
        passed("language switch: first language, title page, settings, reload and an unchanged save")
    finally:
        browser.close()

def book_shell_checks(p):
    """Tabs, settings and colours of the book layout, on the released game."""
    browser=p.chromium.launch()
    page=browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors,dialogs=[],{"accept":True,"messages":[]}
    attach(page,errors,dialogs)
    shown=lambda:page.locator(".page:visible").evaluate_all("e=>e.map(x=>x.dataset.page)")
    current=lambda:page.locator("[data-tab][aria-current=page]").evaluate_all("e=>[...new Set(e.map(x=>x.dataset.tab))]")
    pref=lambda:page.evaluate("JSON.parse(localStorage.getItem('wanderer_ui_pref_v1'))")
    try:
        page.goto(LIVE_HTML.as_uri())
        start(page,42)
        before=state(page)
        assert shown()==["trip","town"] and current()==["town"]
        for key in ("people","self","diary","set","town"):
            open_tab(page,key)
            assert shown()==["trip",key] and current()==[key] and pref()["tab"]==key
        for width in (390,320):
            page.set_viewport_size({"width":width,"height":700})
            for size in ("標準","大"):
                open_tab(page,"set")
                page.get_by_role("button",name=size,exact=True).click()
                for key in ("trip","town","people","self","diary","set"):
                    open_tab(page,key)
                    assert shown()==[key] and current()==[key],(width,size,key)
                    page.evaluate("scrollTo(0,document.documentElement.scrollHeight)")
                    assert page.evaluate("""k=>{
                        const n=document.querySelector('#page-tabs').getBoundingClientRect(),last=document.querySelector('#page-'+k).lastElementChild.getBoundingClientRect();
                        const tabs=[...document.querySelectorAll('#page-tabs button')].map(b=>b.getBoundingClientRect());
                        return document.documentElement.scrollWidth<=innerWidth&&Math.abs(n.bottom-innerHeight)<=1&&last.bottom<=n.top+1&&
                            tabs.length===5&&tabs.every(r=>r.width>=44&&r.height>=40&&r.left>=0&&r.right<=innerWidth+1);
                    }""",key),(width,size,key)
        # Resizing back opens the facing page again; preferences stay outside the save.
        open_tab(page,"trip")
        page.set_viewport_size({"width":1280,"height":800})
        page.wait_for_function("!document.querySelector('#page-town').hidden")
        assert shown()==["trip","town"]
        open_tab(page,"set")
        expect(page.locator("#world-seed")).to_have_text("42")
        paper=page.evaluate("getComputedStyle(document.body).backgroundColor")
        page.get_by_role("button",name="夜間",exact=True).click()
        assert page.evaluate("getComputedStyle(document.body).backgroundColor")!=paper
        page.reload()
        assert pref()==dict(tab="set",theme="night",size="large",lang="zh-Hant",closed=[]) and shown()==["trip","set"]
        for name in ("夜間","大"):
            expect(page.get_by_role("button",name=name,exact=True)).to_have_attribute("aria-pressed","true")
        assert state(page)==storage(page)==before
        for theme in ("night","paper"):
            page.evaluate("t=>setDisplay('theme',t)",theme)
            low=page.evaluate("""()=>{
                const css=getComputedStyle(document.documentElement),lum=n=>{const h=css.getPropertyValue('--'+n).trim().slice(1);
                    const c=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
                const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
                return [...['ink','dim','tag','alert','good'].flatMap(a=>['paper','paper2'].map(b=>[a,b])),['ink','btn'],['ink','sel'],['onseal','seal']].map(([a,b])=>[a,b,ratio(a,b)]).filter(x=>x[2]<4.5);
            }""")
            assert not low,(theme,low)
        page.get_by_role("button",name="標準",exact=True).click()
        passed("book tabs at three widths, large text, colours with readable contrast, and display preferences outside the save")
        # Time keeps running while the player reads another tab.
        page.evaluate("s.player.stamina=1000;s.player.hp=10;commit()")
        button(page,"一般休息").click()
        minutes=[]
        for key in ("people","diary","self"):
            page.locator(f'#page-tabs [data-tab="{key}"]').focus()
            page.keyboard.press("Enter")
            assert shown()==["trip",key]
            at=page.evaluate("s.worldMinute")
            page.wait_for_function("m=>s.worldMinute>m",arg=at)
            minutes.append(at)
        assert minutes==sorted(minutes) and page.evaluate("s.playerActivity?.state")=="running"
        page.wait_for_function("document.querySelector('#player-hud').textContent.includes(s.player.hp+'/'+s.player.maxhp)")
        # The own page adds to the status bar instead of repeating it.
        labels=page.locator("#self-summary .self-values span").all_text_contents()
        assert labels==page.evaluate("['聲望',...DATA.attributeNames,...DATA.skillNames]"),labels
        hud=page.locator("#player-hud").inner_text()
        assert not [x for x in labels if x in hud]
        button(page,"略過進度").click()
        assert state(page)["activityResult"]["outcome"]=="completed"
        expect(page.get_by_label("活動結果")).to_be_visible()
        assert shown()==["trip","self"]
        # Backup stays reachable in a fight; failure and death notices show on every tab.
        page.evaluate("s.battle={hp:8,max:12,atk:2,hunt:true};render()")
        open_tab(page,"set")
        expect(page.locator("#page-fight")).to_be_visible()
        expect(button(page,"匯出存檔")).to_be_enabled()
        page.evaluate("s.battle=null;s.player.hp=0;s.dead=true;storageError=true;render()")
        for key in ("town","people","self","diary","set"):
            open_tab(page,key)
            # The facing page already tells the ending; a narrow screen repeats it above the other tabs.
            expect(page.locator("#journey-end")).to_be_visible()
            expect(page.locator(".end-notice")).to_be_hidden()
            expect(page.get_by_text("瀏覽器無法自動儲存，請到設定匯出存檔。")).to_be_visible()
        open_tab(page,"diary")
        button(page,"開啟設定").click()
        assert shown()==["trip","set"]
        answer(page,dialogs,False)
        button(page,"新旅程").click()
        assert page.evaluate("!!s")
        answer(page,dialogs,True)
        button(page,"建立新旅程").click()
        expect(page.locator("#title-screen h1")).to_have_text("旅人紀事")
        page.locator("#name").fill("長名稱"*8)
        page.locator("#name").press("Enter")
        assert shown()==["trip","town"] and state(page)["player"]["name"]=="長名稱"*8
        page.set_viewport_size({"width":320,"height":700})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#player-hud').getBoundingClientRect().height<100")
        assert not errors,errors
        passed("tabs keep time running, battle backup access, death and storage notices, confirmed restart and long names")
    finally:
        browser.close()


def selected_release_checks(p, mode):
    browser = p.chromium.launch()
    page = browser.new_page(locale=LOCALE,viewport={"width": 1280, "height": 800})
    errors = []
    dialogs = {"accept": True, "messages": []}
    attach(page, errors, dialogs)
    try:
        url = LIVE_HTML.as_uri() if mode == "offline" else "https://prysline.github.io/wanderer-chronicles/?acceptance=" + os.environ.get("GITHUB_SHA", "local")
        response = page.goto(url, wait_until="load")
        if mode == "pages":
            assert response and response.ok and response.body() == LIVE_HTML.read_bytes()
        page.evaluate("localStorage.setItem('wanderer_sandbox_v5','legacy-v5')")
        page.reload()
        expect(page.locator("#name")).to_be_visible()
        assert_player_wording(page)
        start(page)
        assert_player_wording(page)
        expect(button(page, "打零工")).to_be_visible()
        # Saved NPC action keeps its identifier; only the displayed wording changes.
        assert page.evaluate("()=>{const n=structuredClone(s.npcs[0]);n.action={id:'work'};const t=npcRow(n,true);return t.includes('打零工並補給')&&!t.includes('城鎮工作')&&!t.includes('>交談<')}")
        assert page.evaluate("s.v===6 && s.worldModel==='world-v30' && !('model' in s.banditState) && validRelease(s)")
        assert page.evaluate("localStorage.getItem('wanderer_sandbox_v5')") == "legacy-v5"
        assert page.evaluate("JSON.parse(localStorage.getItem(KEY)).v") == 6
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":800})
            page.screenshot(path=OUT/f"selected-v6-{mode}-{width}.png", full_page=True)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.set_viewport_size({"width":1280,"height":800})
        wait_until_next_day(page)
        before = state(page)
        assert page.evaluate("validRelease(s)")
        page.reload()
        assert state(page) == before == download(page)
        # Import an actual exported v6 save (not just rejected saves).
        accepted = copy.deepcopy(before)
        accepted["player"]["name"] = "正式存檔驗收旅人"
        upload(page, accepted, dialogs, accepted)
        page.reload()
        assert state(page) == accepted
        upload(page, before, dialogs, before)
        invalid = []
        for modify in (
            lambda x: x["economy"]["accounts"][0].update(gold=-1),
            lambda x: x["economy"]["accounts"][0].update(gold=x["economy"]["accounts"][0]["gold"]+1),
            lambda x: x["economy"]["ledger"].update(opening="01"),
            lambda x: x.pop("externalEconomy"),
            lambda x: x.pop("garrisonState"),
            lambda x: x.pop("securityState"),
            lambda x: x["player"].update(gold=-1),
            lambda x: x["towns"][0]["stock"].__setitem__(0,100000),
        ):
            item = copy.deepcopy(before)
            modify(item)
            invalid.append(item)
        for rejected in ({"v":5}, dict(before, worldModel="bandit-v17"), *invalid):
            path = OUT / "selected-rejected-import.json"
            path.write_text(json.dumps(rejected, ensure_ascii=False), encoding="utf-8")
            dialogs["messages"].clear()
            with page.expect_file_chooser() as fc:
                button(page,"匯入").click()
            fc.value.set_files(path)
            wait_for_message(page,dialogs)
            assert dialogs["messages"] and dialogs["messages"][0][0]=="alert"
            assert state(page)==before and page.evaluate("localStorage.getItem('wanderer_sandbox_v5')")=="legacy-v5"
            path.unlink()
        assert not errors, errors
        passed("Selected v6 startup, actual compatible import/export/reload, old and invalid candidate imports; actual rendered screenshots")
        if mode == "offline":
            selected_economy_ui(page, dialogs)
            assert not errors, errors
            passed("Selected v6 public purchase, transport and garrison operation states")
    finally:
        browser.close()

def material_ui_checks(p):
    """Iron and fur on the real pages, and a stored save this version cannot read."""
    browser = p.chromium.launch()
    page = browser.new_page(locale=LOCALE,viewport={"width":1280,"height":800})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    def shots(name, target=None):
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":800})
            if target is not None:
                target.scroll_into_view_if_needed()
            page.screenshot(path=OUT/f"materials-{name}-{width}.png")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), name
        page.set_viewport_size({"width":1280,"height":800})
    try:
        page.goto(LIVE_HTML.as_uri(), wait_until="load")
        raw = '{"v":6,"later":"version"}'
        page.evaluate("raw=>localStorage.setItem(KEY,raw)", raw)
        page.reload()
        expect(page.get_by_text("找到先前的存檔，但這個版本無法讀取。原存檔仍保留在瀏覽器中。", exact=True)).to_be_visible()
        with page.expect_download() as d:
            button(page,"匯出原存檔").click()
        assert Path(d.value.path()).read_text(encoding="utf-8") == raw
        shots("unreadable-save")
        page.locator("#name").fill("鐵匠")
        page.locator("#title-advanced summary").click()
        page.locator("#seed").fill("42")
        button(page,"踏上旅途").click()
        expect(page.get_by_text("建立新旅程會取代無法讀取的存檔。建議先匯出。仍要繼續嗎？", exact=True)).to_be_visible()
        shots("unreadable-confirm")
        button(page,"取消").click()
        assert page.evaluate("s===null&&localStorage.getItem(KEY)") == raw
        # Importing another save asks as well; saying no keeps the stored one.
        other = page.evaluate("()=>{const old=save;save=()=>{};newGame('匯入','7');const x=JSON.stringify(s);s=null;save=old;render();return x}")
        assert page.evaluate("localStorage.getItem(KEY)") == raw
        path = OUT/"materials-import.json"
        path.write_text(other, encoding="utf-8")
        with page.expect_file_chooser() as fc:
            button(page,"匯入存檔").click()
        fc.value.set_files(path)
        expect(page.get_by_text("匯入存檔會取代無法讀取的存檔。建議先匯出。仍要繼續嗎？", exact=True)).to_be_visible()
        button(page,"取消").click()
        path.unlink()
        assert page.evaluate("localStorage.getItem(KEY)") == raw
        page.locator("#name").fill("鐵匠")
        page.locator("#title-advanced summary").click()
        page.locator("#seed").fill("42")
        button(page,"踏上旅途").click()
        button(page,"確定").click()
        assert state(page)["player"]["name"] == "鐵匠" and state(page)["seed"] == 42
        page.reload()
        assert state(page)["player"]["name"] == "鐵匠"

        # Buy iron, then repair with it; the hint and the price say whose material is used.
        rows = page.locator(".goods-market-row").filter(has_text="買 1")
        expect(rows).to_have_count(8)
        row = rows.filter(has_text="鐵料")
        shots("market", row)
        row.get_by_role("button",name="買 1",exact=True).click()
        assert state(page)["player"]["iron"] == 1
        page.evaluate("""()=>{const p=s.player;s.player.gear.items[0].durability=20;for(const t of ['armor','huntingKnife'])Equipment.grant(s,p,t).durability=40;s.towns[0].stock[3]=0;commit();}""")
        button(page,"裝備市集與維修").click()
        market = page.locator("#equipment-market")
        page.get_by_role("tab",name="我的裝備",exact=True).click()
        expect(market.get_by_text(re.compile(r"^使用自備鐵料 ×1，少付 \d+ G。$")).first).to_be_visible()
        expect(market.get_by_text("城裡缺毛皮，維修費較高。自備 1 份可以少付。", exact=True)).to_be_visible()
        shots("repair", market.get_by_text("城裡缺毛皮，維修費較高。自備 1 份可以少付。", exact=True))
        before = state(page)
        market.get_by_role("button",name=re.compile(r"^維修 \d+ G$")).first.click()
        after = state(page)
        assert after["player"]["iron"] == 0 and after["towns"][0]["stock"][2] == before["towns"][0]["stock"][2]
        expect(market.get_by_text("使用城鎮的鐵料，材料費已包含。", exact=True).first).to_be_visible()
        page.get_by_role("button",name="關閉裝備市集",exact=True).click()
        page.evaluate("()=>{s.player.iron=3;s.player.fur=2;commit()}")
        button(page,"人物能力").click()
        dialog = page.locator("#person-dialog")
        dialog.get_by_role("tab",name="物品",exact=True).click()
        expect(dialog.locator("#person-items .inventory-main")).to_have_text(["裝備","消耗品","材料"])
        dialog.get_by_label("物品分類").select_option("material")
        expect(dialog.locator("#person-items .inventory-main:visible")).to_have_text(["材料"])
        shots("items")
        dialog.get_by_role("button",name="毛皮",exact=True).click()
        expect(page.get_by_text("用來維修和製作皮甲。", exact=True)).to_be_visible()
        shots("detail")
        assert not errors, errors
        passed("Iron and fur: market, repair hints and prices, materials shelf; unreadable save shown, exported and kept until confirmed")
    finally:
        browser.close()

def selected_economy_ui(page, dialogs):
    # Synthetic legal fixtures establish specific states, not a claimed normal
    # player route. Real buttons and the release renderer execute the transactions.
    def shots(name):
        assert page.evaluate("validRelease(s)")
        for width in (1280,390,320):
            page.set_viewport_size({"width":width,"height":800})
            page.screenshot(path=OUT/f"selected-v6-{name}-{width}.png", full_page=True)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.set_viewport_size({"width":1280,"height":800})

    page.evaluate("()=>{newGame('正式收購驗收旅人','42');for(const q of s.quests)expireTownQuest(q);s.quests=[];s.towns[s.player.loc].stock[1]=marketTarget(s.player.loc,1)-1;s.player.herb=1;commit();if(!validRelease(s)||!canPublicPurchase(s.player,1,'personal'))throw Error('public purchase fixture');}")
    before = state(page)
    row = page.locator(".goods-market-row").filter(has=button(page,"出售 1")).filter(has_text="藥草")
    expect(row.get_by_role("button",name="出售 1",exact=True)).to_be_enabled()
    shots("purchase-open")
    row.get_by_role("button",name="出售 1",exact=True).click()
    assert state(page)["player"]["herb"] == before["player"]["herb"]-1
    assert state(page)["player"]["gold"] > before["player"]["gold"]
    expect(row.get_by_role("button",name="出售 1",exact=True)).to_be_disabled()
    shots("purchase-filled")

    transport_setup = "()=>{newGame('正式運送驗收旅人','42');for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}for(const g of s.banditState.groups.slice())while(banditGroupById(s,g.id))loseBanditStrength(s,g.id);for(const q of s.quests)expireTownQuest(q);s.quests=[];s.player.food=30;for(let i=0;i<towns.length;i++)for(let g=0;g<2;g++)s.towns[i].stock[g]=marketTarget(i,g);s.towns[0].stock[0]+=4;s.towns[1].stock[0]-=3;const terms=publicDeliveryTerms(0,1,0,3);if(!terms)throw Error('transport terms');const q={type:'delivery',from:0,to:1,g:0,...terms,until:s.day+7,status:'open',procurement:true,id:++s.qid};s.quests.push(q);commit();if(!validRelease(s))throw Error('transport fixture');return q.id;}"
    qid = page.evaluate(transport_setup)
    quest = page.locator(f'[data-town-quest-id="{qid}"]')
    expect(quest.get_by_role("button",name="承接運送（無需商品本金）",exact=True)).to_be_enabled()
    shots("transport-offer")
    gold = state(page)["player"]["gold"]
    quest.get_by_role("button",name="承接運送（無需商品本金）",exact=True).click()
    assert state(page)["player"]["gold"] == gold
    expect(quest).to_contain_text("貨款已付")
    shots("transport-held")
    page.evaluate("""()=>{if(!startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'))throw Error('travel');advanceLifeActivity(s.playerActivity.duration);commit();if(s.player.loc!==1||s.playerRoad||s.playerActivity)throw Error('arrival');}""")
    expect(quest.get_by_role("button",name="交付委託",exact=True)).to_be_enabled()
    shots("transport-arrival")
    quest.get_by_role("button",name="交付委託",exact=True).click()
    assert next(q for q in state(page)["quests"] if q["id"]==qid)["status"]=="done"
    shots("transport-paid")

    qid = page.evaluate(transport_setup)
    quest = page.locator(f'[data-town-quest-id="{qid}"]')
    quest.get_by_role("button",name="承接運送（無需商品本金）",exact=True).click()
    page.evaluate("""()=>{if(!startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'))throw Error('travel');advanceLifeActivity(30);if(!parkPlayerRoad())throw Error('park');commit();}""")
    quest.get_by_role("button",name="放棄",exact=True).click()
    expect(quest).to_contain_text("待交還")
    expect(quest.get_by_role("button",name="交還委託貨物",exact=True)).to_be_disabled()
    shots("transport-return-road")
    page.evaluate("""()=>{if(!startRoadContinuation())throw Error('resume');if(s.playerActivity)advanceLifeActivity(s.playerActivity.duration);commit();if(s.player.loc!==1||s.playerRoad||s.playerActivity)throw Error('return arrival');}""")
    expect(quest.get_by_role("button",name="交還委託貨物",exact=True)).to_be_enabled()
    shots("transport-return-town")
    gold = state(page)["player"]["gold"]
    quest.get_by_role("button",name="交還委託貨物",exact=True).click()
    assert state(page)["player"]["gold"] == gold
    assert next(q for q in state(page)["quests"] if q["id"]==qid)["status"]=="abandoned"
    shots("transport-returned")

    page.evaluate("()=>{newGame('正式駐防驗收旅人','42');for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}s.player.loc=4;s.player.food=0;observePlace(s,s.player,'town-4');reconcileLifeProgress();s.player.ability=abilityInitial(s.player);s.player.ability.attrs.fill(350);s.player.ability.skills.fill(350);s.player.ability.day=s.day;s.player.ability.uses[0]=1;commit();if(!validRelease(s)||!garrisonQuote(s.player))throw Error('garrison fixture');}")
    expect(button(page,"申請駐防")).to_be_enabled()
    shots("garrison-offer")
    button(page,"申請駐防").click()
    expect(button(page,"守備4小時 · 7 G")).to_be_visible()
    shots("garrison-contract")
    button(page,"守備4小時 · 7 G").click()
    page.wait_for_function("!s.playerActivity", timeout=20000)
    expect(button(page,"守備4小時 · 7 G")).to_be_disabled()
    expect(page.get_by_text("守備：本日班次已完成，下一班")).to_be_visible()
    expect(page.get_by_text("駐防契約期間不能承接治安勤務")).to_be_visible()
    shots("garrison-shift")
    button(page,"提前解約").click()
    expect(button(page,"申請駐防")).to_be_visible()
    shots("garrison-ended")

    page.evaluate("()=>{newGame('正式搜索驗收旅人','42');for(const n of s.npcs){n.food=20;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}let g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,CONFIG.quest.huntMinDanger);g.strength=Math.max(2,CONFIG.quest.huntMinDanger);syncBanditThreat(s);makeBanditHuntOffer(0);let q=s.quests.find(x=>x.type==='hunt'&&x.banditId===g.id);if(!q)throw Error('hunt offer');s.player.loc=q.from;observePlace(s,s.player,'town-'+q.from);reconcileLifeProgress();accept(q.id);s.player.loc=2;s.player.food=30;observePlace(s,s.player,'town-2');reconcileLifeProgress();const go=id=>{if(!startLocalJourney(id))throw Error('path '+id);advanceLifeActivity(s.playerActivity.duration);};go('path-stream-village');go('path-woodland-stream');let chance=CONFIG.placeExploration.activeChance;CONFIG.placeExploration.activeChance=1;try{if(!startLifeActivity('explore',120))throw Error('explore');advanceLifeActivity(120);go('path-woodland-cave');go('path-cave-inner');}finally{CONFIG.placeExploration.activeChance=chance;}commit();if(!validRelease(s))throw Error('hunt fixture');}")
    # Unknown targets are intentionally hidden, not displayed as disabled actions.
    expect(button(page,"討伐匪徒")).to_have_count(0)
    assert page.evaluate("!banditKnownHere(s,s.player)")
    assert page.evaluate("s.quests.filter(q=>q.type==='hunt'&&!q.done).every(q=>banditClueText(q).includes('據點未確認'))")
    shots("hunt-unknown")
    page.evaluate("""()=>{let chance=CONFIG.placeExploration.activeChance;CONFIG.placeExploration.activeChance=1;try{if(!startLifeActivity('explore',120))throw Error('search');advanceLifeActivity(120);}finally{CONFIG.placeExploration.activeChance=chance;}commit();if(!banditKnownHere(s,s.player))throw Error('unknown after search');}""")
    expect(button(page,"討伐匪徒")).to_be_enabled()
    # Synthetic fixture: the searched cave group is the target of the accepted quest.
    clue = page.evaluate("banditClueText(s.quests.find(q=>q.type==='hunt'&&q.banditId===banditKnownHere(s,s.player)))")
    assert "發現目標" in clue and "據點未確認" not in clue, clue
    expect(page.get_by_text(clue, exact=True)).to_be_visible()
    shots("hunt-known")
    button(page,"討伐匪徒").click()
    page.wait_for_function("!!s.battle", timeout=20000)
    shots("hunt-battle")

if __name__ == "__main__":
    import sys
    mode = sys.argv[1]
    assert mode in ("offline", "pages")
    try:
        with sync_playwright() as p:
            selected_release_checks(p, mode)
            if mode == "offline":
                material_ui_checks(p)
                language_checks(p)
                book_shell_checks(p)
                page_content_checks(p)
                fight_page_checks(p)
                journey_diary_checks(p)
                rumor_ui_checks(p)
                journey_stress_checks(p)
                page_question_checks(p)
                resource_observation_ui_checks(p)
                playtest_fix_ui_checks(p)
                road_entrance_checks(p)
                map_ui_checks(p)
                # Preserve the original v5 assertions on an explicit test-only startup variant.
                legacy = LIVE_HTML.read_text(encoding="utf-8")
                assert legacy.count("const RELEASE_VERSION=6;")==1
                HTML = OUT / "legacy-v5-fixture.html"
                HTML.write_text(legacy.replace("const RELEASE_VERSION=6;","const RELEASE_VERSION=5;"),encoding="utf-8")
                personal_trade_checks(p)
                personal_contract_checks(p)
                fold_section_checks(p)
                custom_order_checks(p)
                workshop_checks(p)
                long_delivery_checks(p)
                polish_checks(p)
                interaction_refinement_checks(p)
                minute_life_ui_checks(p)
                life_preference_ui_checks(p)
                npc_life_ui_checks(p)
                road_mode_ui_checks(p)
                place_exploration_ui_checks(p)
                offline_checks(p)
    finally:
        (OUT / (mode + "-results.json")).write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
