import {regionPolygons} from './drawing-data.js'
import {encodeCanvas,maxImageSide} from './note-images.js'
import {partOnPage} from './mark-data.js'
import {runPdfJob} from './pdf-job.js'
import {readPDF} from './viewer.js'

export async function captureRegion(viewer,region,noteFont,signal) {
  const pdf=viewer.pdf
  const marks=[]
  for (const mark of viewer.marks) {
    const part=partOnPage(mark,region.page)
    if (!part || mark.id===region.id) continue
    marks.push(mark.type==='comment' ? {...mark,passages:[part]} : mark)
  }
  const page=await pdf.getPage(region.page)
  signal.throwIfAborted()
  const base=page.getViewport({scale:1})
  const [x,y]=region.point, [w,h]=region.size
  const scale=Math.min(Math.max(2,(viewer.scale ?? 1)*devicePixelRatio),maxImageSide/Math.max(w*base.width,h*base.height))
  const width=Math.max(1,Math.round(w*base.width*scale)), height=Math.max(1,Math.round(h*base.height*scale))
  async function render(page,background) {
    signal.throwIfAborted()
    const canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height
    // PDF.js otherwise requests an opaque context, which loses the shape mask and overlay transparency.
    canvas.getContext('2d',{alpha:true})
    const viewport=page.getViewport({scale:1})
    const sx=width/(w*viewport.width), sy=height/(h*viewport.height)
    const task=page.render({canvas,viewport,background,transform:[sx,0,0,sy,-x*viewport.width*sx,-y*viewport.height*sy]})
    const cancel=()=>task.cancel()
    signal.addEventListener('abort',cancel,{once:true})
    try {await task.promise} finally {signal.removeEventListener('abort',cancel)}
    return canvas
  }
  const canvas=await render(page,'white'), ctx=canvas.getContext('2d')
  if (marks.length) {
    const bytes=await runPdfJob({operation:'snapshot-overlay',marks,width:base.width,height:base.height,noteFont},signal)
    const overlay=await readPDF(bytes,signal)
    try {ctx.drawImage(await render(await overlay.getPage(1),'rgba(0,0,0,0)'),0,0)}
    finally {await overlay.destroy()}
  }
  if (region.regionShape) {
    ctx.globalCompositeOperation='destination-in'
    ctx.fillStyle='#000'
    ctx.beginPath()
    if (region.regionShape==='ellipse') ctx.ellipse(width/2,height/2,width/2,height/2,0,0,Math.PI*2)
    else {
      for (const [i,[u,v]] of regionPolygons[region.regionShape].entries()) {
        if (!i) ctx.moveTo(u*width,v*height)
        else ctx.lineTo(u*width,v*height)
      }
      ctx.closePath()
    }
    ctx.fill()
  }
  signal.throwIfAborted()
  return encodeCanvas(canvas)
}
