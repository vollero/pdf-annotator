import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import { exportAnnotations } from '../extension/src/annotation-file.js'

export async function checkLinkTree(page, importAnnotations) {
  const pdf = await PDFDocument.create()
  for (let i=0; i<3; i++) pdf.addPage([400,500])
  const bytes = Buffer.from(await pdf.save())
  const open = async (name, buffer) => {
    await page.locator('#file').setInputFiles({name, mimeType:'application/pdf', buffer})
    await page.locator('#filename').filter({hasText:name}).waitFor()
  }
  await open('Tree review.pdf', bytes)
  const toggle = page.getByRole('button',{name:'Link tree',exact:true})
  const tree = page.getByRole('navigation',{name:'Note link tree'})
  const root = tree.getByLabel('Starting annotation')
  const at = n => page.locator('.paper.current[data-page="'+n+'"] .destination-marker').waitFor()
  await toggle.click()
  await tree.getByText('No visible annotations in this document.').waitFor()
  const marks = [
    {id:'start', type:'note', page:1, point:[.1,.2], text:'First step', links:[{annotation:'reply'}]},
    {id:'reply', type:'comment', page:2, text:'Check units',
      passages:[{page:2,rects:[[.2,.3,.2,.05]],quote:'Units'}], links:[{annotation:'result'}]},
    {id:'result', type:'highlight', page:3, set:'Results', rects:[[.1,.4,.4,.03]], text:'Final value',
      links:[{annotation:'start'},{page:1,point:[.6,.6],label:'Table 1'}]},
    {id:'ink', type:'draw', page:2, points:[[.3,.3],[.4,.4]], text:''}
  ].map(mark=>({...mark,color:'#bbbb66'}))
  const file = exportAnnotations(createHash('sha256').update(bytes).digest('hex'),3,marks,['Results'])
  await importAnnotations(page,{name:'tree.json',mimeType:'application/json',buffer:Buffer.from(await file.arrayBuffer())},'4 added')
  assert.equal(await root.inputValue(),'start')
  assert.equal(await root.locator('option').count(),4)
  await tree.getByRole('button',{name:/Links for Passage comment/}).press('Enter')
  const comment = tree.locator('.link-tree-children').first()
  await comment.getByRole('button',{name:/Links for Highlight/}).click()
  const result = comment.locator('.link-tree-children')
  const back = result.getByRole('link',{name:/First step.*Already on this branch/})
  await back.waitFor()
  assert.equal(await result.getByRole('button',{name:/Links for Note/}).count(),0)
  const point = result.getByRole('link',{name:/Table 1/})
  await point.press('Enter')
  await at(1)
  assert.equal(await point.evaluate(el=>document.activeElement===el),true)
  await comment.getByRole('link',{name:/Final value/,exact:false}).first().click()
  await at(3)
  await back.click()
  await at(1)
  await page.locator('#manage-sets').click()
  await page.locator('#sets-dialog').getByRole('checkbox',{name:'Results',exact:true}).uncheck()
  await page.locator('#sets-dialog').getByRole('button',{name:'Done',exact:true}).click()
  await comment.getByText('Unavailable annotation',{exact:true}).waitFor()
  assert.equal(await tree.getByText(/Final value/).count(),0)
  await root.selectOption('ink')
  await at(2)
  await tree.getByText('This annotation has no document links.').waitFor()
  await toggle.click()
  const search = page.getByRole('searchbox',{name:'Search annotations'})
  await search.fill('First step')
  await toggle.click()
  assert.equal(await root.locator('option').count(),3)
  await toggle.click()
  assert.equal(await search.inputValue(),'First step')
  await toggle.click()
  await open('Another tree.pdf',Buffer.concat([bytes,Buffer.from('\n')]))
  await tree.getByText('No visible annotations in this document.').waitFor()
  assert.equal(await root.locator('option').count(),0)
  await toggle.click()
}
