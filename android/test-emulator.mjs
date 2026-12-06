// The debug APK exposes its own WebView over adb's forwarded local port.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
const id='io.github.vollero.margin.dev'
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:20000}).trim()
async function tapPickerItem(matches,navigateDownloads=false) {
  let xml='',selected=false,retryAt=0
  const foreground=()=>adb('shell','dumpsys','activity','activities').split('\n').find(line=>/topResumedActivity=ActivityRecord/.test(line)) ?? ''
  const deadline=Date.now()+90000
  for(let i=0;Date.now()<deadline;i++) {
    const top=foreground()
    if (selected && top.includes(id+'/')) return
    if (!top.includes('documentsui')) {await sleep(500);continue}
    const file='/data/local/tmp/margin-ui-'+i+'.xml'
    try {
      const result=adb('shell','uiautomator','dump',file)
      if(!result.includes('dumped')){await sleep(600);continue}
      xml=adb('shell','cat',file)
    } catch {await sleep(600);continue}
    const nodes=Array.from(xml.matchAll(/<node\b[^>]*>/g),m=>m[0])
    const named=text=>node=>node.includes('text="'+text+'"')
    const waiting=nodes.some(node=>/text="(?:Pixel Launcher|System UI) isn't responding"/i.test(node))
    const drawer=navigateDownloads && nodes.some(named('Open from'))
    const downloads=nodes.some(named('Files in Downloads'))
    const failed=nodes.some(node=>/load content at the moment/i.test(node))
    const confirm=selected && navigateDownloads && nodes.find(node=>/text="Open"/i.test(node) && node.includes('clickable="true"') && node.includes('enabled="true"'))
    const target=confirm || nodes.find(matches)
    // The drawer overlays the document grid. Its header and Downloads root follow the grid in the hierarchy.
    let node
    if (waiting) node=nodes.find(named('Wait'))
    else if (drawer) node=nodes.findLast(named('Downloads'))
    else if (target) node=target
    else if (navigateDownloads && (!downloads || failed)) node=nodes.find(node=>node.includes('content-desc="Show roots"'))
    if (node && (node!==target || confirm || Date.now()>=retryAt) && foreground().includes('documentsui')) {
      const coords=node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
      if (coords) {
        const [,x,y,u,v]=coords.map(Number)
        if (u>x && v>y) {
          adb('shell','input','tap',String((x+u)>>1),String((y+v)>>1))
          if (node===target) {
            selected=true
            // Allow the picker to hand the file back before retrying a delayed tap.
            retryAt=Date.now()+3000
          }
        }
      }
    }
    await sleep(500)
  }
  console.error(adb('shell','dumpsys','activity','activities').split('\n').filter(line=>line.includes('ResumedActivity')).slice(-3))
  console.error(xml.match(/text="[^"]+"/g)?.slice(0,70))
  throw Error('Expected document picker control was unavailable')
}
async function launch() {
  adb('shell','am','start','-W','-n',id+'/io.github.vollero.margin.ReaderActivity')
  const pid=adb('shell','pidof',id)
  adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+pid)
  for(let i=0;i<60;i++) {
    try {if((await fetch('http://127.0.0.1:9222/json/version')).ok)break}catch{}
    await sleep(500)
  }
  const browser=await chromium.connectOverCDP('ws://127.0.0.1:9222/devtools/browser')
  const context=browser.contexts()[0]
  const page=context.pages()[0] ?? await context.waitForEvent('page')
  page.on('pageerror',e=>console.error(e.message))
  page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())})
  await page.locator('.paper.current[data-ready="true"]').waitFor({timeout:60000}).catch(async error=>{console.error(await page.locator('body').innerText());throw error})
  return {browser,page}
}
let {page}=await launch()
assert.match(await page.title(),/Reading the Alps/)
await page.locator('#choose-tool').click()
await page.locator('#ui-language').selectOption('ja')
await page.waitForFunction(()=>document.documentElement.lang==='ja')
assert.equal(await page.locator('#open').textContent(),'PDF を開く')
assert.equal(await page.locator('#filename').textContent(),'Reading the Alps.pdf')
await page.locator('#ui-language').selectOption('auto')
await page.waitForFunction(()=>document.documentElement.lang==='en')
await page.locator('#tools-dialog [data-close]').click()
await page.getByRole('button',{name:'Select',exact:true}).click()
const line=page.locator('.paper.current .textLayer span').filter({hasText:'Every ridge holds'}).first()
await line.scrollIntoViewIfNeeded()
const word=await line.evaluate(el=>{
  const r=document.createRange()
  r.setStart(el.firstChild,0)
  r.setEnd(el.firstChild,5)
  const b=r.getBoundingClientRect()
  return {x:b.x+b.width/2,y:b.y+b.height/2}
})
// Use native input so WebView runs Android's long-press selection and handle UI.
const scale=await page.evaluate(()=>devicePixelRatio*visualViewport.scale)
const probe=[Math.round(word.x*scale),Math.round(word.y*scale)]
await page.evaluate(()=>{
  window.pickerProbe=null
  document.addEventListener('pointerdown',e=>{window.pickerProbe={x:e.clientX,y:e.clientY}},{capture:true,once:true})
})
adb('shell','input','tap',...probe.map(String))
await page.waitForFunction(()=>window.pickerProbe)
const tapped=await page.evaluate(()=>window.pickerProbe)
const nativeX=String(Math.round(probe[0]+(word.x-tapped.x)*scale))
const nativeY=String(Math.round(probe[1]+(word.y-tapped.y)*scale))
await page.evaluate(()=>{
  window.selectionEvents=[]
  for (const type of ['pointerdown','pointerup','pointercancel','contextmenu','selectionchange']) {
    document.addEventListener(type,event=>window.selectionEvents.push([type,event.pointerType,event.target.tagName,getSelection().toString().slice(0,40)]),{capture:true})
  }
})
adb('shell','input','swipe',nativeX,nativeY,nativeX,nativeY,'900')
const selection=page.getByRole('group',{name:'Selected passage'})
await selection.waitFor({timeout:12000}).catch(async error=>{
  console.error('Native selection',await page.evaluate(()=>({events:window.selectionEvents,tool:document.querySelector('#sheets').dataset.tool,focus:document.activeElement.id})))
  throw error
})
await selection.getByRole('button',{name:'Comment only',exact:true}).click()
assert.match(await page.locator('#passage-quote').textContent(),/Every/i)
await page.locator('#note-text').fill('Tablet passage note')
await page.locator('#note-save').click()
await page.locator('.card').filter({hasText:'Tablet passage note'}).waitFor()
console.log('Long-pressed PDF text and attached a passage note using the contextual menu.')
await page.locator('#undo').click()
await page.getByRole('button',{name:'Area fill',exact:true}).click()
await page.locator('.paper.current').click({position:{x:60,y:80}})
await page.locator('.paper.current .region-note pattern').waitFor({state:'attached'})
assert.ok(await page.locator('#note-dialog').isHidden())
await page.locator('#undo').click()
await page.getByRole('button',{name:'Region shape',exact:true}).click()
await page.getByRole('menuitemcheckbox',{name:'Attach note on placement'}).click()
await page.getByRole('button',{name:'Region shape',exact:true}).click()
await page.getByRole('menuitemradio',{name:'Diamond',exact:true}).click()
await page.locator('.paper.current').click({position:{x:60,y:80}})
await page.locator('#note-snapshot').click()
await page.locator('#snapshot-copy').click()
await page.locator('#snapshot-status').filter({hasText:'Image copied.'}).waitFor()
await page.getByRole('button',{name:'Close snapshot'}).click()
await page.getByRole('button',{name:'Paste image',exact:true}).click()
await page.locator('#note-images img').waitFor()
await page.locator('#note-text').fill('Tablet diamond')
await page.locator('#note-save').click()
await page.locator('.paper.current polygon.region-edge').waitFor()
await page.locator('#undo').click()
await page.getByRole('button',{name:'Pencil style',exact:true}).click()
await page.getByRole('menuitemradio',{name:'Brush pen',exact:true}).click()
await page.getByRole('button',{name:'Pencil style',exact:true}).click()
await page.getByRole('menuitem',{name:'Stroke style…',exact:true}).click()
const lineDialog=page.locator('#line-dialog')
await lineDialog.getByText('Dashed',{exact:true}).click()
await lineDialog.getByLabel('Line width (pt)').fill('6')
await lineDialog.getByRole('button',{name:'Apply'}).click()
await page.getByRole('button',{name:'Record drawing',exact:true}).click()
const pen=await page.context().newCDPSession(page)
const paperBox=await page.locator('.paper.current').boundingBox()
for (const [type,offset,force] of [['mousePressed',0,.2],['mouseMoved',24,.9],['mouseReleased',36,0]]) {
  await pen.send('Input.dispatchMouseEvent',{type,x:paperBox.x+60+offset,y:paperBox.y+80+offset,
    button:'left',buttons:force?1:0,pointerType:'pen',force})
}
await page.getByRole('button',{name:'Stop recording',exact:true}).click()
await page.getByRole('button',{name:'Replay drawing',exact:true}).click()
const replayStroke=page.locator('#drawing-player .replay-page polyline[clip-path][stroke-dasharray]')
await replayStroke.waitFor()
assert.equal(await replayStroke.getAttribute('stroke-width'),'6')
await page.locator('#drawing-close').click()
await page.locator('#undo').click()
console.log('Placed a diamond region and replayed pressure-sensitive brush ink on the PDF.')
await page.locator('button[data-tool="note"]').click()
await page.locator('.paper.current').click({position:{x:60,y:80}})
await page.locator('#note-text').fill('Emulator derivation')
await page.locator('#note-add-link').click()
await page.locator('#link-mode').selectOption('point')
await page.locator('#link-page').fill('2')
await page.locator('#link-name').fill('Reference diagram')
await page.locator('#link-caption').filter({hasText:'Reference diagram · page 2'}).waitFor()
await page.locator('#link-attach').click()
await page.locator('#write-book').click()
const sheet=page.locator('#book-sheet');await sheet.waitFor()
const bounds=await sheet.boundingBox()
const cdp=await page.context().newCDPSession(page)
const x=bounds.x+20,y=bounds.y+25
for(const [type,delta,force] of [['mousePressed',0,.25],['mouseMoved',20,.8],['mouseReleased',30,0]]) {
  await cdp.send('Input.dispatchMouseEvent',{type,x:x+delta,y:y+delta,button:'left',buttons:force?1:0,pointerType:'pen',force})
}
await page.locator('#book-status').filter({hasText:'Page saved'}).waitFor()
adb('shell','am','force-stop',id)
;({page}=await launch())
await page.locator('#book-sheet').waitFor()
assert.equal(await page.locator('#book-title').textContent(),'Emulator derivation')
assert.equal(await page.locator('#book-sheet path').count(),1)
console.log('Rendered the bundled PDF, wrote a pen stroke and recovered the open notebook after process death.')
await page.locator('#book-close').click()
await page.locator('#export-annotations').click()
await tapPickerItem(node=>/text="save"/i.test(node) && /enabled="true"/.test(node))
const notebookCard=page.locator('.card').filter({hasText:'Emulator derivation'})
await notebookCard.getByRole('button',{name:'Delete note on page 1',exact:true}).click()
await notebookCard.waitFor({state:'detached'})
await page.locator('#undo').click()
await notebookCard.getByRole('button',{name:'Open notebook · 1 page'}).waitFor()
await page.getByRole('button',{name:'Erase',exact:true}).click()
const noteId=await notebookCard.locator('.card-body').getAttribute('data-id')
const marker=page.locator('.paper.current .note-marker[data-id="'+noteId+'"]')
const boundsOnPage=await marker.boundingBox()
const touch=await page.context().newCDPSession(page)
await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:boundsOnPage.x+4,y:boundsOnPage.y+4}]})
await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
await notebookCard.waitFor({state:'detached'})
await page.locator('#save-state').filter({hasText:'Saved locally'}).waitFor()
console.log('Deleted the notebook note from its card, restored it with Undo, and erased it with a touch on the PDF.')
await page.locator('#import-annotations').click()
await tapPickerItem(node=>/text="Reading the Alps\.marginbook(?:\.bin)?"/i.test(node),true)
await notebookCard.waitFor({timeout:60000}).catch(async error=>{
  console.error('After import:',await page.locator('#toast').textContent(),await page.locator('#save-state').textContent())
  throw error
})
assert.match(await page.locator('#toast').textContent(),/1 added/)
await page.getByRole('button',{name:'Open notebook · 1 page'}).click()
await page.locator('#book-sheet path').waitFor()
await page.locator('#book-close').click()
const links=page.locator('.card').filter({hasText:'Emulator derivation'}).locator('.card-links')
await links.locator('summary').click()
await links.getByRole('button',{name:/Reference diagram/}).click()
await page.locator('.paper.current[data-page="2"] .destination-marker').waitFor()
console.log('Followed the restored document link to its original PDF location.')
console.log('Exported an editable package through Android DocumentsUI and restored its handwriting through the open picker.')
await page.getByRole('button',{name:'Note',exact:true}).click()
await page.locator('.paper.current').click({position:{x:90,y:90}})
await page.locator('#note-text').fill('See the derivation')
await page.locator('#note-add-link').click()
await page.locator('#link-search').fill('Emulator derivation')
await page.locator('#link-caption').filter({hasText:'Emulator derivation'}).waitFor()
await page.locator('#link-attach').click()
await page.locator('#note-save').click()
const source=page.locator('.card').filter({has:page.locator('.card-body').filter({hasText:'See the derivation'})})
await source.locator('.more').click()
await source.getByRole('button',{name:'Pin preview',exact:true}).click()
const preview=page.locator('#note-preview')
const reference=await preview.getByRole('link',{name:/Emulator derivation/}).boundingBox()
await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:reference.x+reference.width/2,y:reference.y+reference.height/2}]})
await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
await page.locator('.paper.current[data-page="1"] .destination-marker').waitFor()
await preview.locator('#preview-source').filter({hasText:'Page 1'}).waitFor()
await preview.getByRole('button',{name:'Erase annotation'}).click()
await notebookCard.waitFor({state:'detached'})
await page.locator('#undo').click()
await notebookCard.waitFor()
console.log('Tapped a linked note, read its preview, erased it beside Pin, and restored it with Undo.')
const restoredId=await notebookCard.locator('.card-body').getAttribute('data-id')
await page.getByRole('button',{name:'Link tree',exact:true}).click()
const tree=page.getByRole('navigation',{name:'Note link tree'})
await tree.getByLabel('Starting annotation').selectOption(restoredId)
const backlink=tree.getByRole('list',{name:'Linked from'}).getByRole('link',{name:/See the derivation/})
await backlink.scrollIntoViewIfNeeded()
const box=await backlink.boundingBox()
await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]})
await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
await page.locator('.paper.current[data-page="2"] .destination-marker').waitFor()
await tree.waitFor()
console.log('Followed a backlink from the note link tree by touch.')
process.exit(0)
