import { useEffect, useRef, useState } from 'react'
import {
  names,
  prices,
  mrp,
  types,
  tones,
  groups,
  moodItems,
  colors,
  swatches,
  waist,
  getSizes,
  sku,
  money,
  link,
  flatHTML,
  cardModelHTML,
  productImages,
  removedProducts,
  getGuestToken,
} from '../data/catalog'
import { updateWishlist } from '../data/wishlist'

const validCategories = ['Weekly Edit', ...Object.values(groups).flat(), 'Pants', 'Offers', 'Wishlist', 'Topwear']

export default function ShopPage({ params, member, items, onSaved }) {
  const category = params.get('category')
  const scope = validCategories.includes(category) ? category : ''
  const title = scope || 'All men collection'
  const all = names
    .map((_, i) => i)
    .reverse()
    .filter((i) => names[i] && !removedProducts.has(i))
    .sort((a, b) => (a === 36 ? 1 : b === 36 ? -1 : 0))
  const sale = (i) => mrp[i] > prices[i]

  const saved = new Set(items)
  const [stock, setStock] = useState(null)
  const [stockError, setStockError] = useState(false)
  const [sortIdx, setSortIdx] = useState(0)
  const [selectedSizes, setSelectedSizes] = useState([])
  const [selectedColors, setSelectedColors] = useState([])
  const [selectedTypes, setSelectedTypes] = useState([])
  const [onlyReady, setOnlyReady] = useState(false)
  const [onlySale, setOnlySale] = useState(false)
  const [panelOpen, setPanelOpen] = useState(() => !window.matchMedia('(max-width:760px)').matches)
  const formRef = useRef(null)

  useEffect(() => {
    if (!document.querySelector('link[rel="canonical"]')) document.title = title + ' — OFFHOUR'
  }, [title])

  useEffect(() => {
    const mq = window.matchMedia('(max-width:760px)')
    const onChange = () => setPanelOpen(!mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    fetch('/api/stock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: getGuestToken() }),
    })
      .then((r) => r.json())
      .then((data) => {
        setStock(names.map((_, i) => data.stock.filter((x) => x.sku === sku(i) && x.qty > 0).map((x) => x.size)))
      })
      .catch(() => setStockError(true))
  }, [scope, member?.logged])


  if (scope === 'Wishlist' && !saved.size) {
    return (
      <main className="wrap store catalogue">
        <section className="noPieces">
          <div aria-hidden="true" className="clockArt wish" />
          <h2>Your wishlist is empty</h2>
          <p>Tap the heart on a piece to save it here.</p>
          <a href="?page=shop">Continue shopping →</a>
        </section>
      </main>
    )
  }

  const matchesScope = (i) =>
    !scope ||
    types[i] === scope ||
    moodItems[scope]?.includes(i) ||
    (scope === 'Pants' && groups.Bottomwear.includes(types[i])) ||
    (scope === 'Topwear' && groups.Topwear.includes(types[i])) ||
    (scope === 'Offers' && sale(i)) ||
    (scope === 'Wishlist' && saved.has(i))

  const base = all.filter(matchesScope)

  const list = base
    .filter((i) => {
      if (selectedTypes.length && !selectedTypes.includes(types[i])) return false
      if (selectedColors.length && !selectedColors.includes(colors[i])) return false
      if (onlySale && !sale(i)) return false
      if (selectedSizes.length || onlyReady) {
        if (!stock) return false
        return stock[i].some((s) => !selectedSizes.length || selectedSizes.includes(s))
      }
      return true
    })
    .slice()

  if (sortIdx) {
    list.sort((a, b) => (prices[a] - prices[b]) * (sortIdx === 1 ? 1 : -1))
  }

  const catalogSizes = new Set(base.flatMap(i => getSizes(i)))
  const sizeOptions = [...new Set(['S', 'M', 'L', 'XL', 'XXL', ...waist, 'One size', ...catalogSizes])]
    .filter(size => catalogSizes.has(size))

  const toggleArr = (arr, setter, val) => {
    setter(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val])
  }

  const handleLike = async (e, i) => {
    const btn = e.currentTarget
    btn.disabled = true
    try {
      onSaved(await updateWishlist(member, i, !saved.has(i)))
    } catch (err) {
      alert(err.message)
    } finally {
      btn.disabled = false
    }
  }

  const colorOptions = [...new Set(base.map((i) => colors[i]))].sort()
  const typeOptions = [...new Set(base.map((i) => types[i]))].sort()

  return (
    <main className="wrap store catalogue">
      <div className="path">
        <a href="?">Home</a> /{' '}
        {scope && (
          <>
            <a href="?page=shop">All collections</a> /{' '}
          </>
        )}
        {title}
      </div>
      <div className="browse">
        <details
          className="refine"
          open={panelOpen}
          onToggle={(e) => setPanelOpen(e.currentTarget.open)}
        >
          <summary>Filters</summary>
          <form
            ref={formRef}
            onReset={() => {
              setSelectedSizes([])
              setSelectedColors([])
              setSelectedTypes([])
              setOnlyReady(false)
              setOnlySale(false)
            }}
          >
            <button type="reset">Clear all</button>
            <fieldset>
              <legend>Availability</legend>
              <label>
                <input
                  type="checkbox"
                  name="ready"
                  disabled={!stock}
                  checked={onlyReady}
                  onChange={(e) => setOnlyReady(e.target.checked)}
                />
                In stock
              </label>
              <label>
                <input
                  type="checkbox"
                  name="sale"
                  checked={onlySale}
                  onChange={(e) => setOnlySale(e.target.checked)}
                />
                On sale
              </label>
            </fieldset>
            <fieldset>
              <legend>Size</legend>
              <div className="sizePick" aria-busy={!stock && !stockError}>
                {sizeOptions.map(s => (
                  <label key={s}>
                    <input
                      type="checkbox"
                      name="Size"
                      value={s}
                      disabled={!stock || !base.some(i => stock[i].includes(s))}
                      checked={selectedSizes.includes(s)}
                      onChange={() => toggleArr(selectedSizes, setSelectedSizes, s)}
                    />
                    <span>{s}</span>
                  </label>
                ))}
              </div>
              {stockError && <small role="status">Sizes unavailable</small>}
            </fieldset>
            <fieldset>
              <legend>Colour</legend>
              {colorOptions.map((v) => (
                <label key={v}>
                  <input
                    type="checkbox"
                    name="Colour"
                    value={v}
                    checked={selectedColors.includes(v)}
                    onChange={() => toggleArr(selectedColors, setSelectedColors, v)}
                  />
                  <i style={{ background: swatches[v] || v }} />
                  {v}
                  <small>{base.filter((i) => colors[i] === v).length}</small>
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Category</legend>
              {typeOptions.map((v) => (
                <label key={v}>
                  <input
                    type="checkbox"
                    name="Category"
                    value={v}
                    checked={selectedTypes.includes(v)}
                    onChange={() => toggleArr(selectedTypes, setSelectedTypes, v)}
                  />
                  {v}
                  <small>{base.filter((i) => types[i] === v).length}</small>
                </label>
              ))}
            </fieldset>
          </form>
        </details>
        <section>
          <div className="catalogTop">
            <h1>{title}</h1>
            <span aria-live="polite">
              ({list.length} product{list.length === 1 ? '' : 's'})
            </span>
            <select
              aria-label="Sort products"
              id="sort"
              value={sortIdx}
              onChange={(e) => setSortIdx(e.target.selectedIndex)}
            >
              <option>Featured</option>
              <option>Price low to high</option>
              <option>Price high to low</option>
            </select>
          </div>
          <div className="items">
            {list.length > 0 ? (
              (() => {
                const promoIdx = 32
                const showPromo =
                  (!scope || scope === 'Topwear' || scope === 'Jackets' || scope === 'Weekly Edit') &&
                  !removedProducts.has(promoIdx) &&
                  Boolean(productImages[promoIdx]?.model?.[0])
                const splitAt = list.length > 8 ? 8 : 4
                const firstBatch = showPromo ? list.slice(0, splitAt) : list
                const secondBatch = showPromo ? list.slice(splitAt) : []

                const renderCard = (i) => (
                  <article key={i}>
                    <a href={link(i)}>
                      <div className="pack">
                        <span dangerouslySetInnerHTML={{ __html: productImages[i] || (i >= 20 && i <= 25) ? cardModelHTML(i) : flatHTML(i) }} />
                        {stock && !stock[i].length ? <em>Sold out</em> : null}
                      </div>
                    </a>
                    <button
                      type="button"
                      data-like={i}
                      aria-label={'Save ' + names[i]}
                      aria-pressed={saved.has(i)}
                      onClick={(e) => handleLike(e, i)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                      </svg>
                    </button>
                    <div className="cardMeta">
                      <div className="cardInfo">
                        <a href={link(i)} className="cardTitle">
                          {names[i]} // {tones[i]}
                        </a>
                        <span className="cardPrice">
                          <strong className={sale(i) ? 'sale' : ''}>{money(prices[i])}</strong>{' '}
                          {sale(i) && <s>{money(mrp[i])}</s>}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="cardAdd"
                        aria-label={'Add ' + names[i]}
                        onClick={() => window.pick?.(i)}
                      >
                        +
                      </button>
                    </div>
                  </article>
                )

                return (
                  <>
                    {firstBatch.map(renderCard)}
                    {showPromo && (
                      <aside className="shopPromoBanner" aria-label="Featured drop">
                        <div className="shopPromoMedia">
                          <img src={productImages[promoIdx].model[0]} alt={names[promoIdx]} />
                        </div>
                        <div className="shopPromoBody">
                          <p className="shopPromoEyebrow">Back in stock</p>
                          <h2>{names[promoIdx]}</h2>
                          <p className="shopPromoSub">Heavyweight cotton twill, {money(prices[promoIdx])}.</p>
                          <a href={link(promoIdx)}>Shop the jacket</a>
                        </div>
                      </aside>
                    )}
                    {secondBatch.map(renderCard)}
                  </>
                )
              })()
            ) : (
              <p>
                No pieces here yet. <a href="?page=shop">All collections</a>
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}

