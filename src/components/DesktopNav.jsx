import { useEffect, useRef, useState } from 'react'
import { groups, names, types, prices, mrp, removedProducts, titles, link } from '../data/catalog'
import './DesktopNav.css'

const category = name => '?page=shop&category=' + encodeURIComponent(name)
const categories = labels => labels.map(label => [label, category(label)])
const outfits = '?page=outfits'
const looks = titles.map((title, i) => [title, outfits + '&look=' + (i + 1)])

function menus() {
  const ids = [...names.keys()].reverse().filter(i => names[i] && !removedProducts.has(i) && names[i].trim().toLowerCase() !== 'demo')
  const products = list => list.slice(0, 5).map(i => [names[i], link(i)])
  const offers = ids.filter(i => mrp[i] > prices[i])
  const caps = products(ids.filter(i => types[i] === 'Accessories'))
  return [
    ['New in', 'View new arrivals', '/#drop',
      ['Latest pieces', products(ids)], ['Explore', [['Weekly edit', category('Weekly Edit')], ['Bestsellers', '/#bestsellers']]],
      ['New arrivals', '/#drop', 'moss-shirt-model']],
    ['Clothing', 'Shop all clothing', '?page=shop',
      ['Tops', categories(groups.Topwear)], ['Bottoms', categories(groups.Bottomwear)],
      ['The weekly edit', category('Weekly Edit'), 'trio']],
    ['Accessories', 'All accessories', category('Accessories'),
      ['Accessories', caps], ['Pair with', categories(['T-shirts','Hoodies','Jackets'])],
      [...(caps.find(([name]) => name === 'Signal Cap') || ['Accessories', category('Accessories')]), 'set5']],
    ['Outfits', 'View all outfits', outfits,
      ['Featured looks', looks.slice(0, 5)], ['More looks', looks.slice(5)],
      ['Shop outfits', outfits, 'crew']],
    ['Sale', 'Shop all offers', category('Offers'),
      ['Topwear', products(offers.filter(i => groups.Topwear.includes(types[i])))],
      ['Bottomwear', products(offers.filter(i => groups.Bottomwear.includes(types[i])))],
      ['Shop the sale', category('Offers'), 'set6']]
  ]
}

export default function DesktopNav() {
  const [active, setActive] = useState(null)
  const [hash, setHash] = useState(() => window.location.hash)
  const closeTimer = useRef()
  useEffect(() => {
    const onHash = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const params = new URLSearchParams(window.location.search)
  const page = params.get('page')
  const cat = params.get('category')
  const currentMenu =
    page === 'outfits'
      ? 'Outfits'
      : page === 'shop'
        ? cat === 'Offers'
          ? 'Sale'
          : cat === 'Accessories'
            ? 'Accessories'
            : cat === 'Weekly Edit'
              ? 'New in'
              : 'Clothing'
        : !page && !params.has('product') && hash === '#drop'
          ? 'New in'
          : null
  function show(label) {
    clearTimeout(closeTimer.current)
    setActive(label)
  }
  return (
    <div className="desktopLinks" role="navigation" aria-label="Shop"
      onPointerLeave={e => {
        if (e.pointerType === 'mouse') closeTimer.current = setTimeout(() => show(null), 140)
      }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) show(null) }}>
      {menus().map(([label, all, href, first, second, [caption, target, image]]) => {
        const id = label.toLowerCase().replace(' ', '') + 'Panel'
        const open = active === label
        return <div key={label} className="clothingMenu"
          onPointerEnter={e => { if (e.pointerType === 'mouse') show(label) }}
          onKeyDown={e => {
            const trigger = e.currentTarget.firstElementChild
            if (e.key === 'Escape') { show(null); trigger.focus() }
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              show(label)
              requestAnimationFrame(() => trigger.nextElementSibling.querySelector('a').focus())
            }
          }}>
          <a className={label === 'Sale' ? 'saleLink' : undefined} href={href}
            aria-controls={id} aria-expanded={open}
            aria-current={currentMenu === label ? 'page' : undefined}
            onFocus={() => { if (active && !open) show(null) }}
            onClick={() => show(null)}>{label}</a>
          {open && <div id={id} className="navPanel" onClick={() => show(null)}>
            <a className="browseAll" href={href}>{all}</a>
            {[first, second].map(([heading, links]) => (
              <div key={heading}>
                <strong>{heading}</strong>
                {links.map(([text, url]) => <a key={url} href={url}>{text}</a>)}
              </div>
            ))}
            <a className="navCampaign" href={target}>
              <img className={'nav-' + image} src={'/images/' + image + '.webp'} alt="" />
              <span>{caption}</span>
            </a>
          </div>}
        </div>
      })}
    </div>
  )
}

