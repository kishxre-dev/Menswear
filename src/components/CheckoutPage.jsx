import { useEffect, useRef, useState } from 'react'
import Payment, { PaymentReturn } from './Payment'
import { readProfileJSON, writeProfileJSON } from '../lib/profileStore'
import { names, sku, apiPost, readCart } from '../data/catalog'

const mascot = (k) => `<div aria-hidden="true" class="clockArt ${k}"></div>`

const escapeHtml = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const addrKey = (a) => [a.name, a.phone, a.address, a.city, a.state, a.pin].map((x) => String(x || '').trim()).join('|')

function loadAddresses(member) {
  if (!member?.logged) return { active: null, list: [] }
  const isValid = (a) => Boolean(a?.name && a?.phone && a?.address && a?.city && a?.state && a?.pin)
  const dbList = Array.isArray(member.addresses) ? member.addresses.filter(isValid) : []
  if (dbList.length) {
    const idx = Number.isInteger(member.activeAddress) && dbList[member.activeAddress] ? member.activeAddress : 0
    return { active: dbList[idx], list: dbList }
  }
  let active = readProfileJSON('ohProfileAddress', member, {})
  let list = readProfileJSON('ohSavedAddresses', member, [])
  list = list.filter(isValid)
  if (isValid(active) && !list.some((x) => addrKey(x) === addrKey(active))) {
    list = [active, ...list]
  }
  if (!isValid(active) && list.length) active = list[0]
  return { active: isValid(active) ? active : null, list }
}

export default function CheckoutPage({ member, onCartChange }) {
  const [returning] = useState(() => new URLSearchParams(location.search).get('paymentReturn') === '1')
  const mainRef = useRef(null)
  const [checkout, setCheckout] = useState(null)
  const msgRef = useRef(null)
  const bodyRef = useRef(null)
  const drawerRef = useRef(null)

  const revision = useRef(0)
  const lastCart = useRef(null)
  async function renderCheckout() {
    const ticket = ++revision.current
    const area = bodyRef.current
    const msg = msgRef.current
    if (!area || !msg) return
    setCheckout(null)
    msg.textContent = ''
    const currentCart = readCart()
    lastCart.current = JSON.stringify(currentCart)
    if (!currentCart.length) {
      area.innerHTML = `<section class="emptyBag">${mascot('bagArt')}<h2>Your bag is empty</h2><p>Find your next look.</p><div class="bagCategories">${['Shirts', 'Jeans', 'Hoodies', 'T-shirts'].map((t) => `<a href="?page=shop&category=${t}">${t}</a>`).join('')}</div><a class="pill" href="?page=shop">Continue shopping →</a>${!member?.logged ? '<a class="loginLink" href="?page=orders">Log in</a>' : ''}</section>`
      return
    }

    const lines = currentCart.map(([i, size, color]) => ({ i, size, color }))
    const [{ stock, online }, q] = await Promise.all([apiPost('stock'), apiPost('quote', { lines })])

    if (ticket !== revision.current) return
    const required = new Map()
    const unavailable = []
    for (const [i, size] of currentCart) {
      const key = sku(i) + ':' + size
      const count = (required.get(key) || 0) + 1
      required.set(key, count)
      const available = stock.find(item => item.sku === sku(i) && item.size === size)?.qty || 0
      if (count === available + 1) unavailable.push(names[i] + ' / ' + size)
    }
    let { active: activeAddr, list: savedList } = loadAddresses(member)
    let step = activeAddr ? 2 : 1

    const fields = [
      ['name', 'Full name', 'name'],
      ['phone', 'Mobile number', 'tel', '[6-9][0-9]{9}'],
      ['address', 'House, street and area', 'street-address'],
      ['city', 'City', 'address-level2'],
      ['state', 'State', 'address-level1'],
      ['pin', 'PIN code', 'postal-code', '[1-9][0-9]{5}'],
    ]

    const renderView = () => {
      setCheckout({
        address: activeAddr, quote: q, online, cart: currentCart, step, unavailable,
        change: () => openAddressDrawer(false),
        navigate: target => {
          if (target > 1 && !activeAddr) return openAddressDrawer(false)
          step = target
          renderView()
          window.scrollTo(0, 0)
        },
      })
    }

    const openAddressDrawer = (startAdd = false) => {
      const dlg = drawerRef.current
      if (!dlg) return
      const renderDrawer = (adding) => {
        if (!adding) {
          dlg.innerHTML = `<div class="addrHead"><h2>Select delivery address</h2><button type="button" class="addrClose" aria-label="Close">✕</button></div><div class="addrSub"><span>Saved addresses</span><button type="button" class="addrNewBtn">+ Add New</button></div><div class="addrList">${
            savedList.length
              ? savedList
                  .map((a, idx) => {
                    const isSel = activeAddr && addrKey(a) === addrKey(activeAddr)
                    return `<button type="button" class="addrOption ${isSel ? 'isSelected' : ''}" data-addr-idx="${idx}"><div><strong>${escapeHtml(a.name)}${isSel ? ' <em class="addrBadge">Selected</em>' : ''}</strong><p>${escapeHtml(a.address)}, ${escapeHtml(a.city)}, ${escapeHtml(a.state)} ${escapeHtml(a.pin)}</p><small>${escapeHtml(a.phone)}</small></div></button>`
                  })
                  .join('')
              : '<p class="addrEmpty">No saved addresses yet. Add a new delivery address.</p>'
          }</div>`
          dlg.querySelector('.addrClose').onclick = () => dlg.close()
          dlg.querySelector('.addrNewBtn').onclick = () => renderDrawer(true)
          dlg.querySelectorAll('.addrOption').forEach((el) => {
            el.onclick = () => {
              const selectedIdx = Number(el.dataset.addrIdx)
              activeAddr = savedList[selectedIdx]
              writeProfileJSON('ohProfileAddress', member, activeAddr)
              if (member?.logged) {
                member.addresses = savedList
                member.activeAddress = selectedIdx
                apiPost('profile', { addresses: savedList, activeAddress: selectedIdx }).catch(() => {})
              }
              if (step === 1) step = 2
              msg.textContent = ''
              dlg.close()
              renderView()
            }
          })
        } else {
          dlg.innerHTML = `<div class="addrHead"><h2>Add delivery address</h2><button type="button" class="addrClose" aria-label="Close">✕</button></div><form class="addrForm" id="newAddrForm">${fields
            .map(
              ([k, t, ac, pattern]) =>
                `<label>${t}<input name="${k}" required autocomplete="${ac}" ${k === 'phone' && member?.phone ? `value="${escapeHtml(member.phone)}"` : ''} ${pattern ? `inputmode="numeric" maxlength="${k === 'phone' ? 10 : 6}" placeholder="${k === 'phone' ? '10-digit mobile number' : '6-digit PIN'}" pattern="${pattern}"` : 'maxlength="200" pattern=".*\\S.*"' }></label>`
            )
            .join('')}<div class="addrFormActions"><button type="submit" class="pill">Save &amp; deliver here</button>${savedList.length ? '<button type="button" class="addrBackBtn">Back</button>' : ''}</div></form>`
          dlg.querySelector('.addrClose').onclick = () => dlg.close()
          const backBtn = dlg.querySelector('.addrBackBtn')
          if (backBtn) backBtn.onclick = () => renderDrawer(false)
          dlg.querySelector('#newAddrForm').onsubmit = (ev) => {
            ev.preventDefault()
            const next = Object.fromEntries(new FormData(ev.currentTarget))
            savedList = [next, ...savedList.filter((x) => addrKey(x) !== addrKey(next))]
            activeAddr = next
            writeProfileJSON('ohSavedAddresses', member, savedList)
            writeProfileJSON('ohProfileAddress', member, activeAddr)
            if (member?.logged) {
              member.addresses = savedList
              member.activeAddress = 0
              apiPost('profile', { addresses: savedList, activeAddress: 0 }).catch(() => {})
            }
            if (step === 1) step = 2
            msg.textContent = ''
            dlg.close()
            renderView()
          }
        }
      }
      renderDrawer(startAdd || !savedList.length)
      if (!dlg.open) dlg.showModal()
    }

    renderView()
  }

  useEffect(() => {
    renderCheckout().catch(error => {
      if (msgRef.current) msgRef.current.textContent = error.message
    })

    const onRefresh = () => renderCheckout().catch(error => {
      if (msgRef.current) msgRef.current.textContent = error.message
    })

    const onStorage = (e) => {
      if (e.key === 'offhour') onRefresh()
    }
    const onPageShow = (e) => {
      if (e.persisted && lastCart.current !== JSON.stringify(readCart())) onRefresh()
    }

    window.addEventListener('oh:checkout-refresh', onRefresh)
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      revision.current++
      window.removeEventListener('oh:checkout-refresh', onRefresh)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [member])

  if (returning) return <main><PaymentReturn onCartChange={onCartChange} /></main>

  return (
    <main ref={mainRef} className="wrap store commerce purchasePage">
      <p id="msg" role="alert" ref={msgRef} />
      <div id="bodyArea" ref={bodyRef} hidden={!!checkout} />
      {checkout && <Payment {...checkout} onCartChange={onCartChange} />}
      <dialog ref={drawerRef} className="addrDrawer" aria-label="Select delivery address" />
    </main>
  )
}
