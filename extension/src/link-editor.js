import {t} from './i18n.js'
import { paintMark } from './annotations.js'
import { linkKey, linkTitle, maxLinks, resolveLink, validLinks } from './document-links.js'

const $ = id=>document.getElementById(id)

export function bindLinkEditor({getPdf,getMarks,destinations,insertReference,onChange}) {
  const dialog=$('link-picker'), paper=$('link-paper'), results=$('link-results')
  let list, addButton
  let owner, links, index, choices, marksById, pdf, pageNumber, viewport, job, generation=0

  function listAttached() {
    if (!list) return
    list.replaceChildren(...links.map(link=>{
      const row=document.createElement('li'), remove=document.createElement('button')
      const name=destinations.create(owner,link)
      row.append(name)
      if (list===$('note-links-list') && $('note-markdown').checked && link.annotation?.isWellFormed() && destinations.resolve(link)) {
        const insert=document.createElement('button')
        insert.type='button'
        insert.className='appearance-link'
        insert.textContent=t('Insert in text')
        insert.onclick=()=>insertReference(link)
        row.append(insert)
      }
      remove.type='button'
      remove.className='appearance-link'
      remove.textContent=t('Remove')
      remove.setAttribute('aria-label',t('Remove {0}',name.textContent))
      remove.onclick=()=>{
        links=links.filter(item=>item!==link)
        listAttached()
        onChange()
        addButton.focus()
      }
      row.append(remove)
      return row
    }))
  }

  function suggest() {
    const terms=$('link-search').value.toLowerCase().trim().split(/\s+/)
    choices=index.filter(item=>terms.every(term=>item.search.includes(term)))
    const options=choices.slice(0,100).map((item,i)=>new Option(item.title,String(i)))
    results.replaceChildren(...options)
    results.selectedIndex=options.length ? 0 : -1
    $('link-count').textContent=choices.length>100 ? t('Showing 100 of {0} destinations. Refine your search.',choices.length) :
      choices.length ? t(choices.length===1?'{0} destination':'{0} destinations',choices.length) : t('No matching destinations.')
    update()
  }

  function candidate() {
    if ($('link-mode').value==='registry') return choices?.[results.selectedIndex]?.link
    const page=$('link-page').valueAsNumber
    const point=[$('link-x').valueAsNumber/100,$('link-y').valueAsNumber/100]
    const label=$('link-name').value.trim().normalize('NFC')
    const link={page,point,...(label ? {label} : {})}
    if (validLinks([link],owner.id,pdf.numPages)) return link
  }

  // A fresh canvas per render allows a canceled page to finish offscreen.
  async function renderPage(number) {
    const token=++generation
    job?.cancel()
    pageNumber=number
    viewport=undefined
    paper.hidden=true
    if (!number) return
    $('link-caption').textContent=t('Loading page {0}…',number)
    try {
      const page=await pdf.getPage(number)
      if (token!==generation) return
      const base=page.getViewport({scale:1})
      const view=page.getViewport({scale:1000/Math.max(base.width,base.height)})
      const canvas=document.createElement('canvas')
      canvas.width=Math.max(1,Math.ceil(view.width))
      canvas.height=Math.max(1,Math.ceil(view.height))
      job=page.render({canvas,viewport:view})
      await job.promise
      if (token!==generation) return
      canvas.id='link-canvas'
      canvas.setAttribute('aria-hidden','true')
      $('link-canvas').replaceWith(canvas)
      viewport=base
      paper.style.setProperty('--page-aspect',String(base.width/base.height))
      $('link-overlay').setAttribute('viewBox','0 0 '+base.width+' '+base.height)
      paper.hidden=false
      update()
    } catch {
      if (token===generation) $('link-caption').textContent=t('Could not preview page {0}. Choose another destination or reopen the picker.',number)
    }
  }

  function update() {
    const pointMode=$('link-mode').value==='point'
    $('link-registry').hidden=pointMode
    $('link-point-fields').hidden=!pointMode
    paper.classList.toggle('pick-point',pointMode)
    const link=candidate()
    const dest=link && resolveLink(link,marksById)
    const duplicate=link && links.some(item=>linkKey(item)===linkKey(link))
    $('link-attach').disabled=true
    $('link-marker').hidden=true
    $('link-overlay').replaceChildren()
    const number=dest?.page
    if (pageNumber!==number) renderPage(number)
    if (!dest) {
      $('link-caption').textContent=pointMode ? t('Enter a page from 1 to {0} and coordinates from 0 to 100%.',pdf.numPages) : t('Choose a destination to preview.')
      return
    }
    if (!viewport) return
    $('link-marker').style.left=dest.point[0]*100+'%'
    $('link-marker').style.top=dest.point[1]*100+'%'
    $('link-marker').hidden=false
    if (dest.target) {
      const mark=dest.target
      $('link-overlay').append(paintMark(mark,viewport.width,viewport.height,false,mark.passages?.[0] ?? mark))
    }
    $('link-caption').textContent=linkTitle(dest)+(duplicate?' · '+t('Already linked'):'')
    $('link-attach').disabled=!!duplicate
  }

  function openPicker() {
    pdf=getPdf()
    if (!pdf || !owner) return
    marksById=new Map(getMarks().map(mark=>[mark.id,mark]))
    const entries=new Map()
    function register(link) {
      const key=linkKey(link)
      if (entries.has(key)) return
      const dest=resolveLink(link,marksById)
      const title=linkTitle(dest), mark=dest.target
      const search=[title,mark?.text,mark?.author,...(mark?.tags ?? []),...(mark?.passages ?? []).map(p=>p.quote)].join(' ').toLowerCase()
      entries.set(key,{link,title,search,page:dest.page})
    }
    for (const mark of marksById.values()) {
      if (mark.id!==owner.id) register({annotation:mark.id})
      for (const point of mark.links ?? []) if (!point.annotation) register(point)
    }
    index=[...entries.values()].sort((a,b)=>Number(b.page===owner.page)-Number(a.page===owner.page) || a.page-b.page)
    $('link-search').value=''
    $('link-name').value=''
    $('link-page').value=owner.page
    $('link-page').max=pdf.numPages
    $('link-x').value=$('link-y').value=50
    $('link-mode').value=index.length?'registry':'point'
    dialog.showModal()
    suggest()
    $($('link-mode').value==='registry'?'link-search':'link-page').focus()
  }
  $('link-mode').onchange=update
  $('link-search').oninput=suggest
  results.onchange=update
  for (const id of ['link-page','link-x','link-y','link-name']) $(id).oninput=update
  paper.onclick=event=>{
    if ($('link-mode').value!=='point' || !viewport) return
    const box=paper.getBoundingClientRect()
    const percent=n=>Number((Math.min(1,Math.max(0,n))*100).toFixed(2))
    $('link-x').value=percent((event.clientX-box.left)/box.width)
    $('link-y').value=percent((event.clientY-box.top)/box.height)
    update()
  }
  $('link-attach').onclick=()=>{
    const link=candidate()
    if (!link || !viewport || pdf!==getPdf() || $('link-attach').disabled) return
    const current=link.annotation && getMarks().find(mark=>mark.id===link.annotation)
    if (link.annotation && !current) {
      $('link-caption').textContent=t('This annotation is no longer visible. Reopen the picker to refresh the registry.')
      $('link-attach').disabled=true
      return
    }
    if (current && current!==marksById.get(link.annotation)) {
      marksById.set(current.id,current)
      update()
      return
    }
    if (links.length>=maxLinks) {
      $('link-caption').textContent=t('Remove a destination before adding another. The limit is {0}.',maxLinks)
      return
    }
    links=[...links,link]
    listAttached()
    onChange()
    dialog.close()
  }
  dialog.onclose=()=>{
    generation++
    job?.cancel()
    job=viewport=pageNumber=pdf=index=choices=marksById=undefined
    paper.hidden=true
  }
  function edit(mark,linkList=$('note-links-list'),add=$('note-add-link')) {
    owner=mark
    list=linkList
    addButton=add
    add.onclick=openPicker
    const initial=mark.links ?? []
    links=initial
    listAttached()
    return ()=>links===initial ? undefined : links
  }
  return {edit,refresh:listAttached}
}
