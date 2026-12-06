import {t} from './i18n.js'
import {imageUrl} from './note-images.js'
import { Marked } from '../vendor/marked.mjs'
import { appendEquation, maskEquationEmphasis, mathExtensions } from './note-math.js'

const parsed = new WeakMap()
const markdown = new Marked({gfm:false,extensions:mathExtensions,hooks:{emStrongMask:maskEquationEmphasis}})

function noteTokens(mark) {
  let tokens = parsed.get(mark)
  if (!tokens) {
    // The editor accepts 12,000 characters. Large imported notes remain readable as source.
    if (mark.text.length <= 12000) {
      try { tokens = markdown.lexer(mark.text) }
      catch { /* Keep the source if the parser cannot handle its nesting. */ }
    }
    tokens ??= [{type:'text',text:mark.text}]
    parsed.set(mark,tokens)
  }
  return tokens
}

function isWebAddress(href) {
  return /^https?:\/\/[^/\\?#\s]/iu.test(href) && !/[\s\\\u0000-\u001f\u007f]/u.test(href) && URL.canParse(href)
}

// Both the PDF worker and the editor read the same tokens. Raw HTML stays text.
function writeTokens(tokens, parent, output, depth = 0, indent = '', style = {}) {
  const {write} = output
  function text(value) {
    if (value) { parent?.append(value); write?.(value,style) }
  }
  function child(tag) {
    if (!parent) return null
    const node = document.createElement(tag)
    parent.append(node)
    return node
  }
  for (const token of tokens) {
    if (depth >= 32) { text(token.raw); continue }
    switch (token.type) {
      case 'paragraph':
      case 'text':
        if (token.tokens) {
          writeTokens(token.tokens,parent,output,depth+1,indent,style)
          if (token.raw.endsWith('\n') && !token.text.endsWith('\n')) text('\n')
        } else text(token.text)
        break
      case 'escape': text(token.text); break
      case 'br': text('\n'); break
      case 'equation':
        if (parent) appendEquation(parent,token)
        write?.(token.raw,style)
        break
      case 'link': {
        if (token.href.startsWith('#annotation-')) {
          let id
          try { id=decodeURIComponent(token.href.slice('#annotation-'.length)) } catch { /* Invalid fragments stay inert. */ }
          const ref=id && output.mark.links?.find(link=>link.annotation===id)
          const element=parent && ref && output.create?.(output.mark,ref)
          if (element) { element.replaceChildren(); parent.append(element) }
          writeTokens(token.tokens,element || parent,output,depth+1,indent,style)
          break
        }
        if (!isWebAddress(token.href)) { text(token.raw); break }
        const link = output.links ? child('a') : null
        if (link) {
          link.href = token.href
          link.target = '_blank'
          link.rel = 'noopener noreferrer'
          link.className = 'note-link'
        }
        const label = link ?? parent
        if (token.text.trim()) {
          writeTokens(token.tokens,label,output,depth+1,indent,style)
          if (token.text !== token.href) write?.(' ('+token.href+')',style)
        } else {
          label?.append(token.href)
          write?.(token.href,style)
        }
        break
      }
      case 'def':
        if (!isWebAddress(token.href)) text(token.raw)
        break
      case 'strong':
      case 'em':
        writeTokens(token.tokens,child(token.type),output,depth+1,indent,{...style,[token.type]:true})
        break
      case 'codespan':
        child('code')?.append(token.text)
        write?.(token.text,{...style,code:true})
        break
      case 'code': {
        if (token.codeBlockStyle === 'indented') { text(token.raw); break }
        const pre = child('pre')
        if (pre) {
          pre.className = 'note-code-block'
          const code = document.createElement('code')
          code.textContent = token.text
          pre.append(code)
        }
        write?.(token.text,{...style,code:true,codeBlock:true})
        // The block element separates the next paragraph on screen. Plain PDF
        // comments and canvas text need an explicit line break at that boundary.
        if (token.raw.endsWith('\n') && !token.text.endsWith('\n')) write?.('\n',style)
        break
      }
      case 'list': {
        const list = child(token.ordered ? 'ol' : 'ul')
        if (list && token.ordered) list.start = token.start
        for (const [index,item] of token.items.entries()) {
          const li = list && document.createElement('li')
          list?.append(li)
          if (index) write?.('\n',style)
          write?.(indent + (token.ordered ? (token.start+index)+'. ' : '• '),style)
          writeTokens(item.tokens,li,output,depth+1,indent+'  ',style)
        }
        if (token.raw.endsWith('\n')) text('\n')
        break
      }
      default: text(token.raw)
    }
  }
}

export function readableNoteText(mark) {
  if (mark.textFormat !== 'markdown') return mark.text
  const parts = []
  writeTokens(noteTokens(mark),null,{mark,write:value => parts.push(value)})
  return parts.join('')
}

export function noteTextRuns(mark, status) {
  const runs = status ? [{text:status+' · '}] : []
  if (mark.textFormat === 'markdown') {
    writeTokens(noteTokens(mark),null,{mark,write:(text,style) => runs.push({text,...style})})
  } else runs.push({text:mark.text})
  return runs
}

export function renderNoteText(target, mark, status = '', links = true, create) {
  const prefix = status ? status+' · ' : ''
  if (mark.textFormat !== 'markdown') {
    target.textContent = prefix + mark.text
  } else {
    const fragment = document.createDocumentFragment()
    if (prefix) fragment.append(prefix)
    writeTokens(noteTokens(mark),fragment,{links,mark,create:links ? create : undefined})
    target.replaceChildren(fragment)
  }
  for (const [i,png] of (mark.images ?? []).entries()) {
    const image=document.createElement('img')
    image.alt=t('Attached image {0}',i+1)
    image.className='note-image'
    image.src=imageUrl(png)
    target.append(image)
  }
}
