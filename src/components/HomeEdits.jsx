import FitFinder from './FitFinder'
import { updateWishlist } from '../data/wishlist'
import { useEffect, useRef, useState } from 'react'
import { sku, names, prices, mrp, money, link, cardModelHTML, removedProducts, customGalleriesMap, productGallery } from '../data/catalog'
import office from '../assets/occasions/office-card.webp'
import weekend from '../assets/occasions/weekend-card.webp'
import evening from '../assets/occasions/evening-card.webp'
import active from '../assets/occasions/active-card.webp'
import officeSmall from '../assets/occasions/office-small.webp'
import weekendSmall from '../assets/occasions/weekend-small.webp'
import eveningSmall from '../assets/occasions/evening-small.webp'
import activeSmall from '../assets/occasions/active-small.webp'
import './HomeEdits.css'

const occasions = [
  ['Office', 'Formal', office, officeSmall], ['Weekend', 'Casual', weekend, weekendSmall],
  ['After hours', 'Streetwear', evening, eveningSmall], ['Active', 'Activewear', active, activeSmall],
]
const picks = [3, 8, 14, 0, 12, 7, 15, 13]
const collection = name => '?page=shop&category=' + encodeURIComponent(name)

export default function HomeEdits(props) {

  const [ranked, setRanked] = useState([])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/bestsellers', { signal: controller.signal })
      .then(r => r.ok ? r.json() : [])
      .then(ids => { if (Array.isArray(ids)) setRanked(ids.filter(Number.isInteger)) })
      .catch(() => {}) // Keep editorial picks available offline.
    return () => controller.abort()
  }, [])

  const products = [...new Set([...ranked, ...picks, ...names.keys()])]
    .filter(i => names[i] && !removedProducts.has(i) && names[i].trim().toLowerCase() !== 'demo')
    .slice(0, 6)

  return <>
    <section className="merchRow homeEdit" aria-labelledby="occasionTitle">
      <div className="merchHead"><h2 id="occasionTitle">Shop by occasion</h2><a href="?page=outfits">View outfits</a></div>
      <div className="occasionGrid">
        {occasions.map(([label, category, photo, small]) => (
          <a key={label} href={collection(category)}>
            <img src={photo} srcSet={small+" 400w, "+photo+" 720w"} sizes="(max-width: 800px) 46vw, 24vw" width="720" height="900" alt="" loading="lazy" decoding="async" />
            <span>{label}</span>
          </a>
        ))}
      </div>
    </section>
    <ProductRow {...props} products={products} ranked={ranked} />
    <FitFinder />
  </>
}


export function NewIn(props) {
  const products = [...names.keys()].reverse()
    .filter(i => names[i] && !removedProducts.has(i) && names[i].trim().toLowerCase() !== 'demo')
    .slice(0, 12)
  return <ProductRow {...props} products={products} fresh />
}

function cardImage(html) {
  if (html.includes('/products/blue-oxford-shirt-') || html.includes('/products/black-cargo-joggers-olive-')) return html
  return html.replace(/url\(\/products\/([a-z0-9-]+-(?:front|model-1)\.webp)\)/g, 'url(/products/cards/$1)')
}

function modelImage(i) {
  const model = customGalleriesMap.get(i)?.findIndex(photo => photo.slot === 'model')
  const url = customGalleriesMap.get(i)?.[model]?.url
  if (url === '/products/blue-oxford-shirt-model-1.webp') {
    return productGallery(i)[model].html.replace('center/cover', 'center top/auto 168%')
  }
  return model >= 0 ? productGallery(i)[model].html : cardModelHTML(i)
}

function ProductPhoto({ i, visible }) {
  const photo = useRef(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!visible) return
    let active = true
    const images = Array.from(photo.current.querySelectorAll('.photo'), element => {
      const match = getComputedStyle(element).backgroundImage.match(/^url\("(.*)"\)$/)
      if (!match) return
      const image = new Image()
      image.src = match[1]
      return image.decode().catch(() => {
        if (!match[1].includes('/products/cards/')) return
        const fallback = match[1].replace('/products/cards/', '/products/')
        element.style.backgroundImage = `url("${fallback}")`
        const retry = new Image()
        retry.src = fallback
        return retry.decode()
      })
    })
    Promise.allSettled(images).then(() => {
      if (active) setReady(true)
    })
    return () => { active = false }
  }, [i, visible])

  return (
    <div ref={photo} className="merchPhoto" aria-hidden="true" data-ready={ready}>
      <div dangerouslySetInnerHTML={{__html:visible ? cardImage(modelImage(i)) : ''}} />
    </div>
  )
}

export function ProductRow({stock, heading, sectionId, member, saved, onSaved, products, fresh, carousel = false, ranked = []}) {
  const grid = useRef(null)
  const [visible,setVisible] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    }, {rootMargin:'180px'})
    observer.observe(grid.current)
    return () => observer.disconnect()
  }, [])
  const title = sectionId ? sectionId+'Title' : fresh ? 'dropTitle' : 'bestTitle'
  return (
    <section ref={grid} className="merchRow" id={sectionId || (fresh ? 'drop' : 'bestsellers')} aria-labelledby={title}>
      <div className="merchHead">
        <h2 id={title}>{heading || (fresh ? 'New in' : 'Bestsellers')}</h2>
        {carousel ? <RailControls section={grid} /> : <a href="?page=shop">Shop all</a>}
      </div>
      <div className="merchGrid">
        {products.map(i => {
          const soldOut = stock && !stock.some(row => row.sku === sku(i) && row.qty > 0)
          return (
          <article className="dropCard" data-sold-out={soldOut} key={i}>
            <a href={link(i)}>
              <ProductPhoto i={i} visible={visible} />
              {soldOut ? <small className="soldBadge">Sold out</small> : !heading && <small>{fresh ? "New" : ranked.includes(i) ? "#" + (ranked.indexOf(i) + 1) : "Pick"}</small>}
              <strong>{names[i]}</strong>
              <div className="merchPrice">{money(prices[i])} {mrp[i] > prices[i] && <s>{money(mrp[i])}</s>}</div>
            </a>
            {!soldOut && <SaveProduct {...{member,saved,onSaved,i}} />}
            {!soldOut && <button className="bestBuy" aria-label={'Quick add '+names[i]} onClick={() => window.pick(i)}><span aria-hidden="true">+</span></button>}
          </article>
          )
        })}
      </div>
    </section>
  )
}


export function SaveProduct({member,saved,onSaved,i}) {
  const [pending, setPending] = useState(false)
  async function save(i) {
    setPending(true)
    try {
      onSaved(await updateWishlist(member, i, !saved.includes(i)))
    } catch (error) {
      window.storeDialog.wishlistError(error)
    } finally {
      setPending(false)
    }
  }

  return <button className="bestSave" aria-label={'Save '+names[i]} aria-pressed={saved.includes(i)} disabled={pending} onClick={() => save(i)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z"/></svg>
            </button>
}

function RailControls({ section }) {
  const [edges, setEdges] = useState({ start: true, end: true })
  useEffect(() => {
    const row = section.current.querySelector('.merchGrid')
    const update = () => setEdges({
      start: row.scrollLeft <= 1,
      end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 1,
    })
    const observer = new ResizeObserver(update)
    observer.observe(row)
    row.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      row.removeEventListener('scroll', update)
    }
  }, [section])

  function move(direction) {
    const row = section.current.querySelector('.merchGrid')
    row.scrollBy({
      left: direction * row.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  if (edges.start && edges.end) return null
  return (
    <div className="recentControls">
      <button type="button" aria-label="Previous viewed products" disabled={edges.start} onClick={() => move(-1)}>&larr;</button>
      <button type="button" aria-label="Next viewed products" disabled={edges.end} onClick={() => move(1)}>&rarr;</button>
    </div>
  )
}
