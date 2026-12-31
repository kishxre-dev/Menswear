import CustomerReviews from './CustomerReviews'
import firstView from './fit-check.html?raw'
import './MixLayout.css'
import HomeEdits, { NewIn } from './HomeEdits'
import CategoryRail from './CategoryRail'
import { useEffect, useRef, useState } from 'react'
import './NewDrop.css'
import gsap from 'gsap'

import {
  names, apiPost,



  canMove,
  getGuestToken,
} from '../data/catalog'





export default function HomePage({ member, saved, onSaved, onShowModal, getCart, pushToCart, openBag }) {
  const [stock, setStock] = useState(null)
  useEffect(() => {
    let active = true
    apiPost('stock').then(data => {
      if (active) setStock(data.stock)
    }).catch(() => {}) // Leave availability unknown when offline.
    return () => { active = false }
  }, [])
  const deckRef = useRef(null)



  useEffect(() => {
    const deck = deckRef.current
    if (!deck) return

    const hero = deck.querySelector('.mix')
    const model = deck.querySelector('#wear')
    const garmentBtns = [...deck.querySelectorAll('.garment')]
    const slideNodes = [...deck.querySelectorAll(':scope > .mix, :scope > .lookPoster')]

    const pair = [3, 8]
    let current = 0
    let timer = null
    let transition = null
    let gesture = null
    let swiped = false
    const tabs = [...deck.querySelectorAll('.campaignTabs button')]
    const markSlide = () => tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(current === i)))
    const guardSwipe = e => {
      if (swiped && e.detail && e.target.closest('.lookPoster')) e.preventDefault()
    }
    let paused = !canMove()
    let visible = true
    let hover = false
    let held = false
    let swap = null

    function schedule() {
      clearTimeout(timer)
      if (
        paused ||
        document.hidden ||
        !visible ||
        held ||
        hover ||
        deck.querySelector(':focus-visible:not(.slidePlay)') ||
        document.querySelector('dialog[open]')
      ) {
        return
      }
      timer = setTimeout(() => go((current + 1) % slideNodes.length, 1), current === 0 ? 7500 : 5500)
    }

    function go(i, direction = (i - current + slideNodes.length) % slideNodes.length === 1 ? 1 : -1) {
      transition?.progress(1)
      if (current === i) {
        schedule()
        return
      }
      const from = slideNodes[current]
      const to = slideNodes[i]
      current = i
      markSlide()
      from.inert = true
      to.hidden = false
      to.inert = false
      const finish = () => {
        from.hidden = true
        gsap.set([from, to], { clearProps: 'transform' })
        transition = null
      }
      if (canMove()) {
        transition = gsap
          .timeline({ defaults: { duration: 0.78, ease: 'power3.inOut' }, onComplete: finish })
          .fromTo(to, { xPercent: direction * 100 }, { xPercent: 0 }, 0)
          .to(from, { xPercent: -direction * 100 }, 0)
      } else {
        finish()
      }
      schedule()
    }

    tabs.forEach((tab, i) => { tab.onclick = () => go(i, i > current ? 1 : -1) })
    markSlide()
    deck.addEventListener('click', guardSwipe, true)

    const onDeckDown = (e) => {
      if (!e.isPrimary) return
      swiped = false
      held = true
      schedule()
      if (e.pointerType === 'touch' && !transition && !e.target.closest('button')) {
        gesture = { x: e.clientX, y: e.clientY, id: e.pointerId }
      }
    }
    const release = (e) => {
      if (!held || !e.isPrimary) return
      held = false
      if (gesture?.id === e.pointerId && e.type === 'pointerup') {
        const dx = e.clientX - gesture.x
        const dy = e.clientY - gesture.y
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          swiped = true
          const dir = dx < 0 ? 1 : -1
          go((current + dir + slideNodes.length) % slideNodes.length, dir)
        }
      }
      gesture = null
      schedule()
    }
    const onHeroOver = (e) => {
      if (e.pointerType === 'mouse' && e.target.closest('.garment')) {
        hover = true
        schedule()
      }
    }
    const onHeroOut = (e) => {
      if (hover && e.target.closest('.garment')) {
        hover = false
        schedule()
      }
    }
    const onFocusOut = () => queueMicrotask(schedule)

    deck.addEventListener('pointerdown', onDeckDown)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    hero.addEventListener('pointerover', onHeroOver)
    hero.addEventListener('pointerout', onHeroOut)
    deck.addEventListener('focusin', schedule)
    deck.addEventListener('focusout', onFocusOut)
    document.addEventListener('visibilitychange', schedule)
    const mo = new MutationObserver(schedule)
    mo.observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true })
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      schedule()
    })
    io.observe(deck)
    schedule()

    function renderMix() {
      model.style.backgroundPositionX = (((pair[0] === 0 ? 2 : 0) + (pair[1] === 10 ? 1 : 0)) * 100) / 3 + '%'
      model.setAttribute('aria-label', pair.map((i) => names[i]).join(' with '))
      for (const b of garmentBtns) {
        b.setAttribute('aria-pressed', String(pair.includes(+b.dataset.id)))
      }
    }

    function changeOutfit(i, dropPoint) {
      if (pair.includes(i)) return
      swap?.kill()
      const previous = model.style.backgroundPositionX
      const firstLook = model.hasAttribute('data-first')
      model.removeAttribute('data-first')
      const isTop = i < 6
      pair[isTop ? 0 : 1] = i
      renderMix()
      schedule()

      const activeBtn = garmentBtns.find((b) => +b.dataset.id === i)
      if (!activeBtn || !canMove()) return

      const stage = model.parentElement
      const bounds = stage.getBoundingClientRect()
      const target = model.getBoundingClientRect()
      const source = activeBtn.getBoundingClientRect()
      const style = getComputedStyle(activeBtn)
      const startX = dropPoint?.clientX ?? source.left + source.width / 2
      const startY = dropPoint?.clientY ?? source.top + source.height / 2
      const dx = target.left + target.width * 0.54 - startX
      const dy = target.top + target.height * (isTop ? 0.305 : 0.705) - startY
      const duration = dropPoint ? 0.32 : 0.58
      const lift = Math.min(target.height * 0.14, Math.abs(dx) * 0.32)
      const landingScale = target.height * (isTop ? 0.36 : 0.49) / activeBtn.offsetHeight
      const flying = document.createElement('span')
      flying.className = 'flyingGarment'
      flying.setAttribute('aria-hidden', 'true')
      Object.assign(flying.style, {
        position: 'absolute', pointerEvents: 'none', zIndex: 6,
        background: style.background, filter: style.filter,
        width: style.width, height: style.height,
        left: startX - bounds.left - activeBtn.offsetWidth / 2 + 'px',
        top: startY - bounds.top - activeBtn.offsetHeight / 2 + 'px',
      })
      stage.append(flying)
      gsap.set(flying, { rotation: parseFloat(style.rotate) || 0, scale: parseFloat(style.scale) || 1 })

      const previousLook = document.createElement('span')
      const nextLook = document.createElement('span')
      if (firstLook) {
        previousLook.style.backgroundImage = matchMedia('(max-width:760px)').matches ? 'url(/products/cards/fit-mobile.webp)' : 'url(/products/cards/fit-first.webp)'
        previousLook.style.backgroundSize = '100% 100%'
      }
      previousLook.style.backgroundPositionX = previous
      nextLook.style.backgroundPositionX = model.style.backgroundPositionX
      // Complementary masks add up to solid fabric across the blend.
      nextLook.style.mixBlendMode = 'plus-lighter'
      model.append(previousLook, nextLook)
      model.style.backgroundImage = 'none'

      // Use the same moving seam for the floating garment and the worn photo.
      const anchor = isTop ? 12 : 43
      const hem = isTop ? 51 : 96
      const seam = { y: -8 }
      function paintSwap() {
        const top = seam.y - 6
        const bottom = seam.y + 6
        nextLook.style.maskImage = 'linear-gradient(black ' + top + '%, transparent ' + bottom + '%)'
        previousLook.style.maskImage = 'linear-gradient(transparent ' + top + '%, black ' + bottom + '%)'
        const local = (seam.y - anchor) * 100 / (hem - anchor)
        flying.style.maskImage = 'linear-gradient(transparent ' + (local - 16) + '%, black ' + (local + 16) + '%)'
      }
      function finishSwap() {
        model.style.removeProperty('background-image')
        flying.remove()
        activeBtn.style.removeProperty("opacity")
        previousLook.remove()
        nextLook.remove()
        swap = null
      }
      paintSwap()
      swap = gsap.timeline({ onComplete: finishSwap, onInterrupt: finishSwap })
        .set(activeBtn, { opacity: 0.28 })
        .to(flying, { x: dx, duration, ease: 'power2.inOut' }, 0)
        .to(flying, {
          y: dy * 0.4 - lift, rotation: Math.sign(dx) * 7,
          scale: Math.max(1.12, landingScale * 1.1),
          duration: duration * 0.42, ease: 'power2.out',
        }, 0)
        .to(flying, {
          y: dy - target.height * 0.012, rotation: 0,
          scaleX: landingScale * 0.96, scaleY: landingScale * 0.98,
          duration: duration * 0.58, ease: 'sine.inOut',
        }, duration * 0.42)
        .to(flying, {
          y: dy, scaleX: landingScale * (isTop ? 0.86 : 0.94), scaleY: landingScale,
          duration: 0.34, ease: 'power2.out',
        }, duration)
        .to(activeBtn, { opacity: 1, duration: 0.32 }, duration * 0.65)
        .to(flying, { opacity: 0.78, duration: 0.16 }, duration - 0.09)
        .to(flying, { opacity: 0, duration: 0.36, ease: 'sine.inOut' }, duration + 0.07)
        .to(seam, { y: anchor, duration: 0.14, ease: 'sine.in', onUpdate: paintSwap }, duration - 0.13)
        .to(seam, { y: hem + 8, duration: 0.44, ease: 'sine.inOut', onUpdate: paintSwap }, duration + 0.01)
        .to(seam, { y: 108, duration: 0.14, ease: 'power1.out', onUpdate: paintSwap })
    }

    for (const b of garmentBtns) {
      const i = +b.dataset.id
      b.title = names[i]
      b.setAttribute('aria-label', names[i])
      let start = null
      let drag = false
      const choose = () => changeOutfit(i)
      b.onclick = (e) => {
        if (!drag || !e.detail) choose()
      }
      b.onpointerdown = (e) => {
        if (e.button || !e.isPrimary) return
        drag = false
        start = e
        b.setPointerCapture(e.pointerId)
      }
      b.onpointermove = (e) => {
        if (start?.pointerId !== e.pointerId) return
        const x = e.clientX - start.clientX
        const y = e.clientY - start.clientY
        if (Math.hypot(x, y) > 5) drag = true
        if (!drag) return
        b.classList.add('moving')
        b.style.translate = `${x}px ${y}px`
      }
      b.onpointercancel = b.onpointerup = (e) => {
        if (start?.pointerId !== e.pointerId) return
        start = null
        b.classList.remove('moving')
        b.style.translate = ''
        const r = model.getBoundingClientRect()
        if (drag && e.type === 'pointerup' && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
          changeOutfit(i, e)
        }
      }
    }
    renderMix()
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const targets = deck.parentElement.querySelectorAll(
        '.merchHead, .categoryTrack > *, .occasionGrid > *'
      )
      const animations = new Set()
      const reveal = (elements, offset, stagger) => {
        const tween = gsap.from(elements, {
          opacity: 0,
          y: offset,
          duration: 0.95,
          stagger,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          onComplete: () => animations.delete(tween),
        })
        animations.add(tween)
      }
      if (!window.storeCatalog && garmentBtns.length) reveal(garmentBtns, 8, 0.055)

      const observer = new IntersectionObserver(entries => {
        const rows = new Map()
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          observer.unobserve(entry.target)
          const row = entry.boundingClientRect.top
          if (!rows.has(row)) rows.set(row, [])
          rows.get(row).push(entry.target)
        }
        for (const elements of rows.values()) {
          reveal(elements, 12, Math.min(0.085, 0.35 / elements.length))
        }
      }, { rootMargin: '0px 0px -4% 0px' })
      targets.forEach(target => observer.observe(target))
      return () => {
        observer.disconnect()
        animations.forEach(tween => tween.revert())
      }
    })

    return () => {
      clearTimeout(timer)
      transition?.kill()
      swap?.kill()
      mm.revert()
      mo.disconnect()
      io.disconnect()
      tabs.forEach(tab => { tab.onclick = null })
      deck.removeEventListener('click', guardSwipe, true)
      deck.removeEventListener('pointerdown', onDeckDown)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      hero.removeEventListener('pointerover', onHeroOver)
      hero.removeEventListener('pointerout', onHeroOut)
      deck.removeEventListener('focusin', schedule)
      deck.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [onShowModal, getCart, pushToCart, openBag])

  return (
    <main>
      <div className="campaignDeck" aria-label="OFFHOUR collections" role="region" ref={deckRef}>
        <section className="hero mix" id="fitCheck" aria-label="Fit Check" dangerouslySetInnerHTML={{ __html: firstView }} />

        <a className="lookPoster lineup" href="?page=outfits" draggable="false" aria-label="Shop Street Royalty outfits" hidden>
          <img className="posterImg" width="1600" height="900" loading="lazy" fetchPriority="low" src="/images/street-royalty.webp" alt="Six models wearing monochrome streetwear and blazers" />
          <h2>STREET ROYALTY</h2>
        </a>

        <a className="lookPoster nightEdit" href="?page=outfits" draggable="false" aria-label="Shop Too Much outfits" hidden>
          <div className="posterStage">
            <svg
              className="posterWord"
              viewBox="0 0 1000 320"
              preserveAspectRatio="none"
              role="img"
              aria-label="TOO MUCH"
            >
              <text
                x="500"
                y="302"
                textAnchor="middle"
                textLength="990"
                lengthAdjust="spacingAndGlyphs"
                fill="#d92623"
                fontFamily="Impact, 'Arial Black', sans-serif"
                fontSize="365"
                letterSpacing="-10"
              >
                TOO MUCH
              </text>
            </svg>
            <img
              className="posterImg" width="1600" height="900" loading="lazy" fetchPriority="low"
              src="/images/too-much.webp?v=4"
              alt="Three models wearing all-black leather, blazer and puffer jackets"
            />
          </div>
        </a>

        <div className="campaignTabs" role="group" aria-label="Choose campaign">
          {['Fit Check', 'Street Royalty', 'Too Much'].map(label => (
            <button key={label} type="button" aria-label={label} />
          ))}
        </div>
      </div>

      <CategoryRail />
      <NewIn stock={stock} member={member} saved={saved} onSaved={onSaved} />
      <HomeEdits stock={stock} member={member} saved={saved} onSaved={onSaved} />
      <CustomerReviews />
    </main>
  )
}





