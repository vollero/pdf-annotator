import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {PDFDocument} from 'pdf-lib'
import {exportAnnotations} from '../extension/src/annotation-file.js'

export async function checkCardCenter(page, importAnnotations) {
  const pdf = await PDFDocument.create()
  for (let i=0; i<3; i++) pdf.addPage([600,1100])
  const buffer = Buffer.from(await pdf.save())
  await page.locator('#file').setInputFiles({name:'Card navigation.pdf',mimeType:'application/pdf',buffer})
  await page.locator('#filename').filter({hasText:'Card navigation.pdf'}).waitFor()
  const marks = [
    {id:'region',type:'region',page:1,point:[.48,.4],size:[.24,.12],text:'Inspect this diagram'},
    {id:'pin',type:'note',page:1,point:[.5,.58],text:'Check the units'},
    {id:'top',type:'highlight',page:1,rects:[[.12,0,.2,.01]],text:'Title'},
    {id:'passage',type:'comment',page:2,style:'none',text:'Compare these pages',passages:[
      {page:2,rects:[[.1,.7,.25,.02]],quote:'First part'},
      {page:3,rects:[[.5,.02,.2,.02]],quote:'Last part'}
    ]}
  ].map(mark=>({...mark,color:'#eeddaa'}))
  const transfer = exportAnnotations(createHash('sha256').update(buffer).digest('hex'),3,marks)
  await importAnnotations(page,{name:'center.json',mimeType:'application/json',buffer:Buffer.from(await transfer.arrayBuffer())},'4 added')

  const toggle = page.getByRole('checkbox',{name:'Center PDF on card selection'})
  const hover = page.getByRole('checkbox',{name:'Follow highlights and notes on hover'})
  const card = id => page.locator('#annotation-card-'+id+' .card-body')
  const viewer = page.locator('#scroller')
  const zoom = page.locator('#zoom-value')
  const scroll = () => viewer.evaluate(el=>[el.scrollLeft,el.scrollTop])
  // Check a known point in the PDF, independently of the position of the ring.
  async function centered(number,x,y) {
    await page.waitForFunction(({number,x,y})=>{
      const paper=document.querySelector('.paper.current'), view=document.getElementById('scroller')
      if (Number(paper.dataset.page)!==number || !paper.querySelector('.destination-marker')) return false
      const box=paper.getBoundingClientRect(), viewport=view.getBoundingClientRect()
      return Math.abs(box.left + x*box.width - viewport.left - view.clientWidth/2)<2 &&
        Math.abs(box.top + y*box.height - viewport.top - view.clientHeight/2)<2
    },{number,x,y})
  }
  assert.equal(await toggle.isChecked(),false)
  await toggle.check()
  await page.locator('#save-state').getByText('Saved locally',{exact:true}).waitFor()
  await page.reload()
  await card('region').waitFor()
  assert.equal(await toggle.isChecked(),true)
  assert.equal(await hover.isChecked(),false)
  for (let i=0; i<3; i++) await page.locator('#zoom-in').click()
  const scale = await zoom.textContent()
  await card('region').click()
  await centered(1,.60,.46)
  assert.equal(await zoom.textContent(),scale)

  await toggle.uncheck()
  await viewer.evaluate(el=>el.scrollBy(40,70))
  const before = await scroll()
  await card('region').click()
  assert.deepEqual(await scroll(),before,'A visible annotation stays in place when centering is off')
  await toggle.check()
  await card('region').press('Enter')
  await centered(1,.60,.46)
  assert.ok(await card('region').evaluate(el=>el===document.activeElement))
  await card('pin').click()
  await centered(1,.5+9/600,.58+9/1100)
  await card('top').click()
  assert.equal((await scroll())[1],0,'At the edge of the document, centering stops at the scroll limit')

  await page.locator('#page-layout').selectOption('continuous')
  const search = page.getByRole('searchbox',{name:'Search annotations'})
  await search.fill('page 3')
  await card('passage').click()
  await centered(3,.6,.03)
  assert.equal(await search.inputValue(),'page 3')
  await search.fill('')
  const viewport = page.viewportSize()
  await page.setViewportSize({width:760,height:viewport.height})
  await card('region').click()
  await centered(1,.6,.46)
  assert.ok(await page.locator('#annotations-panel').isHidden())
  assert.ok(await page.locator('.paper.current').evaluate(el=>el===document.activeElement))
  await page.setViewportSize(viewport)
  await page.locator('#annotations-toggle').click()
  await toggle.uncheck()
  await page.locator('#page-layout').selectOption('single')
}
