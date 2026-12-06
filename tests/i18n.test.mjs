import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {languages,resolveLanguage} from '../extension/src/i18n.js'

assert.equal(resolveLanguage('ja',['de-DE']),'ja')
assert.equal(resolveLanguage('auto',['pt-BR','es-MX']),'es')
assert.equal(resolveLanguage('auto',['zh-Hant-TW']),'zh-CN')
assert.equal(resolveLanguage('invalid',['pl']),'en')

const placeholders = text => [...text.matchAll(/\{\d+\}/g)].map(match=>match[0]).sort()
let keys
for (const code of languages.keys()) {
  const manifest = JSON.parse(await readFile(new URL('../extension/_locales/'+code.replace('-','_')+'/messages.json',import.meta.url)))
  for (const key of ['extensionName','extensionDescription','actionTitle']) assert.ok(manifest[key].message)
  if (code==='en') continue
  const catalog = JSON.parse(await readFile(new URL('../extension/locales/'+code+'.json',import.meta.url)))
  keys ??= Object.keys(catalog).sort()
  assert.deepEqual(Object.keys(catalog).sort(),keys)
  for (const [key,value] of Object.entries(catalog)) {
    assert.ok(value.trim(),code+' '+key)
    assert.deepEqual(placeholders(value),placeholders(key),code+' '+key)
  }
}

// Fixed translation keys in the editor must have a bundled entry in every language.
const sources = new URL('../extension/src/',import.meta.url)
for (const name of await readdir(sources)) {
  if (!name.endsWith('.js')) continue
  const code = await readFile(new URL(name,sources),'utf8')
  for (const match of code.matchAll(/(?<![\w.])t\(\s*'([^'\n]+)'/g)) {
    assert.ok(keys.includes(match[1]),name+' is missing a translation for '+match[1])
  }
}
