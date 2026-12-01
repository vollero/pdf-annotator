import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PDFDocument, PDFName} from 'pdf-lib'

export async function checkBrowserExport(file, message) {
  const doc = await PDFDocument.load(await readFile(file))
  assert.equal(doc.getPageCount(), 3)
  const notes = doc.getPage(0).node.Annots()
  assert.ok(Array.from({length:notes.size()}, (_,i) =>
    notes.lookup(i).get(PDFName.of('Contents'))?.decodeText()).includes(message))
  console.log('Exported three pages with the saved review.')
}

if (import.meta.main) await checkBrowserExport(...process.argv.slice(2))
