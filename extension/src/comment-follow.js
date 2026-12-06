export function bindCommentFollow(viewer, cards, toggle, preference, savePreference) {
  let followed, frame
  toggle.checked = preference('follow-comments', 'no') === 'yes'

  function show(card) {
    if (card === followed) return
    followed?.classList.remove('followed')
    followed = card
    if (!card) return
    card.classList.add('followed')
    const bounds = card.getBoundingClientRect()
    const list = cards.getBoundingClientRect()
    if (bounds.top < list.top || bounds.height > list.height) cards.scrollTop += bounds.top - list.top
    else if (bounds.bottom > list.bottom) cards.scrollTop += bounds.bottom - list.bottom
  }

  function cardAt(event) {
    const marker = event.target.closest('.note-marker, .margin-note')
    const cardFor = id => document.getElementById('annotation-card-' + id)
    if (marker) return cardFor(marker.dataset.id)
    const page = event.target.closest('.paper')
    const passages = page && viewer.sheetFor(page)?.commentPassages
    if (!passages?.length) return
    const box = page.getBoundingClientRect()
    const u = (event.clientX - box.left) / box.width
    const v = (event.clientY - box.top) / box.height
    // Later annotations are painted over earlier ones. Skip cards excluded by the current filters.
    for (let i = passages.length - 1; i >= 0; i--) {
      const {id, rects} = passages[i]
      if (rects.some(([x,y,w,h]) => u >= x && u <= x+w && v >= y && v <= y+h)) {
        const card = cardFor(id)
        if (card) return card
      }
    }
  }

  function clear() {
    cancelAnimationFrame(frame)
    show(undefined)
  }
  toggle.addEventListener('change', () => {
    savePreference('follow-comments', toggle.checked ? 'yes' : 'no')
    clear()
  })
  viewer.stack.addEventListener('pointermove', event => {
    if (!toggle.checked) return
    cancelAnimationFrame(frame)
    if (event.pointerType !== 'mouse' || event.buttons || viewer.stack.dataset.tool !== 'select') {
      show(undefined)
      return
    }
    frame = requestAnimationFrame(() => show(cards.clientHeight ? cardAt(event) : undefined))
  })
  for (const event of ['pointerdown', 'pointerleave', 'pointercancel']) viewer.stack.addEventListener(event, clear)
}
