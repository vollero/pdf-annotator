import {t} from './i18n.js'
import {isFillOnly,hatchLines,hatchSize,hatchWidth} from './region-fill.js'
import {lineAppearance} from './line-style.js'
import {annotationTitle} from './document-links.js'
import {regionPolygons} from './drawing-data.js'
import {inlineStroke,inkPath} from './notebook-ink.js'
import { commentMarkerPoint, fitNotePoint, isNote, noteDimensions, noteStatus } from './mark-data.js'
import { markupLabels, markupStrokes } from './markup.js'
import { renderNoteText } from './note-format.js'

export { titles, annotationTitle, anchor } from './document-links.js'
export const NS = 'http://www.w3.org/2000/svg'
export function populateMarkupPicker(select, style = 'highlight', allowNoMarkup = false) {
  for (const [value,label] of Object.entries(markupLabels)) select.add(new Option(t(label),value))
  if (allowNoMarkup) select.add(new Option(t('No markup'),'none'))
  select.value = style
}
export function shape(name, attrs) {
  const el = document.createElementNS(NS,name)
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value)
  return el
}
function regionShape(kind,w,h,stroke) {
  const inset=stroke/2
  if (kind==='ellipse') return shape('ellipse',{cx:w/2,cy:h/2,rx:(w-stroke)/2,ry:(h-stroke)/2})
  if (kind) {
    const points=regionPolygons[kind].map(([u,v])=>[inset+u*(w-stroke),inset+v*(h-stroke)].join(','))
    return shape('polygon',{points:points.join(' '),'stroke-linejoin':'round'})
  }
  return shape('rect',{x:inset,y:inset,width:w-stroke,height:h-stroke})
}
let clipNumber=0
export function paintMark(mark, width, height, interactive = false, part = mark, destinations) {
  const group = shape('g', { 'data-id':mark.id })
  if (part.rects && mark.style && mark.style !== 'none') {
    const ink = shape('g',{fill:'none',stroke:mark.color,'data-markup':mark.style})
    for (const {points,closed,thickness,dash,dotted} of markupStrokes(part.rects,width,height,mark.style)) {
      const path = shape(closed ? 'polygon' : 'polyline',{
        points:points.map(p=>p.join(',')).join(' '),'stroke-width':thickness,'stroke-linejoin':'round',
        'stroke-linecap':dotted ? 'round' : 'butt'
      })
      if (dash) path.setAttribute('stroke-dasharray',dash.join(' '))
      ink.append(path)
    }
    if (interactive) {
      const hit = shape('g',{class:'erase-hit',fill:'transparent'})
      for (const [x,y,w,h] of part.rects) hit.append(shape('rect',{x:x*width,y:y*height,width:w*width,height:h*height}))
      group.append(hit)
    }
    group.append(ink)
  } else if (part.rects && !mark.style) {
    const fill = shape('g',{})
    for (const [x,y,w,h] of part.rects) fill.append(shape('rect',{
      x:x*width, y:y*height, width:w*width, height:h*height, fill:mark.color, opacity:.48
    }))
    fill.style.mixBlendMode='multiply'
    group.append(fill)
  } else if (mark.type === 'draw') {
    const style=lineAppearance(mark,width,height)
    const points=mark.points.map(([x,y])=>[x*width,y*height].join(',')).join(' ')
    const line=shape('polyline',{points,fill:'none',stroke:mark.color,'stroke-width':style.width,
      'stroke-linecap':'round','stroke-linejoin':'round',opacity:style.opacity})
    if (interactive) {
      group.append(shape('polyline',{class:'erase-hit',points,fill:'none',stroke:'transparent','stroke-width':Math.max(12,style.width)}))
    }
    if (style.dash) line.setAttribute('stroke-dasharray',style.dash.join(' '))
    if (mark.ink) {
      const d=inkPath(inlineStroke(mark,style.width/width),width,height)
      if (!style.dash) group.append(shape('path',{d,fill:mark.color,opacity:style.opacity}))
      else {
        // Keep the pressure envelope while the renderer spaces dashes along the original centerline.
        const clip=shape('clipPath',{id:'ink-clip-'+(++clipNumber)})
        clip.append(shape('path',{d}))
        line.setAttribute('clip-path','url(#'+clip.id+')')
        group.append(clip,line)
      }
    } else group.append(line)
  }
  if (isNote(mark)) {
    const [u,v] = mark.type === 'comment' ? commentMarkerPoint(part.rects,width,height) : fitNotePoint(mark.point,width,height,mark)
    const x = u*width, y = v*height
    const marker = shape('g',{'data-id':mark.id,transform:'translate('+x+' '+y+')',class:'note-marker'})
    let editTarget = marker
    group.append(marker)
    const status = noteStatus(mark)
    const [w,h] = noteDimensions(mark,width,height)
    if (mark.type === 'region') {
      marker.classList.add('region-note')
      const {width:lineWidth,opacity,dash}=lineAppearance(mark,width,height)
      const stroke=isFillOnly(mark) ? 0 : lineWidth
      const border=regionShape(mark.regionShape,w,h,stroke)
      border.setAttribute('fill','none')
      border.setAttribute('stroke',mark.color)
      border.setAttribute('stroke-width',stroke)
      marker.append(border)
      if (interactive) {
        const edge=border.cloneNode(false)
        edge.setAttribute('class','region-edge')
        edge.setAttribute('stroke','transparent')
        edge.setAttribute('stroke-width',Math.max(stroke,Math.min(8,w/3,h/3)))
        marker.append(edge)
      }
      if (mark.regionFill) {
        const {pattern,color,opacity:alpha}=mark.regionFill
        let paint=color
        if (pattern!=='solid') {
          const tile=shape('pattern',{id:'region-hatch-'+(++clipNumber),patternUnits:'userSpaceOnUse',width:hatchSize,height:hatchSize})
          const d=hatchLines(pattern).map(([x,y,u,v])=>'M'+x+' '+y+'L'+u+' '+v).join(' ')
          tile.append(shape('path',{d,stroke:color,'stroke-width':hatchWidth,fill:'none'}))
          marker.prepend(tile)
          paint='url(#'+tile.id+')'
        }
        const interior=regionShape(mark.regionShape,w,h,0)
        interior.setAttribute('fill',paint)
        interior.setAttribute('fill-opacity',alpha)
        border.before(interior)
      }
      border.setAttribute('stroke-opacity',opacity)
      if (dash) {
        border.setAttribute('stroke-dasharray',dash.join(' '))
        border.setAttribute('stroke-linecap','round')
      }
    } else if (mark.size) {
      marker.classList.add('expanded-note')
      marker.append(shape('rect',{x:1,y:1,width:Math.max(0,w-2),height:Math.max(0,h-2),rx:2,fill:'#fffdf5',stroke:mark.color,'stroke-width':2}))
      const body = shape('foreignObject',{x:5,y:4,width:Math.max(0,w-10),height:Math.max(0,h-8)})
      const text = document.createElement('div')
      text.className = 'page-note-text'
      renderNoteText(text,mark,status,interactive,destinations?.create)
      if (interactive) destinations?.append(text,mark)
      if (text.querySelector('a')) {
        editTarget = marker.firstElementChild
        editTarget.classList.add('note-edit-target')
      }
      body.append(text)
      marker.append(body)
    } else {
      marker.append(shape('path',{d:'M1 1h16v12h-6l-5 4v-4H1z',fill:mark.color,stroke:'#484c43','stroke-width':.8,'stroke-linejoin':'round'}))
      if (status) {
        marker.append(shape('rect',{x:5,y:2.5,width:8,height:8,rx:1,fill:'white',stroke:'#353a32','stroke-width':1}))
        if (mark.done) marker.append(shape('path',{d:'m6.5 6.5 1.8 1.8 3.3-3.8',fill:'none',stroke:'#353a32','stroke-width':1.5}))
      } else marker.append(shape('path',{d:'M4 5h10M4 8h7',fill:'none',stroke:'#484c43','stroke-width':1}))
    }
    if (interactive) {
      if (mark.type !== 'comment') {
        marker.classList.add('movable-note')
        if (mark.type === 'note') marker.classList.add('point-note')
        editTarget.setAttribute('aria-description',t('Click to edit, drag to move, or use Shift and the arrow keys to resize.'))
        const handle = shape('g',{class:'note-resize-handle',transform:'translate('+w+' '+h+')'})
        const grip = Math.min(10,w/2,h/2)
        const hitArea = mark.size ? shape('rect',{x:-grip,y:-grip,width:grip,height:grip,fill:'transparent'}) :
          shape('path',{d:'M-8 0 0 -8V0Z',fill:'transparent'})
        handle.append(hitArea,
          shape('path',{d:'m-7 -1 6 -6 m-3 6 3 -3',transform:'scale('+Math.min(1,grip/8)+')',fill:'none',stroke:'#484c43','stroke-width':1.2}))
        marker.append(handle)
        // Reserve touches on the SVG marker for dragging. The page around it still scrolls.
        marker.addEventListener('touchstart',event=>{
          if (marker.closest('#sheets')?.dataset.tool==='select' && !event.target.closest('a')) event.preventDefault()
        },{passive:false})
      }
      editTarget.setAttribute('tabindex','0')
      editTarget.setAttribute('role','button')
      const label = mark.type === 'region' ? t('Edit {0}',annotationTitle(mark).toLowerCase()) : t(mark.type === 'comment' ? 'Edit comment' : 'Edit note')
      editTarget.setAttribute('aria-label',t('{0} on page {1}',label,part.page) + (status ? ' (' + status + ')' : ''))
      editTarget.setAttribute('aria-haspopup','dialog')
      editTarget.setAttribute('aria-keyshortcuts','P')
    }
  }
  return group
}
