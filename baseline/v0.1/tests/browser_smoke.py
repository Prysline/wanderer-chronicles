from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
results=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox'])
    context=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1100,'height':800})
    page=context.new_page(); errors=[]; page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto((root/'lunatic_sandbox_v0.1.html').as_uri())
    page.locator('#name').fill('基準旅人');page.locator('#seed').fill('12345');page.get_by_role('button',name='踏上旅途').click()
    state=lambda:page.evaluate('JSON.parse(JSON.stringify(s))')
    assert state()==json.loads((root/'fixtures/seed12345_initial.json').read_text());results.append('離線開局與固定種子基準一致')
    page.get_by_role('button',name='買 1',exact=True).first.click(); assert state()['gold']<60
    page.get_by_role('button',name='賣 1',exact=True).first.click();assert state()['gold']==58
    page.get_by_role('button',name='旅館休息 · 5 G').click();assert state()['day']==2
    page.get_by_role('button',name='前往白河港').click();assert state()['loc']==1 and state()['day']==3
    results.append('實際 UI 買賣、休息、移動')
    before=state();page.reload();assert state()==before;results.append('重新載入自動存檔一致')
    with page.expect_download() as d:page.get_by_role('button',name='匯出存檔').click()
    exported=json.loads(Path(d.value.path()).read_text());assert exported==before;results.append('匯出 JSON 一致')
    with page.expect_file_chooser() as fc:page.get_by_role('button',name='匯入',exact=True).click()
    fc.value.set_files(root/'fixtures/seed12345_midgame.json');page.wait_for_function("JSON.stringify(s)===JSON.stringify("+json.dumps(json.loads((root/'fixtures/seed12345_midgame.json').read_text()),ensure_ascii=False,separators=(',',':'))+")")
    assert state()==json.loads((root/'fixtures/seed12345_midgame.json').read_text());results.append('真實檔案選擇器匯入存檔')
    assert not errors,errors;results.append('測試路徑無瀏覽器 JavaScript 例外')
    version=browser.version;browser.close()
(root/'browser-smoke.json').write_text(json.dumps({'browser':version,'offline':True,'origin':'local file','results':results},ensure_ascii=False,indent=2)+'\n')
print('\n'.join(results))
