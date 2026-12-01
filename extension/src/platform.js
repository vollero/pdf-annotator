export const extensionApi = globalThis.browser ?? globalThis.chrome
export async function isPrivateEditor(api) {
  if (!api?.runtime?.getManifest) return false
  if (api.extension?.inIncognitoContext) return true
  if (api.runtime.getManifest().incognito === 'split') return false
  // Safari uses a shared background, even when its private-window setting is on.
  // Read the editor tab itself before opening its database or reading preferences.
  try { return (await api.tabs.getCurrent())?.incognito !== false }
  catch { return true }
}
export const privateWindow = await isPrivateEditor(extensionApi)

// Only the bundled Android WebView installs this bridge. Transfer bounded chunks
// to an app-private spool before handing the complete file to the document picker.
let pending
globalThis.marginSaveResult=(ok,message)=>{
  if(!pending)return
  const done=pending;pending=null
  if(ok || message==='Canceled') done.resolve()
  else done.reject(Error(message || 'Export failed.'))
}
export async function androidSave(blob,name) {
  if(pending)throw Error('Finish the current export first.')
  const native=globalThis.MarginAndroid
  if(!native.beginSave(name,blob.type,blob.size)) throw Error('Could not prepare the export.')
  try {
    for(let off=0;off<blob.size;off+=32768) {
      const bytes=new Uint8Array(await blob.slice(off,off+32768).arrayBuffer())
      if(!native.appendSave(btoa(String.fromCharCode(...bytes)))) throw Error('Could not write the export.')
    }
    return await new Promise((resolve,reject)=>{pending={resolve,reject};native.chooseDestination()})
  } catch(e) {pending=null;native.cancelSave();throw e}
}

// Android WebView can deliver the long press on transparent PDF text without
// selecting a word. Keep native selection when available, and let a reader drag
// a fallback selection before lifting their finger.
export function bindAndroidTextSelection(scroller,getTool) {
  const words=new Intl.Segmenter(undefined,{granularity:'word'})
  const holdTime=600
  let press, timer
  function reset() {
    clearTimeout(timer)
    press=null
  }
  function caret(x,y) {
    const pos=document.caretPositionFromPoint(x,y)
    if (pos?.offsetNode.nodeType===Node.TEXT_NODE && pos.offsetNode.parentElement.closest('#sheets .textLayer')) return pos
  }
  function selectWord() {
    if (!press || getTool()!=='select' || !getSelection().isCollapsed) return
    const pos=caret(press.x,press.y)
    if (!pos) return
    const node=pos.offsetNode
    const word=words.segment(node.data).containing(Math.min(pos.offset,node.length-1))
    if (!word?.segment.trim()) return
    const range=document.createRange()
    range.setStart(node,word.index)
    range.setEnd(node,word.index+word.segment.length)
    getSelection().setBaseAndExtent(node,range.startOffset,node,range.endOffset)
    press.word=range
  }
  scroller.addEventListener('touchstart',event=>{
    reset()
    if (event.touches.length!==1 || getTool()!=='select' || !event.target.closest('.textLayer')) return
    const touch=event.touches[0]
    press={x:touch.clientX,y:touch.clientY,time:performance.now()}
    timer=setTimeout(selectWord,holdTime)
  },{passive:true})
  scroller.addEventListener('touchmove',event=>{
    if (!press) return
    const {clientX:x,clientY:y}=event.touches[0]
    if (!press.word) {
      if (Math.hypot(x-press.x,y-press.y)>8) reset()
      return
    }
    if (event.cancelable) event.preventDefault()
    const pos=caret(x,y), word=press.word
    if (!pos || !word.startContainer.isConnected) return
    const side=word.comparePoint(pos.offsetNode,pos.offset)
    const anchor=side<0 ? word.endOffset : word.startOffset
    if (side===0) getSelection().setBaseAndExtent(word.startContainer,word.startOffset,word.endContainer,word.endOffset)
    else getSelection().setBaseAndExtent(word.startContainer,anchor,pos.offsetNode,pos.offset)
  },{passive:false})
  scroller.addEventListener('touchend',event=>{
    if (press && !press.word && performance.now()-press.time>=holdTime) selectWord()
    if (press?.word && event.cancelable) event.preventDefault()
    reset()
  },{passive:false})
  scroller.addEventListener('touchcancel',reset,{passive:true})
}
