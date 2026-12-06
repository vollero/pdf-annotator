// English source messages also serve as the fallback when a translation is missing.
export const languages = new Map([
  ['en','English'], ['it','Italiano'], ['es','Español'], ['fr','Français'],
  ['de','Deutsch'], ['zh-CN','简体中文'], ['ja','日本語']
])
export let locale = 'en'
let messages = {}, request = 0
const cache = new Map()
const updates = []

export function resolveLanguage(choice, preferred) {
  if (languages.has(choice)) return choice
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0]
    if (base === 'zh') return 'zh-CN'
    if (languages.has(base)) return base
  }
  return 'en'
}

export function t(source, ...values) {
  const pattern = Object.hasOwn(messages,source) ? messages[source] : source
  return values.length ? pattern.replace(/\{(\d+)\}/g, (_,index)=>String(values[index])) : pattern
}

// Register only the original editor template or fixed tool controls, before adding document content.
export function bindTemplate(root) {
  const bindings = []
  const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode, source = node.data, key = source.trim()
    if (!/[A-Za-z]/.test(key) || node.parentElement.closest('code,script,style,[translate="no"]')) continue
    bindings.push(()=>{node.data = source.replace(key,()=>t(key))})
  }
  const selector = '[title],[aria-label],[placeholder]'
  const elements = [...root.querySelectorAll(selector)]
  if (root.matches?.(selector)) elements.unshift(root)
  for (const element of elements) {
    for (const attr of ['title','aria-label','placeholder']) {
      const key = element.getAttribute(attr)
      if (!key) continue
      bindings.push(()=>element.setAttribute(attr,t(key)))
    }
  }
  onLanguageChange(()=>{for (const update of bindings) update()})
}

// Only lifetime-of-editor controls register callbacks. Document UI is re-rendered from its model.
export function onLanguageChange(update) {
  updates.push(update)
}

export async function bindLanguage(select, read, save, refresh) {
  for (const [value,name] of languages) {
    const option = new Option(name,value)
    option.lang = value
    select.add(option)
  }
  const saved = read('language','auto')
  select.value = languages.has(saved) ? saved : 'auto'
  async function apply(choice) {
    const generation = ++request
    const code = resolveLanguage(choice, navigator.languages?.length ? navigator.languages : [navigator.language || 'en'])
    let catalog = {}
    if (code !== 'en') {
      if (!cache.has(code)) {
        const response = await fetch(new URL('../locales/'+code+'.json',import.meta.url))
        if (!response.ok) throw Error('Could not load language')
        cache.set(code,await response.json())
      }
      catalog = cache.get(code)
    }
    if (request !== generation) return
    locale = code
    messages = catalog
    document.documentElement.lang = locale
    for (const update of updates) update()
    refresh()
  }
  async function change() {
    const choice = select.value
    try {
      await apply(choice)
      if (choice === select.value) save('language',choice)
    } catch { if (choice === select.value) select.value = locale }
  }
  select.addEventListener('change',change)
  window.addEventListener('languagechange',()=>{if (select.value === 'auto') change()})
  try { await apply(select.value) } catch { select.value = 'en' }
}
