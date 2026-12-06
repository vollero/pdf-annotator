export function bindAnnotationHover(viewer, cards, toggle, preference, savePreference, preview) {
  let followed, frame
  // Keep the existing preference when upgrading from the comments-only option.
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

  function clear() {
    cancelAnimationFrame(frame)
    show(undefined)
  }
  toggle.addEventListener('change', () => {
    savePreference('follow-comments', toggle.checked ? 'yes' : 'no')
    clear()
  })
  function update(event) {
    const tool = viewer.stack.dataset.tool
    const follow = toggle.checked && cards.clientHeight && ['select','highlight','note'].includes(tool)
    const peek = tool === 'select' && preview.pinnedId === null
    if (!follow && !peek) { show(undefined); return }

    const targets = viewer.hoverTargets(event)
    const first = targets.next().value
    let hit = first
    let card
    // Later annotations are painted over earlier ones. A filtered card must not mask a visible one.
    while (follow && hit) {
      card = document.getElementById('annotation-card-' + hit.element.dataset.id)
      if (card) break
      hit = targets.next().value
    }
    if (peek) preview.hover(card ? hit : first)
    show(card)
  }
  function move(event) {
    cancelAnimationFrame(frame)
    if (event.buttons || !['mouse','pen'].includes(event.pointerType)) { show(undefined); return }
    frame = requestAnimationFrame(() => update(event))
  }
  viewer.scroller.addEventListener('scroll',clear,{passive:true})
  viewer.stack.addEventListener('pointermove', move)
  viewer.stack.addEventListener('pointerover', move)
  for (const type of ['pointerdown','pointerleave','pointercancel']) viewer.stack.addEventListener(type,clear)
}
