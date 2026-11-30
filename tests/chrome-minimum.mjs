import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright-core'

// Exercise the declared minimum using ordinary editor controls. Chrome's
// automation-only toolbar commands also used by the full suite are newer.
const dir = path.resolve(process.env.MARGIN_EXTENSION_DIR)
const manifest = JSON.parse(await readFile(path.join(dir,'manifest.json'),'utf8'))
const context = await chromium.launchPersistentContext('',{
  executablePath:process.env.CHROMIUM_PATH,
  channel:'chromium',
  ignoreDefaultArgs:['--disable-extensions'],
  args:['--disable-extensions-except='+dir,'--load-extension='+dir],
})
try {
  assert.equal(context.browser().version().split('.')[0], manifest.minimum_chrome_version)
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
  const page = await context.newPage()
  page.on('pageerror', error => console.error(error.message))
  page.on('console', message => {
    if (['error','warning'].includes(message.type())) console.error(message.text())
  })
  await page.goto(new URL('index.html',worker.url()).href)
  const paper = page.locator('.paper.current[data-ready="true"]')
  await paper.waitFor()
  await page.locator('.tool[data-tool="note"]').click()
  await paper.click({position:{x:80,y:95}})
  await page.locator('#note-text').fill('Minimum Chrome version check')
  await page.getByRole('button',{name:'Save note',exact:true}).click()
  await page.locator('#save-state').filter({hasText:'Saved locally'}).waitFor()
  await page.reload()
  await page.locator('.card').filter({hasText:'Minimum Chrome version check'}).waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'),page.locator('#export').click()])
  assert.equal(download.suggestedFilename(),'Reading the Alps-annotated.pdf')
  const pdf = await PDFDocument.load(await readFile(await download.path()))
  assert.equal(pdf.getPageCount(),3)
  assert.ok(pdf.getPage(0).node.Annots().size() >= 2)
  console.log('Sample rendered, note persisted and annotated PDF exported in Chrome',context.browser().version())
} finally {
  await context.close()
}
