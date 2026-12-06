import {t} from './i18n.js'
import {applyImageChanges,imageUrl,pastedPng,pngData} from './note-images.js'
import {captureRegion} from './region-snapshot.js'

const $=id=>document.getElementById(id)
export function bindNoteImages({viewer,getDraft,openNote,saveFile,previewDraft}) {
  const snapshot=$('region-snapshot'), preview=$('snapshot-image'), status=$('snapshot-status')
  const noteStatus=$('note-image-status'), field=$('note-text')
  let controller, url, captured
  function redraw(draft) {
    $('note-images').replaceChildren()
    const images=draft.images ?? []
    field.required=draft.mark.type!=='region' && !images.length
    for (const [i,png] of images.entries()) {
      const row=document.createElement('li'), img=document.createElement('img'), remove=document.createElement('button')
      img.src=imageUrl(png); img.alt=t('Attached image {0}',i+1)
      remove.type='button';remove.className='appearance-link';remove.textContent=t('Remove image')
      remove.setAttribute('aria-label',t('Remove image {0}',i+1))
      remove.onclick=()=>{
        draft.images=draft.images.filter(item=>item!==png)
        redraw(draft);previewDraft()
        field.focus()
      }
      row.append(img,remove);$('note-images').append(row)
    }
  }
  function attach(draft,png) {
    const before=draft.images ?? []
    if (before.includes(png)) {noteStatus.textContent=t('This image is already in the note.');return}
    const updated={images:before}
    applyImageChanges(updated,before,[...before,png])
    draft.images=updated.images
    redraw(draft);previewDraft()
    noteStatus.textContent=t('Image added. Save the note to keep it.')
  }
  async function paste(read) {
    const draft=getDraft()
    if (!draft || draft.pasting) return
    draft.pasting=true
    noteStatus.textContent=t('Reading image…')
    try {
      const file=await read()
      const png=await pastedPng(file)
      if (getDraft()===draft) attach(draft,png)
    } catch (error) {
      if (getDraft()===draft) noteStatus.textContent=error.name==='NotAllowedError' ? t('Click in the note and use the Paste command.') : error.message
    } finally {draft.pasting=false}
  }
  field.addEventListener('paste',event=>{
    const item=Array.from(event.clipboardData?.items ?? []).find(item=>item.type==='image/png')
    if (!item) return
    const file=item.getAsFile()
    event.preventDefault()
    paste(()=>file)
  })
  $('paste-note-image').onclick=()=>paste(async()=>{
    if (globalThis.MarginAndroid) {
      const base64=MarginAndroid.readClipboardPng()
      if (base64) return new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:'image/png'})
    } else if (navigator.clipboard?.read) {
      for (const item of await navigator.clipboard.read()) {
        if (item.types.includes('image/png')) return item.getType('image/png')
      }
    } else throw Error(t('Click in the note and use the Paste command.'))
    throw Error('Copy a PNG image first.')
  })

  function dispose() {
    controller?.abort()
    controller=undefined;captured=undefined
    preview.removeAttribute('src')
    if (url) URL.revokeObjectURL(url)
    url=undefined
  }
  function close() {
    dispose()
    if (snapshot.open) snapshot.close()
  }
  snapshot.onclose=()=>{if (!snapshot.open) dispose()}
  async function show(mark,standalone=false) {
    dispose()
    const pdf=viewer.pdf, active=new AbortController()
    controller=active
    for (const action of ['snapshot-copy','snapshot-attach','snapshot-save']) $(action).disabled=true
    $('snapshot-attach').textContent=standalone ? t('Create region note') : t('Add to this note')
    status.textContent=t('Capturing region…')
    preview.hidden=true
    snapshot.showModal()
    try {
      const style=getComputedStyle(field)
      const blob=await captureRegion(viewer,mark,{fontSize:parseFloat(style.fontSize),fontFamily:style.fontFamily},active.signal)
      const data=await pngData(blob)
      if (controller!==active || !snapshot.open || viewer.pdf!==pdf) return
      captured={mark,pdf,blob,data,standalone}
      url=URL.createObjectURL(blob)
      preview.src=url;preview.hidden=false
      for (const action of ['snapshot-copy','snapshot-attach','snapshot-save']) $(action).disabled=false
      status.textContent=''
    } catch {
      if (controller===active && snapshot.open) status.textContent=t('Could not capture this region. Close the preview and try again.')
    }
  }
  $('snapshot-copy').onclick=async()=>{
    const image=captured
    if (!image) return
    try {
      if (globalThis.MarginAndroid) {
        if (!MarginAndroid.copyRegionPng(image.data)) throw Error()
      } else await navigator.clipboard.write([new ClipboardItem({'image/png':image.blob})])
      if (captured===image) status.textContent=t('Image copied. Paste it into a note or another app.')
    } catch {if (captured===image) status.textContent=t('Use the image’s context menu to copy it, or choose Save PNG.')}
  }
  $('snapshot-save').onclick=async()=>{
    if (!captured) return
    try {await saveFile(captured.blob,'region-page-'+captured.mark.page+'.png')}
    catch {status.textContent=t('Could not save the image.')}
  }
  $('snapshot-attach').onclick=()=>{
    if (!captured || viewer.pdf!==captured.pdf) return
    const {mark,data,standalone}=captured
    if (standalone) {
      close();openNote(mark)
    } else if (!getDraft()) {
      const current=viewer.marks.find(m=>m.id===mark.id && m.type==='region')
      if (!current) {status.textContent=t('This region is no longer available.');return}
      close();openNote(current,null,true)
    } else close()
    try {attach(getDraft(),data)} catch(error) {noteStatus.textContent=t(error.message)}
  }
  $('note-snapshot').onclick=()=>show(getDraft().mark)
  return {show,close,edit(draft) {
    draft.images=draft.mark.images
    $('note-snapshot').hidden=draft.mark.type!=='region'
    noteStatus.textContent=''
    redraw(draft)
  }}
}
