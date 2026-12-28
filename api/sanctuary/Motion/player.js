// Load scenes.js first. Pass two empty, separate elements, an SVG and a button.
// Call the returned cleanup function when the dialog closes or the scene changes.
function playSanctuaryScene({svg, button, key, label, artRoot, nextCheck, caption}) {
  const m = globalThis.SanctuaryMotion
  if (!m || !m.keys.includes(key)) throw new Error('Unknown Sanctuary illustration')
  const ns = 'http://www.w3.org/2000/svg'
  svg.setAttribute('viewBox', '0 0 720 260')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', label)
  svg.style.overflow = 'hidden'
  svg.replaceChildren()
  const bg = m.backdrop[key]
  if (bg) {
    const image = document.createElementNS(ns, 'image')
    const url = new URL(bg.src, artRoot || document.baseURI)
    image.setAttribute('href', url.href)
    if (key === 'airlock') image.setAttribute('preserveAspectRatio','none')
    for (const name of ['x', 'y', 'width', 'height']) image.setAttribute(name, bg[name])
    svg.append(image)
  }
  const layer = document.createElementNS(ns, 'g')
  layer.setAttribute('aria-hidden','true')
  svg.append(layer)
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = preference.matches
  let time = paused ? m.still[key] : key === 'airlock' ? 0 : key === 'tunnel' ? .19 : .06
  let raf = 0
  let last = 0
  let visible = true
  function paint() {
    // draw() produces only fixed, local SVG primitives and numeric geometry.
    layer.innerHTML = m.draw(key, time)
    if (key === 'airlock' && caption) {
      const text = m.airlock.frame(time * m.seconds[key]).caption
      if (caption.textContent !== text) caption.textContent = text
    }
  }
  function tick(now) {
    if (paused || document.hidden || !visible) return
    if (!last) last = now
    if (now - last >= 1000 / 24) {
      time = (time + Math.min(180, now - last) / (1000 * m.seconds[key])) % 1
      paint()
      last = now
    }
    raf = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(raf)
    last = 0
    button.textContent = paused ? 'Play animation' : 'Pause animation'
    if (!paused && !document.hidden && visible) raf = requestAnimationFrame(tick)
  }
  function step() {
    if (key !== 'airlock') return
    paused = true
    const s = time * m.seconds[key]
    time = (s < 3.099 ? 3.1 : s < 9.359 ? 9.36 : s < 16.999 ? 17 : 3.1) / m.seconds[key]
    paint()
    sync()
  }
  function toggle() {
    paused = !paused
    sync()
  }
  function reduce() {
    if (!preference.matches) return
    paused = true
    time = m.still[key]
    paint()
    sync()
  }
  const observer = typeof IntersectionObserver === 'undefined' ? null :
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting
      sync()
    })
  observer?.observe(svg)
  document.addEventListener('visibilitychange', sync)
  preference.addEventListener('change', reduce)
  button.addEventListener('click', toggle)
  if (key === 'airlock') nextCheck?.addEventListener('click', step)
  paint()
  sync()
  return function destroy() {
    paused = true
    observer?.disconnect()
    cancelAnimationFrame(raf)
    document.removeEventListener('visibilitychange', sync)
    preference.removeEventListener('change', reduce)
    button.removeEventListener('click', toggle)
    nextCheck?.removeEventListener('click', step)
    svg.replaceChildren()
  }
}
