import { useEffect, useRef, useState } from 'react'
import { names, prices, types, tones, cuts, sku, money, link, cardModelHTML, removedProducts } from '../data/catalog'
import './SearchModal.css'

const suggestions = ['Linen Hoodie', 'Shirts', 'Jeans', 'Cargos', 'Bomber', 'Joggers']
const clean = text => text.toLowerCase().replace(/\bt[\s-]+shirts?\b/g, 'tshirts').replace(/[-–]/g, '').trim()

export default function SearchModal({ dialogRef }) {
  const input = useRef(null)
  const results = useRef(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    function reset() {
      setQuery('')
      results.current.scrollTop = 0
      input.current.focus()
    }
    dialog.addEventListener('oh:search-reset', reset)
    return () => dialog.removeEventListener('oh:search-reset', reset)
  }, [dialogRef])

  useEffect(() => {
    results.current.scrollTop = 0
  }, [query])

  const products = [...names.keys()].reverse().filter(i =>
    names[i] && clean(names[i]) !== 'demo' && !removedProducts.has(i)
  )
  const words = clean(query).split(/\s+/).filter(Boolean)
  const found = query.trim() ? (words.length ? products.filter(i => {
    const tokens = clean([names[i], types[i], tones[i], cuts[i], sku(i)].join(' ')).split(/\s+/)
    return words.every(word => tokens.some(token => token.startsWith(word)))
  }) : []) : products.slice(0, 8)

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
      <div className="searchBar">
        <div className="searchFrame">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg>
          <input ref={input} type="search" autoFocus autoComplete="off" aria-label="Search products"
            placeholder="Search products..."
            value={query} onChange={event => setQuery(event.target.value)} onKeyDown={handleKey} />
          <button type="button" aria-label="Close search" onClick={() => dialogRef.current.close()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19"/></svg>
          </button>
        </div>
      </div>
      <div className="searchScroll" ref={results}>
        <div className="searchFrame">
          <div className="searchTerms">
            <b>Popular</b>
            {suggestions.map(term => (
              <button key={term} type="button" aria-pressed={query === term} onClick={() => setQuery(term)}>{term}</button>
            ))}
          </div>
          <p role="status">{query.trim() ? `${found.length} result${found.length === 1 ? '' : 's'} for “${query.trim()}”` : 'New in'}</p>
          {found.length ? (
            <div className="searchProducts">
              {found.map(i => (
                <article key={i}>
                  <a href={link(i)}>
                    <div className="searchImage" aria-hidden="true" dangerouslySetInnerHTML={{ __html: cardModelHTML(i) }} />
                    <strong>{names[i]}</strong>
                    <span>{money(prices[i])}</span>
                  </a>
                  <button type="button" aria-label={'Add ' + names[i]} onClick={() => window.pick(i)}>Add</button>
                </article>
              ))}
            </div>
          ) : (
            <div className="searchEmpty">
              <h2>No products found</h2>
              <p>Try “Linen”, “Denim” or “Bomber”.</p>
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}

