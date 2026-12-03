export const fillPatterns={diagonal:'Diagonal lines',crosshatch:'Crosshatch',solid:'Solid'}
export const hatchSize=8
export const hatchWidth=1.25

// Extend the strokes past the tile edges so adjacent tiles meet at their corners.
export function hatchLines(pattern) {
  const diagonal=[[-1,1,1,-1],[-1,9,9,-1],[7,9,9,7]]
  return pattern==='crosshatch' ? [...diagonal,...diagonal.map(([x,y,u,v])=>[8-x,y,8-u,v])] : diagonal
}

export function isFillOnly(mark) {
  return !!mark.regionFill && mark.lineStyle?.opacity===0
}

export function validRegionFill(fill) {
  return fill && typeof fill==='object' && !Array.isArray(fill) &&
    typeof fill.pattern==='string' && Object.hasOwn(fillPatterns,fill.pattern) &&
    typeof fill.color==='string' && /^#[a-f0-9]{6}$/i.test(fill.color) &&
    Number.isFinite(fill.opacity) && fill.opacity>0 && fill.opacity<=1 &&
    Object.keys(fill).every(key=>['pattern','color','opacity'].includes(key))
}

// A fill can be added or removed as a whole. Concurrent edits to an existing fill
// change only the properties touched by this editor.
export function mergeRegionFill(mark,before,after) {
  if (!after) delete mark.regionFill
  else if (!before) mark.regionFill={...after}
  else if (mark.regionFill) {
    const next={...mark.regionFill}
    for (const key of ['pattern','color','opacity']) if (before[key]!==after[key]) next[key]=after[key]
    mark.regionFill=next
  }
}
