import { flyToBag } from '../lib/flyToBag'
import {
  names, removedProducts,
  prices,
  mrp,
  types,
  tones,
  cuts,
  escHTML, isBottom,
  sku,
  money,
  link,
  flatHTML,
  wornHTML,
  getSizes,
  getGuestToken,
} from '../data/catalog'

export const fitChoice = {}

export function fitItemHTML(i, quick = false) {
  const sizeControls = `<div class="fitSize">${isBottom(i) ? 'Waist (inches)' : 'Select size'}</div>
    <div class="fitOptions">${getSizes(i).map(v => `<button disabled aria-pressed="false">${escHTML(v)}</button>`).join('')}</div>`
  const price = `<b>${money(prices[i])}</b> ${mrp[i] > prices[i] ? `<s>${money(mrp[i])}</s>` : ''}`
  if (!quick) return `<div class="fitItem" data-item="${i}">
    <button class="fitPic" onclick="parent.pick(${i})">${flatHTML(i)}
      <span><small>${escHTML(types[i])} · ${escHTML(tones[i])}</small><strong>${escHTML(names[i])}</strong>${price}<em>Quick view ↗</em></span>
    </button>${sizeControls}<button class="fitAdd" data-buy="${i}">Add to bag</button></div>`

  const variants = [0, 37].filter(id => names[id] && !removedProducts.has(id))
  const hasColours = variants.length > 1 && variants.includes(Number(i))
  return `<div class="fitItem" data-item="${i}">
    <div class="qMedia">
      <div class="qShot">${wornHTML(i)}</div><div class="qShot" hidden>${flatHTML(i)}</div>
      <div class="qSwitch" role="group" aria-label="Product view">
        <button aria-pressed="true">On model</button><button aria-pressed="false">Product</button>
      </div>
    </div>
    <div class="qBody">
      <small>OFFHOUR &nbsp; / &nbsp; ${escHTML(types[i])}</small>
      <h2>${escHTML(names[i])}</h2>
      <div class="qPrice">${price}${mrp[i]>prices[i] ? `<mark>Save ${money(mrp[i]-prices[i])}</mark>` : ''}</div>
      <div class="qSpecs"><span class="qTone" aria-live="polite">${escHTML(tones[i])}</span> · ${escHTML(cuts[i])}</div>
      ${hasColours ? `<div class="qColours" role="group" aria-label="Choose colour">
        ${variants.map(id => `<button type="button" aria-pressed="${id === Number(i)}" data-variant="${id}" data-colour="${escHTML(tones[id])}">${escHTML(tones[id])}</button>`).join('')}
      </div>` : ''}
      ${sizeControls}
      <div class="fitStatus" role="status"></div>
      <button class="fitAdd" data-buy="${i}">Add to bag <span>${money(prices[i])}</span></button>
      <a href="${link(i)}">View product details</a>
    </div>
  </div>`
}
export async function fitStock() {
  const res = await fetch('/api/stock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: getGuestToken() }),
  })
  if (!res.ok) throw Error('Stock unavailable')
  return (await res.json()).stock
}

export function bindFit(root, stockPromise, { getCart, pushToCart, openBag }) {
  const status = root.querySelector('.fitStatus')
  const rows = [...root.querySelectorAll('.fitItem')]
  const buys = [...root.querySelectorAll('[data-buy]')]
  const available = (stock, i, v) =>
    stock.some(
      (x) =>
        x.sku === sku(i) &&
        x.size === v &&
        x.qty > getCart().filter(([j, s]) => j === i && s === v).length
    )
  const colours = root.querySelectorAll('.qColours button')
  let loading = false
  const busy = (on) => {
    loading = on
    buys.forEach(b => { b.disabled = on })
  }
  colours.forEach(button => {
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return
      const id = Number(button.dataset.variant)
      const current = Number(rows[0].dataset.item)
      const flat = root.querySelector('.qSwitch button:last-child').getAttribute('aria-pressed') === 'true'
      if (getSizes(id).includes(fitChoice[current])) fitChoice[id] = fitChoice[current]
      rows[0].outerHTML = fitItemHTML(id, true)
      bindFit(root, stockPromise, { getCart, pushToCart, openBag })
      if (flat) root.querySelector('.qSwitch button:last-child').click()
      root.querySelector('.qColours [aria-pressed=true]').focus({preventScroll:true})
    }
  })
  busy(true)

  const views = root.querySelectorAll('.qSwitch button')
  views.forEach((button, index) => {
    button.onclick = () => {
      views.forEach((view, n) => view.setAttribute('aria-pressed', String(n === index)))
      root.querySelectorAll('.qShot').forEach((shot, n) => { shot.hidden = n !== index })
    }
  })

  function sync(stock) {
    for (const row of rows) {
      const i = +row.dataset.item
      for (const b of row.querySelectorAll('.fitOptions button')) {
        b.disabled = !available(stock, i, b.textContent)
        b.setAttribute('aria-pressed', String(!b.disabled && fitChoice[i] === b.textContent))
        b.onclick = () => {
          fitChoice[i] = b.textContent
          const frame = document.querySelector('#fits')
          frame?.contentDocument
            ?.querySelectorAll(`[data-item="${i}"] .fitOptions button`)
            .forEach((x) => x.setAttribute('aria-pressed', String(x.textContent === fitChoice[i])))
          if (status) status.textContent = ''
          sync(stock)
        }
      }
    }
  }

  stockPromise
    .then((stock) => {
      sync(stock)
      busy(false)
    })
    .catch(() => {
      if (status) status.textContent = 'Check your connection and reload for sizes.'
    })

  for (const btn of buys) {
    btn.onclick = async () => {
      if (loading) return
      const ids = btn.dataset.buy.split(',').map(Number)
      const lines = ids.map((i) => [i, fitChoice[i]])
      const missing = ids.find((i) => !fitChoice[i])
      if (missing !== undefined) {
        if (status) status.textContent = 'Choose a size for ' + names[missing] + '.'
        root.querySelector(`[data-item="${missing}"] .fitOptions button:enabled`)?.focus()
        return
      }
      if (getCart().length + ids.length > 80) {
        if (status) status.textContent = 'Bag limit reached.'
        return
      }
      busy(true)
      try {
        const stock = await fitStock()
        const unavailable = lines.find(([i, v]) => !available(stock, i, v))
        if (unavailable) {
          sync(stock)
          if (status) status.textContent = 'Choose another size for ' + names[unavailable[0]] + '.'
          return
        }
        if (!btn.isConnected) return
        pushToCart(lines)
        await flyToBag(lines, btn).catch(() => {})
        openBag()
      } catch {
        if (status) status.textContent = 'Could not check stock. Try again.'
      } finally {
        busy(false)
      }
    }
  }
}

