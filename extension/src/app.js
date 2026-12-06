import {bindLanguage, bindTemplate, locale, t} from './i18n.js'
import {bindLineEditor} from './line-editor.js'
import {bindFillEditor} from './fill-editor.js'
import {isFillOnly,mergeRegionFill,validRegionFill} from './region-fill.js'
import {mergeLineStyle,validLineStyle} from './line-style.js'
import {drawingBrushes} from './drawing-data.js'
import {applyImageChanges} from './note-images.js'
import {bindNoteImages} from './note-image-editor.js'
import { bindDestinations } from './note-destinations.js'
import { bindLinkEditor } from './link-editor.js'
import { bindLinkTree } from './link-tree.js'
import { applyLinkChanges, linkTitle } from './document-links.js'
import {bindPenNavigation} from './pen-navigation.js'
import {bindNotebook} from './notebook-editor.js'
import {exportBooks,isBookFile,readBooks} from './notebook-files.js'
import {notebookStore,retainNotebookStorage} from './storage.js'
import {androidSave, extensionApi, privateWindow} from './platform.js'
import { bindTimeline } from './timeline.js'
import { dateEdits, dateLine } from './annotation-dates.js'
import { checkFileSize, DocumentLimitError, readResponse } from './input.js'
import { cardCenter, checkMarkBudget, compatibleMarkTypes, convertPageNote, isNote, readDraft, quotedText } from './mark-data.js'
import { exportAnnotations, mergeAnnotations } from './annotation-file.js'
import { runPdfJob } from './pdf-job.js'
import { decorate, icon } from './icons.js'
import { anchor,annotationTitle } from './annotations.js'
import { bindPalette } from './palette.js'
import { withMarkupStyle } from './markup.js'
import { Viewer,readPDF } from './viewer.js'
import {bindToolMenus} from './tool-menus.js'
import {bindDrawingPlayer} from './drawing-player.js'
import { bindGestures } from './gestures.js'
import { bindAnnotationHover } from './comment-follow.js'
import { bindNotePreview } from './note-preview.js'
import { openDiscussion } from './discussion-editor.js'
import { renderNoteText } from './note-format.js'
import { renderCards,closeCardMenus } from './sidebar.js'
import { lastDocument,remember,readWorkspace,writeChanges,recoverySummary,restorePrevious } from './storage.js'
import { addNamedSet, archiveSet, assignSet, defaultSet, exportSetMarks, importNamedSets, initialSets, renameSet, setLabel, setNames, setView, visibleMarks } from './annotation-sets.js'
import { bindSetControls } from './set-controls.js'
import { mergeTags, parseTags, validAuthor } from './comment-details.js'

const $=id=>document.getElementById(id)
bindTemplate(document)
decorate()
let session, marks=[], undo=[], redo=[], selected=null, tool='select'
let recording
let sets = initialSets
let activeImport = new AbortController()
function beginImport() {
  activeImport.abort()
  activeImport = new AbortController()
  return ++opening
}
let opening=0, editNumber=0, writes=Promise.resolve(), noteDraft, toastTimer, exporting=false
const privatePreferences = new Map()
let privateAuthor = ''
const privateStatus = 'Private session · export to keep'
const {getColor, chooseAnnotationColor} = bindPalette({privateWindow, preference, savePreference, notify:toast})
const channel=new BroadcastChannel('margin-draft-changes')

function toast(message) {
  clearTimeout(toastTimer)
  $('toast').textContent=t(message)
  $('toast').hidden=false
  toastTimer=setTimeout(()=>{ $('toast').hidden=true },6500)
}
let statusLabel
function state(label,kind='saved') {
  statusLabel = label
  $('save-state').lastElementChild.textContent=t(label)
  $('save-state').dataset.state=kind
}
function cards() {
  if (recording && (recording.page!==viewer.page || recording.set!==sets.active)) stopRecording()
  if(globalThis.MarginAndroid && session && !$('timeline-dialog').open && viewer.page!==session.readingPage) {
    session.readingPage=viewer.page;savePreference('reading.'+session.file.id,String(viewer.page))
  }
  if ($('timeline-dialog').open) return
  if (!linkTree.panel.hidden) {
    $('annotation-count').textContent=viewer.marks.length
    linkTree.update(viewer.marks,viewer.page,selected)
    return
  }
  renderCards({marks:viewer.marks,sets,page:viewer.page,currentOnly:$('filter').value==='current',selected,
    moveToSet:(mark,name)=>change(marks.map(item=>item.id===mark.id ? assignSet(item,name) : item)),
    snapshot:noteImages.show,replayDrawing:mark=>{stopRecording();replayDrawing(mark)},
    jump:selectCard,destinations,editDocumentLinks,openNotebook:mark=>openBook(mark),edit:(mark,restoreFocus)=>openNote(mark,null,true,restoreFocus),convert:convertNote,notePreview,recolor,editMarkLine,editMarkFill,remove:removeMark,
    setDone:(mark, done)=>change(marks.map(m=>m.id===mark.id ? {...m,done} : m)),
    setStyle:(mark, style)=>change(marks.map(m=>m.id===mark.id ? withMarkupStyle(m,style) : m))})
}
function removeMark(mark) {
  if (!session || timeline.active) return false
  const current = viewer.marks.find(item=>item.id===mark.id)
  if (!compatibleMarkTypes(current,mark)) {
    toast('This annotation is no longer visible.')
    return false
  }
  if (!change(marks.filter(item=>item.id!==current.id))) return false
  toast(t('{0} deleted. Use Undo to restore it.',annotationTitle(current)))
  return true
}
async function convertNote(mark) {
  const doc = session
  let view = viewer.sheets[mark.page-1]?.base
  if (!view) {
    // A card can belong to a page that has never been displayed.
    try { view = (await viewer.pdf.getPage(mark.page)).getViewport({scale:1}) }
    catch { if (session===doc) toast('Could not read the PDF page dimensions.'); return }
  }
  if (session!==doc) return
  const current = marks.find(m=>m.id===mark.id)
  if (current?.type!==mark.type || current.page!==mark.page) return
  const converted = convertPageNote(current,view.width,view.height)
  selected = current.id
  if (change(marks.map(m=>m===current ? converted : m))) {
    toast(converted.type==='region' ? 'Converted to a region note.' : 'Converted to a point note.')
  }
}
async function recolor(mark) {
  const doc = session
  const fillOnly=isFillOnly(mark)
  const original=fillOnly ? mark.regionFill.color : mark.color
  const color = await chooseAnnotationColor(original)
  if (!color || session!==doc || color===original.toLowerCase()) return
  const current = marks.find(m=>m.id===mark.id)
  if (!compatibleMarkTypes(current,mark)) { toast('This annotation is no longer in the document.'); return }
  if (fillOnly && current.regionFill) {
    change(marks.map(m=>m===current ? {...m,regionFill:{...m.regionFill,color}} : m))
  } else if (!fillOnly && color!==current.color.toLowerCase()) change(marks.map(m=>m===current ? {...m,color} : m))
}
const destinations=bindDestinations(()=>viewer.marks,followLink)
const viewer=new Viewer({onPage:cards,onError:toast,onEditNote:openNote,destinations})
const noteImages=bindNoteImages({viewer,getDraft:()=>noteDraft,openNote,saveFile:downloadFile,previewDraft})
const replayDrawing=bindDrawingPlayer(viewer,toast)
const linkTree=bindLinkTree(destinations,followLink,cards)
const notePreview = bindNotePreview($('sheets'), $('note-preview'), id => viewer.marks.find(mark => mark.id === id), openNote,removeMark,destinations,noteImages.show)
const editLine=bindLineEditor()
function lineDefault(instrument) {
  try {
    const style=JSON.parse(preference('line.'+instrument,'null'))
    if (validLineStyle(style)) return style
  } catch { /* A damaged preference falls back to the instrument's original appearance. */ }
}
function editToolLine(type,value) {
  const instrument=type==='region' ? 'region' : value
  const mark={type,color:getColor(),lineStyle:lineDefault(instrument)}
  if (type==='draw' && value!=='pen') mark.ink={brush:value,width:drawingBrushes[value].width}
  if (type==='region' && value!=='rectangle') mark.regionShape=value
  editLine(mark,viewer.sheets[viewer.page-1]?.base?.width ?? 612,style=>{
    savePreference('line.'+instrument,JSON.stringify(style ?? null))
    selectTool(type)
  })
}
function editMarkLine(mark) {
  const doc=session
  editLine(mark,viewer.sheets[mark.page-1]?.base?.width ?? 612,style=>{
    if (session!==doc) return
    const current=viewer.marks.find(item=>item.id===mark.id)
    if (current?.type!==mark.type) {toast('This annotation is no longer available.');return}
    const updated={...current}
    mergeLineStyle(updated,mark.lineStyle,style)
    if (JSON.stringify(updated.lineStyle)!==JSON.stringify(current.lineStyle)) {
      change(marks.map(item=>item.id===mark.id ? updated : item))
    }
  })
}
const editFill=bindFillEditor()
function fillDefault() {
  const color=getColor()
  try {
    const fill={...JSON.parse(preference('region-fill','null')),color}
    if (validRegionFill(fill)) return fill
  } catch { /* Use the original hatch if the saved preference is unreadable. */ }
  return {pattern:'diagonal',color,opacity:.55}
}
function editToolStyle(type,value) {
  if (type!=='fill') return editToolLine(type,value)
  const mark={color:getColor(),regionShape:value==='rectangle' ? undefined : value,lineStyle:{opacity:0}}
  editFill(mark,fillDefault(),true,({pattern,opacity})=>{
    savePreference('region-fill',JSON.stringify({pattern,opacity}))
    selectTool('fill')
  })
}
function editMarkFill(mark) {
  const doc=session
  editFill(mark,mark.regionFill ?? {...fillDefault(),color:mark.color},false,fill=>{
    const current=marks.find(item=>item.id===mark.id)
    if (session!==doc || current?.type!=='region') return
    const next={...current}
    mergeRegionFill(next,mark.regionFill,fill)
    // Keep an outline as a visible anchor for any attached content.
    if (!next.regionFill && next.lineStyle?.opacity===0) {
      mergeLineStyle(next,next.lineStyle,{...next.lineStyle,opacity:undefined})
    }
    if (JSON.stringify(current)!==JSON.stringify(next)) change(marks.map(item=>item===current ? next : item))
  })
}
const noteOnPlacement=()=>preference('region-attach-note','false')==='true'
const setMarkupStyle=bindToolMenus(selectTool,editToolStyle,noteOnPlacement,
  enabled=>savePreference('region-attach-note',String(enabled)))
const cancelGesture=bindGestures({
  viewer,getTool:()=>tool,getColor,lineDefault,fillDefault,noteOnPlacement,getStyle:()=>$('tool-style').value,setStyle:setMarkupStyle,
  startRecordingStroke(page,stamp) {
    if (!recording) return
    if (recording.page!==page || recording.start!==undefined && stamp-recording.start>86400000) {
      stopRecording()
      toast('Recording ended. Choose Record drawing to start another.')
      return
    }
    recording.start ??= stamp
    return recording
  },
  add:added=>{
    selected=added[0].id
    change([...marks,...added.map(mark=>assignSet(mark,sets.active))],toast,revealSet(sets.active))
  },
  snapshot:mark=>noteImages.show(mark,true),note:openNote,remove:removeMark,hideNotePreview:notePreview.hideHover,notify:toast,
  setNoteBox:(id,point,size)=>{
    selected=id
    change(marks.map(m=>{
      if (m.id!==id) return m
      const updated = {...m,point}
      if (size) updated.size = size
      else delete updated.size
      return updated
    }))
  }
})
function revealSet(name) {
  if (sets.archived?.includes(name)) return sets
  if (name !== defaultSet && !sets.names.includes(name)) return {...sets,names:[...sets.names,name]}
  return sets.hidden.includes(name) ? {...sets,hidden:sets.hidden.filter(item=>item!==name)} : sets
}
function updateSetView(next) {
  cancelGesture()
  sets = next
  refresh()
  persist(marks,sets)
}
const renderSets = bindSetControls({
  create(label) {
    const {key,view} = addNamedSet(sets,label)
    change(marks,message=>{throw new Error(message)},{...view,active:key})
  },
  rename(key,label) {
    const next = renameSet(sets,key,label)
    if (next!==sets) change(marks,message=>{throw new Error(message)},next)
  },
  archive(key,value) {
    const next = archiveSet(sets,key,value)
    if (next!==sets) change(marks,toast,next)
  },
  writeIn(name) { updateSetView({...revealSet(name),active:name}) },
  showSet(name,show) {
    updateSetView(show ? revealSet(name) : {...sets,hidden:[...sets.hidden,name]})
  }
})
const timeline=bindTimeline({
  current:()=>({doc:session,marks,sets,page:viewer.page,selected,left:$('scroller').scrollLeft,top:$('scroller').scrollTop}),
  flush:()=>writes,privateWindow,notify:toast,inspectBook:mark=>openBook(mark,true),
  preview(shown,mark) {
    stopRecording()
    cancelGesture()
    destinations.hide()
    notePreview.clear()
    viewer.setMarks(shown)
    cards()
    if (mark) jumpTo(mark,mark.passages?.[0] ?? mark)
  },
  returnToDraft(state) {
    selected=state.selected
    refresh()
    viewer.go(state.page)
    $('scroller').scrollTo(state.left,state.top)
  }
})
function refresh() {
  const visible = visibleMarks(marks,sets)
  if (selected && !visible.some(mark=>mark.id===selected)) selected=null
  if (!timeline.active) viewer.setMarks(visible)
  destinations.hide()
  notePreview.refresh()
  if ($('note-dialog').open || $('annotation-links-dialog').open) linkEditor.refresh()
  if ($('note-dialog').open) previewDraft()
  if ($('destination-visit').open) renderVisit()
  $('undo').disabled=!undo.length; $('redo').disabled=!redo.length
  renderSets(sets,marks)
  $('export').title = t(sets.hidden.length || sets.archived?.length ? 'Export PDF with visible annotation sets only' : 'Export annotated PDF')
  cards()
}
function persist(next,nextSets) {
  if (privateWindow) { state(privateStatus); return }
  const doc=session, number=++editNumber
  state('Saving…','pending')
  writes=writes.then(async()=>{
    try {
      if(!doc.remembered) {
        await remember(doc.file,doc.saved)
        doc.remembered=true
      }
      const {savedSets,concurrent} = await writeChanges(doc.file.id,doc.saved,next,doc.savedSets,nextSets)
      doc.saveFailed=false;doc.saved=next;doc.savedSets=nextSets
      channel.postMessage(doc.file.id)
      if(doc===session && number===editNumber) {
        state('Saved locally')
        if (concurrent) {
          await syncStored(doc,number)
          if (doc===session && number===editNumber && nextSets.names.some(key=>setLabel(savedSets,key)!==setLabel(nextSets,key))) {
            toast('Another tab changed the annotation sets. The saved names are now shown.')
          }
        }
      }
    } catch {
      doc.saveFailed=true
      if(doc===session) {
        state('Local save failed','error')
        toast('Local storage is unavailable. Export your PDF to keep these changes.')
      }
    }
  })
}
function apply(next,nextSets) {
  marks=next;sets=nextSets
  refresh()
  persist(next,nextSets)
}
function change(next,onError=toast,nextSets=sets,localEdit=true) {
  if(!session) return false
  try {
    if (localEdit) next = dateEdits(marks,next)
    checkMarkBudget(next)
    if (nextSets !== sets) nextSets = setView(setNames(nextSets.names,next),nextSets)
  } catch (error) { onError(error.message); return false }
  undo.push({marks,sets})
  if(undo.length>100) undo.shift()
  redo=[]
  apply(next,nextSets)
  return true
}
function historyMove(from,to) {
  if(!from.length) return
  to.push({marks,sets})
  const prior = from.pop()
  const hidden = new Set(sets.hidden)
  let active = sets.active
  for (const key of prior.sets.names) {
    if (!!sets.archived?.includes(key) === !!prior.sets.archived?.includes(key)) continue
    if (prior.sets.hidden.includes(key)) hidden.add(key)
    else hidden.delete(key)
    if (active===defaultSet && prior.sets.active===key) active=key
  }
  apply(prior.marks,setView(prior.sets.names,{...prior.sets,active,hidden:[...hidden]}))
}
async function syncStored(doc,number) {
  try {
    const stored=await readWorkspace(doc.file.id)
    if (doc!==session || number!==editNumber || !stored.marks) return
    const merged=readDraft(stored.marks,doc.pages)
    const mergedSets=setView(setNames(stored.sets.names,merged),stored.sets)
    const documentChanged = JSON.stringify(merged)!==JSON.stringify(readDraft(marks,doc.pages)) || JSON.stringify(mergedSets.names)!==JSON.stringify(sets.names) ||
      JSON.stringify(mergedSets.labels)!==JSON.stringify(sets.labels) || JSON.stringify(mergedSets.archived)!==JSON.stringify(sets.archived)
    if (documentChanged || JSON.stringify(mergedSets)!==JSON.stringify(sets)) {
      if (documentChanged) { undo=[];redo=[];doc.saved=marks=merged }
      doc.savedSets=sets=mergedSets
      refresh()
    }
  } catch { /* Leave the current in-memory document editable. */ }
}
channel.onmessage=async event=>{
  const doc=session
  if(privateWindow || !doc || event.data!==doc.file.id) return
  await writes
  await syncStored(doc,editNumber)
}

let recovery
$('restore-draft').onclick=async()=>{
  const doc=session
  if (!doc || privateWindow) return
  await writes
  try {
    const copy = await recoverySummary(doc.file.id)
    if (doc!==session) return
    if (!copy) { toast('A recovery copy will be available after your first saved change.'); return }
    recovery={doc,token:copy.token}
    $('recovery-summary').textContent = t('Restore the draft with {0} replaced on {1}? Its annotation sets will also be restored.',
      t(copy.count===1 ? '{0} annotation' : '{0} annotations',copy.count),new Date(copy.at).toLocaleString(locale))
    $('recovery-dialog').showModal()
  } catch { toast('Could not read the local recovery copy.') }
}
$('confirm-restore').onclick=()=>{
  if (!recovery || recovery.doc!==session) return
  const {doc,token}=recovery
  recovery=null
  const button=$('confirm-restore')
  button.disabled=true
  writes=writes.then(async()=>{
    try {
      if (doc!==session) return
      await restorePrevious(doc.file.id,token)
      channel.postMessage(doc.file.id)
      await syncStored(doc,editNumber)
      if (doc===session) { state('Saved locally'); toast('Previous draft restored.') }
    } catch (error) { toast(error?.message || 'Could not restore the previous draft.') }
    finally { button.disabled=false; $('recovery-dialog').close() }
  })
}

function stopRecording() {
  recording=undefined
  $('record-drawing').textContent=t('Record drawing')
  $('record-drawing').setAttribute('aria-pressed','false')
}
$('record-drawing').onclick=()=>{
  if (recording) {stopRecording();return}
  if (!session || tool!=='draw') return
  recording={id:crypto.randomUUID(),page:viewer.page,set:sets.active}
  $('record-drawing').textContent=t('Stop recording')
  $('record-drawing').setAttribute('aria-pressed','true')
}
$('browse-recordings').onclick=()=>{
  stopRecording()
  replayDrawing()
}
function selectTool(value) {
  if (value!=='draw' && recording) stopRecording()
  $('record-drawing').hidden=value!=='draw'
  $('browse-recordings').hidden=value!=='draw'
  notePreview.hideHover()
  tool=value;cancelGesture();window.getSelection().removeAllRanges()
  $('sheets').dataset.tool=value
  document.querySelectorAll('button[data-tool]').forEach(button=>{
    const active=button.dataset.tool===value
    button.classList.toggle('active',active)
    button.setAttribute('aria-pressed',active)
    if (active) $('current-tool').textContent=toolLabel(button)
  })
}
function toolLabel(button) {
  return (button.querySelector('#tool-style-name, #draw-name') ?? button).textContent.trim()
}
const toolButtons=[...document.querySelectorAll('button[data-tool]')]
for(const button of toolButtons) button.onclick=()=>selectTool(button.dataset.tool)
function renderToolChoices() {
  const choices=toolButtons.map(button=>{
    const choice=document.createElement('button')
    choice.type='button'
    choice.setAttribute('aria-pressed',String(button.dataset.tool===tool))
    choice.append(icon(button.dataset.icon),toolLabel(button))
    choice.onclick=()=>{
      $('tools-dialog').close()
      button.click()
      button.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    return choice
  })
  $('tool-choices').replaceChildren(...choices)
}
$('choose-tool').onclick=()=>{
  renderToolChoices()
  $('tools-dialog').showModal()
  $('tool-choices').querySelector('[aria-pressed="true"]').focus()
}
function setToolWrap(wrap) {
  $('wrap-tools').checked=wrap
  viewer.preservePosition(()=>document.body.classList.toggle('wrap-tools',wrap))
}
setToolWrap(preference('wrap-tools','no')==='yes')
$('wrap-tools').onchange=()=>{
  const wrap=$('wrap-tools').checked
  setToolWrap(wrap)
  savePreference('wrap-tools',wrap?'yes':'no')
}
function selectCard(mark,part) {
  const center = centerOnCard.checked
  const overlay = center && getComputedStyle($('annotations-panel')).position === 'absolute'
  if (overlay) panel('annotations',false)
  return jumpTo(mark,part,{center,indicate:center,focusPage:overlay})
}
async function jumpTo(mark,part=mark,{center=false,indicate=false,focusPage=true}={}) {
  selected=mark.id
  const sheet = viewer.sheets[part.page - 1]
  if (viewer.page !== part.page || sheet.element.dataset.ready !== 'true') await viewer.go(part.page)
  if (sheet !== viewer.currentSheet || selected !== mark.id) return
  cards()
  const paper=sheet.element
  const [x,y]=center && sheet.base ? cardCenter(part,sheet.base) : anchor(part)
  viewer.scrollToPoint(sheet,[x,y],center)
  if (indicate) {
    $('sheets').querySelector('.destination-marker')?.remove()
    const marker=document.createElement('span')
    marker.className='destination-marker'
    marker.setAttribute('aria-hidden','true')
    marker.style.left=x*100+'%'
    marker.style.top=y*100+'%'
    paper.append(marker)
    paper.tabIndex=-1
    if (focusPage) paper.focus({preventScroll:true})
    setTimeout(()=>marker.remove(),4000)
  }
}
let visit
function renderVisit() {
  const target=visit.dest.target && viewer.marks.find(mark=>mark.id===visit.dest.target.id)
  const dest=target ? destinations.resolve({annotation:target.id}) : visit.dest.target ? null : visit.dest
  $('visit-title').textContent=dest?.target ? annotationTitle(target)+' · '+t('Page {0}',dest.page) : linkTitle(dest)
  if (target) renderNoteText($('visit-text'),target,'',false)
  else $('visit-text').replaceChildren()
}
function followLink(source,dest,trigger) {
  if (timeline.active) return
  const dialog=trigger.closest('dialog')
  if (dialog) {
    visit={dest,dialog,session,trigger,page:viewer.page,selected,left:$('scroller').scrollLeft,top:$('scroller').scrollTop}
    renderVisit()
    dialog.classList.add('visiting-destination')
    $('destination-visit').showModal()
  } else {
    if (dest.target) {
      if (notePreview.pinnedId!==dest.target.id) notePreview.togglePin(dest.target.id)
    } else notePreview.clear()
  }
  jumpTo(dest.target ?? source,dest,{indicate:true,focusPage:!trigger.closest('#link-tree')})
}
$('destination-visit').onclose=async()=>{
  const prior=visit
  if (!prior) return
  visit=null
  prior.dialog.classList.remove('visiting-destination')
  if (prior.session!==session || !prior.dialog.open) return
  selected=prior.selected
  await viewer.go(prior.page)
  if (prior.session!==session || !prior.dialog.open || visit) return
  $('scroller').scrollTo(prior.left,prior.top)
  const focus=prior.trigger.isConnected ? prior.trigger : prior.dialog.querySelector('textarea,button')
  focus?.focus({preventScroll:true})
}
const linkEditor=bindLinkEditor({getPdf:()=>viewer.pdf,getMarks:()=>viewer.marks,destinations,insertReference,onChange:previewDraft})
const editLinks=linkEditor.edit
function editDocumentLinks(original) {
  const doc=session, dialog=$('annotation-links-dialog')
  const getLinks=editLinks(original,$('annotation-links-list'),$('annotation-add-link'))
  $('annotation-link-source').textContent=linkTitle({target:original,page:original.page})
  $('save-annotation-links').onclick=()=>{
    const current=marks.find(mark=>mark.id===original.id)
    if (session!==doc || !current) {dialog.close();toast('This annotation is no longer in the document.');return}
    const links=getLinks()
    if (links) {
      const next={...current}
      try {applyLinkChanges(next,original.links,links)} catch (error) {toast(error.message);return}
      if (!change(marks.map(mark=>mark===current?next:mark))) return
    }
    dialog.close()
  }
  dialog.showModal()
}
bindPenNavigation($('sheets'),$('scroller'),()=>!!globalThis.MarginAndroid && ['draw','highlight'].includes(tool),step=>viewer.changeZoom(step))
const openBook=bindNotebook({
  flush:async doc=>{await writes;if(!privateWindow && doc.saveFailed)throw Error('Local save failed.')},

  current:()=>({doc:session,marks,pdf:viewer.pdf}),editDetails:mark=>openNote(mark,null,true),jump:jumpTo,
  commit:(doc,mark)=>session===doc && change(marks.map(m=>m.id===mark.id?mark:m)),
  saveFile:downloadFile,notify:toast
})
function openNote(mark, marginSheet, details=false, restoreFocus) {
  if(!mark || !session) return
  if(mark.notebook && !details) {openBook(mark);return}
  notePreview.hideHover()
  const existing=marks.some(m=>m.id===mark.id)
  if (!existing) mark=assignSet(mark,sets.active)
  $('note-markdown').checked = mark.textFormat === 'markdown'
  noteDraft={mark,session,existing,marginSheet,restoreFocus,getLinks:editLinks(mark)}
  noteImages.edit(noteDraft)
  const comment = mark.type === 'comment'
  const noteTitle = mark.type === 'region' ? 'region note' : 'note'
  $('note-title').textContent = t(comment ? 'Comment on passage' : existing && mark.type==='region' && !mark.text.trim() && !mark.images
    ? 'Add a region note' : existing ? 'Edit '+noteTitle : 'Add a '+noteTitle)
  $('passage-quote').textContent = comment ? quotedText(mark) : ''
  $('passage-quote').hidden = !comment
  $('note-label').textContent = t(comment ? 'Comment' : mark.type==='region' ? 'Note (optional)' : 'Note')
  $('note-save').textContent = t(comment ? 'Save comment' : 'Save note')
  $('note-delete').hidden = !existing
  $('note-delete').querySelector('span').textContent = t(comment ? 'Delete comment' : 'Delete '+noteTitle)
  $('note-dates').replaceChildren(...(existing ? [dateLine(mark)] : []))
  $('note-text').value=mark.text
  $('note-author').value = existing ? mark.author ?? '' : privateWindow ? privateAuthor : preference('comment-author','')
  noteDraft.applyDiscussion = openDiscussion(mark,privateWindow ? privateAuthor : preference('comment-author',''),previewDraft)
  $('note-tags').value = (mark.tags ?? []).join(', ')
  $('note-author').setCustomValidity('')
  $('note-tags').setCustomValidity('')
  $('remember-author').checked = false
  $('note-metadata').open = false
  $('markdown-preview').open = false
  $('markdown-preview').hidden = !$('note-markdown').checked
  $('draft-preview').replaceChildren()
  $('note-placement').value = mark.marginSide ?? ''
  $('track-note').checked = mark.done !== undefined
  $('note-done').checked = mark.done === true
  $('note-done-label').hidden = !$('track-note').checked
  $('note-dialog').showModal()
  $('note-fields').scrollTop=0
  $('note-text').focus()
}
$('note-delete').onclick=()=>{
  if (noteDraft?.existing && noteDraft.session===session && removeMark(noteDraft.mark)) {
    $('note-dialog').close()
    $('scroller').focus({preventScroll:true})
  }
}
function insertReference(link) {
  const field=$('note-text'), dest=destinations.resolve(link)
  if (!dest?.target || !noteDraft) return
  const label=field.value.slice(field.selectionStart,field.selectionEnd).trim().replace(/\s+/gu,' ') || annotationTitle(dest.target)+' on page '+dest.page
  const href=encodeURIComponent(link.annotation).replace(/[()]/g,c=>c==='('?'%28':'%29')
  const escaped=label.replace(/[\\[\]*_<!\x60&~]/g,c=>'\\'+c)
  const text='['+escaped+'](#annotation-'+href+')'
  if (field.value.length-field.selectionEnd+field.selectionStart+text.length>field.maxLength) {
    field.focus()
    field.setCustomValidity(t('The link would exceed the note length limit.'))
    field.reportValidity()
    field.setCustomValidity('')
    return
  }
  field.setRangeText(text,field.selectionStart,field.selectionEnd,'end')
  field.focus()
  previewDraft()
}
function draftContent() {
  return {text:$('note-text').value,textFormat:$('note-markdown').checked ? 'markdown' : undefined}
}
function previewDraft() {
  if ($('markdown-preview').open && !$('markdown-preview').hidden && noteDraft) {
    const draft={...noteDraft.mark,...draftContent(),images:noteDraft.images,links:noteDraft.getLinks() ?? noteDraft.mark.links}
    renderNoteText($('draft-preview'),draft,'',true,destinations.create)
  }
}
$('note-text').addEventListener('input',previewDraft)
for (const input of [$('note-author'),$('note-tags')]) input.oninput = ()=>input.setCustomValidity('')
$('note-metadata').addEventListener('invalid',()=>{ $('note-metadata').open=true },true)
$('markdown-preview').ontoggle = previewDraft
$('note-markdown').onchange = () => {
  linkEditor.refresh()
  $('markdown-preview').hidden = !$('note-markdown').checked
  previewDraft()
}
$('track-note').onchange = () => { $('note-done-label').hidden = !$('track-note').checked }
$('note-form').addEventListener('submit',e=>{
  e.preventDefault()
  const draft = draftContent()
  if (noteDraft?.pasting) { $('note-image-status').textContent=t('Wait for the image to finish loading.');return }
  if(noteDraft?.mark.type!=='region' && !draft.text.trim() && !noteDraft?.images?.length) { $('note-text').focus();return }
  if(noteDraft?.session===session) {
    const original = noteDraft.mark
    const current = marks.find(m => m.id === original.id)
    if (noteDraft.existing && !compatibleMarkTypes(current,original)) {
      toast('This note is no longer in the document.')
    } else {
      const mark = {...(current ?? original)}
      const author = $('note-author').value.trim().normalize('NFC')
      if (author && !validAuthor(author)) {
        $('note-author').setCustomValidity(t('Use an author name of up to 100 characters on one line.'))
        $('note-author').reportValidity()
        return
      }
      if (author !== (original.author ?? '')) {
        if (author) mark.author = author
        else delete mark.author
      }
      let tags
      try { tags = parseTags($('note-tags').value) } catch (error) {
        $('note-tags').setCustomValidity(t(error.message))
        $('note-tags').reportValidity()
        return
      }
      const tagBase = noteDraft.tagBase ?? original.tags ?? []
      if (tags.join(',') !== tagBase.join(',')) {
        tags=mergeTags(current?.tags,tagBase,tags)
        if (tags.length>16) {
          noteDraft.tagBase=current?.tags ?? []
          $('note-tags').value=tags.join(', ')
          $('note-tags').setCustomValidity(t('Another tab added tags. Keep up to 16 tags before saving.'))
          $('note-tags').reportValidity()
          return
        }
        if (tags.length) mark.tags = tags
        else delete mark.tags
      }
      // A textarea normalizes line endings. Preserve imported source on a format-only edit.
      if (draft.text !== original.text.replace(/\r\n?/g,'\n')) {
        mark.text = draft.textFormat ? draft.text : draft.text.trim()
      }
      if (draft.textFormat !== original.textFormat) {
        if (draft.textFormat) mark.textFormat = draft.textFormat
        else delete mark.textFormat
      }
      const side = $('note-placement').value
      if (side !== (original.marginSide ?? '')) {
        if (side) mark.marginSide = side
        else delete mark.marginSide
      }
      const done = $('track-note').checked ? $('note-done').checked : undefined
      if (done !== original.done) {
        if (done === undefined) delete mark.done
        else mark.done = done
      }
      try {
        applyImageChanges(mark,original.images,noteDraft.images)
        if (mark.type!=='region' && !mark.text.trim() && !mark.images) { $('note-image-status').textContent=t('Add text or an image to save this note.');return }
        const links=noteDraft.getLinks()
        if (links) applyLinkChanges(mark,original.links,links)
        if (!noteDraft.applyDiscussion(mark,current)) return
      } catch (error) { toast(error.message); return }
      selected = mark.id
      if (!current || ['text','textFormat','done','marginSide','tags','author','replies','history','links','images'].some(field=>current[field]!==mark[field])) {
        const next = current ? marks.map(m=>m.id===mark.id ? mark : m) : [...marks,mark]
        if (!change(next,message => {
          const input = $('note-text')
          input.setCustomValidity(t(message))
          input.reportValidity()
          input.setCustomValidity('')
        },current ? sets : revealSet(mark.set ?? defaultSet))) return
      }
      if ($('remember-author').checked) {
        if (privateWindow) privateAuthor = author
        else if (!savePreference('comment-author',author)) toast('The browser could not save your default author.')
      }
    }
  }
  $('note-dialog').close()
  if(e.submitter===$('write-book')) {const mark=marks.find(m=>m.id===noteDraft?.mark.id);if(mark)openBook(mark)}
})
$('note-dialog').onclose=()=>{
  const draft = noteDraft
  noteDraft = null
  if (draft?.session===session && !document.querySelector('dialog[open]')) draft?.restoreFocus?.()
  // Saving can rebuild the margin button that opened the editor.
  if (draft?.marginSheet && draft.session === session) {
    const row = draft.marginSheet.row
    const matching = selector => [...row.querySelectorAll(selector)].find(el => el.dataset.id === draft.mark.id)
    const target = matching('.margin-note') ?? matching('.note-marker')
    const action = target?.querySelector('.note-action,.note-edit-target') ?? target ?? $('scroller')
    action.focus()
  }
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
document.addEventListener('click',e=>{ if(!e.target.closest('.more,.card-menu')) closeCardMenus() })

async function digest(bytes) {
  const d=await crypto.subtle.digest('SHA-256',bytes)
  return [...new Uint8Array(d)].map(n=>n.toString(16).padStart(2,'0')).join('')
}
async function load(file,initial=[],ticket=beginImport()) {
  if(ticket!==opening) return
  const signal = AbortSignal.any([activeImport.signal, AbortSignal.timeout(90000)])
  let pdf
  const cancel = () => { if (pdf && pdf !== viewer.pdf) pdf.destroy().catch(() => {}) }
  signal.addEventListener('abort',cancel,{once:true})
  try {
    checkFileSize(file.bytes.byteLength)
    file.id=await digest(file.bytes)
    let base=file.bytes
    pdf=await readPDF(base, signal)
    const metadata=await pdf.getMetadata()
    if(metadata.info.Custom?.MarginEditor==='1') {
      const restored=await runPdfJob({operation:'unpack',bytes:base},signal)
      await pdf.destroy()
      base=restored.bytes; initial=restored.marks
      pdf=await readPDF(base, signal)
    }
    if(ticket!==opening) {await pdf.destroy();return}
    await writes
    if(ticket!==opening) {await pdf.destroy();return}
    let saved=initial, savedSets=initialSets, remembered=false
    if (!privateWindow) {
      try {
        await retainNotebookStorage(file.id)
        const stored=await remember(file,initial)
        saved=stored.marks;savedSets=stored.sets;remembered=true
      } catch { /* A storage failure still permits export. */ }
    }
    if(ticket!==opening) {await pdf.destroy();return}
    signal.throwIfAborted()
    saved=readDraft(saved,pdf.numPages)
    savedSets=setView(setNames(savedSets.names,saved),savedSets)
    destinations.hide()
    notePreview.clear()
    $('export-dialog').close()
    $('tools-dialog').close()
    $('destination-visit').close()
    $('link-picker').close()
    noteImages.close()
    $('line-dialog').close()
    $('fill-dialog').close()
    $('drawing-player').close()
    $('annotation-links-dialog').close()
    $('note-dialog').close()
    $('sets-dialog').close()
    $('recovery-dialog').close()
    timeline.close()
    linkTree.reset()
    $('open-timeline').disabled=false
    $('restore-draft').disabled=privateWindow
    $('restore-draft').hidden=privateWindow
    selected=null;undo=[];redo=[];marks=saved
    sets=savedSets
    session={file,base,saved,savedSets,remembered,pages:pdf.numPages,books:notebookStore(file.id,privateWindow),privateWindow}
    $('filename').textContent=file.name
    $('filename').title=file.name
    document.title=file.name+' · Margin'
    state(privateWindow ? privateStatus : remembered ? 'Saved locally' : 'Local save failed',privateWindow || remembered ? 'saved' : 'error')
    if(!privateWindow && !remembered) toast('Local storage is unavailable. Export your PDF to keep your work.')
    $('export').disabled=exporting
    $('share').disabled=false
    $('export-annotations').disabled=false
    $('import-annotations').disabled=false
    $('filter').value='all'
    $('action-filter').value='all'
    $('annotation-search').value=''
    $('author-filter').value=''
    $('tag-filter').value=''
    const lastPage=globalThis.MarginAndroid ? Number(preference('reading.'+file.id,'1')) : 1
    viewer.setDocument(pdf,visibleMarks(marks,sets))
    if(lastPage>1 && lastPage<=pdf.numPages)viewer.go(lastPage)
    selectTool('select');refresh()
    if(globalThis.MarginAndroid){
      const openId=preference('open-notebook.'+file.id,'')
      const openMark=marks.find(m=>m.id===openId && m.notebook)
      if(openMark)await openBook(openMark)
    }
    return true
  } catch(error) {
    if(pdf && pdf!==viewer.pdf) await pdf.destroy().catch(()=>{})
    if(ticket===opening) {
      const locked=error.name==='PasswordException' || error.message?.includes('encrypted')
      toast(error.name === 'DocumentLimitError' ? error.message : locked?'Open an unlocked copy of this PDF to annotate it.':'This file could not be opened as a PDF.')
      if(!session) state('Open a PDF to begin','error')
    }
    return false
  } finally { signal.removeEventListener('abort',cancel) }
}
async function openFile(file) {
  if(!file) return
  const ticket=beginImport()
  try { checkFileSize(file.size); await load({bytes:new Uint8Array(await file.arrayBuffer()),name:file.name},[],ticket) }
  catch (error) { if (ticket===opening) toast(error instanceof DocumentLimitError ? error.message : 'The selected file could not be read.') }
}
$('open').onclick=()=>$('file').click()
$('file').onchange=()=>{openFile($('file').files[0]);$('file').value=''}
let dragDepth=0
document.addEventListener('dragenter',e=>{if(e.dataTransfer.types.includes('Files')) {e.preventDefault();dragDepth++;document.body.classList.add('dragging')}})
document.addEventListener('dragleave',()=>{if(--dragDepth<=0) {dragDepth=0;document.body.classList.remove('dragging')}})
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')) e.preventDefault()})
document.addEventListener('drop',e=>{
  e.preventDefault();dragDepth=0;document.body.classList.remove('dragging')
  if(e.dataTransfer.files.length) openFile(e.dataTransfer.files[0])
})

async function downloadFile(blob, filename) {
  if(globalThis.MarginAndroid) return androidSave(blob,filename)
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url;link.download=filename
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}

async function downloadAnnotations(){
  if (!session) return
  try {
    const doc=session, snapshot=marks
    const blob = exportAnnotations(session.file.id, session.pages, exportSetMarks(sets,marks), sets.names.map(key=>setLabel(sets,key)),
      sets.archived?.map(key=>setLabel(sets,key)))
    const books=snapshot.some(m=>m.notebook)
    await downloadFile(books ? await exportBooks(blob,snapshot,doc.books.get) : blob,doc.file.name.replace(/\.pdf$/i,'')+(books ? '.marginbook' : '.margin-annotations.json'))
  } catch (error) { toast(error.message) }
}
$('export-annotations').onclick=downloadAnnotations

$('import-annotations').onclick=()=>$('annotation-file').click()
$('annotation-file').onchange=async event=>{
  const file = event.target.files[0], doc = session, signal = activeImport.signal
  event.target.value = ''
  if (!file || !doc || $('import-annotations').disabled) return
  $('import-annotations').disabled = true
  try {
    const incoming = await isBookFile(file) ? await readBooks(file,doc.file.id,doc.pages,doc.books.put) : await runPdfJob({operation:'read-annotations', file, documentSha256:doc.file.id, pages:doc.pages}, signal)
    if (doc !== session || signal.aborted) return
    const imported = importNamedSets(sets,incoming.names,incoming.marks,incoming.archived)
    const result = mergeAnnotations(marks, imported.marks, incoming.version < 9)
    const newSets = imported.view.names.length - sets.names.length
    const newlyArchived = (imported.view.archived?.length ?? 0) - (sets.archived?.length ?? 0)
    if (result.added || result.updated || newSets || newlyArchived) {
      if (!change(result.marks,toast,imported.view,false)) return
      const setCount = newSets ? ' '+t(newSets===1 ? 'Created {0} set.' : 'Created {0} sets.',newSets) : ''
      const archiveCount = newlyArchived ? ' '+t(newlyArchived===1 ? 'Archived {0} set.' : 'Archived {0} sets.',newlyArchived) : ''
      toast(t('Annotations imported. {0} added, {1} updated.',result.added,result.updated) + setCount + archiveCount)
    } else toast(incoming.marks.length || incoming.names.length ? 'These annotations are already in this document.' : 'The file contains no annotations.')
  } catch (error) {
    if (doc === session && !signal.aborted) toast(error.message)
  } finally {
    if (doc === session) $('import-annotations').disabled = false
  }
}

async function download() {
  if(!session || exporting) return
  exporting=true;$('export').disabled=true
  const {file,base}=session, pdf=viewer.pdf, snapshot=exportSetMarks(sets,visibleMarks(marks,sets))
  try {
    const views = new Map()
    for (const number of new Set(snapshot.flatMap(mark => (mark.passages ?? [mark]).map(part => part.page)))) {
      const {width,height,userUnit,transform} = (await pdf.getPage(number)).getViewport({scale:1})
      views.set(number,{width,height,userUnit,transform})
    }
    const style = getComputedStyle($('note-text'))
    const noteFont = {fontSize:parseFloat(style.fontSize),fontFamily:style.fontFamily}
    const bytes=await runPdfJob({operation:'export',bytes:base,marks:snapshot,views,noteFont})
    await downloadFile(new Blob([bytes],{type:'application/pdf'}), file.name.replace(/(?:-annotated)?\.pdf$/i,'')+'-annotated.pdf')
  } catch {toast('This PDF could not be exported. Try an unlocked copy of the original file.')}
  finally {exporting=false;$('export').disabled=!session}
}
$('share').onclick=()=>$('export-dialog').showModal()
$('export').onclick=()=>{
  $('export-dialog').close()
  download()
}
$('share-annotations').onclick=()=>{
  $('export-dialog').close()
  downloadAnnotations()
}
$('undo').onclick=()=>historyMove(undo,redo)
$('redo').onclick=()=>historyMove(redo,undo)
$('prev').onclick=()=>viewer.go(viewer.page-1)
$('next').onclick=()=>viewer.go(viewer.page+1)
$('thumbnails').onclick=e=>{const button=e.target.closest('.thumbnail');if(button)viewer.go(+button.dataset.page)}
$('zoom-in').onclick=()=>viewer.changeZoom(1)
$('zoom-out').onclick=()=>viewer.changeZoom(-1)
$('fit').onclick=()=>viewer.changeZoom(0)
$('filter').onchange=cards
$('action-filter').onchange=cards
$('author-filter').onchange=cards
$('tag-filter').onchange=cards
$('annotation-search').oninput=()=>{
  cards()
  $('cards').scrollTop = 0
}
$('annotation-search').onkeydown=event=>{
  if (event.key === 'Escape' && event.target.value) {
    event.preventDefault()
    event.target.value = ''
    cards()
  }
}
function panel(name,visible) {
  $(name+'-panel').hidden=!visible
  $(name+'-toggle').setAttribute('aria-expanded',visible)
}
// At high zoom thumbnails overlay the page. Remember separate choices for
// the overlay and the side-by-side rail when the viewport crosses that boundary.
const widePages=matchMedia('(min-width: 651px)')
const pageRailChoices=new Map([[true,true],[false,false]])
function applyPageRail() {
  panel('pages',pageRailChoices.get(widePages.matches))
}
widePages.addEventListener('change',applyPageRail)
$('pages-toggle').onclick=()=>{
  pageRailChoices.set(widePages.matches,$('pages-panel').hidden)
  applyPageRail()
}
applyPageRail()
$('annotations-toggle').onclick=()=>panel('annotations',$('annotations-panel').hidden)
panel('annotations',innerWidth>850)

// Reading preferences apply across documents in this browser profile.
function preference(key, fallback) {
  if (privateWindow) return privatePreferences.get(key) ?? fallback
  try { return localStorage.getItem('margin.' + key) ?? fallback }
  catch { return fallback }
}
function savePreference(key, value) {
  if (privateWindow) { privatePreferences.set(key, value); return true }
  try { localStorage.setItem('margin.' + key, value); return true }
  catch { return false }
}
const centerOnCard = $('center-on-card')
centerOnCard.checked = preference('center-on-card','no') === 'yes'
centerOnCard.onchange = () => savePreference('center-on-card',centerOnCard.checked ? 'yes' : 'no')
bindAnnotationHover(viewer, $('cards'), $('follow-comments'), preference, savePreference, notePreview)
const appearanceControls = [...$('appearance-form').querySelectorAll('select')]
function applyAppearance() {
  notePreview.hideHover()
  const root = document.documentElement
  root.dataset.noteFont = $('note-font').value
  root.dataset.notePosition = $('note-position').value
  root.style.setProperty('--note-size', $('note-size').value + 'px')
  const box = $('note-box').value
  if (root.dataset.noteBox !== box) {
    $('note-text').style.removeProperty('height')
    viewer.preservePosition(() => { root.dataset.noteBox = box })
  }
}
function loadAppearance() {
  for (const control of appearanceControls) {
    const fallback = [...control.options].find(option => option.defaultSelected).value
    const saved = preference(control.id, fallback)
    control.value = [...control.options].some(option => option.value === saved) ? saved : fallback
  }
  applyAppearance()
}
loadAppearance()
for (const control of appearanceControls) {
  control.onchange = () => {
    savePreference(control.id, control.value)
    applyAppearance()
  }
}
$('reset-appearance').onclick = () => {
  $('appearance-form').reset()
  for (const control of appearanceControls) savePreference(control.id, control.value)
  applyAppearance()
}
window.addEventListener('storage', event => {
  if (!event.key || appearanceControls.some(control => event.key === 'margin.' + control.id)) loadAppearance()
})
for (const button of document.querySelectorAll('[data-note-appearance]')) {
  button.onclick = () => {
    notePreview.hideHover()
    const note = viewer.marks.find(mark => isNote(mark) && mark.id === selected) ?? viewer.marks.find(isNote)
    const sample = $('note-dialog').open ? draftContent() : note
    renderNoteText($('appearance-example'),sample?.text ? sample : {text:t('Your note will appear at this size.')},'',false)
    $('appearance-dialog').showModal()
  }
}
function showWorkspace(visible) {
  cancelGesture()
  closeCardMenus()
  viewer.preservePosition(() => document.body.classList.toggle('pdf-only', !visible))
  viewer.redrawVisible()
  const toggle = $('workspace-toggle')
  toggle.setAttribute('aria-expanded', String(visible))
  toggle.querySelector('span').textContent = t(visible ? 'Hide workspace' : 'Show workspace')
}
function toggleWorkspace() {
  const show = document.body.classList.contains('pdf-only')
  showWorkspace(show)
  savePreference('workspace', show ? 'shown' : 'hidden')
}
$('workspace-toggle').onclick = toggleWorkspace
showWorkspace(preference('workspace', 'shown') !== 'hidden')
$('page-layout').value = preference('layout', 'single') === 'continuous' ? 'continuous' : 'single'
viewer.setLayout($('page-layout').value)
$('page-layout').onchange = () => {
  cancelGesture()
  viewer.setLayout($('page-layout').value)
  savePreference('layout', $('page-layout').value)
  $('scroller').focus({preventScroll: true})
}

const mod=navigator.platform.includes('Mac')?'⌘':'Ctrl'
for(const [action,key] of [['Select','V'],['Comment on selected text','C'],['Highlight','H'],['Draw','D'],['Note','N'],['Region border','R'],['Erase annotation','E'],['Pin / unpin focused note','P'],['Show / hide workspace','W'],['Zoom in / out','+ / −'],['Fit to width','0'],['Previous / next page','← / →'],['Undo',mod+' + Z'],['Redo',mod+' + Shift + Z'],['Open PDF',mod+' + O'],['Export PDF',mod+' + S']]) {
  const dt=document.createElement('dt'), dd=document.createElement('dd')
  dt.textContent=action;dd.textContent=key;$('key-list').append(dt,dd)
}
$('shortcuts').onclick=()=>$('keys-dialog').showModal()
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]') || e.target.closest('textarea,input:not([type="checkbox"]),select,[contenteditable="true"]')) return
  const key=e.key.toLowerCase(), ctrl=e.ctrlKey||e.metaKey
  if(e.altKey) return
  if(ctrl) {
    if(key==='z') {e.preventDefault();(e.shiftKey?$('redo'):$('undo')).click()}
    if(key==='y') {e.preventDefault();$('redo').click()}
    if(key==='o') {e.preventDefault();$('open').click()}
    if(key==='s') {e.preventDefault();download()}
    return
  }
  if (key === 'w' && !e.repeat) { e.preventDefault(); toggleWorkspace(); return }
  if (key === 'escape' && document.body.classList.contains('pdf-only')) {
    toggleWorkspace()
    $('workspace-toggle').focus()
    return
  }
  if (['+', '=', '-', '0'].includes(key)) {
    e.preventDefault()
    viewer.changeZoom(key === '0' ? 0 : key === '-' ? -1 : 1)
    return
  }
  const toolKeys={v:'select',h:'highlight',d:'draw',n:'note',r:'region',e:'erase'}
  if(toolKeys[key]) selectTool(toolKeys[key])
  if ((key==='arrowleft' || key==='arrowright') && !e.shiftKey && !e.target.closest('#selection-actions')) {
    e.preventDefault();viewer.go(viewer.page+(key==='arrowright'?1:-1))
  }
  if(key==='escape') {closeCardMenus();selectTool('select')}
})

async function start() {
  const ticket=beginImport()
  const signal = activeImport.signal
  if (location.hash && !globalThis.MarginAndroid) {
    const clicked = location.hash === '#open'
    try {
      const source = clicked ? await extensionApi.runtime.sendMessage('open-clicked-pdf') : null
      history.replaceState(null,'',location.pathname)
      if (!source) throw Error()
      const url = new URL(source)
      const response = await fetch(url, {credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
        cache:'no-store', signal:AbortSignal.any([signal, AbortSignal.timeout(30000)])})
      if (!response.ok && !(url.protocol === 'file:' && response.status === 0)) throw Error()
      let name=url.pathname.split('/').pop() || 'Document.pdf'
      try {name=decodeURIComponent(name)} catch { /* Preserve the original filename. */ }
      await load({name, bytes:await readResponse(response)},[],ticket)
    } catch (error) {
      history.replaceState(null,'',location.pathname)
      if (ticket===opening) {
        state('Open a PDF to begin','error')
        toast(error instanceof DocumentLimitError ? error.message : 'This tab’s PDF could not be read. Use Open PDF to choose a local copy.')
      }
    }
    return
  }
  try {
    const last=privateWindow ? null : await lastDocument().catch(()=>null)
    if(!last || !await load(last,[],ticket)) {
      const [pdf,annotations]=await Promise.all([fetch('assets/reading-the-alps.pdf'),fetch('assets/sample-annotations.json')])
      await load({bytes:new Uint8Array(await pdf.arrayBuffer()),name:'Reading the Alps.pdf'},await annotations.json(),ticket)
    }
  } catch {if(ticket===opening) {state('Open a PDF to begin','error');toast('Choose a PDF to open your workspace.')}}
}
// These generated controls contain only bundled labels. Never register the PDF or a user's notes.
for (const root of document.querySelectorAll('.tool-menu, #key-list, #line-patterns, #fill-pattern, #selection-effects')) bindTemplate(root)
await bindLanguage($('ui-language'),preference,savePreference,()=>{
  $('current-tool').textContent = toolLabel(toolButtons.find(button=>button.dataset.tool===tool))
  $('workspace-toggle').querySelector('span').textContent = t(document.body.classList.contains('pdf-only') ? 'Show workspace' : 'Hide workspace')
  $('record-drawing').textContent = t(recording ? 'Stop recording' : 'Record drawing')
  if (statusLabel) $('save-state').lastElementChild.textContent = t(statusLabel)
  if ($('tools-dialog').open) renderToolChoices()
  if (session) {
    viewer.labelPages()
    refresh()
  }
})
start()
