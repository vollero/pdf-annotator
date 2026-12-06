import {isFillOnly} from './region-fill.js'
import { dateLine } from './annotation-dates.js'
import { incomingLinks } from './document-links.js'
import { icon } from './icons.js'
import { readableNoteText, renderNoteText } from './note-format.js'
import { wrapNoteAction } from './note-action.js'
import { defaultSet, setLabel } from './annotation-sets.js'
import { commentByline } from './comment-details.js'
import { annotationTitle, populateMarkupPicker } from './annotations.js'
import { markupLabels } from './markup.js'
import { isNote, isPageNote, noteStatus, partOnPage, quotedText } from './mark-data.js'

function el(tag,cls,text) {
  const e=document.createElement(tag)
  if(cls) e.className=cls
  if(text) e.textContent=text
  return e
}

function searchAnnotations(marks, query, pagePrefix) {
  if (!query) return marks
  const pageNumber = pagePrefix ? Number(pagePrefix[1]) : null
  const words = query.slice(pagePrefix?.[0].length ?? 0).match(/\S+/gu) ?? []
  const barePage = /^\d+$/u.test(query) ? Number(query) : null
  return marks.filter(mark => {
    if (pageNumber !== null && !partOnPage(mark,pageNumber)) return false
    if (!words.length || (barePage !== null && partOnPage(mark,barePage))) return true
    const noteText = readableNoteText(mark)
    const content = mark.type === 'comment' ? noteText + '\n' + quotedText(mark) : noteText
    const replies = (mark.replies ?? []).map(entry=>[entry.author,entry.text].join(' ')).join('\n')
    const text = (content+'\n'+commentByline(mark)+'\n'+replies).normalize('NFC').toLowerCase()
    return words.every(word => text.includes(word))
  })
}

let filterMarks
function fillFilter(select,values) {
  const selected = select.value
  const labels = new Map()
  for (const value of values) {
    if (value && !labels.has(value.toLowerCase())) labels.set(value.toLowerCase(),value)
  }
  const options = document.createDocumentFragment()
  for (const [value,label] of [...labels].sort((a,b)=>a[1].localeCompare(b[1]))) options.append(new Option(label,value))
  select.replaceChildren(select.options[0],options)
  select.value = labels.has(selected) ? selected : ''
  select.parentElement.hidden = !labels.size
}

export function renderCards({marks,page,currentOnly,selected,jump,destinations,editDocumentLinks,openNotebook,replayDrawing,snapshot,edit,convert,notePreview,recolor,editMarkLine,editMarkFill,remove,setDone,setStyle,sets,moveToSet}) {
  const container=document.getElementById('cards'), frag=document.createDocumentFragment()
  document.getElementById('annotation-count').textContent=marks.length
  const actionFilter = document.getElementById('action-filter')
  const authorFilter = document.getElementById('author-filter'), tagFilter = document.getElementById('tag-filter')
  if (filterMarks !== marks) {
    fillFilter(authorFilter,marks.map(mark=>mark.author))
    fillFilter(tagFilter,marks.flatMap(mark=>mark.tags ?? []))
    filterMarks = marks
  }
  const query = document.getElementById('annotation-search').value.trim().normalize('NFC').toLowerCase()
  const pagePrefix = /^page\s+(\d+)(?:\s+|$)/u.exec(query)
  const pageQuery = pagePrefix ? Number(pagePrefix[1]) : /^\d+$/u.test(query) ? Number(query) : null
  const onPages = currentOnly ? marks.filter(m => partOnPage(m,page)) : marks
  const found = currentOnly && pagePrefix && pageQuery !== page ? [] : searchAnnotations(onPages,query,pagePrefix)
  const author = authorFilter.value, tag = tagFilter.value
  const matches = author || tag ? found.filter(mark=>(!author || mark.author?.toLowerCase()===author) &&
    (!tag || mark.tags?.some(value=>value.toLowerCase()===tag))) : found
  const todo = matches.filter(m => m.done === false).length
  const done = matches.filter(m => m.done === true).length
  actionFilter.options[1].textContent = 'To do (' + todo + ')'
  actionFilter.options[2].textContent = 'Done (' + done + ')'
  const hasActions = marks.some(m => m.done !== undefined)
  if (!hasActions) actionFilter.value = 'all'
  document.getElementById('action-filter-wrap').hidden = !hasActions
  const status = actionFilter.value
  const visible = matches.filter(m => status === 'all' || m.done === (status === 'done')).map(mark => ({
    mark, part:partOnPage(mark,currentOnly ? page : pageQuery ?? mark.page) ?? mark.passages?.[0] ?? mark
  })).sort((a,b)=>a.part.page-b.part.page)
  const summary = document.getElementById('search-summary')
  const searched = query || author || tag
  const resultCount = searched ? visible.length + (visible.length === 1 ? ' matching annotation' : ' matching annotations') : ''
  if (summary.textContent !== resultCount) summary.textContent = resultCount
  const focused = document.activeElement
  const focusedBody = focused.closest('.card-body')
  const focusedResultId = focusedBody?.dataset.id
  const focusedLink = focusedBody ? [...focusedBody.querySelectorAll('a')].indexOf(focused) : -1
  const focusIndex = focused.matches('.card-check') ? [...container.querySelectorAll('.card-check')].indexOf(focused) : -1
  let focusedResult
  const incoming=incomingLinks(marks)
  const expanded=new Set([...container.querySelectorAll('.card-links[open]')].map(node=>node.dataset.id))
  let previous
  for(const {mark,part} of visible) {
    if(part.page!==previous) {
      const header=el('h3','page-label','Page '+part.page)
      header.prepend(icon('page'))
      frag.append(header); previous=part.page
    }
    const card=el('article','card'+(selected===mark.id?' selected':'')),head=el('div','card-head')
    card.id = 'annotation-card-' + mark.id
    card.style.setProperty('--tone',isFillOnly(mark) ? mark.regionFill.color : mark.color)
    const symbol=el('span','card-icon')
    symbol.append(icon(isFillOnly(mark) ? 'fill' : mark.type === 'comment' ? 'note' : mark.type))
    const more=el('button','icon-button more')
    const title = mark.type === 'highlight' && mark.style ? markupLabels[mark.style] : annotationTitle(mark)
    more.setAttribute('aria-label',title+' actions')
    more.setAttribute('aria-expanded','false')
    more.append(icon('more'))
    const del=el('button','delete-mark','Delete')
    del.prepend(icon('trash'))
    del.setAttribute('aria-label','Delete '+title.toLowerCase()+' on page '+part.page)
    del.onclick=()=>{if (remove(mark)) document.getElementById('undo').focus({preventScroll:true})}
    head.append(symbol,el('span','card-title',title),del,more)
    if (sets.names.length) head.insertBefore(el('span','card-set',setLabel(sets,mark.set ?? defaultSet)),del)
    const content = document.createDocumentFragment()
    renderNoteText(content,mark,'',true,destinations.create)
    if (mark.type==='region' && !mark.text.trim() && !mark.images) content.append('Show on page '+part.page)
    if (mark.type === 'comment') content.prepend(el('span','card-quote',quotedText(mark)))
    const label = 'Show on page '+part.page
    const {element:body,button} = wrapNoteAction(content,label,()=>jump(mark,part))
    body.className = 'card-body'+(mark.type==='highlight'?' quoted':'')
    if (body === button && body.querySelector('math')) {
      const quote = mark.type === 'comment' ? quotedText(mark)+'\n' : ''
      body.setAttribute('aria-label',quote+readableNoteText(mark))
    }
    body.dataset.id = mark.id
    if (focusedResultId === mark.id) focusedResult = body.querySelectorAll('a')[focusedLink] ?? button
    button.title=label
    card.append(head,body,dateLine(mark))
    const outgoing=mark.links ?? [], backlinks=incoming.get(mark.id) ?? []
    if (outgoing.length || backlinks.length) {
      const details=el('details','card-links')
      details.dataset.id=mark.id
      details.append(el('summary','','Document links ('+(outgoing.length+backlinks.length)+')'))
      const items=el('div')
      function showLinks() {
        if (!details.open || items.childElementCount) return
        for (const [heading,list] of [['Links to',outgoing],['Linked from',backlinks]]) {
          if (!list.length) continue
          items.append(el('strong','',heading))
          for (const link of list) {
            items.append(destinations.create(mark,link,true))
          }
        }
      }
      details.append(items)
      details.open=expanded.has(mark.id)
      details.ontoggle=showLinks
      showLinks()
      card.append(details)
    }
    if (mark.recording) {
      const replay=el('button','appearance-link','Replay drawing')
      replay.setAttribute('aria-haspopup','dialog')
      replay.onclick=()=>replayDrawing(mark)
      card.append(replay)
    }
    if (mark.notebook) {
      const button=el('button','appearance-link','Open notebook · '+mark.notebook.length+(mark.notebook.length===1?' page':' pages'))
      button.onclick=()=>openNotebook(mark);card.append(button)
    }
    if (mark.replies?.length) {
      const replies = el('button','appearance-link',mark.replies.length+(mark.replies.length===1 ? ' reply' : ' replies'))
      replies.onclick = ()=>{ edit(mark); document.getElementById('discussion').open = true }
      card.append(replies)
    }
    const byline = commentByline(mark)
    if (byline) card.append(el('p','comment-byline',byline))
    if (mark.done !== undefined) {
      const label = el('label','check-label')
      const box = el('input','card-check')
      box.type = 'checkbox'
      box.checked = mark.done
      box.dataset.id = mark.id
      box.setAttribute('aria-label','Mark action as done on page ' + mark.page + ': ' + readableNoteText(mark).slice(0,100))
      box.onchange = () => setDone(mark, box.checked)
      label.append(box, noteStatus(mark))
      card.append(label)
    }
    more.onclick=()=>{
      const open=more.getAttribute('aria-expanded')==='true'
      closeCardMenus()
      if(open) return
      more.setAttribute('aria-expanded','true')
      const menu=el('div','card-menu')
      const focusActions = () => {
        const body = [...container.querySelectorAll('.card-body')].find(b=>b.dataset.id===mark.id)
        body?.closest('.card')?.querySelector('.more')?.focus({preventScroll:true})
      }
      if(isNote(mark)) {
        const change=el('button','',mark.type==='comment' ? 'Edit comment' : mark.type==='region' && !mark.text.trim() && !mark.images ? 'Add note' : 'Edit note')
        change.prepend(icon('draw'))
        change.onclick=()=>{closeCardMenus();edit(mark,focusActions)}
        menu.append(change)
      } else {
        const links=el('button','','Edit document links')
        links.onclick=()=>{closeCardMenus();editDocumentLinks(mark)}
        menu.append(links)
      }
      if (mark.type==='draw' || mark.type==='region') {
        const style=el('button','',mark.type==='draw' ? 'Stroke style…' : 'Border style…')
        style.prepend(icon(mark.type==='draw' ? 'draw' : 'region'))
        style.setAttribute('aria-haspopup','dialog')
        style.onclick=()=>{closeCardMenus();more.focus({preventScroll:true});editMarkLine(mark)}
        menu.append(style)
      }
      if (mark.type==='region') {
        const fill=el('button','','Fill style…')
        fill.prepend(icon('fill'))
        fill.setAttribute('aria-haspopup','dialog')
        fill.onclick=()=>{closeCardMenus();more.focus({preventScroll:true});editMarkFill(mark)}
        menu.append(fill)
        if (!mark.notebook) {
          const book=el('button','','Add notebook')
          book.setAttribute('aria-haspopup','dialog')
          book.prepend(icon('note'))
          book.onclick=()=>{closeCardMenus();more.focus({preventScroll:true});openNotebook(mark)}
          menu.append(book)
        }
        const image=el('button','','Region snapshot…')
        image.setAttribute('aria-haspopup','dialog')
        image.onclick=()=>{closeCardMenus();more.focus({preventScroll:true});snapshot(mark)}
        menu.append(image)
      }
      const pin=el('button','',notePreview.pinnedId===mark.id ? 'Unpin preview' : 'Pin preview')
      pin.prepend(icon('pin'))
      pin.onclick=()=>{
        closeCardMenus()
        notePreview.togglePin(mark.id)
        more.focus({preventScroll:true})
      }
      const menuDelete=el('button','','Delete')
      menuDelete.prepend(icon('eraser'))
      menuDelete.onclick=del.onclick
      menu.append(pin,menuDelete)
      if (isPageNote(mark)) {
        const toRegion = mark.type === 'note'
        const button = el('button','',toRegion ? 'Convert to region note' : 'Convert to point note')
        button.prepend(icon(toRegion ? 'region' : 'note'))
        button.onclick=async()=>{
          closeCardMenus()
          more.focus({preventScroll:true})
          await convert(mark)
          focusActions()
        }
        menu.append(button)
      }
      if (mark.type === 'highlight' || mark.type === 'comment') {
        const label = el('label','','Markup style')
        const picker = el('select')
        populateMarkupPicker(picker,mark.style,mark.type==='comment')
        picker.onchange = () => {
          setStyle(mark,picker.value)
          focusActions()
        }
        label.append(picker)
        menu.append(label)
      }
      const color=el('button','','Change color')
      if (sets.names.length) {
        const label = el('label','','Move to set')
        const picker = el('select')
        for (const key of [defaultSet,...sets.names]) {
          if (!sets.archived?.includes(key)) picker.add(new Option(setLabel(sets,key),key))
        }
        picker.value = mark.set ?? defaultSet
        picker.onchange = ()=>{
          moveToSet(mark,picker.value)
          focusActions()
          if (!document.activeElement.closest('.card')) document.getElementById('manage-sets').focus()
        }
        label.append(picker)
        menu.append(label)
      }
      color.prepend(icon('palette'))
      color.setAttribute('aria-haspopup','dialog')
      color.onclick=async()=>{
        closeCardMenus()
        more.focus({preventScroll:true})
        await recolor(mark)
        focusActions()
      }
      menu.append(color)
      card.append(menu)
      menu.querySelector('button,select').focus()
    }
    frag.append(card)
  }
  if (!visible.length && searched) {
    frag.append(el('p','empty','Try another search or change the filters.'))
  } else if (!marks.length && new Set([...sets.hidden,...(sets.archived ?? [])]).size === sets.names.length+1) {
    frag.append(el('p','empty','All annotation sets are hidden or archived. Open Annotation sets to show one.'))
  } else if (!visible.length) {
    const empty = status === 'all' ? (currentOnly ? 'No annotations on this page.' : 'Choose a tool and mark the page. Your annotations will appear here.')
      : (status === 'todo' ? 'No actions to do' : 'No completed actions') + (currentOnly ? ' on this page.' : '.')
    frag.append(el('p','empty',empty))
  }
  container.replaceChildren(frag)
  if (focusedResult) focusedResult.focus({preventScroll:true})
  if (focusIndex >= 0) {
    const boxes = [...container.querySelectorAll('.card-check')]
    const next = boxes.find(box => box.dataset.id === focused.dataset.id) ?? boxes[Math.min(focusIndex, boxes.length - 1)]
    const target = next ?? (hasActions ? actionFilter : document.getElementById('filter'))
    target.focus()
  }
}
export function closeCardMenus() {
  document.querySelectorAll('.card-menu').forEach(el=>el.remove())
  document.querySelectorAll('.more[aria-expanded="true"]').forEach(el=>el.setAttribute('aria-expanded','false'))
}
