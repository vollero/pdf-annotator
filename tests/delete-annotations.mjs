import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import { exportAnnotations } from '../extension/src/annotation-file.js'

export async function checkDeletion(page,downloadAnnotations,importAnnotations) {
  const pdf=await PDFDocument.create()
  pdf.setTitle('Delete annotations')
  pdf.addPage([450,420])
  pdf.addPage([450,420])
  const buffer=Buffer.from(await pdf.save())
  await page.locator('#file').setInputFiles({name:'Review deletions.pdf',mimeType:'application/pdf',buffer})
  await page.locator('#filename').filter({hasText:'Review deletions.pdf'}).waitFor()
  const highlight={id:'highlight',type:'highlight',text:'Observed value',style:'underline',rects:[[.15,.22,.3,.05]]}
  const drawing={id:'drawing',type:'draw',text:'Ink stroke',points:[[.2,.32],[.4,.32]]}
  const region={id:'region',type:'region',text:'Equation',point:[.20,.42],size:[.20,.08]}
  const note={id:'note',type:'note',text:'Measurement',point:[.5,.12],links:[{annotation:'highlight'}]}
  const comment={id:'comment',type:'comment',text:'Both passages',passages:[
    {page:1,quote:'First',rects:[[.20,.08,.10,.04]]},{page:2,quote:'Second',rects:[[.20,.08,.10,.04]]}]}
  const annotations=[highlight,drawing,region,note,comment].map(m=>({...m,color:'#c9893b',page:1}))
  const file=exportAnnotations(createHash('sha256').update(buffer).digest('hex'),2,annotations)
  await importAnnotations(page,{name:'deletions.json',mimeType:'application/json',buffer:Buffer.from(await file.arrayBuffer())},'5 added')
  const paper=page.locator('.paper.current[data-ready="true"]')
  const card=id=>page.locator('.card').filter({has:page.locator('.card-body[data-id="'+id+'"]')})
  const mark=id=>paper.locator('.ink > [data-id="'+id+'"]')
  const undo=()=>page.locator('#undo').click()
  const at=async(u,v)=>{
    const rect=await paper.boundingBox()
    return [rect.x+rect.width*u,rect.y+rect.height*v]
  }
  const confirmRemoved=async id=>{
    await mark(id).waitFor({state:'detached'})
    await card(id).waitFor({state:'detached'})
  }

  await page.getByRole('button',{name:'Note',exact:true}).click()
  await page.mouse.click(...await at(.65,.18))
  const editor=page.locator('#note-dialog')
  await editor.waitFor()
  assert.ok(await editor.locator('#note-delete').isHidden())
  await editor.getByRole('button',{name:'Cancel'}).click()
  await page.getByRole('button',{name:'Select',exact:true}).click()
  await mark(note.id).getByRole('button',{name:/Edit note/}).click()
  await editor.locator('#note-text').fill('')
  await editor.getByRole('button',{name:'Delete note',exact:true}).click()
  await confirmRemoved(note.id)
  await undo()
  await card(note.id).getByText('Measurement',{exact:true}).waitFor()
  await page.locator('#save-state').filter({hasText:'Saved locally'}).waitFor()
  assert.deepEqual(JSON.parse((await downloadAnnotations(page)).buffer).annotations.map(m=>m.id),annotations.map(m=>m.id))
  assert.ok(await page.locator('#redo').isEnabled(),'Restoring a mark preserves stacking order and Redo after autosave')

  await card(highlight.id).getByRole('button',{name:'Delete solid underline on page 1',exact:true}).click()
  await confirmRemoved(highlight.id)
  await undo()
  await page.locator('#scroller').focus()
  await page.keyboard.press('e')
  assert.equal(await page.locator('#sheets').getAttribute('data-tool'),'erase')
  await page.mouse.click(...await at(.58,.18))
  const [x,y]=await at(.25,.32)
  await page.mouse.move(x,y);await page.mouse.down()
  await page.mouse.move(x+36,y+20,{steps:3})
  await page.mouse.move(x,y,{steps:3});await page.mouse.up()
  await mark(drawing.id).waitFor({state:'attached'})
  assert.equal(await page.locator('#annotation-count').textContent(),'5','Tapping empty paper or dragging preserves marks')
  await page.mouse.click(x,y)
  await confirmRemoved(drawing.id)
  await page.mouse.click(...await at(.27,.24))
  await confirmRemoved(highlight.id)
  await page.mouse.click(...await at(.29,.421))
  await confirmRemoved(region.id)
  await page.locator('#next').click()
  await page.locator('.paper.current[data-page="2"][data-ready="true"]').waitFor()
  await page.mouse.click(...await at(.24,.10))
  await confirmRemoved(comment.id)
  await page.locator('#prev').click()
  await page.locator('.paper.current[data-page="1"][data-ready="true"]').waitFor()
  assert.equal(await mark(comment.id).count(),0)
  await undo()
  await mark(comment.id).waitFor()
  await page.locator('#redo').click()
  await confirmRemoved(comment.id)
  await page.locator('#save-state').filter({hasText:'Saved locally'}).waitFor()
  await page.reload()
  await card(note.id).waitFor()
  assert.deepEqual(JSON.parse((await downloadAnnotations(page)).buffer).annotations.map(m=>m.id),[note.id])
}
