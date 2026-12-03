import {markupThickness} from './markup.js'

export const linePatterns={solid:'Solid',dashed:'Dashed',dotted:'Dotted','dash-dot':'Dash-dot'}

const dashUnits={dashed:[3,2.5],dotted:[.01,2.25],'dash-dot':[3,2.25,.01,2.25]}

export function validLineStyle(style) {
  if (!style || typeof style!=='object' || Array.isArray(style)) return false
  const keys=Object.keys(style)
  return keys.length>0 && keys.every(key=>{
    if (key==='pattern') return typeof style.pattern==='string' && Object.hasOwn(linePatterns,style.pattern)
    if (key==='width') return Number.isFinite(style.width) && style.width>=.5 && style.width<=24
    return key==='opacity' && Number.isFinite(style.opacity) && style.opacity>=0 && style.opacity<=1
  })
}

// Apply only the properties the editor changed, including a return to the tool default.
export function mergeLineStyle(target,before={},after={}) {
  const style={...target.lineStyle}
  for (const key of ['pattern','width','opacity']) {
    if (before[key]===after[key]) continue
    if (after[key]===undefined) delete style[key]
    else style[key]=after[key]
  }
  if (Object.keys(style).length) target.lineStyle=style
  else delete target.lineStyle
}

export function lineAppearance(mark,pageWidth,pageHeight) {
  const style=mark.lineStyle ?? {}
  let width=style.width ?? (mark.ink ? mark.ink.width*pageWidth : 2.4)
  if (mark.type==='region') {
    const w=mark.size[0]*pageWidth,h=mark.size[1]*pageHeight
    width=Math.min(style.width ?? markupThickness(w,h,'outline-box'),w/2,h/2)
  }
  const opacity=style.opacity ?? (mark.ink?.brush==='highlight' ? .32 : 1)
  // Round caps add one line width to the painted length of each dash.
  const dash=dashUnits[style.pattern]?.map(n=>n*width)
  return {width,opacity,dash}
}
