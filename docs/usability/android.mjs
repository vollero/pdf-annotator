// Run inside the disposable emulator prepared by android/test-emulator.sh.
import {execFileSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8'}).trim()
const id='io.github.vollero.margin.dev',out='artifacts/tablet-evidence'
await mkdir(out,{recursive:true})
adb('shell','am','start','-W','-n',id+'/io.github.vollero.margin.ReaderActivity')
adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+adb('shell','pidof',id))
for(let i=0;i<60;i++){
  try{if((await fetch('http://127.0.0.1:9222/json/version')).ok)break}catch{}
  await delay(500)
}
const browser=await chromium.connectOverCDP('ws://127.0.0.1:9222/devtools/browser')
const context=browser.contexts()[0],page=context.pages()[0],client=await context.newCDPSession(page)
page.setDefaultTimeout(10000)
async function tap(sel){
  const el=page.locator(sel);await el.scrollIntoViewIfNeeded()
  const b=await el.boundingBox(),point={x:b.x+b.width/2,y:b.y+b.height/2}
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
}
const rows=[]
for(const orientation of ['portrait','landscape']){
  adb('shell','wm','size',orientation==='portrait'?'800x1120':'1100x840')
  for(const variant of ['rc','prototype']){
    await page.reload();await page.locator('.paper.current[data-ready="true"]').waitFor({timeout:60000})
    if(variant==='prototype')await page.evaluate(async()=>{
      const css=document.createElement('link');css.rel='stylesheet';css.href='prototype.css';document.head.append(css)
      await import('./prototype.js')
    })
    await page.evaluate(()=>document.fonts.ready)
    const row={variant,orientation};rows.push(row)
    row.layout=await page.evaluate(()=>({width:innerWidth,height:innerHeight,coarse:matchMedia('(pointer:coarse)').matches,toolbarOverflow:document.querySelector('#annotation-tools').scrollWidth-document.querySelector('#annotation-tools').clientWidth}))
    await page.screenshot({path:out+'/'+variant+'-'+orientation+'-workspace.png'})
    await tap('button[data-tool="fill"]')
    assert.equal(await page.locator('button[data-tool="fill"]').getAttribute('aria-pressed'),'true')
    if(!await page.locator('#annotations-panel').isVisible())await tap('#annotations-toggle')
    const card=page.locator('.card').filter({has:page.locator('[data-id="sample-note"]')})
    await card.locator('.more').click()
    await card.getByRole('button',{name:'Edit note',exact:true}).click()
    await page.locator('#note-text').fill('Compare the ridge with the section on page 2. '.repeat(24))
    row.saveVisible=await page.evaluate(()=>{const b=document.querySelector('#note-save').getBoundingClientRect();return b.bottom<=visualViewport.height && b.top>=0})
    await page.screenshot({path:out+'/'+variant+'-'+orientation+'-note.png'})
    await page.locator('#note-dialog').getByRole('button',{name:'Cancel'}).click()
    if(variant==='prototype'){
      await tap('#review-share');await page.locator('#review-export[open]').waitFor()
      await page.screenshot({path:out+'/'+variant+'-'+orientation+'-share.png'})
      await tap('#review-editable')
    }else await tap('#export-annotations')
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
