import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {PDFDocument} from 'pdf-lib'
import {exportAnnotations} from '../extension/src/annotation-file.js'

export async function checkCommentFollow(page, importAnnotations) {
  const pdf = await PDFDocument.create()
  for (const text of ['Other notes', 'First line of the passage', 'Last line of the passage']) {
    pdf.addPage([400,160]).drawText(text,{x:40,y:95,size:15})
  }
  const bytes = Buffer.from(await pdf.save())
  await page.locator('#file').setInputFiles({name:'Follow comments.pdf',mimeType:'application/pdf',buffer:bytes})
  await page.locator('#filename').filter({hasText:'Follow comments.pdf'}).waitFor()
  const marks = Array.from({length:20}, (_,i) => ({
    type:'note', id:'filler-'+i, page:1, point:[.1,.7], text:'Earlier note '+i
  }))
  const passages = [2,3].map(page => ({page,rects:[[.08,.25,.64,.20]],quote:'line of the passage'}))
  marks.push({type:'comment',id:'across-pages',page:2,text:'A two-page comment',style:'none',passages})
  marks.push({type:'comment',id:'underlined',page:2,text:'A second comment',style:'underline',passages:passages.slice(0,1)})
  marks.push({type:'highlight',id:'plain',page:2,text:'Plain highlight',rects:[[.12,.70,.18,.06],[.55,.70,.16,.06]]})
  marks.push({type:'highlight',id:'styled',page:2,text:'Styled highlight',rects:[[.55,.70,.16,.06]],style:'strikethrough'})
  marks.push({type:'note',id:'point',page:2,text:'Standalone note',point:[.75,.65]})
  marks.push({type:'note',id:'expanded',page:2,text:'Expanded note',point:[.30,.53],size:[.20,.12]})
  marks.push({type:'draw',id:'ink',page:2,text:'Freehand highlight',points:[[.82,.15],[.93,.26]],
    ink:{brush:'highlight',width:.03,pressure:[.5,.5]}})
  const file = exportAnnotations(createHash('sha256').update(bytes).digest('hex'),3,marks.map(m=>({...m,color:'#ddbb55'})))
  await importAnnotations(page,{name:'follow.json',mimeType:'application/json',buffer:Buffer.from(await file.arrayBuffer())},'27 added')
  const toggle = page.getByRole('checkbox',{name:'Follow highlights and notes on hover'})
  const list = page.locator('#cards')
  const paper = page.locator('.paper.current[data-ready="true"]')
  const search = page.getByRole('searchbox',{name:'Search annotations'})
  const scroll = () => list.evaluate(el=>el.scrollTop)
  const frame = () => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const hoverText = async () => {
    await page.locator('#filename').hover()
    await paper.locator('.textLayer span').filter({hasText:'line of the passage'}).first().hover()
    await frame()
  }
  const hoverPoint = async (x,y) => {
    await page.locator('#filename').hover()
    const box = await paper.boundingBox()
    await page.mouse.move(box.x+x*box.width,box.y+y*box.height)
    await frame()
  }
  await page.getByRole('button',{name:'Go to page 2',exact:true}).click()
  assert.equal(await toggle.isChecked(),false)
  await list.evaluate(el=>{el.scrollTop=0})
  await hoverText()
  assert.equal(await scroll(),0)
  assert.equal(await page.locator('.card.followed').count(),0)

  await toggle.check()
  await search.focus()
  const pdfPosition = () => page.locator('#scroller').evaluate(el=>[el.scrollTop,el.scrollLeft])
  const before = await pdfPosition()
  await hoverText()
  const followed = page.locator('.card.followed')
  assert.match(await followed.innerText(),/A second comment/)
  assert.ok(await scroll()>0)
  assert.ok(await followed.evaluate(el=>{
    const row=el.getBoundingClientRect(), viewport=el.parentElement.getBoundingClientRect()
    return row.top>=viewport.top-1 && row.bottom<=viewport.bottom+1
  }))
  assert.deepEqual(await pdfPosition(),before)
  assert.ok(await search.evaluate(el=>el===document.activeElement))

  // Distinct rectangles in the same mark leave the gap between them selectable.
  const popup = page.locator('#note-preview')
  await hoverPoint(.20,.73)
  assert.equal(await followed.getAttribute('id'),'annotation-card-plain')
  assert.equal(await popup.locator('#preview-text').innerText(),'Plain highlight')
  const box = await paper.boundingBox()
  await page.mouse.move(box.x+.42*box.width,box.y+.73*box.height)
  await popup.waitFor({state:'hidden'})
  assert.equal(await followed.count(),0)
  await hoverPoint(.60,.73)
  assert.equal(await followed.getAttribute('id'),'annotation-card-styled')
  assert.equal(await popup.locator('#preview-text').innerText(),'Styled highlight')
  await search.fill('plain')
  await hoverPoint(.60,.73)
  assert.equal(await followed.getAttribute('id'),'annotation-card-plain')
  assert.equal(await popup.locator('#preview-text').innerText(),'Plain highlight')
  await search.fill('')

  for (const tool of ['select','highlight','note']) {
    await page.locator('button[data-tool="'+tool+'"]').click()
    await hoverPoint(.76,.67)
    assert.equal(await followed.getAttribute('id'),'annotation-card-point')
    if (tool==='select') assert.equal(await popup.locator('#preview-text').innerText(),'Standalone note')
    await hoverPoint(.39,.58)
    assert.equal(await followed.getAttribute('id'),'annotation-card-expanded')
    await hoverPoint(.20,.73)
    assert.equal(await followed.getAttribute('id'),'annotation-card-plain')
    assert.ok(await page.locator('#note-dialog').isHidden())
  }
  // A hovering pen follows the actual ink, including where the PDF has no text layer glyph.
  const penMove = (x,y,pointerType='pen',buttons=0) => paper.evaluate((el,{x,y,pointerType,buttons})=>{
    const box = el.getBoundingClientRect()
    el.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType,buttons,clientX:box.left+x*box.width,clientY:box.top+y*box.height}))
  },{x,y,pointerType,buttons})
  await penMove(.875,.205)
  await frame()
  assert.equal(await followed.getAttribute('id'),'annotation-card-ink')
  await penMove(.83,.25)
  await frame()
  assert.equal(await followed.count(),0)
  for (const [type,buttons] of [['touch',0],['pen',1]]) {
    await penMove(.875,.205,type,buttons)
    await frame()
    assert.equal(await followed.count(),0)
  }
  await page.locator('button[data-tool="select"]').click()
  // Following the markup must not capture the underlying PDF text during a drag.
  const run = await paper.locator('.textLayer span').filter({hasText:'First line of the passage'}).first().boundingBox()
  await page.mouse.move(run.x+2,run.y+run.height/2)
  await frame()
  await page.mouse.down()
  await page.mouse.move(run.x+run.width-2,run.y+run.height/2,{steps:8})
  assert.equal(await followed.count(),0)
  assert.ok(await popup.isHidden())
  await page.mouse.up()
  assert.match(await page.evaluate(()=>getSelection().toString()),/line of the passage/)
  await page.locator('#selection-actions [data-selection="dismiss"]').click()

  await search.fill('two-page')
  await hoverText()
  assert.match(await followed.innerText(),/A two-page comment/)
  await search.fill('Earlier note')
  await hoverText()
  assert.equal(await followed.count(),0)
  assert.equal(await search.inputValue(),'Earlier note')
  await search.fill('')
  await page.getByRole('button',{name:'Go to page 3',exact:true}).click()
  await hoverText()
  assert.match(await followed.innerText(),/A two-page comment/)

  await page.locator('#annotations-toggle').click()
  await hoverText()
  assert.ok(await list.isHidden())
  await page.locator('#annotations-toggle').click()
  await page.reload()
  await paper.waitFor()
  assert.ok(await toggle.isChecked())
  await page.getByRole('button',{name:'Go to page 3',exact:true}).click()
  await paper.locator('.note-marker').hover()
  await page.locator('#annotation-card-across-pages.followed').waitFor()
  const preview = await page.locator('#note-preview').boundingBox()
  const panel = await page.locator('#annotations-panel').boundingBox()
  assert.ok(preview.x + preview.width <= panel.x, 'The note preview leaves the annotations panel accessible')
  await toggle.uncheck()
  await list.evaluate(el=>{el.scrollTop=0})
  await hoverText()
  assert.equal(await scroll(),0)
  assert.equal(await followed.count(),0)
}
