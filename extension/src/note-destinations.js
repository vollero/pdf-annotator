import {t} from './i18n.js'
import { linkTitle, resolveLink, annotationTitle } from './document-links.js'
import { noteStatus } from './mark-data.js'
import { renderNoteText } from './note-format.js'

export function bindDestinations(getMarks, follow) {
  const preview=document.getElementById('destination-tooltip')
  let cached, byId, anchor
  function resolve(link) {
    const marks=getMarks()
    if (marks!==cached) {
      cached=marks
      byId=new Map(marks.map(mark=>[mark.id,mark]))
    }
    return resolveLink(link,byId)
  }
  function hide() {
    if (!anchor) return
    anchor.removeAttribute('aria-describedby')
    anchor=null
    preview.hidePopover()
    preview.replaceChildren()
  }
  function show(element,link) {
    hide()
    const dest=resolve(link)
    if (!dest?.target) return
    const heading=document.createElement('strong'), body=document.createElement('div')
    heading.textContent=annotationTitle(dest.target)+' · '+t('Page {0}',dest.page)
    renderNoteText(body,dest.target,noteStatus(dest.target),false)
    preview.replaceChildren(heading,body)
    preview.style.setProperty('--tone',dest.target.color)
    const host=element.closest('dialog') ?? document.body
    host.append(preview)
    anchor=element
    element.setAttribute('aria-describedby',preview.id)
    preview.showPopover()
    position()
  }
  function position() {
    const box=anchor.getBoundingClientRect(), size=preview.getBoundingClientRect()
    const top=box.bottom+size.height+6<=innerHeight ? box.bottom+4 : box.top-size.height-4
    preview.style.left=Math.max(4,Math.min(box.left,innerWidth-size.width-4))+'px'
    preview.style.top=Math.max(4,top)+'px'
  }
  // Hide before a modal or a page change can leave a detached trigger on screen.
  document.addEventListener('close',event=>{
    if (anchor && (!anchor.isConnected || event.target.contains(anchor))) hide()
  },true)
  function reposition() {
    if (!anchor) return
    if (anchor.isConnected && anchor===document.activeElement) position()
    else hide()
  }
  // Focusing an offscreen link also scrolls its editor. Keep that link's preview attached.
  document.addEventListener('scroll',reposition,true)
  window.addEventListener('resize',reposition)
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape' && anchor) { hide();event.preventDefault();event.stopImmediatePropagation() }
  },true)
  function create(source,link,asButton=false) {
    const dest=resolve(link)
    const el=document.createElement(asButton?'button':dest?'a':'span')
    el.className=asButton?'appearance-link':'note-link'
    el.textContent=linkTitle(dest)
    if (link.annotation) el.dataset.annotationRef=link.annotation
    if (asButton) {el.type='button';el.disabled=!dest}
    if (!dest) {
      el.setAttribute('aria-disabled','true')
      return el
    }
    if (!asButton) el.href='#pdf-page-'+dest.page
    el.onpointerenter=event=>{if (event.pointerType!=='touch') show(el,link)}
    el.onfocus=()=>show(el,link)
    el.onpointerleave=()=>{if (anchor===el && document.activeElement!==el) hide()}
    el.onblur=()=>{if (anchor===el) hide()}
    el.onclick=event=>{
      event.preventDefault()
      event.stopPropagation()
      hide()
      const current=resolve(link)
      if (current) follow(source,current,el)
    }
    return el
  }
  function append(container,mark) {
    if (!mark.links?.length) return
    const inline=new Set([...container.querySelectorAll('[data-annotation-ref]')].map(el=>el.dataset.annotationRef))
    const list=document.createElement('span')
    list.className='note-destinations'
    for (const link of mark.links) if (!inline.has(link.annotation)) list.append(create(mark,link))
    if (list.childElementCount) container.append(list)
  }
  return {create,append,resolve,hide}
}
