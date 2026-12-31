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
  customMetaMap,
} from '../data/catalog'
import { ATTRIBUTE_DEFINITIONS, getCategoryAttributes } from '../data/categoryConfig'
import { skuWithColour } from '../data/variantCode.mjs'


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
  const meta = customMetaMap.get(id)
  const rawGalleryKeys = meta?.colorGalleries ? Object.keys(meta.colorGalleries) : []
  const primaryColor = meta?.color || meta?.colors?.[0] || tones[id] || colors[id] || ''
  const orderedColors = [
    ...(primaryColor ? [primaryColor] : []),
    ...(Array.isArray(meta?.colors) ? meta.colors : []),
  ]
  const colorGalleryKeys = [
    ...orderedColors
      .map((c) => rawGalleryKeys.find((k) => k.toLowerCase() === String(c).toLowerCase()))
      .filter(Boolean),
    ...rawGalleryKeys,
  ].filter((k, idx, arr) => arr.indexOf(k) === idx)
  const [selectedColor, setSelectedColor] = useState('')
  const activeColor = selectedColor && meta?.colorGalleries?.[selectedColor] ? selectedColor : colorGalleryKeys[0] || ''
  const activeColourLabel = activeColor || tones[id]
  const activeSku =
    (activeColor && meta?.colorSkus?.[activeColor]) ||
    (colorGalleryKeys.length > 1 && activeColor ? skuWithColour(id, activeColor) : sku(id))
  const baseHeading = productHeading(id)
  const displayHeading =
    colorGalleryKeys.length > 1 && activeColor
      ? baseHeading.includes(' \u2013 ')
        ? baseHeading.replace(/ \u2013 .*$/, ' \u2013 ' + activeColor)
        : baseHeading + ' \u2013 ' + activeColor
      : baseHeading
  const activeGalleryList = activeColor && meta?.colorGalleries?.[activeColor]?.length ? meta.colorGalleries[activeColor] : null
  const spreadFront = activeGalleryList
    ? activeGalleryList.find((g) => g.slot === 'front') || activeGalleryList[0]
    : null
  const spreadImageHTML = spreadFront
    ? `<div class="photo galleryPhoto" role="img" aria-label="${names[id]} ${activeColourLabel}" style="background:url(${spreadFront.url}) center/cover no-repeat #e1dfdd"></div>`
    : flatHTML(id)

  const gallery =
    activeGalleryList
      ? activeGalleryList.map((g) => ({
          label: g.label || 'Photo',
          html: `<div class="photo galleryPhoto" role="img" aria-label="${names[id]} ${activeColor} ${g.label || ''}" style="background:url(${g.url}) center/cover no-repeat #e1dfdd"></div>`,
        }))
      : productGallery(id)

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
    setSelectedColor('')
    setGalleryIdx(0)
    setZoomed(false)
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
    const items = Array.from({ length: qty }, () => colorGalleryKeys.length > 1 ? [id, selected, activeColor] : [id, selected])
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
  const savedAttrs = meta?.attributes && Object.keys(meta.attributes).length > 0 ? meta.attributes : null

  const highlights = []
  const specRows = []

  if (savedAttrs) {
    if (meta.brand) specRows.push(['Brand', meta.brand])
    const sizeText = selected || sizeList.join(' · ')
    if (sizeText) specRows.push(['Size', sizeText])

    const orderedKeys = getCategoryAttributes(types[id])
    for (const key of orderedKeys) {
      if (key === 'suitableFor') {
        const colVal = activeColourLabel || savedAttrs.colour || tones[id]
        if (colVal) specRows.push(['Colour', colVal])
      }
      const val = key === 'colour' ? activeColourLabel : savedAttrs[key]
      const label = ATTRIBUTE_DEFINITIONS[key]?.label
      if (val && label) {
        specRows.push([label, val])
        if (key !== 'packOf' && key !== 'netQuantity' && highlights.length < 6) {
          highlights.push([label, val])
        }
      }
    }
    if (!orderedKeys.includes('suitableFor')) {
      const colVal = activeColourLabel || savedAttrs.colour || tones[id]
      if (colVal) specRows.push(['Colour', colVal])
    }
    if (!highlights.some(([l]) => l === 'Colour') && (activeColourLabel || savedAttrs.colour || tones[id])) {
      highlights.push(['Colour', activeColourLabel || savedAttrs.colour || tones[id]])
    }
  } else {
    highlights.push(
      ['Pack of', '1'],
      ['Fabric', fabric],
      [lowerBody ? 'Length' : 'Sleeve', sleeveOrFit],
      ['Pattern', pattern],
      [lowerBody ? 'Rise' : 'Collar', collarOrRise],
      ['Colour', activeColourLabel]
    )
    specRows.push(
      ['Brand', meta?.brand || 'OFFHOUR'],
      ['Size', selected || sizeList.join(' · ')],
      ['Pack of', '1'],
      ['Fit', cuts[id]],
      ['Fabric', fabric],
      [lowerBody ? 'Length' : 'Sleeve', sleeveOrFit],
      ['Pattern', pattern],
      [lowerBody ? 'Rise' : 'Collar', collarOrRise],
      ['Fabric Care', id === 18 ? 'Spot Clean Only' : 'Gentle Machine Wash'],
      ['Colour', activeColourLabel],
      ['Suitable For', occasion || 'Everyday Wear']
    )
  }
  const facts = [
    ['Category', types[id]], ['Colour', activeColourLabel], ['Fit / style', cuts[id]],
    ['Occasion', occasion], ['Product code', activeSku],
    [stock ? 'In stock' : 'Sizes', stock ? availableSizes.join(' · ') || 'Sold out' : sizeList.join(' · ')],
  ]
  const account = {member,saved,onSaved,stock}
  const variants = colourVariants(id)
  return (
    <main className="wrap store pdp">
      <div className="path">
        <a href="?">Home</a> / <a href="?page=shop">Shop all</a> / {displayHeading}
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
          <div className="sku">{types[id]}{meta?.subcategory ? ` · ${meta.subcategory}` : ''} &nbsp; / &nbsp; {activeSku}</div>
          <div className="nameLine"><h1 className="title">{displayHeading}</h1><SaveProduct {...account} i={id}/></div>
          <div className="amount" dangerouslySetInnerHTML={{ __html: dealHTML(id) + money(prices[id]) }} />
          <p>{descriptions[id]}</p>
          <div className="shade" aria-live="polite">{activeColor || tones[id]}</div>
          {variants.length > 1 && (
            <div className="productColours" role="group" aria-label="Product colour">
              {variants.map(i => (
                <a key={i} href={i === id ? undefined : link(i)}
                  title={tones[i]} aria-label={tones[i]}
                  aria-current={i === id ? 'page' : undefined}>
                  <span style={{ backgroundColor: swatches[tones[i]] || swatches[colors[i]] || colors[i] }} />
                </a>
              ))}
            </div>
          )}
          {colorGalleryKeys.length > 1 && (
            <div className="productColours" role="group" aria-label="Product colour">
              {colorGalleryKeys.map((c) => {
                const matchKey = Object.keys(swatches).find((k) => k.toLowerCase() === c.toLowerCase())
                const dotColor = (matchKey ? swatches[matchKey] : '') || c
                return (
                  <button
                    key={c}
                    type="button"
                    title={c}
                    aria-label={c}
                    aria-pressed={activeColor === c}
                    onClick={() => {
                      setSelectedColor(c)
                      setGalleryIdx(0)
                      setZoomed(false)
                    }}
                  >
                    <span style={{ backgroundColor: dotColor }} />
                  </button>
                )
              })}
            </div>
          )}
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
                {meta?.detailDescription ? (
                  <p>{meta.detailDescription}</p>
                ) : (
                  <p>Cut in a {cuts[id].toLowerCase()} silhouette in {tones[id].toLowerCase()}, crafted from {fabric.toLowerCase()} for everyday wear.</p>
                )}
              </div>
            )}

            {detailTab === 'mfr' && (
              <div className="pdpTabBody">
                <dl className="pdpKvGrid">
                  <div>
                    <dt>Generic Name</dt>
                    <dd>{meta?.manufacturerInfo?.genericName || genericName}</dd>
                  </div>
                  <div>
                    <dt>Country of Origin</dt>
                    <dd>India, Tamilnadu</dd>
                  </div>
                  <div className="full">
                    <dt>Name and address of the Manufacturer</dt>
                    <dd>{meta?.manufacturerInfo?.manufacturer || 'OFFHOUR APPAREL STUDIO, CHENNAI, INDIA'}</dd>
                  </div>
                  <div className="full">
                    <dt>Name and address of the Packer</dt>
                    <dd>{meta?.manufacturerInfo?.packer || 'OFFHOUR APPAREL STUDIO, CHENNAI, INDIA'}</dd>
                  </div>
                </dl>
              </div>
            )}
          </details>
          <details>
            <summary>Fit &amp; care</summary>
            {meta?.fitCare ? (
              meta.fitCare.split('\n').filter(Boolean).map((line, idx) => <p key={idx}>{line}</p>)
            ) : (
              <>
                <p>{id === 18 ? 'One size. Spot clean gently and let the cap dry in its natural shape.' :
                  bottom ? 'Measure around your usual waistband in inches. Compare with the waist of a pair that fits you well.' :
                  lowerBody ? 'Compare the waistband and leg length with a pair you wear regularly.' :
                  'Measure around the fullest part of your chest. For layering, allow room for a base layer.'}</p>
                <p>Follow the care label for washing and drying. Keep dark colours separate and avoid direct heat on prints or embroidery.</p>
              </>
            )}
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
        <div dangerouslySetInnerHTML={{__html:spreadImageHTML}}/>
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
