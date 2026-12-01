const extensionApi = globalThis.browser ?? globalThis.chrome
const editor = extensionApi.runtime.getURL('index.html')
const sourceKey = tabId => 'pdf-source-' + tabId

function toolbarSource(address) {
  if (!address) return
  const url = new URL(address)
  if (!['https:', 'http:', 'file:'].includes(url.protocol) ||
      url.username || url.password || !/\.pdf$/i.test(url.pathname)) return
  url.hash = ''
  return url.href
}

extensionApi.action.onClicked.addListener(async tab => {
  // A browser with a shared background must keep private PDFs out of regular tabs.
  if (tab.incognito && extensionApi.runtime.getManifest().incognito === 'not_allowed') return
  const source = toolbarSource(tab.url)
  if (!source) {
    await extensionApi.tabs.create({windowId:tab.windowId,url: editor})
    return
  }
  // Register the clicked address before loading the editor. Session storage survives
  // background suspension and is cleared when the browser exits.
  const target = await extensionApi.tabs.create({windowId:tab.windowId,url: 'about:blank'})
  const key = sourceKey(target.id)
  try {
    await extensionApi.storage.session.set({[key]: {source, expires: Date.now() + 60_000}})
    await extensionApi.tabs.update(target.id, {url: editor + '#open'})
  } catch {
    await extensionApi.storage.session.remove(key)
    await extensionApi.tabs.update(target.id, {url: editor + '#open'}).catch(() => {})
  }
})

const consuming = new Set()
extensionApi.runtime.onMessage.addListener((message, sender, reply) => {
  if (message !== 'open-clicked-pdf' || sender.id !== extensionApi.runtime.id ||
      sender.frameId !== 0 || sender.url !== editor + '#open' || !Number.isInteger(sender.tab?.id)) return
  const key = sourceKey(sender.tab.id)
  if (consuming.has(key)) { reply(null); return }
  consuming.add(key)
  extensionApi.storage.session.get(key).then(async values => {
    await extensionApi.storage.session.remove(key)
    const entry = values[key]
    reply(entry?.expires > Date.now() ? entry.source : null)
  }).catch(() => reply(null)).finally(() => consuming.delete(key))
  return true
})

extensionApi.tabs.onRemoved.addListener(id => extensionApi.storage.session.remove(sourceKey(id)))
