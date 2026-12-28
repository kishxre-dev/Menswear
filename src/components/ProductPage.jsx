import { flyToBag } from '../lib/flyToBag'
import {ProductRow, SaveProduct} from './HomeEdits'
import { recommendations } from '../data/recommendations'
import './ProductDetails.css'
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import {
  names,
  prices,
  tones,
  cuts,
  descriptions,
  waist,
  sku,
  money,
  dealHTML,
  productGallery,
  wornHTML, flatHTML, link, types, groups, moodItems,
  isBottom,
  getSizes,
  apiPost,
} from '../data/catalog'


export default function ProductPage({ member, saved, onSaved, id, onShowModal, pushToCart, openBag }) {
  const [selected, setSelected] = useState('')
  const [qty, setQty] = useState(1)
  const [warning, setWarning] = useState('')
  const [zoomed, setZoomed] = useState(false)
  const [galleryIdx, setGalleryIdx] = useState(0)
  const [stock, setStock] = useState(null)
  const touchStart = useRef(null)
  const suppressClick = useRef(false)

  const sizeList = getSizes(id)
  const bottom = isBottom(id)
  const gallery = productGallery(id)

  const endSwipe = (event) => {
    if (!touchStart.current || zoomed) return
    const dx = event.changedTouches[0].clientX - touchStart.current.x
    const dy = event.changedTouches[0].clientY - touchStart.current.y
    touchStart.current = null
    if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy)) return
    suppressClick.current = true
    setGalleryIdx(current => Math.max(0, Math.min(gallery.length - 1, current + (dx < 0 ? 1 : -1))))
  }

  useEffect(() => {
    if (!document.querySelector('link[rel="canonical"]')) document.title = names[id] + ' — OFFHOUR'
    apiPost('stock')
      .then((data) => setStock(data.stock))
      .catch(() => {})
  }, [id])

  useEffect(() => {
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.detail>div', { opacity: 0, y: 32, stagger: 0.13, ease: 'power3.out', duration: 0.7, clearProps: 'transform,opacity',
      })
    })
    return () => mm.revert()
  }, [id])

  const isDisabledSize = (s) => {
    if (!stock) return false
    return !stock.some((x) => x.sku === sku(id) && x.size === s && x.qty > 0)
  }

  const allDisabled = stock ? sizeList.every((s) => isDisabledSize(s)) : false
  const availableSizes = stock ? sizeList.filter((s) => !isDisabledSize(s)) : []

  const openGuide = () => {
    if (id === 18) return onShowModal('One size', 'This cap comes in one size.')
    if (bottom) {
      return onShowModal(
        'Waist guide',
        `<p>Sizes are waist measurements in inches. Measure around your usual waistband.</p><p>${waist.join(' / ')}</p>`
      )
    }
    onShowModal(
      'Size guide',
      `<p>Suggested body measurements in inches</p><table><tr><th>Size</th><th>Chest</th></tr>${sizeList
        .map((s, i) => `<tr><td>${s}</td><td>${36 + i * 2} – ${38 + i * 2}</td></tr>`)
        .join('')}</table><p>Measure around the fullest part of your chest. For a looser fit, choose the larger size.</p>`
    )
  }

  const addSelected = async (event) => {
    const button = event.currentTarget
    if (!selected) {
      document.querySelector('.pdp .sizes')?.scrollIntoView({block:'center'})
      setWarning('Choose a size first.')
      return
    }
    const items = Array.from({ length: qty }, () => [id, selected])
    button.disabled = true
    pushToCart(items)
    await flyToBag(items, button).catch(() => {})
    button.disabled = false
    openBag()
  }

  const { pairs, alternatives } = recommendations(id, stock)
  const occasion = Object.entries(moodItems).find(([, ids]) => ids.includes(id))?.[0]
  const facts = [
    ['Category', types[id]], ['Colour', tones[id]], ['Fit / style', cuts[id]],
    ['Occasion', occasion], ['Product code', sku(id)],
    [stock ? 'In stock' : 'Sizes', stock ? availableSizes.join(' · ') || 'Sold out' : sizeList.join(' · ')],
  ]
  const account = {member,saved,onSaved}
  const options = alternatives.filter(i => types[i] === types[id]).slice(0,3)
  return (
    <main className="wrap store pdp">
      <div className="path">
        <a href="?">Home</a> / <a href="?page=shop">Shop all</a> / {names[id]}
      </div>
      <div className="detail">
        <div>
          <div className="photoGrid">
            {gallery.map((g,i)=><button key={i} aria-label={g.label} aria-pressed={zoomed && galleryIdx===i}
              onClick={()=>{setGalleryIdx(i);setZoomed(!zoomed || galleryIdx!==i)}}
              dangerouslySetInnerHTML={{__html:g.html}} />)}
          </div>
          <button
            type="button"
            className={`coverpic${zoomed ? ' zoomed' : ''}`}
            aria-label="Toggle photo zoom"
            aria-pressed={zoomed}
            onTouchStart={event => {
              suppressClick.current = false
              touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }
            }}
            onTouchEnd={endSwipe}
            onTouchCancel={() => { touchStart.current = null }}
            onClick={() => {
              if (suppressClick.current) { suppressClick.current = false; return }
              setZoomed(z => !z)
            }}
            dangerouslySetInnerHTML={{ __html: gallery[galleryIdx]?.html || gallery[0].html }}
          />
          <div className="gallery">
            {gallery.map((g, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={g.label}
                aria-pressed={galleryIdx === idx}
                onClick={() => {
                  setZoomed(false)
                  setGalleryIdx(idx)
                }}
                dangerouslySetInnerHTML={{ __html: g.html }}
              />
            ))}
          </div>
        </div>
        <div className="info">
          <div className="sku">{types[id]} &nbsp; / &nbsp; {sku(id)}</div>
          <div className="nameLine"><h1 className="title">{names[id]}</h1><SaveProduct {...account} i={id}/></div>
          <div className="amount" dangerouslySetInnerHTML={{ __html: dealHTML(id) + money(prices[id]) }} />
          <p>{descriptions[id]}</p>
          <div className="shade">Colour · {tones[id]}</div>
          {options.length>0 && <nav className="styles" aria-label="More styles in this category">
            {[id,...options].map(i=><a key={i} href={link(i)} title={names[i]} aria-label={names[i]} aria-current={i===id?'page':undefined} dangerouslySetInnerHTML={{__html:wornHTML(i)}}/>)}
          </nav>}
          <div className="line">
            <b>{bottom ? 'Waist (inches)' : 'Select size'}</b>
            <button type="button" onClick={openGuide}>
              Size guide
            </button>
          </div>
          <div className="sizes">
            {sizeList.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={selected === s}
                disabled={isDisabledSize(s)}
                onClick={() => {
                  setSelected(s)
                  setWarning('')
                }}
              >
                {s}
              </button>
            ))}
          </div>
          <p className="fitNote">Fit · {cuts[id]}</p>
          <div className="purchase">
            <div className="step">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
              >
                −
              </button>
              <span id="amount">{qty}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQty((q) => Math.min(10, q + 1))}
              >
                +
              </button>
            </div>
            <button type="button" className="pill" id="add" disabled={allDisabled} onClick={addSelected}>
              {allDisabled ? 'Sold out' : selected ? 'Add to bag · '+money(prices[id] * qty) : 'Select a size'}
            </button>
          </div>
          <div id="warning" role="alert">
            {warning}
          </div>
          <details className="dispatch">
            <summary>Delivery &amp; orders</summary>
            <p>Free delivery across India. Enter your address at checkout and track delivery in <a href="?page=orders">My orders</a>.</p>
          </details>
          <details>
            <summary>Fit &amp; care</summary>
            <p>{id === 18 ? 'One size. Spot clean gently and let the cap dry in its natural shape.' :
              bottom ? 'Measure around your usual waistband in inches. Compare with the waist of a pair that fits you well.' :
              groups.Bottomwear.includes(types[id]) ? 'Compare the waistband and leg length with a pair you wear regularly.' :
              'Measure around the fullest part of your chest. For layering, allow room for a base layer.'}</p>
            <p>Follow the care label for washing and drying. Keep dark colours separate and avoid direct heat on prints or embroidery.</p>
          </details>
        </div>
      </div>
      {!!alternatives.length && <ProductRow {...account} products={alternatives} heading="More styles" sectionId="similar"/>}
      <section className="spread">
        <div dangerouslySetInnerHTML={{__html:flatHTML(id)}}/>
        <div><small>The details</small><h2>{cuts[id]}</h2>
          <dl className="productFacts">
              {facts.filter(([, value]) => value).map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
        </div>
      </section>
      {!!pairs.length && <ProductRow {...account} products={pairs} heading="Wear it with" sectionId="pairing"/>}
    </main>
  )
}
