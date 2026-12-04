// Run from the repository root. Uses an isolated extension profile for each comparison.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {chromium} from 'playwright-core'
import {PDFDocument,rgb} from 'pdf-lib'
import {exportAnnotations} from '../../extension/src/annotation-file.js'

const out='artifacts/review-evidence'
await mkdir(out,{recursive:true})
const report=[]
const configs=[
  ['desktop',1280,800,false],['portrait',800,1100,true],['laptop',1024,768,false],
  ['landscape',1100,800,true],['reflow',640,400,false]
]
const longNote=('At station B the staff gauge was read after the rainfall peak. Compare the reading with the downstream reference before accepting the revised discharge estimate. ').repeat(9)
async function fixture(kind,page) {
  const doc=await PDFDocument.create()
  doc.setTitle('Flood survey — '+kind)
  for(let i=1;i<=(kind==='dense'?6:2);i++) {
    const sheet=doc.addPage([600,760])
    if(kind==='scan'){
      const png=await page.evaluate(n=>{
        const c=document.createElement('canvas');c.width=600;c.height=760
        const ctx=c.getContext('2d');ctx.fillStyle='#efece2';ctx.fillRect(0,0,600,760)
        ctx.fillStyle='#333';ctx.font='24px Georgia';ctx.fillText('Field notebook · Station '+n,32,62)
        ctx.font='18px Georgia';ctx.fillText('Water level at 09:00      2.4 m',32,125)
        for(let y=150;y<620;y+=30){ctx.strokeStyle='#c2c7bf';ctx.beginPath();ctx.moveTo(24,y);ctx.lineTo(575,y);ctx.stroke()}
        return c.toDataURL()
      },i)
      sheet.drawImage(await doc.embedPng(png),{x:0,y:0,width:600,height:760})
    }else{
      sheet.drawText('River survey | Station '+i,{x:38,y:695,size:24})
      sheet.drawText('Check the downstream gauge against Table 2.',{x:38,y:640,size:16})
      for(let j=0;j<7;j++)sheet.drawText('Transect '+(j+1)+'       Water depth '+(12+j)+' cm       Repeat at low flow.',{x:38,y:565-38*j,size:13,color:rgb(.21,.25,.23)})
    }
  }
  const bytes=Buffer.from(await doc.save())
  const notes=[{id:'review',page:1,type:'note',point:[.22,.55],text:longNote,done:false,color:'#91b9dd',links:[{annotation:'reference'}]},
    {id:'reference',page:2,type:'note',point:[.2,.3],text:'Reference reading: compare station B.',color:'#efc650'}]
  if(kind==='dense')for(let i=0;i<34;i++)notes.push({id:'extra'+i,page:1+i%6,type:'note',point:[.15+(i%5)/9,.2+(i%7)/12],text:'Station observation '+(i+1),done:true,color:'#afc8ad'})
  const json=await exportAnnotations(createHash('sha256').update(bytes).digest('hex'),doc.getPageCount(),notes).text()
  return {bytes,json}
}
async function run(variant,[layout,width,height,touch]) {
  const profile=await mkdtemp(path.join(tmpdir(),'margin-review-'))
  const dir=path.resolve('dist')
  const browser=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,
    executablePath:process.env.CHROMIUM_PATH||undefined,hasTouch:touch,viewport:layout==='reflow'?{width:1280,height:800}:{width,height},
    ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+dir,'--load-extension='+dir]})
  try{
    const sw=browser.serviceWorkers()[0]??await browser.waitForEvent('serviceworker')
    const page=await browser.newPage();page.setDefaultTimeout(4500)
    await page.goto(new URL('index.html',sw.url()).href)
    const el=s=>page.locator(s), ready=()=>el('.paper.current[data-ready="true"]').waitFor()
    await ready()
    if (variant==='wrapped-docked') {
      // Enable wrapping before changing zoom so the short-window override is exercised.
      await el('#choose-tool').click()
      await el('#wrap-tools').check()
      await page.keyboard.press('Escape')
      if (!await el('#annotations-panel').isVisible()) await el('#annotations-toggle').click()
      await el('#annotations-panel [data-note-appearance]').click()
      await el('#note-position').selectOption('right')
      await page.keyboard.press('Escape')
    }
    let zoom=1
    if(layout==='reflow'){
      await page.setViewportSize({width:1280,height:800})
      try{
        await page.evaluate(async()=>{const tab=await chrome.tabs.getCurrent();await chrome.tabs.setZoom(tab.id,2)})
        await page.waitForFunction(()=>innerWidth===640,null,{timeout:2500})
        zoom=2
      }catch{
        await page.evaluate(async()=>{const tab=await chrome.tabs.getCurrent();await chrome.tabs.setZoom(tab.id,1).catch(()=>{})})
        await page.setViewportSize({width:640,height:400})
        zoom='equivalent CSS viewport'
      }
    }
    for(const kind of (['desktop','portrait'].includes(layout)?['short','scan','dense']:['dense'])){
      const row={variant,layout,kind,width,height,touch,zoom,tasks:[]};report.push(row)
      const shot=async label=>{if(kind==='dense')await page.screenshot({path:out+'/'+[variant,layout,label].join('-')+'.png',animations:'disabled'})}
      const {bytes,json}=await fixture(kind,page)
      const name='River survey - '+kind+'.pdf'
      await el('#file').setInputFiles({name,mimeType:'application/pdf',buffer:bytes})
      await el('#filename').filter({hasText:name}).waitFor();await ready()
      async function panel(open){
        if(await el('#annotations-panel').isVisible()!==open)await el('#annotations-toggle').click()
      }
      await panel(true)
      await el('#annotation-file').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(json)})
      await el('.card-body[data-id="review"]').waitFor({state:'attached'})
      const press=async locator=>touch?locator.tap():locator.click()
      const tap=async sel=>press(el(sel))
      async function tool(name){await tap('button[data-tool="'+name+'"]')}
      async function place(x=100,y=90){const p=el('.paper.current');await (touch?p.tap({position:{x,y}}):p.click({position:{x,y}}))}
      async function task(name,first,fn){
        const t=performance.now(),item={name,first};row.tasks.push(item)
        try{await fn();item.result='complete'}catch(e){
          item.result='blocked';item.error=e.message.slice(0,430)
          console.log(variant,layout,kind,name,item.error)
          for(let i=0;i<3 && await el('dialog[open]').count();i++)await page.keyboard.press('Escape')
        }finally{item.ms=Math.round(performance.now()-t)}
      }
      // Geometry before Playwright scrolls a locator into view.
      row.toolbar=await page.evaluate(()=>{
        const bar=document.querySelector('#annotation-tools'),strip=document.querySelector('#tool-strip'),b=bar.getBoundingClientRect()
        const tools=[...bar.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width)
        const outside=tools.filter(e=>{const r=e.getBoundingClientRect();return r.left<b.left-1 || r.right>Math.min(innerWidth,b.right)+1})
        return {overflow:Math.max(0,strip.scrollWidth-strip.clientWidth),height:b.height,outside:outside.map(e=>e.getAttribute('aria-label')||e.textContent.trim()),small:tools.filter(e=>Math.min(e.offsetHeight,e.offsetWidth)<44).length,buttons:tools.length}
      })
      row.paper=await page.evaluate(()=>{
        const paper=document.querySelector('.paper.current'),b=paper.getBoundingClientRect()
        let visible=0,total=0
        for(let x=10;x<innerWidth;x+=20)for(let y=10;y<innerHeight;y+=20){
          total++
          if(x>=b.left && x<b.right && y>=b.top && y<b.bottom && paper.contains(document.elementFromPoint(x,y)))visible++
        }
        return Math.round(100*visible/total)
      })
      if (layout==='reflow') assert.ok(row.toolbar.height<=52,'Short windows keep a single toolbar row')
      await shot('workspace')
      await task('read','Zoom in',async()=>{
        await tap('#zoom-in');await el('#page-layout').selectOption('continuous')
        await tap('#workspace-toggle');assert.ok(await el('#file-bar').isHidden())
        await tap('#next');await el('#current').filter({hasText:'2'}).waitFor()
        await tap('#workspace-toggle');await el('#page-layout').selectOption('single')
        await tap('#prev');await tap('#fit');await ready()
      })
      await panel(false)
      if(kind==='scan')row.tasks.push({name:'passage',result:'no text layer',first:'Inspect scan',spans:await el('.paper.current .textLayer span').count()})
      else await task('passage','Select the downstream sentence',async()=>{
        await tool('select')
        const span=el('.paper.current .textLayer span').filter({hasText:/^Check the downstream/}).last()
        await span.scrollIntoViewIfNeeded()
        await span.evaluate(e=>{const n=e.firstChild;getSelection().setBaseAndExtent(n,0,n,n.length)})
        await el('#selection-actions').waitFor()
        row.selection=await page.evaluate(()=>{
          const a=getSelection().getRangeAt(0).getBoundingClientRect(),b=document.querySelector('#selection-actions').getBoundingClientRect()
          return {overlaps:b.left<a.right&&b.right>a.left&&b.top<a.bottom&&b.bottom>a.top,offscreen:b.left<0||b.right>innerWidth||b.bottom>innerHeight}
        })
        assert.ok(!row.selection.overlaps && !row.selection.offscreen,'Selected sentence stays visible')
        await shot('selection')
        await el('#selection-with-comment').check()
        await tap('#selection-effects [data-effect="highlight"]')
        await el('#note-text').fill('Revisit downstream calibration.');await tap('#note-save')
      })
      await task('regions','Choose Area fill',async()=>{
        await tap('#choose-tool')
        await press(el('#tools-dialog').getByRole('button',{name:'Area fill',exact:true}))
        assert.equal(await el('#current-tool').textContent(),'Area fill')
        await place();await el('.paper.current pattern').first().waitFor({state:'attached'})
        await tool('region');await place(155,140);await tool('snapshot');await place(105,185)
        await el('#snapshot-image').waitFor();await press(page.getByRole('button',{name:'Create region note',exact:true}))
        await el('#note-images img').waitFor();await tap('#note-save')
      })
      await panel(true)
      const card=el('.card').filter({has:el('.card-body[data-id="review"]')})
      async function edit(){await press(card.locator('.more'));await press(card.getByRole('button',{name:'Edit note',exact:true}))}
      await task('note','Open note actions',async()=>{
        await edit()
        row.note=await page.evaluate(()=>{
          const box=id=>document.getElementById(id).getBoundingClientRect(),dialog=box('note-dialog'),save=box('note-save'),text=box('note-text'),p=document.querySelector('.paper.current').getBoundingClientRect()
          const left=Math.max(0,p.left),right=Math.min(innerWidth,p.right)
          return {saveVisible:save.top>=dialog.top&&save.bottom<=Math.min(innerHeight,dialog.bottom),textareaWidth:Math.round(text.width),textareaHeight:Math.round(text.height),clearPaperWidth:Math.round(Math.max(0,right-left)-Math.max(0,Math.min(right,dialog.right)-Math.max(left,dialog.left))),scroll:document.querySelector('#note-fields').scrollHeight-document.querySelector('#note-fields').clientHeight}
        })
        assert.ok(row.note.saveVisible,'Save is visible when the editor opens')
        await shot('note')
        await el('#note-text').focus()
        for(let i=1;i<=35;i++){
          await page.keyboard.press('Tab')
          if(await el('#note-save').evaluate(e=>e===document.activeElement)){
            row.note.tabsToSave=i
            row.note.focusRing=await el('#note-save').evaluate(e=>getComputedStyle(e).outlineStyle)
            break
          }
        }
        await el('#note-text').fill(longNote+'Units confirmed.')
        await el('#note-links-list a').first().press('Enter')
        await el('#destination-visit').waitFor();await press(page.getByRole('button',{name:'Back to editing'}))
        assert.ok((await el('#note-text').inputValue()).endsWith('Units confirmed.'))
        await tap('#note-save');await card.getByText(/Units confirmed/).first().waitFor()
      })
      await task('notebook','Open linked note',async()=>{
        await edit();await tap('#write-book');await el('#book-dialog').waitFor()
        row.notebookReference=await el('#book-reference').isVisible()
        await el('#book-page-action').selectOption('append')
        await el('#book-position').filter({hasText:'2 / 2'}).waitFor()
        const sheet=el('#book-sheet');await sheet.scrollIntoViewIfNeeded()
        const b=await sheet.boundingBox(),x=b.x+50,y=b.y+45
        const cdp=await browser.newCDPSession(page)
        for(const [type,buttons,dx] of [['mousePressed',1,0],['mouseMoved',1,15],['mouseReleased',0,30]])
          await cdp.send('Input.dispatchMouseEvent',{type,buttons,button:'left',x:x+dx,y:y+dx/2,pointerType:'pen',force:.6})
        await cdp.detach()
        await el('#book-status').filter({hasText:'Page saved'}).waitFor()
        await tap('#book-undo');await page.waitForFunction(()=>!document.querySelector('#book-sheet path'))
        await tap('#book-source');await el('#book-dialog').waitFor({state:'hidden'})
      })
      await task('share','Filter unfinished actions',async()=>{
        await panel(true);await el('#action-filter').selectOption('todo')
        assert.equal(await el('.card').count(),1)
        await panel(false)
        row.editableEntryVisible=await el('#export-annotations').isVisible()
        for (const [action,suffix] of [['pdf','.pdf'],['editable','.marginbook']]){
          await el('#share').press('Enter')
          if(action==='editable')await shot('share')
          const control=action==='pdf'?'#export':'#share-annotations'
          const [download]=await Promise.all([page.waitForEvent('download',{timeout:6000}),el(control).press('Enter')])
          assert.ok(download.suggestedFilename().endsWith(suffix),download.suggestedFilename())
        }
        await panel(true);await el('#action-filter').selectOption('all')
      })
      await writeFile(out+'/walkthrough.json',JSON.stringify(report,null,2))
    }
  }finally{await browser.close();await rm(profile,{recursive:true,force:true})}
}
for(const variant of ['default','wrapped-docked'])for(const config of configs)await run(variant,config)
const failures=report.flatMap(row=>row.tasks.filter(task=>task.result==='blocked').map(task=>[row.variant,row.layout,row.kind,task.name]))
assert.deepEqual(failures,[],'All applicable review tasks complete')
