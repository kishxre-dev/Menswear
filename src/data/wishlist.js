import { names, removedProducts, sessionAction } from './catalog'

export const guestKey = 'offhour.guestWishlist'

export function guestItems() {
  try {
    const ids = JSON.parse(localStorage.getItem(guestKey))
    return Array.isArray(ids)
      ? [...new Set(ids.filter(i => Number.isInteger(i) && names[i] && !removedProducts.has(i)))]
      : []
  } catch {
    return []
  }
}

export function updateWishlist(member, item, save) {
  if (member?.logged) return sessionAction('favourite', { item, save })
  const items = new Set(guestItems())
  if (save) items.add(item)
  else items.delete(item)
  const next = [...items]
  localStorage.setItem(guestKey, JSON.stringify(next))
  return next
}
