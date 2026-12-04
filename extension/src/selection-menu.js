import {bindAndroidTextSelection} from './platform.js'
import {markupLabels} from './markup.js'

const shortLabels = {
  underline:'Underline', 'dashed-underline':'Dashed', 'dotted-underline':'Dotted',
  strikethrough:'Strike', 'outline-box':'Outline'
}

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

export function markupSample() {
  const sample=document.createElement('span')
  sample.className='effect-sample'
  sample.setAttribute('aria-hidden','true')
  sample.textContent='Aa'
  return sample
}

export function bindSelectionMenu({scroller,getTool,getStyle,getColor,getRange,apply}) {
  const menu=document.getElementById('selection-actions')
  const effects=document.getElementById('selection-effects')
  const withComment=document.getElementById('selection-with-comment')
  const buttons=Object.entries(markupLabels).map(([style,label])=>{
    const button=document.createElement('button')
    button.type='button'
    button.dataset.effect=style
    button.setAttribute('aria-label',label)
    button.title=label
    button.append(markupSample(),document.createTextNode(shortLabels[style] ?? label))
    return button
  })
  effects.replaceChildren(...buttons)

  function setTabStop(style) {
    for (const button of buttons) button.tabIndex=button.dataset.effect===style ? 0 : -1
  }
  effects.addEventListener('keydown',event=>{
    const current=buttons.indexOf(event.target)
    if (current<0 || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
    let index
    switch (event.key) {
      case 'ArrowRight': index=(current+1)%buttons.length; break
      case 'ArrowLeft': index=(current+buttons.length-1)%buttons.length; break
      case 'Home': index=0; break
      case 'End': index=buttons.length-1; break
      default: return
    }
    event.preventDefault()
    event.stopPropagation()
    setTabStop(buttons[index].dataset.effect)
    buttons[index].focus({preventScroll:true})
  })
  if (globalThis.MarginAndroid) bindAndroidTextSelection(scroller,getTool)
  let range, backward=false, pointer=null, frame=0

  function clear() {
    range=null
    withComment.checked=false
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
    menu.style.maxHeight=Math.max(0,bottom-top-2*gap)+'px'
    menu.hidden=false
    const box=menu.getBoundingClientRect()
    const x=Math.max(left+gap,Math.min(edge.left-box.width/2,right-gap-box.width))
    // Keep the passage visible even when the controls need their own scroll area.
    const other=endpoint(range,!backward)
    const above=edge.top-top-2*gap, below=bottom-edge.bottom-2*gap
    let y
    if (Math.max(above,below)>=44) {
      let after=below>=box.height || (above<box.height && below>=above)
      if (other && other.top>=edge.bottom && above>=44) after=false
      if (other && other.bottom<=edge.top && below>=44) after=true
      const height=Math.min(box.height,after?below:above)
      menu.style.maxHeight=height+'px'
      y=after ? edge.bottom+gap : edge.top-gap-height
    } else {
      // A selection spanning the whole reading area can leave only its endpoint visible.
      y=edge.bottom+gap+box.height<=bottom-gap ? edge.bottom+gap : edge.top-gap-box.height
    }
    menu.style.left=x-bounds.left+'px'
    menu.style.top=Math.max(top+gap,Math.min(y,bottom-menu.offsetHeight-gap))-bounds.top+'px'
  }
  function schedule() {
    if (range && !frame) frame=requestAnimationFrame(()=>{frame=0;place()})
  }
  function update() {
    if (pointer!==null || getTool()!=='select' || document.querySelector('dialog[open]')) return clear()
    const next=getRange()
    if (next) {
      if (!range) setTabStop(getStyle())
      menu.style.setProperty('--selection-color',getColor())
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
  // Keep the passage selected when activating a control with a pointer.
  menu.addEventListener('mousedown',event=>{
    if (event.target.closest('button,label')) event.preventDefault()
  })
  function dismiss() {
    if (menu.contains(document.activeElement)) scroller.focus({preventScroll:true})
    clear()
    getSelection().removeAllRanges()
  }
  function choose(action,style) {
    if (action==='dismiss') return dismiss()
    if (!range || range.collapsed || !scroller.contains(range.commonAncestorContainer)) return clear()
    const selected=range
    if (action!=='copy') {
      if (menu.contains(document.activeElement)) scroller.focus({preventScroll:true})
      clear()
    }
    apply(action,selected,style)
  }
  menu.addEventListener('click',event=>{
    const button=event.target.closest('button')
    if (!button) return
    if (button.dataset.effect) choose(withComment.checked ? 'comment' : 'highlight',button.dataset.effect)
    else choose(button.dataset.selection,'none')
  })
  document.addEventListener('keydown',event=>{
    if (menu.hidden || document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key==='Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      dismiss()
    } else if (event.key==='Tab' && !event.shiftKey && !menu.contains(document.activeElement)) {
      event.preventDefault()
      effects.querySelector('[tabindex="0"]').focus({preventScroll:true})
    } else if (event.key.toLowerCase()==='c' && !event.repeat && (menu.contains(event.target) || !event.target.closest('input,select,textarea,[contenteditable="true"]'))) {
      event.preventDefault()
      choose('comment',event.target.dataset.effect ?? getStyle())
    }
  })
  menu.addEventListener('focusout',event=>{
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) clear()
  })
  return clear
}
