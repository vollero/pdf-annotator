// Run inside the disposable emulator prepared by android/test-emulator.sh.
import {execFileSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8'}).trim()
const id='io.github.vollero.margin.dev',out='artifacts/tablet-evidence'
await mkdir(out,{recursive:true})
adb('shell','settings','put','secure','show_ime_with_hard_keyboard','1')
adb('shell','am','start','-W','-n',id+'/io.github.vollero.margin.ReaderActivity')
adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+adb('shell','pidof',id))
for(let i=0;i<60;i++){
  try{if((await fetch('http://127.0.0.1:9222/json/version')).ok)break}catch{}
  await delay(500)
}
const browser=await chromium.connectOverCDP('ws://127.0.0.1:9222/devtools/browser')
const context=browser.contexts()[0],page=context.pages()[0]
page.setDefaultTimeout(10000)
const rows=[]
for(const orientation of ['portrait','landscape']){
  adb('shell','wm','size',orientation==='portrait'?'800x1120':'1100x840')
  for(const variant of ['default','wrapped-docked']){
    await page.reload();await page.locator('.paper.current[data-ready="true"]').waitFor({timeout:60000})
    const wrapped=variant==='wrapped-docked'
    await page.locator('#choose-tool').click()
    await page.locator('#wrap-tools').setChecked(wrapped)
    await page.getByRole('button',{name:'Close tool chooser'}).click()
    if (!await page.locator('#annotations-panel').isVisible()) await page.locator('#annotations-toggle').click()
    await page.locator('#annotations-panel [data-note-appearance]').click()
    await page.locator('#note-position').selectOption(wrapped?'right':'center')
    await page.locator('#appearance-dialog').getByRole('button',{name:'Done'}).click()
    await page.evaluate(()=>document.fonts.ready)
    const row={variant,orientation};rows.push(row)
    row.layout=await page.evaluate(()=>({width:innerWidth,height:innerHeight,coarse:matchMedia('(pointer:coarse)').matches,toolbarOverflow:document.querySelector('#tool-strip').scrollWidth-document.querySelector('#tool-strip').clientWidth}))
    await page.screenshot({path:out+'/'+variant+'-'+orientation+'-workspace.png'})
    await page.locator('#choose-tool').click()
    await page.locator('#tools-dialog').getByRole('button',{name:'Area fill',exact:true}).click()
    await page.locator('button[data-tool="fill"][aria-pressed="true"]').waitFor()
    if(!await page.locator('#annotations-panel').isVisible())await page.locator('#annotations-toggle').click()
    const card=page.locator('.card').filter({has:page.locator('[data-id="sample-note"]')})
    await card.locator('.more').click()
    await card.getByRole('button',{name:'Edit note',exact:true}).click()
    await page.locator('#note-text').fill('Compare the ridge with the section on page 2. '.repeat(24))
    // At 160 dpi the tablet's screen and WebView use the same scale. Tap inside
    // the field using Android input so the actual keyboard occupies the window.
    const text=await page.locator('#note-text').boundingBox()
    adb('shell','input','tap',String(Math.round(text.x+text.width/2)),String(Math.round(text.y+text.height/2)))
    await page.waitForFunction(height=>visualViewport.height<height-100,row.layout.height,{timeout:10000})
    row.keyboardViewport=await page.evaluate(()=>Math.round(visualViewport.height))
    row.saveVisible=await page.evaluate(()=>{const b=document.querySelector('#note-save').getBoundingClientRect();return b.bottom<=visualViewport.height && b.top>=0})
    await page.screenshot({path:out+'/'+variant+'-'+orientation+'-note.png'})
    adb('shell','input','keyevent','4')
    await page.locator('#note-dialog').getByRole('button',{name:'Cancel'}).click()
    assert.ok(row.saveVisible,'Save stays visible in the tablet editor')
    await page.locator('#annotations-toggle').click()
    await page.locator('#share').click()
    await page.screenshot({path:out+'/'+variant+'-'+orientation+'-share.png'})
    await page.locator('#share-annotations').click()
    let picker=false
    for(let i=0;i<20&&!picker;i++){
      picker=/topResumedActivity=.*documentsui/i.test(adb('shell','dumpsys','activity','activities'))
      if(!picker)await delay(400)
    }
    assert.ok(picker,'Android document picker must open')
    adb('shell','input','keyevent','4')
    row.nativeExportPicker=true
    await writeFile(out+'/tablet.json',JSON.stringify(rows,null,2))
  }
}
await browser.close()
