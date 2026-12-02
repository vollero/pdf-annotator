// Store only bounded, single-frame PNGs. Clipboard pixels never become a URL supplied by a note.
export const maxImageBytes=1024*1024
export const maxImageSide=2048
const totalEncoded=1750000
const alphabet=/^[A-Za-z0-9+/]+={0,2}$/

export function pngSize(bytes) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if (bytes.length<33 || view.getUint32(0)!==0x89504e47 || view.getUint32(4)!==0x0d0a1a0a ||
      view.getUint32(8)!==13 || view.getUint32(12)!==0x49484452) return
  const width=view.getUint32(16), height=view.getUint32(20)
  if (width && height) return {width,height}
}

function validPng(data) {
  if (typeof data!=='string' || data.length<60 || data.length>4*Math.ceil(maxImageBytes/3) ||
      data.length%4 || !alphabet.test(data)) return false
  const raw=atob(data), byte=i=>raw.charCodeAt(i)
  const size=pngSize(Uint8Array.from(raw.slice(0,33),c=>c.charCodeAt(0)))
  if (!size || Math.max(size.width,size.height)>maxImageSide || raw.length>maxImageBytes) return false
  let hasPixels=false
  for (let i=33;i+12<=raw.length;) {
    const length=byte(i)*0x1000000+byte(i+1)*0x10000+byte(i+2)*256+byte(i+3)
    const type=raw.slice(i+4,i+8)
    i+=12+length
    if (i>raw.length || type==='acTL' || type==='IHDR') return false
    if (type==='IDAT' && length) hasPixels=true
    if (type==='IEND') return !length && hasPixels && i===raw.length
  }
  return false
}

export function validImages(images) {
  return Array.isArray(images) && images.length>0 && images.length<=4 &&
    images.every(s=>typeof s==='string') && images.reduce((sum,s)=>sum+s.length,0)<=totalEncoded &&
    new Set(images).size===images.length && images.every(validPng)
}

export function applyImageChanges(mark,before=[],after=[]) {
  if (before===after || before.length===after.length && before.every((v,i)=>v===after[i])) return
  const images=(mark.images ?? []).filter(data=>!before.includes(data) || after.includes(data))
  for (const data of after) if (!before.includes(data) && !images.includes(data)) images.push(data)
  if (images.length>4 || images.reduce((sum,v)=>sum+v.length,0)>totalEncoded) throw Error('This note is full. Remove an image before adding another.')
  if (images.length) mark.images=images
  else delete mark.images
}

export function imageUrl(png) { return 'data:image/png;base64,'+png }

export async function encodeCanvas(canvas) {
  for (;;) {
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b ? resolve(b) : reject(Error('Could not encode the image.')),'image/png'))
    if (blob.size<=maxImageBytes) return blob
    const smaller=document.createElement('canvas')
    smaller.width=Math.max(1,Math.floor(canvas.width*.75))
    smaller.height=Math.max(1,Math.floor(canvas.height*.75))
    smaller.getContext('2d').drawImage(canvas,0,0,smaller.width,smaller.height)
    canvas=smaller
  }
}
export function pngData(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(Error('Could not read the PNG image.'))
    reader.readAsDataURL(blob)
  })
}

export async function pastedPng(file) {
  if (!file || file.size>16*1024*1024) throw Error('Paste a PNG image smaller than 16 MiB.')
  const size=pngSize(new Uint8Array(await file.slice(0,33).arrayBuffer()))
  if (!size || size.width*size.height>16000000 || Math.max(size.width,size.height)>16384) throw Error('Choose a PNG image of up to 16 megapixels.')
  const bitmap=await createImageBitmap(file)
  try {
    const scale=Math.min(1,maxImageSide/Math.max(bitmap.width,bitmap.height))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
    return await pngData(await encodeCanvas(canvas))
  } finally {bitmap.close()}
}
