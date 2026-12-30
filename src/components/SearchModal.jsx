import { useEffect, useRef, useState } from 'react'
import { getSizes, names, prices, types, tones, cuts, sku, money, link, cardModelHTML, removedProducts } from '../data/catalog'
import './SearchModal.css'

const sortLabels = {
  new: 'Newest first',
  low: 'Price low to high',
  high: 'Price high to low',
  frequent: 'Frequently ordered',
  trending: 'Trending',
}

const suggestions = ['Linen Hoodie', 'Shirts', 'Jeans', 'Cargos', 'Bomber', 'Joggers']
const clean = text => text.toLowerCase().replace(/\bt[\s-]+shirts?\b/g, 'tshirts').replace(/[-–]/g, '').trim()

export default function SearchModal({ dialogRef }) {
  const [sort, setSort] = useState('new')
  const [rankings, setRankings] = useState(null)
  const ranked = sort === 'frequent' || sort === 'trending'

  useEffect(() => {
    if (!ranked) return
    const controller = new AbortController()
    setRankings(null)
    fetch('/api/search-rankings', { signal: controller.signal })
      .then(response => response.ok ? response.json() : {})
      .then(data => { if (!controller.signal.aborted) setRankings(data) })
      .catch(() => { if (!controller.signal.aborted) setRankings({}) })
    return () => controller.abort()
  }, [ranked])

  const [filters, setFilters] = useState({})
  const [expanded, setExpanded] = useState(false)
  const count = Object.values(filters).flat().length
  const dropdown = useRef(null)
  useEffect(() => {
    const menu = dropdown.current
    const dismiss = event => {
      if (!menu.contains(event.target)) menu.open = false
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [])

  const input = useRef(null)
  const results = useRef(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    function reset() {
      dropdown.current.open = false
      setFilters({})
      setExpanded(false)
      setSort('new')
      setQuery('')
      results.current.scrollTop = 0
      input.current.focus()
    }
    dialog.addEventListener('oh:search-reset', reset)
    return () => dialog.removeEventListener('oh:search-reset', reset)
  }, [dialogRef])

  useEffect(() => {
    results.current.scrollTop = 0
  }, [query, sort])

  const products = [...names.keys()].reverse().filter(i =>
    names[i] && clean(names[i]) !== 'demo' && !removedProducts.has(i)
  )
  const words = clean(query).split(/\s+/).filter(Boolean)
  const hits = query.trim() ? (words.length ? products.filter(i => {
    const tokens = clean([names[i], types[i], tones[i], cuts[i], sku(i)].join(' ')).split(/\s+/)
    return words.every(word => tokens.some(token => token.startsWith(word)))
  }) : []) : products
  const fields = {
    Category: i => [types[i]],
    Size: getSizes,
    Colour: i => [tones[i]],
    Price: i => [prices[i] < 1000 ? 'Under ₹1,000' : prices[i] < 2000 ? '₹1,000 – ₹1,999' : '₹2,000 and above'],
  }
  const matches = hits.filter(i => Object.entries(fields).every(([key, values]) =>
    !filters[key]?.length || values(i).some(value => filters[key].includes(value))
  ))
  function toggle(key, value) {
    const current = filters[key] || []
    setFilters({ ...filters, [key]: current.includes(value) ? current.filter(v => v !== value) : [...current, value] })
  }
  const order = rankings?.[sort]
  const ranks = new Map(Array.isArray(order) ? order.map((id, index) => [id, index]) : [])
  if (sort === 'low') matches.sort((a, b) => prices[a] - prices[b])
  if (sort === 'high') matches.sort((a, b) => prices[b] - prices[a])
  if (ranked) matches.sort((a, b) => (ranks.get(a) ?? ranks.size) - (ranks.get(b) ?? ranks.size))
  const suggest = !query.trim() && !count && sort === 'new'
  const found = suggest ? matches.slice(0, 8) : matches

  function handleKey(event) {
    if (event.nativeEvent.isComposing) return
    const first = results.current.querySelector('a')
    if (event.key === 'Enter' && query.trim()) first?.click()
    if (event.key === 'ArrowDown' && first) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <dialog ref={dialogRef} id="finder" aria-label="Search store">
          <button className="searchClose" type="button" aria-label="Close search" onClick={() => dialogRef.current.close()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19"/></svg>
          </button>
      <div className="searchBar">
        <h2>Find what you’re looking for</h2>
        <div className="searchFrame">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg>
          <input ref={input} type="text" role="searchbox" inputMode="search" enterKeyHint="search" autoFocus autoComplete="off" aria-label="Search products"
            placeholder="Search shirts, hoodies, jeans…"
            value={query} onChange={event => setQuery(event.target.value)} onKeyDown={handleKey} />

        </div>
      </div>
      <div className="searchScroll" ref={results}>
        <div className="searchFrame">
          <div className="searchTerms">
            <b>Trending now</b>
            {suggestions.map(term => (
              <button key={term} type="button" aria-pressed={query === term} onClick={() => setQuery(term)}>{term}</button>
            ))}
          </div>
          <div className="searchSort">
            <h3 role="status">{suggest ? 'You might also like' : found.length + (found.length === 1 ? ' result' : ' results')}</h3>
            <button type="button" className="searchFilterBtn" aria-expanded={expanded} aria-controls="searchFilters" onClick={() => setExpanded(!expanded)}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" strokeWidth="1.6" aria-hidden="true"><path d="M2 7h4m5 0h11M2 17h11m5 0h4"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></svg>
              Filters{count ? ' (' + count + ')' : ''}
            </button>
            <details className="searchDropdown" ref={dropdown}
              onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) dropdown.current.open = false
              }}
              onKeyDown={event => {
                if (event.key === 'Escape' && dropdown.current.open) {
                  event.preventDefault()
                  dropdown.current.open = false
                  dropdown.current.querySelector('summary').focus()
                }
              }}>
              <summary aria-label={'Sort by ' + sortLabels[sort]}>{sortLabels[sort]}</summary>
              <div role="group" aria-label="Sort search results">
                {Object.entries(sortLabels).map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={sort === value} onClick={() => {
                    setSort(value)
                    dropdown.current.open = false
                    dropdown.current.querySelector('summary').focus()
                  }}>{label}</button>
                ))}
              </div>
            </details>
          </div>
          <div id="searchFilters" hidden={!expanded}>
            {Object.entries(fields).map(([key, values]) => (
              <fieldset key={key}>
                <legend>{key}</legend>
                {[...new Set([...hits.flatMap(values), ...(filters[key] || [])])].filter(Boolean).map(value => (
                  <button key={value} type="button" aria-pressed={!!filters[key]?.includes(value)} onClick={() => toggle(key, value)}>{value}</button>
                ))}
              </fieldset>
            ))}
            <div><button type="button" onClick={() => setFilters({})}>Clear filters</button>
              <button type="button" onClick={() => setExpanded(false)}>Show results ({matches.length})</button>
            </div>
          </div>
          {ranked && found.length > 0 && !ranks.has(found[0]) && (
            <p className="searchRankNote" role="status">{!rankings ? 'Loading rankings…' :
              !Array.isArray(order) ? 'Rankings unavailable. Showing newest first.' :
              sort === 'trending' ? 'No matching orders in the last 7 days. Showing newest first.' :
              'No matching orders yet. Showing newest first.'}</p>
          )}
          {found.length ? (
            <div className="searchProducts">
              {found.map(i => (
                <article key={i}>
                  <a href={link(i)}>
                    <div className="searchImage" aria-hidden="true" dangerouslySetInnerHTML={{ __html: cardModelHTML(i) }} />
                    <strong>{names[i]}</strong>
                    <span>{money(prices[i])}</span>
                  </a>
                </article>
              ))}
            </div>
          ) : (
            <div className="searchEmpty">
              <h2>No products found</h2>
              {count ? <button type="button" onClick={() => setFilters({})}>Clear filters</button> : <p>Try “Linen”, “Denim” or “Bomber”.</p>}
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}

