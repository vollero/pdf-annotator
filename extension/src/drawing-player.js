import {t} from './i18n.js'
import {paintMark} from './annotations.js'

function pointCountAt(times, time) {
  let lo=0, hi=times.length
  while (lo<hi) {
    const mid=Math.floor((lo+hi)/2)
    if (times[mid]<=time) lo=mid+1
    else hi=mid
  }
  return lo
}

function clock(ms) {
  const seconds=Math.floor(ms/1000)
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+'.'+Math.floor(ms%1000/100)
}

export function bindDrawingPlayer(viewer,notify) {
  const dialog=document.getElementById('drawing-player'), paper=dialog.querySelector('.replay-page')
  const svg=paper.querySelector('svg'), seek=document.getElementById('drawing-seek')
  const play=document.getElementById('drawing-play'), time=document.getElementById('drawing-time')
  const picker=document.getElementById('drawing-recording'), empty=document.getElementById('recordings-empty')
  const controls=dialog.querySelector('.replay-controls')
  let recordings=[], tracks=[], viewport, start=0, duration=0, position=0, frame, epoch=0, renderTask

  function paint(value) {
    position=Math.min(duration,Math.max(0,Math.round(value)))
    seek.value=String(position)
    const label=clock(position)+' / '+clock(duration)
    if (time.value!==label) {
      time.value=label
      seek.setAttribute('aria-valuetext',label)
    }
    for (const track of tracks) {
      const {mark,layer}=track, count=pointCountAt(mark.recording.times,start+position)
      if (count===track.count) continue
      track.count=count
      if (!count) {layer.replaceChildren();continue}
      let visible=mark
      if (count<mark.points.length) {
        // Bound each animation frame. Render the original stroke in full once complete.
        const stride=Math.ceil(count/1000), points=[], pressure=[]
        for (let i=0;i<count-1;i+=stride) {
          points.push(mark.points[i])
          if (mark.ink) pressure.push(mark.ink.pressure[i])
        }
        points.push(mark.points[count-1])
        if (mark.ink) pressure.push(mark.ink.pressure[count-1])
        visible={...mark,points}
        if (mark.ink) visible.ink={...mark.ink,pressure}
      }
      layer.replaceChildren(paintMark(visible,viewport.width,viewport.height))
    }
  }

  function pause() {
    cancelAnimationFrame(frame)
    frame=undefined
    play.textContent=position===duration && duration ? t('Replay') : t('Play')
  }
  function resume() {
    if (!duration) return
    if (position===duration) paint(0)
    const origin=performance.now()-position
    play.textContent=t('Pause')
    function tick(now) {
      paint(now-origin)
      if (position<duration) frame=requestAnimationFrame(tick)
      else pause()
    }
    frame=requestAnimationFrame(tick)
  }
  play.onclick=()=>frame===undefined ? resume() : pause()
  seek.oninput=()=>{paint(seek.valueAsNumber);pause()}
  seek.onkeydown=event=>{
    if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return
    event.preventDefault()
    paint(position+(event.key==='ArrowRight' ? 1000 : -1000))
    pause()
  }
  document.getElementById('drawing-close').onclick=()=>dialog.close()
  function clearPlayback() {
    ++epoch
    pause()
    renderTask?.cancel()
    renderTask=undefined
    tracks=[]
    svg.replaceChildren()
    const canvas=paper.querySelector('canvas')
    canvas.width=canvas.height=1
    paper.hidden=true
    play.disabled=seek.disabled=true
    position=duration=0
    seek.value='0'
    play.textContent=t('Play')
  }
  dialog.onclose=()=>{
    if (dialog.open) return
    clearPlayback()
    recordings=[]
    picker.replaceChildren()
  }

  async function loadRecording(autoplay=false) {
    clearPlayback()
    const token=epoch
    const group=recordings[picker.selectedIndex]
    if (!group) return
    const stroke=group[0]
    time.value=t('Loading page…')
    try {
      const pdfPage=await viewer.pdf.getPage(stroke.page)
      if (token!==epoch || !dialog.open) return
      viewport=pdfPage.getViewport({scale:1})
      const scaled=pdfPage.getViewport({scale:1200/Math.max(viewport.width,viewport.height)})
      const canvas=document.createElement('canvas')
      canvas.setAttribute('aria-hidden','true')
      canvas.width=Math.max(1,Math.ceil(scaled.width))
      canvas.height=Math.max(1,Math.ceil(scaled.height))
      renderTask=pdfPage.render({canvas,viewport:scaled})
      await renderTask.promise
      if (token!==epoch || !dialog.open) return
      renderTask=undefined
      paper.querySelector('canvas').replaceWith(canvas)
      paper.style.setProperty('--replay-ratio',String(viewport.width/viewport.height))
      svg.setAttribute('viewBox','0 0 '+viewport.width+' '+viewport.height)
      start=Math.min(...group.map(m=>m.recording.times[0]))
      duration=Math.max(...group.map(m=>m.recording.times.at(-1)))-start
      tracks=group.map(mark=>{
        const layer=document.createElementNS(svg.namespaceURI,'g')
        svg.append(layer)
        return {mark,layer,count:-1}
      })
      seek.max=String(duration)
      play.disabled=seek.disabled=!duration
      paper.hidden=false
      paint(0)
      if (autoplay && !matchMedia('(prefers-reduced-motion: reduce)').matches) resume()
    } catch {
      if (token===epoch && dialog.open) {dialog.close();notify('Could not replay this drawing.')}
    }
  }

  picker.onchange=()=>loadRecording()
  return function open(stroke) {
    // Older files already carry everything needed to identify a recording on its page.
    const groups=new Map()
    for (const mark of viewer.marks) {
      if (!mark.recording) continue
      const key=mark.page+'/'+mark.recording.id
      if (!groups.has(key)) groups.set(key,[])
      groups.get(key).push(mark)
    }
    recordings=[...groups.values()].sort((a,b)=>a[0].page-b[0].page)
    const pageCounts=new Map()
    picker.replaceChildren(...recordings.map((group,index)=>{
      const page=group[0].page, number=(pageCounts.get(page) ?? 0)+1
      pageCounts.set(page,number)
      const elapsed=Math.max(...group.map(m=>m.recording.times.at(-1)))-Math.min(...group.map(m=>m.recording.times[0]))
      return new Option(t('Page {0}',page)+' · '+t('Recording {0}',number)+' · '+
        t(group.length===1 ? '{0} stroke' : '{0} strokes',group.length)+' · '+clock(elapsed),String(index))
    }))
    picker.parentElement.hidden=controls.hidden=!recordings.length
    empty.hidden=!!recordings.length
    dialog.showModal()
    if (!recordings.length) {clearPlayback();return}
    const selected=recordings.findIndex(([first])=>first.page===(stroke?.page ?? viewer.page) &&
      (!stroke || first.recording.id===stroke.recording.id))
    picker.selectedIndex=Math.max(0,selected)
    loadRecording(!!stroke)
  }
}
