import {t} from './i18n.js'
import {paintMark,shape} from './annotations.js'
import {drawingBrushes} from './drawing-data.js'
import {lineAppearance,linePatterns} from './line-style.js'

const $=id=>document.getElementById(id)
export function bindLineEditor() {
  const dialog=$('line-dialog'), form=$('line-form'), width=$('line-width'), opacity=$('line-opacity')
  const patterns=$('line-patterns'), preview=$('line-preview')
  let sample,apply,original,defaultOpacity
  for (const [pattern,name] of Object.entries(linePatterns)) {
    const label=document.createElement('label'), radio=document.createElement('input')
    radio.type='radio';radio.name='line-pattern';radio.value=pattern;radio.className='sr-only'
    const svg=shape('svg',{viewBox:'0 0 42 12','aria-hidden':'true'})
    const line=shape('line',{x1:2,x2:40,y1:6,y2:6,stroke:'currentColor','stroke-width':2,'stroke-linecap':'round'})
    const {dash}=lineAppearance({type:'draw',lineStyle:{width:2,pattern}},42,12)
    if (dash) line.setAttribute('stroke-dasharray',dash.join(' '))
    svg.append(line);label.append(radio,svg,name);patterns.append(label)
  }
  function read() {
    const style={},pattern=form.elements['line-pattern'].value
    if (pattern!=='solid') style.pattern=pattern
    if (width.value && width.validity.valid) style.width=width.valueAsNumber
    const alpha=opacity.valueAsNumber/100
    if (original?.opacity!==undefined && Math.round(original.opacity*100)===opacity.valueAsNumber) style.opacity=original.opacity
    else if (alpha!==defaultOpacity) style.opacity=alpha
    return style
  }
  function render() {
    $('line-percent').value=opacity.value+'%'
    preview.replaceChildren(paintMark({...sample,lineStyle:read()},240,64))
  }
  function fill(style) {
    original=style
    form.elements['line-pattern'].value=style?.pattern ?? 'solid'
    width.value=style?.width ?? ''
    opacity.value=Math.round((style?.opacity ?? defaultOpacity)*100)
    render()
  }
  dialog.onclose=()=>{if (!dialog.open) {apply=sample=original=undefined; preview.replaceChildren()}}
  form.oninput=render
  $('line-defaults').onclick=()=>fill()
  form.onsubmit=event=>{
    event.preventDefault()
    const style=read()
    dialog.close()
    apply(Object.keys(style).length ? style : undefined)
  }
  return function edit(mark,pageWidth,save) {
    apply=save
    const brush=mark.ink?.brush ?? 'pen'
    defaultOpacity=brush==='highlight' ? .32 : 1
    sample={id:'line-preview-mark',type:mark.type,color:mark.color,text:''}
    if (mark.type==='region') {
      Object.assign(sample,{point:[.12,.15],size:[.76,.7],regionShape:mark.regionShape,regionFill:mark.regionFill})
      $('line-title').textContent=t('Region border style')
    } else {
      sample.points=[[.07,.72],[.24,.39],[.37,.32],[.55,.61],[.66,.68],[.77,.57],[.93,.25]]
      if (mark.ink) sample.ink={brush,width:mark.ink.width*pageWidth/240,pressure:[.3,.5,.75,1,.8,.55,.3]}
      $('line-title').textContent=t('{0} stroke style',t(drawingBrushes[brush].label))
    }
    fill(mark.lineStyle)
    dialog.showModal()
  }
}
