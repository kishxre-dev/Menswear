import { useEffect, useRef, useState } from 'react'
import { names, prices, sets, titles, money, outfitImage } from '../data/catalog'
import { RUNWAY_SRCDOC } from '../data/runwayDoc'
import typography from '../styles/typography.css?inline'

const runwayPage = RUNWAY_SRCDOC + '<style>' + typography + '</style>'
import { fitChoice, fitItemHTML, fitStock, bindFit } from '../lib/fit'

export default function OutfitsPage({ getCart, pushToCart, openBag, drawerRef }) {
  const frameRef = useRef(null)
  const stageRef = useRef(null)
  const sheetRef = useRef(null)
  const trackRef = useRef(null)
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width:940px)').matches)
  const requested = Number(new URLSearchParams(location.search).get('look')) - 1
  const initial = Number.isInteger(requested) && sets[requested] ? requested : null
  const indexRef = useRef(initial ?? 0)
  const opened = useRef(false)

  function openRequestedLook() {
    const runway = frameRef.current?.contentDocument?.querySelector('runway-section')
    if (initial === null || opened.current || !runway?.go) return
    runway.engage()
    runway.go(initial)
    runway.zoom(true)
    opened.current = true
  }

  useEffect(() => {
    if (!document.querySelector('link[rel="canonical"]')) document.title = 'Outfits — OFFHOUR'
    window.offhourData = {
      items: names,
      price: prices,
      looks: titles,
      sheet: '/images/runway2.webp',
      second: '/images/runway1.webp',
      pairs: sets, images: titles.map((_, i) => outfitImage(i)),
    }
    window.outfitCards = (doc) => {
      const stockPromise = fitStock()
      doc.querySelectorAll('.outfit').forEach((panel, k) => {
        const ids = sets[k]
        const total = ids.reduce((sum, i) => sum + prices[i], 0)
        panel.innerHTML = `<div class="fitHeading"><small>OUTFIT / ${String(k + 1).padStart(2, '0')}</small><h3>${titles[k]}</h3></div>
${ids.map((i, j) => `<div data-rw-card="${j + 1}">${fitItemHTML(i)}</div>`).join('')}
<div class="fitFoot"><div class="fitStatus" role="status"></div><button class="fitAdd" data-buy="${ids}">Add full outfit · ${money(total)}</button></div>`
        bindFit(panel, stockPromise, { getCart, pushToCart, openBag })
      })
    }
  }, [getCart, pushToCart, openBag])

  useEffect(() => {
    const mq = window.matchMedia('(max-width:940px)')
    const onChange = () => {
      if (!mq.matches && sheetRef.current?.open) sheetRef.current.close()
      setIsMobile(mq.matches)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!isMobile) return
    const stage = stageRef.current
    const sheet = sheetRef.current
    const track = trackRef.current
    if (!stage || !sheet || !track) return

    const viewport = window.visualViewport
    function sizePanel() {
      if (viewport && viewport.scale !== 1) return
      sheet.style.setProperty('--look-height', Math.floor(viewport?.height || window.innerHeight) + 'px')
    }
    viewport?.addEventListener('resize', sizePanel)
    window.addEventListener('resize', sizePanel)

    const cards = [...track.children]
    const controls = stage.querySelector('.lookControls')
    let start = null
    let blockUntil = 0

    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const count = cards.length
    let position = indexRef.current
    let target = position
    let frame = 0
    let stride = 1
    let sideScale = .75

    // Keep the two outer cards available while the neighbouring looks move in.
    function paint() {
      cards.forEach((card, i) => {
        const offset = i - position - count * Math.round((i - position) / count)
        const distance = Math.abs(offset)
        card.hidden = distance >= 2.01
        card.tabIndex = i === indexRef.current ? 0 : -1
        if (card.hidden) return
        const edge = Math.min(1, distance)
        card.style.transform = 'translate3d(' + offset * stride + 'px,0,0) scale(' + (1 - edge * (1 - sideScale)) + ')'
        card.style.opacity = Math.max(0, 1 - .35 * edge - .65 * Math.max(0, distance - 1))
        card.style.filter = edge ? 'blur(' + edge * 1.6 + 'px)' : ''
        card.style.zIndex = Math.round(100 - distance * 40)
        card.style.pointerEvents = distance > 1.1 ? 'none' : ''
      })
    }

    function measure() {
      const height = track.clientHeight
      stride = Math.max(1, track.clientWidth * .41)
      sideScale = Math.min(height * .74, innerWidth * .83) / Math.max(1, Math.min(height * .94, innerWidth * 1.17))
      paint()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(track)

    function renderCards() {
      const index = indexRef.current
      controls.children[1].innerHTML = '<small>' + String(index + 1).padStart(2, '0') + ' / ' + String(count).padStart(2, '0') + '</small><strong>' + titles[index] + '</strong>'
      paint()
    }

    function change(step) {
      cancelAnimationFrame(frame)
      target += step
      indexRef.current = ((target % count) + count) % count
      renderCards()
      const from = position
      const began = performance.now()
      const duration = reduced.matches ? 0 : Math.min(360, 180 + Math.abs(target - from) * 180)
      function settle(now) {
        const t = duration ? Math.min(1, Math.max(0, (now - began) / duration)) : 1
        position = target + (from - target) * (1 - t) ** 3
        paint()
        if (t < 1) frame = requestAnimationFrame(settle)
      }
      settle(began)
    }

    function openPiece(i) {
      if (sheet.open || performance.now() < blockUntil) return
      cancelAnimationFrame(frame)
      target = position = indexRef.current = i
      renderCards()
      const ids = sets[i]
      sheet.innerHTML = `<div class="sheetTop"><h2 id="lookName">${titles[i]}</h2><button aria-label="Close outfit">×</button></div>
<div class="lookPieces">${ids.map((v) => fitItemHTML(v)).join('')}</div>
<div class="fitFoot"><div class="fitStatus" role="status"></div><button class="fitAdd" data-buy="${ids}">Add full outfit · ${money(prices[ids[0]] + prices[ids[1]])}</button></div>`
      sheet.querySelector('.sheetTop button').onclick = () => sheet.close()
      sheet.querySelectorAll('.fitPic').forEach((b, j) => {
        b.onclick = () => window.pick?.(ids[j])
      })
      bindFit(sheet, fitStock(), { getCart, pushToCart, openBag })
      sizePanel()
      sheet.showModal()
      sheet.querySelector('.lookPieces').scrollTop = 0
    }

    controls.firstElementChild.onclick = () => change(-1)
    controls.lastElementChild.onclick = () => change(1)
    stage.onkeydown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        change(e.key === 'ArrowRight' ? 1 : -1)
        cards[indexRef.current].focus({ preventScroll: true })
      }
    }
    sheet.onpointerdown = (e) => {
      if (e.target === sheet && e.clientX < sheet.getBoundingClientRect().left) sheet.close()
    }
    const onDrawerClose = () => {
      if (sheet.open) {
        sheet.querySelectorAll('.fitOptions button').forEach((b) => {
          b.setAttribute(
            'aria-pressed',
            String(fitChoice[b.closest('[data-item]').dataset.item] === b.textContent)
          )
        })
      }
    }
    const drawerEl = drawerRef?.current
    drawerEl?.addEventListener('close', onDrawerClose)

    cards.forEach((card, i) => {
      card.onclick = () => openPiece(i)
    })
    track.onpointerdown = (e) => {
      if (!e.isPrimary || e.button) return
      blockUntil = 0
      start = { x: e.clientX, y: e.clientY, id: e.pointerId, dragging: false }
    }
    track.onpointermove = (e) => {
      if (start?.id !== e.pointerId) return
      const dx = e.clientX - start.x
      if (!start.dragging) {
        if (Math.abs(dx) <= 8 || Math.abs(dx) <= Math.abs(e.clientY - start.y)) return
        track.setPointerCapture(e.pointerId)
        cancelAnimationFrame(frame)
        start.dragging = true
        start.from = position
      }
      position = start.from - Math.max(-1, Math.min(1, dx / stride))
      paint()
    }
    track.onpointerup = track.onpointercancel = (e) => {
      if (start?.id !== e.pointerId) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      const dragged = start.dragging
      start = null
      if (!dragged && Math.max(Math.abs(dx), Math.abs(dy)) <= 8) return
      blockUntil = performance.now() + 220
      const swipe = e.type === 'pointerup' && Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)
      change(swipe ? -Math.sign(dx) : 0)
    }

    measure()
    renderCards()
    if (initial !== null && !opened.current) {
      opened.current = true
      openPiece(initial)
    }
    return () => {
      viewport?.removeEventListener('resize', sizePanel)
      window.removeEventListener('resize', sizePanel)
      observer.disconnect()
      cancelAnimationFrame(frame)
      drawerEl?.removeEventListener('close', onDrawerClose)
    }
  }, [isMobile, getCart, pushToCart, openBag, drawerRef])

  return (
    <>
      {isMobile ? (
        <main id="lookMobile" ref={stageRef}>
          <div className="lookIntro">
            <h1>OUTFITS</h1>
            <span>Swipe to browse. Tap a model to shop.</span>
          </div>
          <div className="lookTrack" ref={trackRef}>
            {titles.map((name, i) => {
              const img = outfitImage(i)
              return (
                <button
                  key={`${i}-${name}`}
                  type="button"
                  aria-label={'Shop ' + name}
                  style={{
                    backgroundImage: `url(${img.file})`,
                    backgroundPosition: img.custom ? 'center bottom' : `${img.position}% center`,
                    ...(img.custom ? { backgroundSize: 'contain', backgroundRepeat: 'no-repeat' } : {}),
                  }}
                />
              )
            })}
          </div>
          <div className="lookControls">
            <button type="button" aria-label="Previous outfit">
              ←
            </button>
            <div aria-live="polite" />
            <button type="button" aria-label="Next outfit">
              →
            </button>
          </div>
        </main>
      ) : (
        <iframe ref={frameRef} title="Outfits" id="fits" onLoad={openRequestedLook} srcDoc={runwayPage} />
      )}
      <dialog ref={sheetRef} id="lookPanel" aria-labelledby="lookName" />
    </>
  )
}




