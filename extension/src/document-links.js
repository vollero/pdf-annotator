import {t} from './i18n.js'
import {isFillOnly} from './region-fill.js'
import { validLabel } from './comment-details.js'

export const titles = { highlight: 'Highlight', draw: 'Drawing', note: 'Note', region: 'Region note', comment: 'Passage comment' }
export function annotationTitle(mark) {
  if (mark.type==='region') {
    if (isFillOnly(mark)) return t('Area fill')
    if (!mark.text.trim() && !mark.images) return t('Region border')
  }
  return t(titles[mark.type])
}
export const maxLinks = 64

export function anchor(part) {
  return part.point ?? part.points?.[0] ?? part.rects[0]
}

export function linkKey(link) {
  return link.annotation !== undefined ? 'a:'+link.annotation : 'p:'+link.page+':'+link.point.join(',')
}

export function incomingLinks(marks) {
  const incoming=new Map()
  for (const source of marks) for (const link of source.links ?? []) {
    if (!link.annotation) continue
    if (!incoming.has(link.annotation)) incoming.set(link.annotation,[])
    incoming.get(link.annotation).push({annotation:source.id})
  }
  return incoming
}

export function validLinks(links,owner,pages) {
  if (!Array.isArray(links) || !links.length || links.length>maxLinks) return false
  const seen=new Set()
  for (const link of links) {
    if (!link || typeof link!=='object' || Array.isArray(link)) return false
    if (Object.hasOwn(link,'annotation')) {
      if (Object.keys(link).length!==1 || typeof link.annotation!=='string' || !link.annotation.length ||
          link.annotation.length>128 || link.annotation===owner) return false
    } else if (!Number.isInteger(link.page) || link.page<1 || link.page>pages ||
        !Array.isArray(link.point) || link.point.length!==2 || !link.point.every(n=>Number.isFinite(n) && n>=0 && n<=1) ||
        (Object.hasOwn(link,'label') && !validLabel(link.label,100)) ||
        Object.keys(link).some(key=>!['page','point','label'].includes(key))) return false
    const key=linkKey(link)
    if (seen.has(key)) return false
    seen.add(key)
  }
  return true
}

// Apply only this editor's additions and removals to the latest saved list.
export function applyLinkChanges(mark,before=[],after=[]) {
  if (before===after) return
  const old=new Map(before.map(link=>[linkKey(link),link]))
  const next=new Map(after.map(link=>[linkKey(link),link]))
  const merged=new Map((mark.links ?? []).map(link=>[linkKey(link),link]))
  for (const key of old.keys()) if (!next.has(key)) merged.delete(key)
  for (const [key,link] of next) if (!old.has(key) || link.label!==old.get(key).label) merged.set(key,link)
  if (merged.size>maxLinks) throw Error(t('An annotation can link to up to {0} destinations.',maxLinks))
  if (merged.size) mark.links=[...merged.values()]
  else delete mark.links
}

export function resolveLink(link,marksById) {
  if (!link.annotation) return link
  const target=marksById.get(link.annotation)
  if (!target) return
  const part=target.passages?.[0] ?? target
  return {page:part.page,point:anchor(part).slice(0,2),target}
}

export function linkTitle(destination) {
  if (!destination) return t('Unavailable annotation')
  const {target,page,point,label}=destination
  if (target) {
    const snippet=(target.text || target.passages?.[0].quote || '').replace(/\s+/g,' ').trim().slice(0,90)
    return [annotationTitle(target),t('page {0}',page),snippet].filter(Boolean).join(' · ')
  }
  const position=point.map(n=>Number((n*100).toFixed(1))+'%').join(', ')
  return (label || t('PDF point'))+' · '+t('page {0}',page)+' ('+position+')'
}
