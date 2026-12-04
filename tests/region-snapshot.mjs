import {enableNoteOnPlacement} from './region-notes.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {PDFDocument,degrees,rgb} from 'pdf-lib'

export async function checkRegionSnapshot(page,downloadAnnotations,importAnnotations) {
  const doc=await PDFDocument.create()
  const rotated=doc.addPage([320,480])
  rotated.setRotation(degrees(90))
  rotated.drawRectangle({x:0,y:0,width:320,height:240,color:rgb(0,0,1)})
  doc.addPage([300,400])
  const bytes=Buffer.from(await doc.save())
  const open=async(name,buffer)=>{
    await page.locator('#file').setInputFiles({name,buffer,mimeType:'application/pdf'})
    await page.locator('#filename').filter({hasText:name}).waitFor()
    await page.locator('.paper.current[data-ready="true"]').waitFor()
  }
  await open('Region capture.pdf',bytes)
  const annotations=[
    {type:'highlight',page:1,id:'red',color:'#ff0000',text:'red',rects:[[.55,.40,.12,.20]]},
    {type:'region',page:1,id:'shape',color:'#ffaa00',text:'Inspect chart',point:[.20,.20],size:[.60,.60],regionShape:'diamond'},
    {type:'note',page:2,id:'paste',color:'#cc6633',text:'Destination',point:[.2,.3],size:[.6,.5]}
  ]
  await importAnnotations(page,{name:'shapes.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
    format:'margin-annotations',version:16,sets:[],documentSha256:createHash('sha256').update(bytes).digest('hex'),annotations
  }))},'3 added, 0 updated')
  await page.context().grantPermissions(['clipboard-read','clipboard-write'])
  const paper=page.locator('.paper.current[data-ready="true"]')
  const note=page.locator('#note-dialog'), shot=page.locator('#region-snapshot')
  // Snapshot has its own shape and can capture without creating any annotation.
  const snapshotShapes=page.getByRole('button',{name:'Snapshot shape',exact:true})
  await snapshotShapes.click()
  await page.getByRole('menuitemradio',{name:'Triangle',exact:true}).click()
  await paper.click({position:{x:120,y:80}})
  await shot.locator('#snapshot-image').waitFor()
  assert.equal(await note.isVisible(),false)
  const [pngDownload]=await Promise.all([page.waitForEvent('download'),shot.getByRole('button',{name:'Save PNG'}).click()])
  assert.equal(pngDownload.suggestedFilename(),'region-page-1.png')
  await shot.getByRole('button',{name:'Close snapshot'}).click()
  assert.equal(await page.locator('#annotation-count').textContent(),'3')
  await paper.click({position:{x:120,y:80}})
  await shot.getByRole('button',{name:'Create region note'}).click()
  await note.getByRole('img',{name:'Attached image 1'}).waitFor()
  await note.locator('#note-save').click()
  await paper.locator('polygon.region-edge').nth(1).waitFor()
  await page.locator('#undo').click()
  await enableNoteOnPlacement(page)
  // An unsaved region can be copied without first writing a comment.
  await page.getByRole('button',{name:'Region shape',exact:true}).click()
  await page.getByRole('menuitemradio',{name:'Ellipse',exact:true}).click()
  await paper.click({position:{x:70,y:55}})
  await note.getByRole('button',{name:'Region snapshot…'}).click()
  await shot.getByRole('button',{name:'Add to this note'}).click()
  await note.locator('#note-save').click()
  await page.locator('.card img.note-image').waitFor()
  await page.locator('#undo').click()
  await page.locator('#next').click()
  await page.locator('.paper.current[data-page="2"][data-ready="true"]').waitFor()
  const card=text=>page.locator('.card').filter({hasText:text})
  await page.locator('#filter').selectOption('all')
  await card('Inspect chart').locator('.more').click()
  await page.getByRole('button',{name:'Region snapshot…',exact:true}).click()
  const image=shot.locator('#snapshot-image')
  await image.waitFor()
  const pixels=await image.evaluate(async img=>{
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0)
    return [[0,0],[.25,.5],[.68,.5],[.82,.5]].map(([u,v])=>[...ctx.getImageData(Math.floor(u*canvas.width),Math.floor(v*canvas.height),1,1).data])
  })
  assert.equal(pixels[0][3],0,'Outside the diamond stays transparent')
  assert.deepEqual(pixels[1],[0,0,255,255],'The crop uses the rotated source page')
  assert.ok(pixels[2][0]>240 && pixels[2][1]<210 && pixels[2][1]>50,'Visible highlight is in the image')
  assert.deepEqual(pixels[3],[255,255,255,255],'Unmarked page stays white')
  await shot.getByRole('button',{name:'Copy image',exact:true}).click()
  await shot.getByText('Image copied.',{exact:false}).waitFor()
  // An ordinary web page can paste the system clip without access to the editor.
  const other=await page.context().newPage()
  try {
    await other.route('http://127.0.0.1/clipboard-test',route=>route.fulfill({contentType:'text/html',body:'<textarea autofocus></textarea>'}))
    await other.goto('http://127.0.0.1/clipboard-test')
    await other.evaluate(()=>document.addEventListener('paste',e=>{document.body.dataset.type=e.clipboardData.files[0]?.type}))
    await other.locator('textarea').press('Control+v')
    await other.locator('body[data-type="image/png"]').waitFor()
  } finally {await other.close();await page.bringToFront()}
  await shot.getByRole('button',{name:'Close snapshot'}).click()
  await card('Destination').locator('.more').click()
  await page.getByRole('button',{name:'Edit note',exact:true}).click()
  await note.locator('#note-text').press('Control+v')
  await note.getByRole('img',{name:'Attached image 1'}).waitFor()
  await note.locator('#note-save').click()
  const transfer=await downloadAnnotations(page)
  const data=JSON.parse(transfer.buffer)
  assert.equal(data.version,17)
  const [png]=data.annotations.find(m=>m.id==='paste').images
  assert.ok(Buffer.from(png,'base64').subarray(1,4).equals(Buffer.from('PNG')))
  await page.locator('#save-state').getByText('Saved locally',{exact:true}).waitFor()
  await page.reload()
  await card('Destination').locator('img').waitFor()
  await card('Destination').locator('.more').click()
  await page.getByRole('button',{name:'Edit note',exact:true}).click()
  await note.getByRole('button',{name:'Remove image 1'}).click()
  await note.locator('#note-save').click()
  assert.equal(await card('Destination').locator('img').count(),0)
  await importAnnotations(page,transfer,'0 added, 1 updated')
  await card('Destination').locator('img').waitFor()
  await page.locator('#share').click()
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()])
  await open('Region capture annotated.pdf',await readFile(await download.path()))
  assert.deepEqual(JSON.parse((await downloadAnnotations(page)).buffer).annotations.find(m=>m.id==='paste').images,[png])
  await page.context().clearPermissions()
}
