import assert from 'node:assert/strict'
import {PDFDocument} from 'pdf-lib'
import {readFile} from 'node:fs/promises'

// Switch the existing editor in place while it contains text identical to a menu label.
export async function checkLanguages(page, downloadAnnotations) {
  const pdf = await PDFDocument.create()
  pdf.addPage([400,350])
  await page.locator('#file').setInputFiles({name:'Language test.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())})
  await page.locator('#filename').filter({hasText:'Language test.pdf'}).waitFor()
  await page.locator('.paper.current[data-ready="true"]').waitFor()
  const language = page.locator('#ui-language')
  const tools = page.locator('#tools-dialog')
  const openTools = async () => { if (!await tools.isVisible()) await page.locator('#choose-tool').click() }
  const closeTools = () => tools.locator('[data-close]').click()

  await page.locator('button[data-tool="note"]').click()
  await page.locator('.paper.current').click({position:{x:50,y:110}})
  await page.locator('#note-text').fill('Open PDF')
  await page.locator('#note-save').click()
  await page.locator('#save-state').getByText('Saved locally',{exact:true}).waitFor()
  const original = JSON.parse((await downloadAnnotations(page)).buffer)
  await openTools()
  for (const [code,name] of [['it','Apri PDF'],['es','Abrir PDF'],['fr','Ouvrir un PDF'],['de','PDF öffnen'],['zh-CN','打开 PDF'],['ja','PDF を開く'],['en','Open PDF']]) {
    await language.selectOption(code)
    await page.waitForFunction(code=>document.documentElement.lang===code,code)
    assert.equal(await page.locator('#open').textContent(),name)
    assert.equal(await page.locator('.card-body').textContent(),'Open PDF')
    const source = code==='en' ? {} : JSON.parse(await readFile(new URL('../extension/locales/'+code+'.json',import.meta.url)))
    assert.equal(await page.locator('#tool-style').getAttribute('aria-label'),source['Text markup style'] ?? 'Text markup style')
    if (code==='zh-CN' || code==='ja') {
      await closeTools()
      const search = page.locator('#annotation-search')
      await search.fill(code==='ja' ? '２ページ' : '第２页')
      assert.equal(await page.locator('.card').count(),0)
      await search.fill(code==='ja' ? '１ページ Open' : '第１页 Open')
      assert.equal(await page.locator('.card-body').textContent(),'Open PDF')
      await search.fill('')
      await openTools()
    }
  }
  await language.selectOption('it')
  await page.waitForFunction(()=>document.documentElement.lang==='it')
  await closeTools()
  const card = page.locator('.card').filter({has:page.locator('.card-body').filter({hasText:/^Open PDF$/})})
  await card.locator('.more').click()
  await card.getByRole('button',{name:'Modifica nota',exact:true}).click()
  assert.equal(await page.locator('#note-text').inputValue(),'Open PDF')
  assert.equal(await page.locator('#note-save').textContent(),'Salva nota')
  await page.locator('#note-dialog [data-close]').first().click()
  await page.reload()
  await page.locator('.paper.current[data-ready="true"]').waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'),'it')
  await openTools()
  await language.selectOption('en')
  await page.waitForFunction(()=>document.documentElement.lang==='en')
  await closeTools()
  assert.deepEqual(JSON.parse((await downloadAnnotations(page)).buffer),original)
  await card.locator('.delete-mark').click()
  await page.locator('button[data-tool="select"]').click()
  await openTools()
  await language.selectOption('auto')
  await closeTools()
}
