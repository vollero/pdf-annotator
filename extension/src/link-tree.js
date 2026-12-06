import {t} from './i18n.js'
import { incomingLinks, linkTitle } from './document-links.js'
import { icon } from './icons.js'

export function bindLinkTree(destinations, follow, redraw) {
  const panel = document.getElementById('link-tree')
  const toggle = document.getElementById('link-tree-toggle')
  const picker = document.getElementById('link-tree-root')
  const branches = document.getElementById('link-tree-branches')
  let visibleMarks, incoming, rootId
  const expanded = new Map()

  function groups(mark) {
    return [['Links to', mark.links ?? []], ['Linked from', incoming.get(mark.id) ?? []]]
  }

  // Build children on disclosure. Repeated targets on different paths are valid,
  // but a link back to an ancestor ends this path.
  function fillBranches(container, source, ancestors, open) {
    for (const [heading, links] of groups(source)) {
      if (!links.length) continue
      const label = document.createElement('h3')
      label.textContent = t(heading)
      const list = document.createElement('ul')
      list.setAttribute('aria-label', t(heading))
      container.append(label, list)
      for (const link of links) {
        const item = document.createElement('li')
        const row = document.createElement('div')
        row.className = 'link-tree-row'
        const name = destinations.create(source, link)
        row.append(name)
        item.append(row)
        list.append(item)
        const target = destinations.resolve(link)?.target
        if (!target) continue
        if (ancestors.includes(target.id)) {
          const hint = document.createElement('small')
          hint.textContent = t('Already on this branch')
          name.append(hint)
          continue
        }
        if (!groups(target).some(([, entries]) => entries.length)) continue
        const key = heading + '/' + target.id
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'link-tree-expand'
        button.setAttribute('aria-label', t('Links for {0}',name.textContent))
        button.setAttribute('aria-expanded', String(open.has(key)))
        button.append(icon('next'))
        row.prepend(button)
        function show() {
          const children = document.createElement('div')
          children.className = 'link-tree-children'
          item.append(children)
          fillBranches(children, target, [...ancestors, target.id], open.get(key))
        }
        button.onclick = () => {
          if (open.has(key)) {
            open.delete(key)
            item.lastElementChild.remove()
          } else {
            open.set(key, new Map())
            show()
          }
          button.setAttribute('aria-expanded', String(open.has(key)))
        }
        if (open.has(key)) show()
      }
    }
  }

  function renderRoot() {
    destinations.hide()
    branches.replaceChildren()
    const root = destinations.resolve({annotation:rootId})?.target
    if (root) {
      branches.append(destinations.create(root, {annotation:root.id}))
      if (groups(root).some(([, links]) => links.length)) {
        fillBranches(branches, root, [root.id], expanded)
        return
      }
    }
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = root ? t('This annotation has no document links.') : t('No visible annotations in this document.')
    branches.append(empty)
  }

  picker.onchange = () => {
    rootId = picker.value
    expanded.clear()
    renderRoot()
    const dest = destinations.resolve({annotation:rootId})
    if (dest) follow(dest.target, dest, picker)
  }
  toggle.onclick = () => {
    destinations.hide()
    panel.hidden = !panel.hidden
    toggle.setAttribute('aria-pressed', String(!panel.hidden))
    for (const id of ['annotation-filters', 'cards', 'search-summary']) {
      document.getElementById(id).hidden = !panel.hidden
    }
    redraw()
  }

  function update(marks, page, selected) {
    if (visibleMarks === marks) return
    visibleMarks = marks
    incoming = incomingLinks(marks)
    const ordered = [...marks].sort((a,b) => a.page - b.page)
    const options = document.createDocumentFragment()
    let group
    for (const mark of ordered) {
      const label = t('Page {0}',mark.page)
      if (group?.label !== label) {
        group = document.createElement('optgroup')
        group.label = label
        options.append(group)
      }
      group.append(new Option(linkTitle({target:mark,page:mark.page}), mark.id))
    }
    picker.replaceChildren(options)
    picker.disabled = !marks.length
    if (!marks.some(mark => mark.id === rootId)) {
      expanded.clear()
      const linked = ordered.filter(mark => mark.links?.length || incoming.has(mark.id))
      const first = marks.find(mark => mark.id === selected) ?? linked.find(mark => mark.page === page) ??
        linked[0] ?? ordered.find(mark => mark.page === page) ?? ordered[0]
      rootId = first?.id
    }
    if (rootId) picker.value = rootId
    renderRoot()
  }
  function reset() {
    visibleMarks = incoming = rootId = undefined
    expanded.clear()
    picker.replaceChildren()
    branches.replaceChildren()
    panel.scrollTop = 0
    toggle.disabled = false
  }
  return {panel, update, reset}
}
