import {bindAndroidTextSelection} from './platform.js'

// A collapsed range gives the caret edge even for RTL text and backward selections.
function endpoint(range,start) {
  const caret=range.cloneRange()
  caret.collapse(start)
  const edge=caret.getBoundingClientRect()
  if (edge.height || edge.width) return edge
  // Selecting an entire element can leave the caret between text-layer spans.
  const rects=range.getClientRects()
  const line=rects[start ? 0 : rects.length-1]
  if (line) return new DOMRect(start ? line.left : line.right,line.top,0,line.height)
}

export function bindSelectionMenu(scroller,getTool,getRange,apply) {
  const menu=document.getElementById('selection-actions'), style=document.getElementById('selection-style')
  if (globalThis.MarginAndroid) bindAndroidTextSelection(scroller,getTool)
  let range, backward=false, pointer=null, frame=0

  function clear() {
    range=null
    menu.hidden=true
  }
  function place() {
    if (!range) return
    if (range.collapsed || !scroller.contains(range.commonAncestorContainer) || document.querySelector('dialog[open]')) return clear()
    const bounds=scroller.getBoundingClientRect(), viewport=window.visualViewport
    const left=Math.max(bounds.left,viewport?.offsetLeft ?? 0)
    const top=Math.max(bounds.top,viewport?.offsetTop ?? 0)
    const right=Math.min(bounds.left+scroller.clientWidth,viewport ? viewport.offsetLeft+viewport.width : innerWidth)
    const bottom=Math.min(bounds.top+scroller.clientHeight,viewport ? viewport.offsetTop+viewport.height : innerHeight)
    const visible=rect=>rect && rect.bottom>top && rect.top<bottom && rect.right>=left && rect.left<=right
    let edge=endpoint(range,backward)
    if (!visible(edge)) edge=endpoint(range,!backward)
    if (!visible(edge)) { menu.hidden=true; return }
    const gap=6
    menu.style.maxWidth=Math.max(0,right-left-2*gap)+'px'
    menu.hidden=false
    const box=menu.getBoundingClientRect()
    const x=Math.max(left+gap,Math.min(edge.left-box.width/2,right-gap-box.width))
    const y=edge.bottom+gap+box.height<=bottom-gap ? edge.bottom+gap : edge.top-gap-box.height
    menu.style.left=x-bounds.left+'px'
    menu.style.top=Math.max(top+gap,Math.min(y,bottom-box.height-gap))-bounds.top+'px'
  }
  function schedule() {
    if (range && !frame) frame=requestAnimationFrame(()=>{frame=0;place()})
  }
  function update() {
    if (pointer!==null || getTool()!=='select' || document.querySelector('dialog[open]')) return clear()
    const next=getRange()
    if (next) {
      range=next.cloneRange()
      const selection=getSelection()
      backward=selection.focusNode===range.startContainer && selection.focusOffset===range.startOffset
    } else if (!menu.contains(document.activeElement)) return clear()
    schedule()
  }
  document.addEventListener('selectionchange',update)
  document.addEventListener('pointerdown',event=>{
    if (menu.contains(event.target)) return
    clear()
    if (event.isPrimary && event.button===0 && getTool()==='select' && event.target.closest('#sheets .textLayer')) pointer=event.pointerId
  },true)
  function finish(event) {
    if (pointer!==event.pointerId) return
    pointer=null
    update()
  }
  window.addEventListener('pointerup',finish)
  window.addEventListener('pointercancel',finish)
  window.addEventListener('blur',()=>{pointer=null})
  scroller.addEventListener('scroll',schedule,{passive:true})
  new ResizeObserver(schedule).observe(scroller)
  window.visualViewport?.addEventListener('resize',schedule)
  window.visualViewport?.addEventListener('scroll',schedule)
  // Preserve the browser selection when clicking an action. The native picker can
  // take focus, so commands also retain a Range until the reader chooses an action.
  menu.addEventListener('mousedown',event=>{if (event.target.closest('button')) event.preventDefault()})
  function dismiss() {
    if (menu.contains(document.activeElement)) scroller.focus({preventScroll:true})
    clear()
    getSelection().removeAllRanges()
  }
  function choose(action) {
    if (action==='dismiss') return dismiss()
    if (!range || range.collapsed || !scroller.contains(range.commonAncestorContainer)) return clear()
    const selected=range
    if (action!=='copy') clear()
    apply(action,selected,style.value)
  }
  menu.addEventListener('click',event=>{
    const button=event.target.closest('[data-selection]')
    if (button) choose(button.dataset.selection)
  })
  document.addEventListener('keydown',event=>{
    if (menu.hidden || document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key==='Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      dismiss()
    } else if (event.key==='Tab' && !event.shiftKey && !menu.contains(document.activeElement)) {
      event.preventDefault()
      style.focus({preventScroll:true})
    } else if (event.key.toLowerCase()==='c' && !event.repeat && !event.target.closest('input,select,textarea,[contenteditable="true"]')) {
      event.preventDefault()
      choose('comment')
    }
  })
  menu.addEventListener('focusout',event=>{
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) clear()
  })
  return clear
}
