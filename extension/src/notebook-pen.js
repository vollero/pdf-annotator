import {onLanguageChange,t} from './i18n.js'

// Bind only button masks delivered by this device. System-reserved shortcuts
// never reach a PointerEvent and are left to Android.
export function notebookPen(sheet, controls, privateWindow) {
  const bindings=new Map()
  const names = new Map([['','Selected tool'],['eraser','Stroke eraser'],['highlight','Highlighter'],['lasso','Lasso']])
  function translateControl(mask,select) {
    select.parentElement.firstChild.data=t('Pen button {0}',mask)+' '
    for (const option of select.options) option.text=t(names.get(option.value))
  }
  onLanguageChange(()=>{for(const [mask,select] of bindings) translateControl(mask,select)})
  let events=0, batches=0, hover=0, tilt=0, low=1, high=0
  function observe(event) {
    if(event.pointerType!=='pen')return
    events++
    batches+=event.getCoalescedEvents?.().length ?? 0
    if(event.pressure>0){low=Math.min(low,event.pressure);high=Math.max(high,event.pressure)}
    else if(event.type==='pointermove')hover++
    tilt=Math.max(tilt,Math.abs(event.tiltX),Math.abs(event.tiltY))
    const mask=event.buttons & ~1
    if(!mask || bindings.has(mask))return
    const key='margin.notebook-button.'+mask
    const label=document.createElement('label'),select=document.createElement('select')
    label.append(document.createTextNode(''),select)
    for(const [value,name] of names) select.add(new Option(name,value))
    translateControl(mask,select)
    if(!privateWindow)try{select.value=localStorage.getItem(key) || ''}catch{}
    select.onchange=()=>{if(!privateWindow)try{localStorage.setItem(key,select.value)}catch{}}
    controls.hidden=false;controls.append(label);bindings.set(mask,select)
  }
  for(const type of ['pointerdown','pointermove','pointerup'])sheet.addEventListener(type,observe,true)
  sheet.addEventListener('contextmenu',e=>{if(e.pointerType==='pen')e.preventDefault()})
  return {
    tool:e=>e.pointerType==='pen' && bindings.get(e.buttons & ~1)?.value,
    report:()=>[t('Editor pen events: {0}',events),t('Coalesced samples: {0}',batches),t('Hover events: {0}',hover),
      t('Largest tilt (degrees): {0}',tilt),t('Pressure: {0}',high?t('{0} to {1}',low.toFixed(2),high.toFixed(2)):'—'),
      t('Button masks: {0}',[...bindings.keys()].join(', ') || t('none observed'))].join('\n')
  }
}
