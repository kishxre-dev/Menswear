import { useEffect, useRef, useState } from 'react'
import { flatHTML } from '../data/catalog'
import './CategoryRail.css'

const categories = [
  ['T-shirts', 2], ['Shirts', 5], ['Bottoms', 8, 'Pants'], ['Hoodies', 0],
  ['Cargos', 7], ['Jackets', 4], ['Jeans', 6], ['Sweatshirts', 1],
]

export default function CategoryRail() {
  const track = useRef(null)
  const [hasMore, setHasMore] = useState(true)

  useEffect(() => {
    const row = track.current
    const update = () => setHasMore(row.scrollLeft + row.clientWidth < row.scrollWidth - 1)
    const observer = new ResizeObserver(update)
    observer.observe(row)
    row.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      row.removeEventListener('scroll', update)
    }
  }, [])

  function nextCategories() {
    const row = track.current
    row.scrollBy({
      left: row.clientWidth * 0.8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  return (
    <section className="merchRow categoryRail" aria-labelledby="categoryTitle">
      <h2 id="categoryTitle">Shop by category</h2>
      <div className="categoryViewport">
        <div className="categoryTrack" ref={track}>
          {categories.map(([label, id, category = label]) => (
            <a key={label} href={'?page=shop&category=' + encodeURIComponent(category)}>
              <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: flatHTML(id).replace(/url\(\/images\/(pieces|set3)\.webp/g, 'url(/products/cards/$1.webp') }} />
              <span>{label}</span>
            </a>
          ))}
        </div>
        {hasMore && (
          <button type="button" className="categoryNext" aria-label="Show more categories" onClick={nextCategories}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="m6 4 4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>
    </section>
  )
}

