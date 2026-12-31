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
  isColourVariant,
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
    .filter((i) => scope === 'Wishlist' || !isColourVariant(i))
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
  const [mobile, setMobile] = useState(!panelOpen)
  const sheet = useRef(null)
  const filterCount = selectedSizes.length + selectedColors.length + selectedTypes.length +
    Number(onlyReady) + Number(onlySale)

  useEffect(() => {
    if (!document.querySelector('link[rel="canonical"]')) document.title = title + ' — OFFHOUR'
  }, [title])

  useEffect(() => {
    const mq = window.matchMedia('(max-width:760px)')
    const onChange = () => {
      sheet.current?.close()
      setMobile(mq.matches)
      setPanelOpen(!mq.matches)
    }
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
      window.storeDialog.wishlistError(err)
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
        <div className="filterPanel">
          {!mobile && (
            <button className="filterHeading" type="button" aria-expanded={panelOpen}
              onClick={() => setPanelOpen(!panelOpen)}>
              {panelOpen ? '−' : '+'} Filters
            </button>
          )}
          <dialog ref={sheet} className="refine filterSheet" open={!mobile && panelOpen}
            aria-label="Filters" onClick={event => {
              if (mobile && event.target === event.currentTarget &&
                  event.clientY < event.currentTarget.getBoundingClientRect().top) sheet.current.close()
            }}>
          {mobile && <header className="filterHeader">
            <h2>Filters</h2>
            <button type="button" aria-label="Close filters" onClick={() => sheet.current.close()}>×</button>
          </header>}
          <form id="shopFilters"
            onReset={() => {
              setSelectedSizes([])
              setSelectedColors([])
              setSelectedTypes([])
              setOnlyReady(false)
              setOnlySale(false)
            }}
          >
            {!mobile && <button type="reset">Clear all</button>}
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
          {mobile && <div className="filterActions">
            <button type="reset" form="shopFilters" disabled={!filterCount}>Clear all</button>
            <button type="button" onClick={() => sheet.current.close()}>
              Show {list.length} product{list.length === 1 ? '' : 's'}
            </button>
          </div>}
          </dialog>
        </div>
        <section>
          <div className="catalogTop">
            <h1>{title}</h1>
            <span aria-live="polite">
              ({list.length} product{list.length === 1 ? '' : 's'})
            </span>
            <div className="catalogActions">
              {mobile && (
                <button className="filterTrigger" type="button" aria-haspopup="dialog"
                  onClick={() => sheet.current.showModal()}>
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                    <path d="M1 6h4m4 0h8M1 12h8m4 0h4" stroke="currentColor" strokeWidth="1.5"/>
                    <circle cx="7" cy="6" r="2" fill="none" stroke="currentColor"/>
                    <circle cx="11" cy="12" r="2" fill="none" stroke="currentColor"/>
                  </svg>
                  Filters{filterCount > 0 && ' (' + filterCount + ')'}
                </button>
              )}
              <ProductSort key={String(mobile)} mobile={mobile} value={sortIdx} onChange={setSortIdx} />
            </div>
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

                const renderCard = (i) => {
                  const soldOut = stock?.[i]?.length === 0
                  return (
                  <article key={i} data-sold-out={soldOut}>
                    <a href={link(i)}>
                      <div className="pack">
                        <span dangerouslySetInnerHTML={{ __html: productImages[i] || (i >= 20 && i <= 25) ? cardModelHTML(i) : flatHTML(i) }} />
                        {soldOut && <small className="soldBadge">Sold out</small>}
                      </div>
                    </a>
                    {!soldOut && <button
                      type="button"
                      data-like={i}
                      aria-label={'Save ' + names[i]}
                      aria-pressed={saved.has(i)}
                      onClick={(e) => handleLike(e, i)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                      </svg>
                    </button>}
                    <div className="cardMeta">
                      <div className="cardInfo">
                        <a href={link(i)} className="cardTitle">
                          {names[i]}
                          {tones[i] && !names[i].toLowerCase().includes(tones[i].toLowerCase()) && (
                            <span> // {tones[i]}</span>
                          )}
                        </a>
                        <span className="cardPrice">
                          <strong className={sale(i) ? 'sale' : ''}>{money(prices[i])}</strong>{' '}
                          {sale(i) && <s>{money(mrp[i])}</s>}
                        </span>
                      </div>
                      {!soldOut && <button
                        type="button"
                        className="cardAdd"
                        aria-label={'Add ' + names[i]}
                        onClick={() => window.pick?.(i)}
                      >
                        +
                      </button>}
                    </div>
                  </article>
                  )
                }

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


const sortOptions = ['Featured', 'Price low to high', 'Price high to low']

function ProductSort({ value, onChange, mobile }) {
  const sortSheet = useRef(null)
  const [open, setOpen] = useState(false)
  const container = useRef(null)
  const trigger = useRef(null)
  const options = useRef(null)

  useEffect(() => {
    if (!open || mobile) return
    options.current.children[value].focus()
    function dismiss(event) {
      if (!container.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open, value, mobile])

  function close() {
    if (mobile) return sortSheet.current.close()
    setOpen(false)
    trigger.current.focus()
  }

  function handleKey(event) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      close()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (!open) {
      setOpen(true)
      return
    }
    const buttons = Array.from(options.current.children)
    const index = buttons.indexOf(document.activeElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    let next = (index + step + buttons.length) % buttons.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = buttons.length - 1
    buttons[next].focus()
  }

  const choices = (
    <div id="sortOptions" ref={options} hidden={!mobile && !open} role="group" aria-label="Sort products">
      {sortOptions.map((label, index) => (
        <button type="button" key={label} aria-pressed={index === value}
          onClick={() => {
            onChange(index)
            close()
          }}>
          {label}
          {index === value && <span aria-hidden="true">&#10003;</span>}
        </button>
      ))}
    </div>
  )

  return (
    <div className="productSort" ref={container} onKeyDown={mobile ? undefined : handleKey}
      onBlur={event => {
        if (!mobile && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}>
      <button type="button" ref={trigger} id="sort" aria-expanded={open}
        aria-controls="sortOptions" aria-label={'Sort products, ' + sortOptions[value]}
        aria-haspopup={mobile ? 'dialog' : undefined}
        onClick={() => {
          if (mobile) sortSheet.current.showModal()
          setOpen(!open)
        }}>
        {sortOptions[value]}
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {mobile ? (
        <dialog className="filterSheet sortSheet" ref={sortSheet} aria-labelledby="sortTitle"
          onClose={() => setOpen(false)}
          onClick={event => {
            if (event.target === event.currentTarget && event.clientY < event.currentTarget.getBoundingClientRect().top) close()
          }}>
          <header className="filterHeader">
            <h2 id="sortTitle">Sort by</h2>
            <button type="button" aria-label="Close sorting" onClick={close}>×</button>
          </header>
          {choices}
        </dialog>
      ) : choices}
    </div>
  )
}
