import {t} from './i18n.js'
import { annotationTitle } from './annotations.js'
import { noteStatus } from './mark-data.js'
import { renderNoteText } from './note-format.js'
import { commentByline } from './comment-details.js'

// Listen on the page stack because scrolling and zooming replace its SVG markers.
export function bindNotePreview(stack, preview, findNote, edit, remove, destinations, snapshot) {
  const scroller = stack.parentElement
  const body = preview.querySelector('#preview-text'), source = preview.querySelector('#preview-source')
  const button = preview.querySelector('#preview-pin')
  const capture=preview.querySelector('#preview-snapshot')
  let marker, pinnedId = null, closeTimer
  let displayed
  const redraws = new MutationObserver(() => {
    if (marker && !marker.isConnected) hideHover()
  })

  function releaseMarker() {
    clearTimeout(closeTimer)
    redraws.disconnect()
    marker?.removeAttribute('aria-describedby')
    marker = null
  }
  function clear() {
    releaseMarker()
    pinnedId = null
    if (preview.contains(document.activeElement)) scroller.focus({preventScroll:true})
    preview.hidden = true
    body.textContent = ''
    displayed = null
    source.textContent = ''
  }
  function hideHover() {
    if (marker) clear()
  }
  function render(note,refreshLinks=false) {
    capture.hidden=note.type!=='region'
    const pinned = pinnedId !== null
    const last = note.passages?.at(-1)?.page ?? note.page
    source.textContent = annotationTitle(note) + ' · ' + (note.page === last ? t('Page {0}',note.page) : t('Pages {0}–{1}',note.page,last))
    const byline = commentByline(note)
    if (byline) source.append(' · '+byline)
    if (displayed !== note || (refreshLinks && note.links?.length)) {
      renderNoteText(body,note,noteStatus(note),true,destinations.create)
      destinations.append(body,note)
      displayed = note
    }
    body.setAttribute('role',pinned || body.querySelector('a') ? 'note' : 'tooltip')
    button.querySelector('span').textContent = t(pinned ? 'Unpin preview' : 'Pin preview')
    preview.setAttribute('aria-label',t(pinned ? 'Pinned note preview' : 'Note preview'))
    preview.style.setProperty('--tone',note.color)
    preview.classList.toggle('pinned',pinned)
    preview.hidden = false
  }
  function togglePin(id) {
    if (pinnedId === id) { clear(); return }
    const note = findNote(id)
    if (!note) return
    const keepScroll = marker?.dataset.id === id
    releaseMarker()
    pinnedId = id
    preview.style.removeProperty('left')
    preview.style.removeProperty('top')
    render(note)
    if (!keepScroll) body.scrollTop = 0
  }
  function refresh() {
    if (pinnedId === null) { hideHover(); return }
    const note = findNote(pinnedId)
    if (note) render(note,true)
    else clear()
  }

  function show(event) {
    if (pinnedId !== null) return
    const next = event.target.closest('.note-marker')
    if (next?.classList.contains('expanded-note')) { hideHover(); return }
    if (!next || (event.type === 'pointerover' && (stack.dataset.tool !== 'select' || event.pointerType === 'touch'))) return
    clearTimeout(closeTimer)
    if (next === marker) return
    hideHover()
    const note = findNote(next.dataset.id)
    if (!note) return
    showAt(next,note,next.getBoundingClientRect())
  }

  function showAt(next,note,box) {
    marker = next
    redraws.observe(stack, {childList:true, subtree:true})
    render(note)
    body.scrollTop = 0
    const view = scroller.getBoundingClientRect()
    const panel = document.getElementById('annotations-panel').getBoundingClientRect()
    const right = panel.width ? Math.min(view.right, panel.left) : view.right
    preview.style.setProperty('--hover-preview-width', Math.max(0, right - view.left - 16) + 'px')
    const {width, height} = preview.getBoundingClientRect()
    const top = box.bottom + 4 + height <= innerHeight - 8 ? box.bottom + 4 : box.top - height - 4
    preview.style.left = Math.max(view.left + 8, Math.min(box.left, right - width - 8)) + 'px'
    preview.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + 'px'
    next.setAttribute('aria-describedby',body.id)
  }

  function leave(event) {
    if (!marker || marker.contains(event.relatedTarget) || preview.contains(event.relatedTarget)) return
    clearTimeout(closeTimer)
    closeTimer = setTimeout(() => {
      if (!marker?.matches(':hover, :focus') && !preview.matches(':hover, :focus-within')) hideHover()
    }, 160)
  }

  stack.addEventListener('contextmenu',event=>{
    if (stack.dataset.tool!=='select' || event.target.closest('a') || document.querySelector('dialog[open]')) return
    const selection=getSelection()
    if (event.target.closest('.textLayer') && (event.pointerType==='touch' || event.sourceCapabilities?.firesTouchEvents ||
        (!selection.isCollapsed && selection.containsNode(event.target,true)))) return
    let target=event.target.closest('.note-marker,.margin-note')
    if (!target && event.target.closest('.paper')) {
      // Enable SVG hit testing just for this lookup, so normal text selection still works.
      stack.classList.add('find-annotation')
      try { target=document.elementFromPoint(event.clientX,event.clientY)?.closest('.ink > [data-id]') }
      finally { stack.classList.remove('find-annotation') }
    }
    const mark=target && findNote(target.dataset.id)
    if (!mark) return
    event.preventDefault()
    clear()
    const box=event.clientX || event.clientY ? {left:event.clientX,top:event.clientY,bottom:event.clientY} : target.getBoundingClientRect()
    showAt(target,mark,box)
    button.focus({preventScroll:true})
  })
  stack.addEventListener('pointerover',show)
  stack.addEventListener('focusin',show)
  stack.addEventListener('pointerout',leave)
  stack.addEventListener('focusout',leave)
  preview.addEventListener('pointerenter',() => clearTimeout(closeTimer))
  preview.addEventListener('pointerleave',leave)
  preview.addEventListener('focusout',leave)
  capture.onclick=()=>{
    const note=findNote(pinnedId ?? marker?.dataset.id)
    if (note?.type==='region') snapshot(note)
  }
  preview.querySelector('#preview-erase').onclick=()=>{
    const note=findNote(pinnedId ?? marker?.dataset.id)
    if (note && remove(note)) clear()
  }
  button.onclick = () => togglePin(pinnedId ?? marker?.dataset.id)
  stack.addEventListener('keydown',event => {
    if (event.target.closest('a')) return
    const target = event.target.closest('.note-marker')
    if (!target) return
    if (event.key.toLowerCase()==='p' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat) {
      event.preventDefault()
      togglePin(target.dataset.id)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      edit(findNote(target.dataset.id))
    }
  })
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && !preview.hidden && !document.querySelector('dialog[open], .card-menu') &&
        !event.target.closest('input,textarea,select,[contenteditable="true"]')) {
      event.stopPropagation()
      clear()
    }
  }, true)
  scroller.addEventListener('scroll',hideHover,{passive:true})
  window.addEventListener('resize',hideHover)
  return {hideHover,clear,refresh,togglePin,get pinnedId() { return pinnedId }}
}
