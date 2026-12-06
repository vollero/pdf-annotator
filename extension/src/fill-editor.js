import {t} from './i18n.js'
import {paintMark} from './annotations.js'
import {fillPatterns} from './region-fill.js'

const $=id=>document.getElementById(id)

export function bindFillEditor() {
  const dialog=$('fill-dialog'),pattern=$('fill-pattern'),opacity=$('fill-opacity'),color=$('fill-color')
  let sample,apply,original
  for (const [value,name] of Object.entries(fillPatterns)) pattern.add(new Option(name,value))
  function read() {
    const percent=opacity.valueAsNumber
    const alpha=percent===Math.max(1,Math.round(original.opacity*100)) ? original.opacity : percent/100
    const tint=color.value===original.color.toLowerCase() ? original.color : color.value
    return {pattern:pattern.value,color:tint,opacity:alpha}
  }
  function preview() {
    $('fill-percent').value=opacity.value+'%'
    $('fill-preview').replaceChildren(paintMark({...sample,regionFill:read()},240,64))
  }
  $('fill-form').oninput=preview
  $('fill-form').onsubmit=event=>{
    event.preventDefault()
    dialog.close()
    apply(read())
  }
  $('fill-remove').onclick=()=>{dialog.close();apply(undefined)}
  dialog.onclose=()=>{if (!dialog.open) {apply=sample=original=undefined;$('fill-preview').replaceChildren()}}
  return function edit(mark,fill,defaults,save) {
    sample={...mark,id:'fill-preview-mark',type:'region',text:'',point:[.12,.15],size:[.76,.7]}
    apply=save
    original=fill
    pattern.value=fill.pattern
    color.value=fill.color
    opacity.value=Math.round(fill.opacity*100)
    $('fill-color-field').hidden=defaults
    $('fill-remove').hidden=defaults || !mark.regionFill
    $('fill-remove').textContent=mark.lineStyle?.opacity===0 ? t('Remove fill and show border') : t('Remove fill')
    preview()
    dialog.showModal()
  }
}
