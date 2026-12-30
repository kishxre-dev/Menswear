import { flyToBag } from '../lib/flyToBag'
import {ProductRow, SaveProduct} from './HomeEdits'
import { recommendations } from '../data/recommendations'
import './ProductDetails.css'
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import {
  names, slug, removedProducts,
  prices,
  tones,
  cuts,
  descriptions,
  waist,
  sku,
  money,
  dealHTML,
  productGallery,
  colourVariants, productHeading, colors, swatches, flatHTML, link, types, groups, moodItems,
  isBottom,
  getSizes,
  apiPost,
} from '../data/catalog'


const historyKey = 'offhour.recentlyViewed.v1'

const recentLimit = 6
let sessionHistory = []

function readViewedProducts(id) {
  let stored = sessionHistory
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey) || '[]')
    if (Array.isArray(saved)) stored = saved
  } catch {
    // Keep session history when browser storage is blocked.
  }
  const available = new Map()
  names.forEach((name, i) => {
    if (name && i !== id && !removedProducts.has(i)) available.set(slug(i), i)
  })
  return [...new Set(stored)].filter(key => available.has(key)).slice(0, recentLimit).map(key => available.get(key))
}

function RecentlyViewed({ id, ...account }) {
  const [products] = useState(() => readViewedProducts(id))

  useEffect(() => {
    sessionHistory = [id, ...products].slice(0, recentLimit + 1).map(slug)
    try {
      localStorage.setItem(historyKey, JSON.stringify(sessionHistory))
    } catch {
      // Continue with the in-memory list if storage is unavailable.
    }
  }, [id, products])

  // On the first visit the current item is the only genuine view.
  return (
    <ProductRow {...account} products={products.length ? products : [id]}
      heading="Recently Viewed" sectionId="recent" carousel />
  )
}

export default function ProductPage({ member, saved, onSaved, id, onShowModal, pushToCart, openBag }) {
  const [selected, setSelected] = useState('')
  const [qty, setQty] = useState(1)
  const [warning, setWarning] = useState('')
  const [zoomed, setZoomed] = useState(false)
  const [galleryIdx, setGalleryIdx] = useState(0)
  const [detailTab, setDetailTab] = useState('specs')
  const [stock, setStock] = useState(null)
  const touchStart = useRef(null)
  const suppressClick = useRef(false)

  const sizeList = getSizes(id)
  const bottom = isBottom(id)
  const vest = types[id] === 'Inners' && !bottom
  const lowerBody = bottom || (!vest && groups.Bottomwear.includes(types[id]))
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
  const fullText = `${names[id]} ${types[id]} ${tones[id]} ${cuts[id]} ${descriptions[id]}`.toLowerCase()
  const fabric = vest ? 'Ribbed cotton' : fullText.includes('linen')
    ? '100% Linen'
    : fullText.includes('corduroy')
      ? 'Cotton Corduroy'
      : fullText.includes('denim')
        ? 'Cotton Denim'
        : fullText.includes('flannel')
          ? 'Brushed Cotton'
          : fullText.includes('knit')
            ? 'Cotton Knit'
            : ['Hoodies', 'Sweatshirts'].includes(types[id])
              ? 'Cotton Fleece'
              : 'Cotton Blend'
  const pattern = fullText.includes('check')
    ? 'Checkered'
    : fullText.includes('stripe')
      ? 'Striped'
      : fullText.includes('graphic') || fullText.includes('print') || fullText.includes('embroid')
        ? 'Graphic'
        : fullText.includes('textured') || fullText.includes('corduroy')
          ? 'Textured'
          : 'Solid'
  const sleeveOrFit = vest ? 'Sleeveless' : id === 18
    ? 'Standard'
    : lowerBody
      ? (types[id] === 'Inners' ? 'Mid-thigh' : 'Full Length')
      : fullText.includes('short sleeve') || fullText.includes('short-sleeve') || types[id] === 'T-shirts'
        ? 'Half Sleeve'
        : 'Full Sleeve'
  const collarOrRise = vest ? 'Scoop neck' : id === 18
    ? 'Curved Peak'
    : lowerBody
      ? 'Mid Rise'
      : types[id] === 'Hoodies'
        ? 'Hooded'
        : fullText.includes('camp')
          ? 'Camp Collar'
          : fullText.includes('button-down') || fullText.includes('oxford')
            ? 'Button-Down'
            : fullText.includes('crew') || types[id] === 'T-shirts' || types[id] === 'Sweatshirts'
              ? 'Crew Neck'
              : 'Spread'
  const genericName = vest ? 'Vest' : types[id] === 'Inners' ? 'Boxer briefs' : types[id] === 'Accessories' ? 'Cap' : types[id].replace(/s$/, '')
  const highlights = [
    ['Pack of', '1'],
    ['Fabric', fabric],
    [lowerBody ? 'Length' : 'Sleeve', sleeveOrFit],
    ['Pattern', pattern],
    [lowerBody ? 'Rise' : 'Collar', collarOrRise],
    ['Colour', tones[id]],
  ]
  const specRows = [
    ['Brand', 'OFFHOUR'],
    ['Size', selected || sizeList.join(' · ')],
    ['Pack of', '1'],
    ['Style Code', sku(id)],
    ['Fit', cuts[id]],
    ['Fabric', fabric],
    [lowerBody ? 'Length' : 'Sleeve', sleeveOrFit],
    ['Pattern', pattern],
    [lowerBody ? 'Rise' : 'Collar', collarOrRise],
    ['Fabric Care', id === 18 ? 'Spot Clean Only' : 'Gentle Machine Wash'],
    ['Colour', tones[id]],
    ['Suitable For', occasion || 'Everyday Wear'],
    ['Net Quantity', '1'],
    ['Ideal For', 'Men'],
  ]
  const facts = [
    ['Category', types[id]], ['Colour', tones[id]], ['Fit / style', cuts[id]],
    ['Occasion', occasion], ['Product code', sku(id)],
    [stock ? 'In stock' : 'Sizes', stock ? availableSizes.join(' · ') || 'Sold out' : sizeList.join(' · ')],
  ]
  const account = {member,saved,onSaved}
  const variants = colourVariants(id)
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
          <div className="nameLine"><h1 className="title">{productHeading(id)}</h1><SaveProduct {...account} i={id}/></div>
          <div className="amount" dangerouslySetInnerHTML={{ __html: dealHTML(id) + money(prices[id]) }} />
          <p>{descriptions[id]}</p>
          <div className="shade" aria-live="polite">{tones[id]}</div>
          <div className="productColours" role="group" aria-label="Product colour">
            {variants.map(i => (
              <a key={i} href={i === id ? undefined : link(i)}
                title={tones[i]} aria-label={tones[i]}
                aria-current={i === id ? 'page' : undefined}>
                <span style={{ backgroundColor: swatches[tones[i]] || swatches[colors[i]] || colors[i] }} />
              </a>
            ))}
          </div>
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
          <details>
            <summary>All details</summary>
            <div className="pdpDetailTabs" role="tablist" aria-label="Product detail sections">
              {[
                ['specs', 'Specifications'],
                ['desc', 'Description'],
                ['mfr', 'Manufacturer info'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === key}
                  onClick={() => setDetailTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {detailTab === 'specs' && (
              <div className="pdpTabBody">
                <small className="pdpSubHead">General</small>
                <dl className="pdpKvGrid">
                  {specRows.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {detailTab === 'desc' && (
              <div className="pdpTabBody pdpDescBody">
                <p>{descriptions[id]}</p>
                <p>Cut in a {cuts[id].toLowerCase()} silhouette in {tones[id].toLowerCase()}, crafted from {fabric.toLowerCase()} for everyday wear.</p>
              </div>
            )}

            {detailTab === 'mfr' && (
              <div className="pdpTabBody">
                <dl className="pdpKvGrid">
                  <div>
                    <dt>Generic Name</dt>
                    <dd>{genericName}</dd>
                  </div>
                  <div>
                    <dt>Country of Origin</dt>
                    <dd>India</dd>
                  </div>
                  <div className="full">
                    <dt>Name and address of the Manufacturer</dt>
                    <dd>OFFHOUR APPAREL STUDIO, CHENNAI, INDIA</dd>
                  </div>
                  <div className="full">
                    <dt>Name and address of the Packer</dt>
                    <dd>OFFHOUR APPAREL STUDIO, CHENNAI, INDIA</dd>
                  </div>
                </dl>
              </div>
            )}
          </details>
          <details>
            <summary>Fit &amp; care</summary>
            <p>{id === 18 ? 'One size. Spot clean gently and let the cap dry in its natural shape.' :
              bottom ? 'Measure around your usual waistband in inches. Compare with the waist of a pair that fits you well.' :
              lowerBody ? 'Compare the waistband and leg length with a pair you wear regularly.' :
              'Measure around the fullest part of your chest. For layering, allow room for a base layer.'}</p>
            <p>Follow the care label for washing and drying. Keep dark colours separate and avoid direct heat on prints or embroidery.</p>
          </details>
        </div>
      </div>
      <section className="pdpSpecsWrap" aria-label="Product specifications">
        <details className="pdpAccordion" open>
          <summary>Product highlights</summary>
          <dl className="pdpKvGrid">
            {highlights.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </section>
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
      <RecentlyViewed key={id} id={id} {...account} />
    </main>
  )
}
