import {hatchLines,hatchSize,hatchWidth} from './region-fill.js'
import {lineAppearance} from './line-style.js'
import {regionPolygons} from './drawing-data.js'
import { linkTitle, resolveLink } from './document-links.js'
import {inlineStroke,inkOutline} from './notebook-ink.js'
import { threadRows } from './discussion.js'
import { commentMarkerPoint, readMark, readDraft, maxMarkCount, noteStatus, fitNotePoint, noteDimensions } from './mark-data.js'
import { noteTextMask } from './note-text-mask.js'
import { noteTextRuns, readableNoteText } from './note-format.js'
import { DocumentLimitError } from './input.js'
import { markupStrokes } from './markup.js'
import { drawObject, PDFDocument, PDFName, PDFDict, PDFHexString, PDFString, PDFRef, PDFArray, PDFStream } from '../vendor/pdf-lib.mjs'

const N = PDFName.of
const S = PDFHexString.fromText
const num = value => Number(value.toFixed(4)).toString()
function infoDict(doc) {
  const context = doc.context
  let info = context.lookupMaybe(context.trailerInfo.Info, PDFDict)
  if (!info) {
    info = context.obj({})
    context.trailerInfo.Info = context.register(info)
  }
  return info
}
// pdf-lib serializes every registered object, including objects detached from pages.
// Follow trailer roots so shared resources, forms and ordinary annotations survive.
function removeUnreachable(context) {
  const pending = Object.values(context.trailerInfo), seen = new Set()
  while (pending.length) {
    const object = pending.pop()
    if (!object || seen.has(object)) continue
    seen.add(object)
    if (object instanceof PDFRef) pending.push(context.lookup(object))
    else if (object instanceof PDFStream) pending.push(object.dict)
    else if (object instanceof PDFDict) {
      for (const value of object.values()) pending.push(value)
    } else if (object instanceof PDFArray) {
      for (let i = 0; i < object.size(); i++) pending.push(object.get(i))
    }
  }
  let removed = false
  for (const [ref] of context.enumerateIndirectObjects()) {
    if (!seen.has(ref)) { context.delete(ref); removed = true }
  }
  return removed
}

function purgeDetachedMarks(doc, detached = new Set()) {
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict && object.get(N('Type')) === N('Annot') && (object.has(N('MarginData')) || object.has(N('MarginCommentRoot')))) {
      detached.add(object)
    }
  }
  if (!detached.size) return false
  for (const page of doc.getPages()) {
    const active = page.node.Annots()
    if (!active) continue
    for (let i = 0; i < active.size(); i++) detached.delete(active.lookup(i))
  }
  if (!detached.size) return false
  // A reply from another editor can still reference a retired annotation.
  // Preserve the reply relationship while erasing the old payload and geometry.
  for (const dict of detached) {
    for (const field of ['Contents','T','CreationDate','M','MarginData','MarginCommentRoot','AP','RC','InkList','QuadPoints','Vertices']) dict.delete(N(field))
    dict.set(N('Rect'), doc.context.obj([0,0,0,0]))
  }
  removeUnreachable(doc.context)
  return true
}

export async function unpack(bytes) {
  const doc = await PDFDocument.load(bytes,{updateMetadata:false})
  const marks = []
  const detached = new Set()
  const continuationPages = new Map()
  let encodedSize = 0
  for (const [i,page] of doc.getPages().entries()) {
    const annotations = page.node.Annots()
    if (!annotations) continue
    const kept = []
    for (let j = 0; j < annotations.size(); j++) {
      const dict = annotations.lookup(j)
      const root = dict instanceof PDFDict && dict.get(N('MarginCommentRoot'))
      if (root && continuationPages.get(root)?.delete(i + 1)) {
        detached.add(dict)
        continue
      }
      const data = dict instanceof PDFDict && dict.lookup(N('MarginData'))
      let mark
      if (data instanceof PDFHexString || data instanceof PDFString) {
        encodedSize += data.sizeInBytes()
        if (encodedSize > 32 * 1024 * 1024 || data.sizeInBytes() > 8 * 1024 * 1024) {
          throw new DocumentLimitError('This PDF exceeds the editable annotation data limit.')
        }
        let raw
        try { raw = JSON.parse(data.decodeText()) } catch { /* Preserve unrecognized native annotations. */ }
        mark = readMark(raw, i + 1, doc.getPageCount())
      }
      if (mark) {
        if (mark.type === 'comment') continuationPages.set(annotations.get(j),new Set(mark.passages.slice(1).map(part => part.page)))
        marks.push(mark)
        if (marks.length > maxMarkCount) throw new DocumentLimitError('This PDF exceeds the editable annotation limit.')
        detached.add(dict)
      } else kept.push(annotations.get(j))
    }
    if (kept.length !== annotations.size()) page.node.set(N('Annots'), doc.context.obj(kept))
  }
  const draft = readDraft(marks, doc.getPageCount())
  infoDict(doc).delete(N('MarginEditor'))
  purgeDetachedMarks(doc, detached)
  return {bytes:await doc.save({updateFieldAppearances:false}), marks:draft}
}

async function appearance(doc, mark, viewport, noteFont) {
  const width=viewport.width, height=viewport.height
  const pdfPoint=(x,y)=>viewport.convertToPdfPoint(x,y)
  const normalized=([x,y])=>pdfPoint(x*width,y*height)
  const command=(p,op)=>p.map(num).join(' ')+' '+op
  const path=points=>points.map((p,i)=>command(p,i?'l':'m')).join('\n')
  const polygon=points=>path(points)+'\nh f'
  const color=mark.color.match(/[0-9a-f]{2}/gi).map(v=>parseInt(v,16)/255)
  const line=mark.type==='draw' || mark.type==='region' ? lineAppearance(mark,width,height) : null
  const strokeWidth=line && line.width/viewport.userUnit
  const dashes=line?.dash?.map(n=>n/viewport.userUnit)
  const borderStyle=dashes ? {W:strokeWidth,S:'D',D:dashes} : {W:strokeWidth,S:'S'}
  const strokeSettings=line ? num(strokeWidth)+' w 1 J 1 j'+(dashes ? ' ['+dashes.map(num).join(' ')+'] 0 d' : '')+'\n' : ''
  const rgb=color.map(num).join(' ')
  const points=[]
  let ops=rgb+' rg\n', fields={}, pad=0, resources={}
  if (mark.type==='highlight') {
    const quads=[]
    for (const [x,y,w,h] of mark.rects) {
      const corners=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(normalized)
      points.push(...corners)
      quads.push(...corners.flat())
      if (!mark.style) ops+=polygon([corners[0],corners[1],corners[3],corners[2]])+'\n'
    }
    if (mark.style) {
      ops = rgb+' RG\n1 j\n'
      for (const stroke of markupStrokes(mark.rects,width,height,mark.style)) {
        const dash = (stroke.dash ?? []).map(n=>num(n/viewport.userUnit)).join(' ')
        ops += num(stroke.thickness/viewport.userUnit)+' w ['+dash+'] 0 d '+(stroke.dotted ? 1 : 0)+' J\n'
        ops += stroke.points.map(([x,y],i)=>command(pdfPoint(x,y),i ? 'l' : 'm')).join('\n')+(stroke.closed ? '\nh S\n' : '\nS\n')
      }
      fields = mark.style === 'outline-box' ? {Subtype:'Square'} :
        {Subtype:mark.style === 'strikethrough' ? 'StrikeOut' : 'Underline',QuadPoints:quads}
    } else fields={Subtype:'Highlight',QuadPoints:quads,CA:.48}
  } else if (mark.type==='draw') {
    for (const point of mark.points) points.push(normalized(point))
    ops=rgb+' RG\n'+strokeSettings+path(points)+'\nS'
    fields={Subtype:'Ink',InkList:[points.flat()],BS:borderStyle}
    if (mark.ink) {
      const outline=inkOutline(inlineStroke(mark,line.width/width),width,height).map(([x,y])=>pdfPoint(x,y))
      ops=dashes ? path(outline)+'\nh W n\n'+ops : rgb+' rg\n'+polygon(outline)
      for (const p of outline) points.push(p)
    }
    pad=strokeWidth/2
  } else if (mark.type==='region') {
    const [w,h]=noteDimensions(mark,width,height)
    const [x,y]=mark.point
    const toPage=(u,v,inset)=>pdfPoint(x*width+inset+u*(w-2*inset),y*height+inset+v*(h-2*inset))
    points.push(normalized([x,y]),normalized([x+mark.size[0],y+mark.size[1]]))
    const corners=regionPolygons[mark.regionShape] ?? [[0,0],[1,0],[1,1],[0,1]]
    const vertices=inset=>corners.map(([u,v])=>toPage(u,v,inset))
    const inset=line.opacity===0 ? 0 : line.width/2
    function outline(inset) {
      if (mark.regionShape!=='ellipse') return path(vertices(inset))+'\nh'
      const pt=(u,v)=>toPage(u,v,inset)
      const k=.5522847498307936/2
      let curve=command(pt(1,.5),'m')+'\n'
      for (const [a,b,c] of [
        [[1,.5+k],[.5+k,1],[.5,1]], [[.5-k,1],[0,.5+k],[0,.5]],
        [[0,.5-k],[.5-k,0],[.5,0]], [[.5+k,0],[1,.5-k],[1,.5]]
      ]) curve+=[...pt(...a),...pt(...b),...pt(...c)].map(num).join(' ')+' c\n'
      return curve+'h'
    }
    fields=mark.regionShape==='ellipse' ? {Subtype:'Circle'} :
      mark.regionShape ? {Subtype:'Polygon',Vertices:vertices(inset).flat()} : {Subtype:'Square'}
    ops=''
    if (mark.regionFill) {
      const {pattern,color,opacity}=mark.regionFill
      const fillRGB=color.match(/[0-9a-f]{2}/gi).map(v=>parseInt(v,16)/255)
      const tint=fillRGB.map(num).join(' ')
      resources.ExtGState={FillGS:{Type:'ExtGState',ca:opacity,CA:opacity}}
      let paint=tint+' rg'
      if (pattern==='solid') fields.IC=fillRGB
      else {
        const [ox,oy]=normalized([x,y])
        const [ax,ay]=pdfPoint(x*width+1,y*height),[bx,by]=pdfPoint(x*width,y*height+1)
        const tile=hatchLines(pattern).map(([sx,sy,ex,ey])=>sx+' '+sy+' m '+ex+' '+ey+' l').join('\n')
        const stream=doc.context.flateStream(tint+' RG '+hatchWidth+' w\n'+tile+'\nS',{
          Type:'Pattern',PatternType:1,PaintType:1,TilingType:1,BBox:[0,0,hatchSize,hatchSize],
          XStep:hatchSize,YStep:hatchSize,Matrix:[ax-ox,ay-oy,bx-ox,by-oy,ox,oy],Resources:{}
        })
        resources.Pattern={Hatch:doc.context.register(stream)}
        paint='/Pattern cs /Hatch scn'
      }
      ops='q /FillGS gs '+paint+'\n'+outline(0)+' f Q\n'
    }
    if (line.opacity>0) ops+=rgb+' RG\n'+strokeSettings+outline(inset)+' S'
    fields.BS=line.opacity===0 ? {W:0} : borderStyle
  } else if (mark.size) {
    const [w,h] = noteDimensions(mark,width,height)
    const [x,y] = fitNotePoint(mark.point,width,height,mark)
    const pt = (dx,dy)=>pdfPoint(x*width+dx,y*height+dy)
    const corners = [pt(0,0),pt(w,0),pt(w,h),pt(0,h)]
    points.push(...corners)
    const [bl,br,tl] = [corners[3],corners[2],corners[0]]
    const matrix = [br[0]-bl[0],br[1]-bl[1],tl[0]-bl[0],tl[1]-bl[1],...bl]
    const status = noteStatus(mark)
    const mask = noteTextMask(noteTextRuns(mark,status),w,h,noteFont)
    const image = doc.context.flateStream(mask.bytes,{Type:'XObject',Subtype:'Image',Width:mask.width,
      Height:mask.height,ImageMask:true,BitsPerComponent:1})
    resources = {XObject:{TextMask:doc.context.register(image)},Font:{Helv:{Type:'Font',Subtype:'Type1',BaseFont:'Helvetica'}}}
    ops += polygon(corners)+'\n1 .992 .961 rg\n'+polygon([pt(2,2),pt(w-2,2),pt(w-2,h-2),pt(2,h-2)])+
      '\n.16 .17 .16 rg\n'+matrix.map(num).join(' ')+' cm /TextMask Do'
    // The form now uses the note box as its unit square. Clip pictures at its inner edge.
    if (mark.images) {
      let top=mask.textBottom
      ops+='\nq '+[5/w,4/h,Math.max(0,1-10/w),Math.max(0,1-8/h)].map(num).join(' ')+' re W n'
      for (const [i,png] of mark.images.entries()) {
        if (top>=h-4 || w<=10) break
        const picture=await doc.embedPng(png)
        const iw=Math.min(w-10,picture.width), ih=iw*picture.height/picture.width
        const name='Snapshot'+i
        resources.XObject[name]=picture.ref
        ops+='\nq '+[iw/w,0,0,ih/h,5/w,1-(top+ih)/h].map(num).join(' ')+' cm /'+name+' Do Q'
        top+=ih+4
      }
      ops+='\nQ'
    }
    fields = {Subtype:'FreeText',DA:PDFString.of('/Helv '+num(noteFont.fontSize/viewport.userUnit)+' Tf 0 g')}
  } else {
    const [x,y]=fitNotePoint(mark.point,width,height,mark)
    const pt=(dx,dy)=>pdfPoint(x*width+dx,y*height+dy)
    points.push(pt(0,0),pt(18,18))
    ops+=polygon([pt(1,1),pt(17,1),pt(17,13),pt(11,13),pt(6,17),pt(6,13),pt(1,13)])
    ops+='\n0.23 G 1 w\n'+command(pt(4,5),'m')+' '+command(pt(14,5),'l')+' S\n'+command(pt(4,8),'m')+' '+command(pt(11,8),'l')+' S'
    fields={Subtype:'Text',Name:'Comment',Open:false}
  }
  const rect=[Infinity,Infinity,-Infinity,-Infinity]
  for(const [x,y] of points) {
    rect[0]=Math.min(rect[0],x-pad); rect[1]=Math.min(rect[1],y-pad)
    rect[2]=Math.max(rect[2],x+pad); rect[3]=Math.max(rect[3],y+pad)
  }
  const multiply=fields.Subtype==='Highlight' || mark.ink?.brush==='highlight'
  const opacity=line?.opacity ?? (multiply ? .48 : 1)
  if (opacity!==1 || multiply) {
    resources.ExtGState={...resources.ExtGState,GS:{Type:'ExtGState',ca:opacity,CA:opacity,...(multiply ? {BM:'Multiply'} : {})}}
    if (!mark.regionFill) fields.CA=opacity
  }
  const stream=doc.context.flateStream('q\n'+(resources.ExtGState?.GS ? '/GS gs\n' : '')+ops+'\nQ',{
    Type:'XObject',Subtype:'Form',FormType:1,BBox:rect,Resources:resources
  })
  return {...fields,Rect:rect,C:color,AP:{N:doc.context.register(stream)}}
}

function pageMark(mark,part,view) {
  if (mark.type==='comment') return mark.style==='none'
    ? {type:'note',color:mark.color,point:commentMarkerPoint(part.rects,view.width,view.height)}
    : {type:'highlight',color:mark.color,style:mark.style,rects:part.rects}
  return mark
}

// Only the visible annotation layer is needed. The original PDF stays in the viewer.
export async function snapshotOverlay(marks,width,height,noteFont) {
  const doc=await PDFDocument.create()
  const page=doc.addPage([width,height])
  const view={width,height,userUnit:1,convertToPdfPoint:(x,y)=>[x,height-y]}
  const paint=async mark=>{
    const form=await appearance(doc,mark,view,noteFont)
    page.pushOperators(drawObject(page.node.newXObject('Mark',form.AP.N)))
  }
  for (const mark of marks) {
    const part=mark.passages?.[0] ?? mark
    await paint(pageMark(mark,part,view))
    if (mark.type==='comment' && mark.style!=='none') {
      await paint({type:'note',color:mark.color,point:commentMarkerPoint(part.rects,width,height)})
    }
  }
  return doc.save()
}

export async function exportDocument(bytes, marks, getViewport, noteFont = {fontSize:18,fontFamily:'sans-serif'}) {
  const doc=await PDFDocument.load(bytes,{updateMetadata:false})
  if (doc.isEncrypted) throw new Error('Encrypted PDFs cannot be exported by Margin.')
  // Earlier releases could leave detached Margin notes even in a file with no
  // live annotations or MarginEditor flag. Clean those on a fresh export too.
  const cleaned = purgeDetachedMarks(doc)
  if (!marks.length) return cleaned ? doc.save({updateFieldAppearances:false}) : bytes
  const pages=doc.getPages(), views=new Map()
  const visible=new Map(marks.map(mark=>[mark.id,mark]))
  for (const mark of marks) {
    const status = noteStatus(mark)
    const readable = readableNoteText(mark)
    const tagLine = mark.tags ? '\n\nTags: '+mark.tags.join(', ') : ''
    const transcript = threadRows(mark.replies).map(({entry,number,parentNumber})=>{
      const target = parentNumber ? ' to #'+parentNumber : ''
      return 'Reply #'+number+target+' · '+(entry.author ?? 'Anonymous')+' · '+entry.at+'\n'+entry.text
    })
    const {history,notebook,links,...sharedMark} = mark
    const references=(links ?? []).filter(link=>!link.annotation || visible.has(link.annotation))
    if (references.length) sharedMark.links=references
    const destinations=references.map(link=>linkTitle(resolveLink(link,visible)))
    const sections=[(status ? status + ': ' : '') + readable + tagLine, ...transcript]
    if (mark.images) sections.push(mark.images.length+(mark.images.length===1 ? ' image attached' : ' images attached')+' · Open the note in Margin to view.')
    if (destinations.length) sections.push('Linked destinations\n'+destinations.join('\n'))
    const text = S(sections.join('\n\n'))
    const contents = mark.passages?.length > 1 ? doc.context.register(text) : text
    let root
    for (const part of mark.passages ?? [mark]) {
      if (!views.has(part.page)) views.set(part.page,await getViewport(part.page))
      const page=pages[part.page-1]
      const painted=pageMark(mark,part,views.get(part.page))
      const annotation=doc.context.obj({
        Type:'Annot',P:page.ref,F:4,T:S(mark.author ?? 'Margin'),NM:S(mark.id),Contents:contents,
        ...(mark.createdAt ? {CreationDate:PDFString.fromDate(new Date(mark.createdAt))} : {}),
        ...(mark.updatedAt ? {M:PDFString.fromDate(new Date(mark.updatedAt))} : {}),
        ...(root ? {MarginCommentRoot:root} : {MarginData:S(JSON.stringify(sharedMark))}),...await appearance(doc,painted,views.get(part.page),noteFont)
      })
      const ref = doc.context.register(annotation)
      page.node.addAnnot(ref)
      root ??= ref
    }
  }
  infoDict(doc).set(N('MarginEditor'),PDFString.of('1'))
  return doc.save({updateFieldAppearances:false})
}
