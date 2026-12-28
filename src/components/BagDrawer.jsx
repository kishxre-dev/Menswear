import { useEffect, useRef } from 'react'
import {
  names,
  prices,
  mrp,
  types,
  tones,
  sku,
  money,
  link,
  flatHTML,
  apiPost,
  readCart,
  writeCart,
} from '../data/catalog'

const mascot = (k) => `<div aria-hidden="true" class="clockArt ${k}"></div>`

export default function BagDrawer({ dialogRef, route, member, onCartChange }) {
  const titleRef = useRef(null)
  const shipRef = useRef(null)
  const errRef = useRef(null)
  const bodyRef = useRef(null)
  const revisionRef = useRef(0)
  const openedWithRef = useRef(null)

  async function renderBasket() {
    const area = bodyRef.current
    if (!area) return
    const currentCart = readCart()
    const ticket = ++revisionRef.current
    if (titleRef.current) titleRef.current.textContent = `Your bag (${currentCart.length})`
    if (shipRef.current) shipRef.current.hidden = !currentCart.length
    if (errRef.current) errRef.current.textContent = ''

    if (!currentCart.length) {
      area.innerHTML = `<section class="emptyBag">${mascot('bagArt')}<h2>Your bag is empty</h2><p>Find your next look.</p><div class="bagCategories">${['Shirts', 'Jeans', 'Hoodies', 'T-shirts'].map((t) => `<a href="?page=shop&category=${t}">${t}</a>`).join('')}</div><a class="pill" href="?page=shop">Continue shopping →</a>${!member?.logged ? '<a class="loginLink" href="?page=orders">Log in</a>' : ''}</section>`
      return
    }

    const lines = currentCart.map(([i, size]) => ({ i, size }))
    const [{ stock }, q] = await Promise.all([apiPost('stock'), apiPost('quote', { lines })])
    if (ticket !== revisionRef.current) return

    const groups = new Map()
    for (const [i, s] of currentCart) {
      const k = i + '_' + s
      groups.set(k, (groups.get(k) || 0) + 1)
    }
    let blocked = false
    const sizesFor = (i) => stock.filter((x) => x.sku === sku(i))
    const qtyFor = (i, s) => groups.get(i + '_' + s) || 0

    const rows = Array.from(groups, ([k, n]) => {
      const [a, s] = k.split('_')
      const i = Number(a)
      const variants = sizesFor(i)
      const max = variants.find((x) => x.size === s)?.qty || 0
      if (n > max) blocked = true
      return `<article class="entry"><a href="${link(i)}">${flatHTML(i)}</a>
 <div><small>${types[i]} · ${tones[i]}</small><a href="${link(i)}"><strong>${names[i]}</strong></a>
 <div class="adjust">
 <select aria-label="Size for ${names[i]}" data-size="${k}">${variants.map((v) => `<option value="${v.size}" ${v.size === s ? 'selected' : v.qty < qtyFor(i, v.size) + n ? 'disabled' : ''}>Size ${v.size}</option>`).join('')}</select>
 <div><button data-k="${k}" data-op="minus" aria-label="Decrease quantity" ${n === 1 ? 'disabled' : ''}>−</button><b>${n}</b><button data-k="${k}" data-op="plus" aria-label="Increase quantity" ${n >= max || currentCart.length >= 80 ? 'disabled' : ''}>+</button></div></div>
 <button data-k="${k}" data-op="remove">Remove</button>
 ${n > max ? `<p class="bad">${max ? 'Only ' + max + ' available' : 'Sold out'}</p>` : ''}</div>
 <div><b>${money(prices[i] * n)}</b>${mrp[i] > prices[i] ? `<br><s>${money(mrp[i] * n)}</s>` : ''}</div></article>`
    }).join('')

    const summary = `<aside class="block"><h2>Order summary</h2><small>${currentCart.length} item${currentCart.length === 1 ? '' : 's'}</small>
 <div class="bill"><div class="split">List price <span>${money(q.total + q.savings)}</span></div><div class="split">Offer savings <mark>−${money(q.savings)}</mark></div><div class="split">Delivery <span>Free</span></div></div>
 <div class="split grand">Total <b>${money(q.total)}</b></div>
 ${blocked ? '<p class="bad">Update the unavailable items in your bag to continue.</p>' : '<a class="pill" href="?page=checkout">Proceed to checkout →</a>'}
 <a class="back" href="?page=shop">Continue shopping</a></aside>`

    area.innerHTML = `<div class="layout"><section>${rows}</section>${summary}</div>`

    area.querySelectorAll('[data-op],[data-size]').forEach((b) => {
      const update = async () => {
        const k = b.dataset.k || b.dataset.size
        const match = (x) => x.join('_') === k
        const before = readCart()
        let next = before.slice()
        if (b.dataset.size) next = next.map((x) => (match(x) ? [x[0], b.value] : x))
        else if (b.dataset.op === 'plus') next.push(next.find(match))
        else if (b.dataset.op === 'minus') next.splice(next.findIndex(match), 1)
        else next = next.filter((x) => !match(x))

        const section = area.querySelector('section')
        const scroll = section ? section.scrollTop : 0
        area.inert = true
        writeCart(next)
        onCartChange(next)
        try {
          await renderBasket()
          const nextSection = area.querySelector('section')
          if (nextSection) nextSection.scrollTop = scroll
        } catch (err) {
          writeCart(before)
          onCartChange(before)
          if (titleRef.current) titleRef.current.textContent = `Your bag (${before.length})`
          if (shipRef.current) shipRef.current.hidden = !before.length
          if (b.dataset.size) b.value = k.split('_')[1]
          if (errRef.current) errRef.current.textContent = err.message
        } finally {
          area.inert = false
        }
      }
      if (b.dataset.size) b.onchange = update
      else b.onclick = update
    })
  }

  useEffect(() => {
    const side = dialogRef.current
    if (!side) return

    const onOpenBag = () => {
      openedWithRef.current = JSON.stringify(readCart())
      const currentCart = readCart()
      if (titleRef.current) titleRef.current.textContent = `Your bag (${currentCart.length})`
      if (shipRef.current) shipRef.current.hidden = !currentCart.length
      if (bodyRef.current) bodyRef.current.innerHTML = '<p class="bagLoading">Updating your bag…</p>'
      renderBasket().catch((e) => {
        if (errRef.current) errRef.current.textContent = e.message
      })
    }

    const onClose = () => {
      if (route === 'checkout' && openedWithRef.current !== JSON.stringify(readCart())) {
        window.dispatchEvent(new Event('oh:checkout-refresh'))
      }
    }

    const onStorage = (e) => {
      if (route !== 'checkout' && e.key === 'offhour' && side.open) {
        renderBasket().catch((err) => {
          if (errRef.current) errRef.current.textContent = err.message
        })
      }
    }

    side.addEventListener('oh:bag-open', onOpenBag)
    side.addEventListener('close', onClose)
    window.addEventListener('storage', onStorage)
    return () => {
      side.removeEventListener('oh:bag-open', onOpenBag)
      side.removeEventListener('close', onClose)
      window.removeEventListener('storage', onStorage)
    }
  }, [dialogRef, route, member, onCartChange])

  return (
    <dialog
      ref={dialogRef}
      id="bagDrawer"
      className="commerce purchasePage"
      aria-labelledby="bagTitle"
      onClick={(e) => {
        const side = dialogRef.current
        if (!side) return
        if (e.clientX < side.getBoundingClientRect().left || e.target.closest('.back')) {
          e.preventDefault()
          side.close()
        }
      }}
    >
      <div className="bagHead">
        <h2 id="bagTitle" ref={titleRef} />
        <button type="button" aria-label="Close bag" onClick={() => dialogRef.current?.close()}>
          ×
        </button>
      </div>
      <div className="bagShip" ref={shipRef}>
        Free delivery on your order
      </div>
      <div role="alert" className="bagError" ref={errRef} />
      <div className="bagBody" ref={bodyRef} />
    </dialog>
  )
}
