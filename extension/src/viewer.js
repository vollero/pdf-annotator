import {t} from './i18n.js'
import { getDocument, GlobalWorkerOptions, TextLayer } from '../vendor/pdf.min.mjs'
import { maxPages, DocumentLimitError } from './input.js'
import { paintMark, shape } from './annotations.js'
import { commentMarkerPoint, fitNotePoint, noteDimensions, partOnPage } from './mark-data.js'
import { clearMargins, indexMarginNotes, showMargins } from './margin-notes.js'

const asset = file => new URL('../vendor/'+file,import.meta.url).href
GlobalWorkerOptions.workerSrc=asset('pdf.worker.min.mjs')

export async function readPDF(bytes, signal) {
  signal?.throwIfAborted()
  const task = getDocument({
    data:bytes.slice(),isEvalSupported:false,enableXfa:false,
    stopAtErrors:true,maxImageSize:32 * 1024 * 1024,canvasMaxAreaInBytes:64 * 1024 * 1024,
    cMapUrl:asset('cmaps/'),cMapPacked:true,standardFontDataUrl:asset('standard_fonts/'),
    wasmUrl:asset('wasm/'),iccUrl:asset('iccs/')
  })
  const deadline = AbortSignal.timeout(60000)
  const stop = signal ? AbortSignal.any([signal,deadline]) : deadline
  let cancel
  const interrupted = new Promise((_,reject) => {
    cancel = () => reject(stop.reason)
    stop.addEventListener('abort',cancel,{once:true})
  })
  try {
    const pdf = await Promise.race([task.promise, interrupted])
    if (!Number.isSafeInteger(pdf.numPages) || pdf.numPages < 1 || pdf.numPages > maxPages) {
      throw new DocumentLimitError(t('Margin can open PDFs with up to {0} pages.',maxPages))
    }
    return pdf
  } catch (error) {
    task.destroy().catch(() => {})
    throw error
  } finally { stop.removeEventListener('abort',cancel) }
}

const $=id=>document.getElementById(id)
export class Viewer {
  constructor({onPage, onError, onEditNote, destinations}) {
    this.destinations = destinations
    this.onPage = onPage
    this.onError = onError
    this.onEditNote = onEditNote
    this.page = 1
    this.zoom = null
    this.marks = []
    this.marginPages = new Map()
    this.sheets = []
    this.nearby = new Set()
    this.thumbs = new Map()
    this.scroller = $('scroller')
    this.stack = $('sheets')
    this.observer = new IntersectionObserver(entries => {
      for (const entry of entries) this.thumbnail(entry.target, entry.isIntersecting)
    }, {root: $('thumbnails'), rootMargin: '180px'})

    // Keep page-sized placeholders in the document; allocate canvases only near the reader.
    this.pageObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const sheet = this.sheets[Number(entry.target.dataset.page) - 1]
        if (sheet?.row !== entry.target) continue
        if (entry.isIntersecting) {
          this.nearby.add(sheet)
          this.renderSheet(sheet)
        } else {
          this.nearby.delete(sheet)
          this.release(sheet)
          clearMargins(sheet)
        }
      }
    }, {root: this.scroller, rootMargin: '250px 0px'})
    this.resize = new ResizeObserver(() => this.redrawVisible())
    this.resize.observe(this.scroller)
    this.scroller.addEventListener('scroll', () => {
      if (this.scrollFrame) return
      this.scrollFrame = requestAnimationFrame(() => {
        this.scrollFrame = 0
        this.trackPage()
      })
    }, {passive: true})
  }

  sheetFor(element) {
    const sheet = this.sheets[Number(element.dataset.page) - 1]
    return sheet?.element === element ? sheet : null
  }

  get currentSheet() { return this.sheets[this.page - 1] }
  get continuous() { return this.stack.dataset.layout === 'continuous' }

  setDocument(pdf, marks) {
    const previous = this.pdf
    this.observer.disconnect()
    this.pageObserver.disconnect()
    for (const sheet of this.sheets) {
      if (sheet.job) this.release(sheet)
      clearMargins(sheet)
    }
    this.nearby.clear()
    this.thumbs.clear()
    this.pdf = pdf
    this.marks = marks
    this.marginPages = indexMarginNotes(marks)
    this.sheets = []
    this.page = 1
    this.zoom = null
    this.stack.classList.remove('manual-zoom')
    this.stack.style.removeProperty('--page-width')
    this.stack.style.removeProperty('--page-ratio')
    const pages = document.createDocumentFragment()
    const thumbnails = document.createDocumentFragment()
    for (let number = 1; number <= pdf.numPages; number++) {
      const element = document.createElement('div')
      element.className = 'paper'
      element.dataset.page = number
      element.id = 'pdf-page-'+number
      element.setAttribute('role', 'group')
      const row = document.createElement('div')
      row.className = 'page-row'
      row.dataset.page = number
      row.append(element)
      const sheet = {number, element, row}
      this.sheets.push(sheet)
      this.reserveMargins(sheet)
      pages.append(row)
      const button = document.createElement('button')
      button.className = 'thumbnail'
      button.dataset.page = number
      const preview = document.createElement('span')
      const label = document.createElement('span')
      preview.className = 'sheet'
      button.append(preview, label)
      thumbnails.append(button)
      this.observer.observe(button)
      this.pageObserver.observe(row)
    }
    this.stack.replaceChildren(pages)
    $('thumbnails').replaceChildren(thumbnails)
    this.labelPages()
    $('thumbnails').scrollTop = 0
    $('total').textContent = $('page-count').textContent = pdf.numPages
    this.go(1)
    if (previous && previous !== pdf) previous.destroy().catch(() => {})
  }

  labelPages() {
    const buttons = $('thumbnails').children
    for (const {element,number} of this.sheets) {
      const label = t('Page {0}',number)
      element.setAttribute('aria-label',label)
      element.dataset.renderError = t('This page could not be rendered.')
      const button = buttons[number-1]
      button.setAttribute('aria-label',t('Go to page {0}',number))
      button.lastElementChild.textContent = label
    }
  }

  async thumbnail(button,visible) {
    if(!visible) {
      this.thumbs.get(button)?.task?.cancel()
      this.thumbs.delete(button)
      button.firstChild.replaceChildren()
      return
    }
    if(this.thumbs.has(button)) return
    const entry={}, pdf=this.pdf
    this.thumbs.set(button,entry)
    try {
      const page=await pdf.getPage(+button.dataset.page)
      if(this.thumbs.get(button)!==entry) return
      const base=page.getViewport({scale:1})
      const viewport=page.getViewport({scale:Math.min(184/base.width, 512/base.height)})
      Object.assign(entry,{base,number:page.pageNumber})
      button.firstChild.style.aspectRatio=base.width+' / '+base.height
      const canvas=document.createElement('canvas')
      canvas.width=Math.ceil(viewport.width)
      canvas.height=Math.ceil(viewport.height)
      entry.task=page.render({canvas,viewport})
      await entry.task.promise
      if(this.thumbs.get(button)!==entry) return
      const svg=shape('svg',{viewBox:'0 0 '+base.width+' '+base.height,'aria-hidden':'true'})
      button.firstChild.replaceChildren(canvas,svg)
      entry.svg=svg
      this.paintThumb(entry)
    } catch { /* The main viewer reports document and page errors. */ }
  }

  paintThumb(entry) {
    if(!entry.svg) return
    this.paintPage(entry.svg,entry,false)
  }

  setMarks(marks) {
    if (this.marks !== marks) {
      const previous = this.marginPages
      this.marginPages = indexMarginNotes(marks)
      for (const number of new Set([...previous.keys(), ...this.marginPages.keys()])) {
        this.reserveMargins(this.sheets[number - 1])
      }
    }
    this.marks = marks
    const visible = new Set(this.nearby)
    if (this.currentSheet) visible.add(this.currentSheet)
    for (const sheet of visible) {
      this.renderSheet(sheet)
      this.paint(sheet)
    }
    for (const entry of this.thumbs.values()) this.paintThumb(entry)
  }

  reserveMargins(sheet) {
    const sides = this.marginPages.get(sheet.number)
    sheet.row.classList.toggle('has-left', !!sides?.left.length)
    sheet.row.classList.toggle('has-right', !!sides?.right.length)
  }

  paint(sheet) {
    if (!sheet.ink) return
    this.paintPage(sheet.ink,sheet,true)
  }

  paintPage(svg,sheet,interactive) {
    const items = []
    if (interactive) sheet.hoverAreas = []
    for (const mark of this.marks) {
      const part = partOnPage(mark,sheet.number)
      if (!part) continue
      const {width,height} = sheet.base
      const group = paintMark(mark,width,height,interactive,part,this.destinations)
      items.push(group)
      if (!interactive) continue
      if (part.rects) sheet.hoverAreas.push({element:group,rects:part.rects})
      if (mark.ink?.brush === 'highlight') sheet.hoverAreas.push({element:group,stroke:group.lastElementChild})
      if (mark.type === 'note' || mark.type === 'comment') {
        // A marker can sit over selectable text, or have no pointer events in the active tool.
        const [x,y] = mark.type === 'note' ? fitNotePoint(mark.point,width,height,mark) : commentMarkerPoint(part.rects,width,height)
        const [w,h] = noteDimensions(mark,width,height)
        sheet.hoverAreas.push({element:group.querySelector('.note-marker'),rects:[[x,y,w/width,h/height]]})
      }
    }
    svg.replaceChildren(...items)
  }

  *hoverTargets(event) {
    // Region outlines, note links and margin copies already participate in native hit testing.
    const direct = event.target.closest('.note-marker, .margin-note')
    if (direct) yield {element:direct, box:direct.getBoundingClientRect()}
    const paper = event.target.closest('.paper')
    const sheet = paper && this.sheetFor(paper)
    const areas = sheet?.hoverAreas
    if (!areas?.length) return
    const box = paper.getBoundingClientRect()
    const u = (event.clientX - box.left) / box.width, v = (event.clientY - box.top) / box.height
    for (let i = areas.length - 1; i >= 0; i--) {
      const {element,rects,stroke} = areas[i]
      if (element === direct) continue
      if (stroke) {
        // A freehand highlighter is painted as a filled outline or a dashed SVG stroke.
        const point = {x:u*sheet.base.width, y:v*sheet.base.height}
        if (stroke.localName === 'path' ? stroke.isPointInFill(point) : stroke.isPointInStroke(point)) {
          yield {element, box:{left:event.clientX,top:event.clientY,bottom:event.clientY}}
        }
        continue
      }
      const hit = rects.find(([x,y,w,h]) => u >= x && u <= x+w && v >= y && v <= y+h)
      if (!hit) continue
      const [x,y,,h] = hit
      yield {element, box:{left:box.left+x*box.width, top:box.top+y*box.height, bottom:box.top+(y+h)*box.height}}
    }
  }

  activate(number) {
    const previous = this.currentSheet
    previous?.element.classList.remove('current')
    if (previous && previous.number !== number && (!this.continuous || !this.nearby.has(previous))) {
      this.release(previous)
      clearMargins(previous)
    }
    this.page = number
    this.currentSheet.element.classList.add('current')
    $('current').textContent = number
    $('prev').disabled = number === 1
    $('next').disabled = number === this.sheets.length
    const nav = $('thumbnails')
    nav.querySelector('[aria-current]')?.removeAttribute('aria-current')
    const button = nav.children[number - 1]
    button.setAttribute('aria-current', 'page')
    if (nav.clientHeight) button.scrollIntoView({block: 'nearest'})
    this.updateZoomControls()
    this.onPage(number)
  }

  async go(number) {
    const sheet = this.sheets[number - 1]
    if (!sheet) return
    this.activate(number)
    const padding = parseFloat(getComputedStyle(this.scroller).paddingTop)
    const top = sheet.element.getBoundingClientRect().top - this.scroller.getBoundingClientRect().top
    this.scroller.scrollTo(0, this.continuous ? this.scroller.scrollTop + top - padding : 0)
    this.lastScrollTop = this.scroller.scrollTop
    await this.renderSheet(sheet)
  }

  scrollToPoint(sheet, [x,y], center) {
    const paper = sheet.element.getBoundingClientRect()
    const view = this.scroller.getBoundingClientRect()
    const dx = paper.left + x*paper.width - view.left
    const dy = paper.top + y*paper.height - view.top
    if (center) {
      this.scroller.scrollBy(dx - this.scroller.clientWidth/2, dy - this.scroller.clientHeight/2)
      // A centered passage can put part of the preceding page above it in continuous layout.
      this.lastScrollTop = this.scroller.scrollTop
    } else {
      if (dy < 15 || dy > view.height-75) this.scroller.scrollTop += dy - view.height*.4
      if (dx < 0 || dx > view.width-25) this.scroller.scrollLeft += dx - view.width*.5
    }
  }

  trackPage() {
    const scroller = this.scroller
    if (!this.continuous || !this.sheets.length || this.lastScrollTop === scroller.scrollTop) return
    this.lastScrollTop = scroller.scrollTop
    const last = this.sheets.length - 1
    let low = 0, high = last
    if (scroller.scrollTop <= 0) high = 0
    else if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1) low = last
    else {
      const line = scroller.getBoundingClientRect().top + scroller.clientHeight / 3
      while (low < high) {
        const mid = Math.floor((low + high) / 2)
        if (this.sheets[mid].element.getBoundingClientRect().bottom < line) low = mid + 1
        else high = mid
      }
    }
    if (this.page !== low + 1) this.activate(low + 1)
  }

  // Retain the point being read when the page stack, available width, or zoom changes.
  preservePosition(change) {
    // A wheel event can precede the next animation frame or a page-size measurement.
    this.trackPage()
    const paper = this.currentSheet?.element
    const before = paper?.getBoundingClientRect()
    const view = this.scroller.getBoundingClientRect()
    if (!before?.width || !before.height) { change(); return }
    const x = Math.min(before.right, Math.max(before.left, view.left + view.width / 2))
    const y = Math.min(before.bottom, Math.max(before.top, view.top + parseFloat(getComputedStyle(this.scroller).paddingTop)))
    const u = (x - before.left) / before.width
    const v = (y - before.top) / before.height
    change()
    const after = paper.getBoundingClientRect()
    const nextView = this.scroller.getBoundingClientRect()
    this.scroller.scrollBy(after.left + u * after.width - (nextView.left + (x - view.left) / view.width * nextView.width),
      after.top + v * after.height - (nextView.top + y - view.top))
    this.lastScrollTop = this.scroller.scrollTop
  }

  setLayout(layout) {
    if (this.stack.dataset.layout === layout) return
    this.preservePosition(() => { this.stack.dataset.layout = layout })
    this.redrawVisible()
  }

  get scale() {
    const sheet = this.currentSheet
    if (!sheet?.base) return null
    return this.zoom ?? sheet.element.getBoundingClientRect().width / sheet.base.width
  }

  changeZoom(step) {
    const scale = this.scale
    if (!scale) return
    this.preservePosition(() => {
      this.zoom = step === 0 ? null : Math.max(.15, Math.min(5, scale * (step < 0 ? .8 : 1.25)))
      this.stack.classList.toggle('manual-zoom', this.zoom !== null)
      this.stack.style.setProperty('--zoom', this.zoom ?? 1)
    })
    this.redrawVisible()
  }

  updateZoomControls() {
    const scale = this.scale
    $('zoom-value').textContent = scale ? Math.round(scale * 100) + '%' : '–'
    $('zoom-in').disabled = !scale || scale >= 5
    $('zoom-out').disabled = !scale || scale <= .15
    $('fit').disabled = !scale
  }

  redrawVisible() {
    for (const sheet of this.nearby) this.renderSheet(sheet)
    if (this.currentSheet) this.renderSheet(this.currentSheet)
    this.updateZoomControls()
  }

  release(sheet) {
    sheet.job?.task?.cancel()
    sheet.job?.layer?.cancel()
    sheet.job = null
    sheet.ink = null
    sheet.hoverAreas = []
    sheet.element.dataset.ready = 'false'
    sheet.element.replaceChildren()
  }

  renderSheet(sheet) {
    const width = sheet.element.getBoundingClientRect().width
    if (!width) return
    showMargins(sheet,this.marginPages.get(sheet.number),this.onEditNote,this.destinations)
    if (sheet.job?.width === width) return sheet.job.promise
    this.release(sheet)
    const job = {width}
    sheet.job = job
    job.promise = this.drawSheet(sheet, job)
    return job.promise
  }

  async drawSheet(sheet, job) {
    const element = sheet.element
    const valid = () => sheet.job === job && this.sheetFor(element) === sheet
    try {
      const page = await this.pdf.getPage(sheet.number)
      if (!valid()) return
      if (!sheet.base) {
        sheet.base = page.getViewport({scale: 1})
        this.preservePosition(() => {
          const setSize = target => {
            target.style.setProperty('--page-width', sheet.base.width + 'px')
            target.style.setProperty('--page-ratio', sheet.base.width + ' / ' + sheet.base.height)
          }
          setSize(sheet.row)
          if (sheet.number === 1) setSize(this.stack)
        })
      }
      job.width = element.getBoundingClientRect().width
      if (!job.width) { this.release(sheet); return }
      const scale = job.width / sheet.base.width
      const viewport = page.getViewport({scale})
      const ratio = Math.min(devicePixelRatio || 1, 8192 / Math.max(viewport.width, viewport.height),
        Math.sqrt(16000000 / (viewport.width * viewport.height)))
      const canvas = document.createElement('canvas')
      canvas.className = 'page-canvas'
      canvas.setAttribute('aria-hidden', 'true')
      canvas.width = Math.max(1, Math.ceil(viewport.width * ratio))
      canvas.height = Math.max(1, Math.ceil(viewport.height * ratio))
      const text = document.createElement('div')
      text.className = 'textLayer'
      text.style.setProperty('--total-scale-factor', scale * sheet.base.userUnit)
      job.task = page.render({canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0]})
      job.layer = new TextLayer({container: text, viewport, textContentSource: page.streamTextContent()})
      await Promise.all([job.task.promise, job.layer.render()])
      if (!valid()) return
      sheet.ink = shape('svg', {class: 'ink', viewBox: '0 0 ' + sheet.base.width + ' ' + sheet.base.height,
        'aria-label': t('Annotations on page {0}',sheet.number)})
      element.replaceChildren(canvas, text, sheet.ink)
      this.paint(sheet)
      delete element.dataset.error
      element.dataset.ready = 'true'
      if (this.currentSheet === sheet) this.updateZoomControls()
    } catch (error) {
      if (valid()) {
        element.dataset.error = 'true'
        this.onError(t('Page {0} could not be rendered.',sheet.number) + ' ' + error.message)
      }
    }
  }
}
