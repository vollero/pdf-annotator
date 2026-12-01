// Shapes use the displayed page's bounding box, including for rotated PDFs.
export const regionPolygons = Object.freeze({
  triangle: [[.5,0],[1,1],[0,1]],
  diamond: [[.5,0],[1,.5],[.5,1],[0,.5]]
})

export const drawingBrushes = Object.freeze({
  pen: {label:'Pen',width:.0035},
  pencil: {label:'Fine pencil',width:.0022},
  brush: {label:'Brush pen',width:.012},
  highlight: {label:'Highlighter',width:.016}
})

export function validRecording(value, pointCount) {
  return value && typeof value.id==='string' && /^[a-zA-Z0-9._-]{1,128}$/.test(value.id) &&
    Array.isArray(value.times) && value.times.length===pointCount &&
    value.times.every((time,i)=>Number.isSafeInteger(time) && time>=0 && time<=86400000 && (!i || time>=value.times[i-1])) &&
    Object.keys(value).every(key=>key==='id' || key==='times')
}
