import {onLanguageChange, t} from './i18n.js'
import {drawingBrushes} from './drawing-data.js'
import {icon} from './icons.js'
import {markupLabels} from './markup.js'
import {markupSample} from './selection-menu.js'

const shapes={rectangle:'Rectangle',ellipse:'Ellipse',triangle:'Triangle',diamond:'Diamond'}
const brushes=Object.fromEntries(Object.entries(drawingBrushes).map(([key,brush])=>[key,brush.label]))

export function bindToolMenus(selectTool,editStyle,noteOnPlacement,setNoteOnPlacement) {
  function bind(id,tool,choices) {
    const trigger=document.getElementById(id)
    const primary=trigger.previousElementSibling
    const menu=document.createElement('div')
    menu.id=trigger.getAttribute('popovertarget')
    menu.popover='auto'
    menu.className='tool-menu'
    menu.setAttribute('role','menu')
    menu.setAttribute('aria-label',trigger.getAttribute('aria-label'))
    const heading=document.createElement('div')
    heading.className='tool-menu-heading'
    heading.textContent=menu.getAttribute('aria-label')
    heading.setAttribute('aria-hidden','true')
    menu.append(heading)
    trigger.after(menu)

    function set(value) {
      trigger.value=value
      for (const item of buttons) item.setAttribute('aria-checked',String(item.value===value))
      if (tool==='snapshot') {
        primary.title=t('Capture a {0} on the PDF', t(choices[value]).toLowerCase())
      } else if (tool==='fill' || tool==='region') {
        primary.title=t(tool==='fill' ? 'Fill a {0} on the PDF' : 'Outline a {0} on the PDF', t(choices[value]).toLowerCase())
        if (tool==='region') primary.firstElementChild.replaceWith(icon(value))
      } else {
        const label=tool==='draw' && value==='pen' ? 'Draw' : choices[value]
        primary.querySelector('span:last-child').textContent=t(label)
        primary.firstElementChild.replaceWith(tool==='highlight' && value!=='highlight' ? markupSample() : icon(value))
        primary.dataset.effect=value
      }
    }
    const buttons=Object.entries(choices).map(([value,label])=>{
      const item=document.createElement('button')
      item.type='button'
      item.value=value
      item.tabIndex=-1
      item.setAttribute('role','menuitemradio')
      const sample=tool==='highlight' ? markupSample() : icon(value)
      const tile=document.createElement('span')
      tile.className='tool-menu-sample'
      tile.append(sample)
      if (tool==='highlight') item.dataset.effect=value
      item.append(tile,document.createTextNode(label),icon('check'))
      item.onclick=()=>{
        set(value)
        menu.hidePopover()
        selectTool(tool)
        trigger.focus({preventScroll:true})
      }
      menu.append(item)
      return item
    })
    const items=[...buttons]
    if (tool==='draw' || tool==='region' || tool==='fill') {
      const settings=document.createElement('button')
      settings.type='button'
      settings.className='line-settings'
      settings.tabIndex=-1
      settings.setAttribute('role','menuitem')
      settings.setAttribute('aria-haspopup','dialog')
      settings.append(icon(tool),{draw:'Stroke style…',region:'Border style…',fill:'Fill style…'}[tool])
      settings.onclick=()=>{
        menu.hidePopover()
        trigger.focus({preventScroll:true})
        editStyle(tool,trigger.value)
      }
      menu.append(settings)
      items.push(settings)
    }
    if (tool==='region') {
      const attach=document.createElement('button')
      attach.type='button'
      attach.tabIndex=-1
      attach.setAttribute('role','menuitemcheckbox')
      attach.setAttribute('aria-checked',String(noteOnPlacement()))
      const sample=document.createElement('span')
      sample.className='tool-menu-sample'
      sample.append(icon('note'))
      attach.append(sample,'Attach note on placement',icon('check'))
      attach.onclick=()=>{
        setNoteOnPlacement(!noteOnPlacement())
        attach.setAttribute('aria-checked',String(noteOnPlacement()))
        selectTool(tool)
        menu.hidePopover()
        trigger.focus({preventScroll:true})
      }
      menu.append(attach)
      items.push(attach)
    }
    set(buttons[0].value)
    onLanguageChange(()=>set(trigger.value))

    function place() {
      if (!menu.matches(':popover-open')) return
      const anchor=trigger.getBoundingClientRect()
      menu.style.left=Math.max(6,Math.min(anchor.left,innerWidth-menu.offsetWidth-6))+'px'
      menu.style.top=Math.max(6,Math.min(anchor.bottom+5,innerHeight-menu.offsetHeight-6))+'px'
    }
    function open() {
      if (tool==='region') menu.querySelector('[role="menuitemcheckbox"]').setAttribute('aria-checked',String(noteOnPlacement()))
      menu.showPopover({source:trigger})
      place()
      buttons.find(item=>item.value===trigger.value).focus({preventScroll:true})
    }
    trigger.onclick=event=>{
      event.preventDefault()
      if (menu.matches(':popover-open')) menu.hidePopover()
      else open()
    }
    trigger.onkeydown=event=>{
      if (event.key==='ArrowDown' || event.key==='ArrowUp') {
        event.preventDefault()
        open()
      }
    }
    menu.onkeydown=event=>{
      const index=items.indexOf(document.activeElement)
      if (event.key==='Escape') {
        event.preventDefault()
        menu.hidePopover()
        trigger.focus()
      } else if (event.key==='Tab') {
        menu.hidePopover()
        trigger.focus({preventScroll:true})
      } else if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
        event.preventDefault()
        const next=event.key==='Home' ? 0 : event.key==='End' ? items.length-1 :
          (index+(event.key==='ArrowDown' ? 1 : -1)+items.length)%items.length
        items[next].focus()
      }
      event.stopPropagation()
    }
    menu.onfocusout=event=>{
      if (event.relatedTarget && event.relatedTarget!==trigger && !menu.contains(event.relatedTarget) && menu.matches(':popover-open')) menu.hidePopover()
    }
    window.addEventListener('resize',place)
    trigger.closest('#tool-strip').addEventListener('scroll',place,{passive:true})
    return set
  }
  const setMarkupStyle=bind('tool-style','highlight',markupLabels)
  bind('draw-brush','draw',brushes)
  bind('fill-shape','fill',shapes)
  bind('region-shape','region',shapes)
  bind('snapshot-shape','snapshot',shapes)
  return setMarkupStyle
}
