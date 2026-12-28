const LEGACY_KEYS = ['ohProfileAddress', 'ohSavedAddresses', 'ohWalletPrefs', 'ohAccountDetails']

export function profileKey(base, member) {
  const identity = member?.phone || member?.email
  return member?.logged && identity ? `${base}:${identity}` : null
}

export function readProfileJSON(base, member, fallback) {
  const key = profileKey(base, member)
  if (!key) return fallback
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    if (Array.isArray(fallback)) return Array.isArray(parsed) ? parsed : fallback
    return { ...fallback, ...parsed }
  } catch {
    return fallback
  }
}

export function writeProfileJSON(base, member, value) {
  const key = profileKey(base, member)
  if (!key) return
  localStorage.setItem(key, JSON.stringify(value))
}

export function clearLegacyProfileStorage() {
  for (const key of LEGACY_KEYS) {
    localStorage.removeItem(key)
  }
}
