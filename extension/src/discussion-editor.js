import {locale, t} from './i18n.js'
import { newEntry, saveHistory, threadRows } from './discussion.js'
import { validAuthor } from './comment-details.js'

const $ = id=>document.getElementById(id)
function element(tag,text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function action(text,click) {
  const button = element('button',text)
  button.type = 'button'
  button.className = 'appearance-link'
  button.onclick = click
  return button
}
function heading(entry,title) {
  const head = element('div',title+' · '+(entry.author ?? t('Anonymous'))+' · ')
  const time = element('time',new Date(entry.at).toLocaleString(locale))
  time.dateTime = entry.at
  head.append(time)
  return head
}

export function openDiscussion(original,defaultAuthor,previewBody) {
  const rows = threadRows(original.replies)
  const versions = original.history?.versions ?? []
  $('discussion').open = false
  $('versions').open = false
  $('discussion-title').textContent = t('Discussion and version history')+(rows.length ? ' ('+t(rows.length===1 ? '{0} reply' : '{0} replies',rows.length)+')' : '')
  $('contributor').value = defaultAuthor
  $('contributor').setCustomValidity('')
  $('contributor').oninput = ()=>$('contributor').setCustomValidity('')
  $('reply-text').value = ''
  $('track-history').checked = !!original.history?.enabled
  $('versions-title').textContent = t('Saved versions')+' ('+versions.length+')'
  $('versions').hidden = !versions.length
  let parent
  function target(row) {
    parent = row?.entry.id
    $('reply-target').textContent = row ? t('Reply to #{0} by {1}',row.number,row.entry.author ?? t('Anonymous')) : t('Reply to the original comment')
    $('reply-root').hidden = !row
  }
  target()
  $('reply-root').onclick = ()=>{ target(); $('reply-text').focus() }
  $('reply-list').replaceChildren(...rows.map(row=>{
    const {entry,number,parentNumber,depth} = row
    const item = document.createElement('article')
    item.style.marginInlineStart = Math.min(depth,4)*0.8+'em'
    item.append(heading(entry,'#'+number+(parentNumber ? ' '+t('in reply to #{0}',parentNumber) : '')),element('p',entry.text),
      action(t('Reply to #{0}',number),()=>{ target(row); $('reply-text').focus() }))
    return item
  }))
  $('version-list').replaceChildren(...versions.map((entry,i)=>{
    const item = document.createElement('article')
    item.append(heading(entry,t(entry.baseline ? 'Snapshot {0}' : 'Version {0}',i+1)),element('p',entry.text),
      action(t('Use version {0}',i+1),()=>{
        $('note-text').value = entry.text
        $('note-markdown').checked = entry.textFormat === 'markdown'
        $('markdown-preview').hidden = !$('note-markdown').checked
        previewBody()
        $('note-text').focus()
      }))
    return item
  }).reverse())

  return function applyDiscussion(mark,current) {
    const actor = $('contributor').value.trim().normalize('NFC')
    if (actor && !validAuthor(actor)) {
      $('discussion').open = true
      $('contributor').setCustomValidity(t('Enter a name up to 100 characters on one line.'))
      $('contributor').reportValidity()
      return false
    }
    const reply = $('reply-text').value.trim()
    if (reply) {
      if (parent && !current?.replies?.some(entry=>entry.id===parent)) throw new Error('The parent reply was removed. Choose the original comment to post this reply.')
      const entry = newEntry(reply,actor)
      if (parent) entry.parent = parent
      mark.replies = [...(mark.replies ?? []),entry]
    }
    const selected = $('track-history').checked
    const enabled = selected === !!original.history?.enabled ? !!current?.history?.enabled : selected
    const history = saveHistory(current,mark,enabled,actor || (!current ? mark.author : ''))
    if (history) mark.history = history
    return true
  }
}
