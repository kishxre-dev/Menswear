import { useEffect, useState } from 'react'
import gsap from 'gsap'
import { apiPost, orderHTML, canMove, sessionAction, money } from '../data/catalog'
import { readProfileJSON, writeProfileJSON, clearLegacyProfileStorage } from '../lib/profileStore'
import MemberAuth from './MemberAuth'
import './OrdersPage.css'

const tabs = [
  {
    id: 'orders',
    label: 'Order history',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
        <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
      </svg>
    ),
  },
  {
    id: 'address',
    label: 'Shipping Address',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20a8 8 0 0 1 16 0" />
      </svg>
    ),
  },
  {
    id: 'wallet',
    label: 'Wallet Details',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" />
        <circle cx="17" cy="13" r="1" />
      </svg>
    ),
  },
  {
    id: 'account',
    label: 'Account details',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20a8 8 0 0 1 16 0" />
      </svg>
    ),
  },
]

export default function OrdersPage({ member }) {
  const [tab, setTab] = useState('orders')
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const [savedNotice, setSavedNotice] = useState('')

  const [address, setAddress] = useState(() => {
    const dbAddrs = Array.isArray(member?.addresses) ? member.addresses : []
    const dbActive = dbAddrs[member?.activeAddress || 0] || dbAddrs[0]
    if (dbActive) return dbActive
    return readProfileJSON('ohProfileAddress', member, { name: member?.name || '', phone: member?.phone || '', address: '', city: '', state: '', pin: '' })
  })
  const [wallet, setWallet] = useState(() => {
    if (member?.wallet && typeof member.wallet === 'object') return member.wallet
    return { method: 'UPI', upi: readProfileJSON('ohWalletPrefs', member, {})?.upi || '' }
  })
  const [account, setAccount] = useState(() => ({
    name: member?.name || readProfileJSON('ohAccountDetails', member, { name: '' }).name || '',
    email: member?.email || readProfileJSON('ohAccountDetails', member, { email: '' }).email || '',
  }))
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [pwStatus, setPwStatus] = useState({ error: '', ok: '' })
  const [pwBusy, setPwBusy] = useState(false)

  useEffect(() => {
    document.title = 'Account — OFFHOUR'
    if (!member?.logged) return
    let active = true
    apiPost('orders')
      .then((list) => {
        if (!active) return
        setOrders(list)
        setTimeout(() => {
          if (canMove()) {
            gsap.from('.commerce h1,.profileShell', {
              opacity: 0,
              y: 18,
              stagger: 0.04,
              duration: 0.42,
              clearProps: 'all',
            })
          }
        }, 0)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [member])

  if (!member?.logged) {
    return <MemberAuth />
  }

  function switchTab(next) {
    setTab(next)
    setSavedNotice('')
    setPwStatus({ error: '', ok: '' })
  }

  async function handleChangePassword(e) {
    e.preventDefault()
    setPwStatus({ error: '', ok: '' })
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwStatus({ error: 'New passwords do not match.', ok: '' })
      return
    }
    setPwBusy(true)
    try {
      await apiPost('change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      })
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setPwStatus({ error: '', ok: 'Password updated.' })
    } catch (err) {
      setPwStatus({ error: err.message, ok: '' })
    } finally {
      setPwBusy(false)
    }
  }

  async function handleLogout() {
    await sessionAction('logout')
    clearLegacyProfileStorage()
    localStorage.memberChange = crypto.randomUUID()
    location.reload()
  }

  async function saveSection(key, data, message) {
    setSavedNotice('')
    setError('')
    try {
      if (key === 'ohProfileAddress') {
        const currentList = Array.isArray(member?.addresses) && member.addresses.length
          ? member.addresses
          : readProfileJSON('ohSavedAddresses', member, [])
        const addrKey = (a) => [a.name, a.phone, a.address, a.city, a.state, a.pin].map((x) => String(x || '').trim()).join('|')
        const nextList = [data, ...currentList.filter((x) => addrKey(x) !== addrKey(data))]
        const updated = await apiPost('profile', { addresses: nextList, activeAddress: 0 })
        if (member) {
          member.addresses = updated.addresses
          member.activeAddress = updated.activeAddress
        }
        writeProfileJSON('ohSavedAddresses', member, nextList)
        writeProfileJSON('ohProfileAddress', member, data)
      } else if (key === 'ohWalletPrefs') {
        const updated = await apiPost('profile', { wallet: data })
        if (member) member.wallet = updated.wallet
        writeProfileJSON('ohWalletPrefs', member, data)
      } else if (key === 'ohAccountDetails') {
        const updated = await apiPost('profile', { name: data.name, email: data.email })
        if (member) {
          member.name = updated.name
          member.email = updated.email
        }
        writeProfileJSON('ohAccountDetails', member, data)
      }
      setSavedNotice(message)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <main className="wrap store commerce purchasePage">
      <h1 className="title">
        My account<span className="burst">✸</span>
      </h1>
      <p id="msg" role="alert">
        {error}
      </p>

      <div className="profileShell">
        <nav className="profileNav" aria-label="Account sections">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-selected={tab === item.id}
              onClick={() => switchTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
          <button type="button" onClick={handleLogout}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Log out</span>
          </button>
        </nav>

        <section className="profilePanel" aria-live="polite">
          {tab === 'orders' && (
            <div id="bodyArea">
              {orders && orders.length > 0 ? (
                <div dangerouslySetInnerHTML={{ __html: orders.map((o) => orderHTML(o)).join('') }} />
              ) : orders && orders.length === 0 ? (
                <div className="profileEmpty">
                  <p>You haven&apos;t placed any orders yet.</p>
                  <a href="?page=shop">Continue shopping →</a>
                </div>
              ) : (
                <p className="profileEmpty">Loading orders…</p>
              )}
            </div>
          )}

          {tab === 'address' && (
            <>
              <h2 className="profileHeading">Shipping Address</h2>
              <form
                className="profileForm"
                onSubmit={(e) => {
                  e.preventDefault()
                  saveSection('ohProfileAddress', address, 'Shipping address saved.')
                }}
              >
                <label>
                  Full name
                  <input
                    value={address.name}
                    onChange={(e) => setAddress({ ...address, name: e.target.value })}
                    placeholder="Your name"
                    required
                  />
                </label>
                <label>
                  Mobile number
                  <input
                    value={address.phone}
                    onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    placeholder="10-digit mobile number"
                    required
                  />
                </label>
                <label className="full">
                  House, street and area
                  <input
                    value={address.address}
                    onChange={(e) => setAddress({ ...address, address: e.target.value })}
                    placeholder="Street address"
                    required
                  />
                </label>
                <label>
                  City
                  <input
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    required
                  />
                </label>
                <label>
                  State
                  <input
                    value={address.state}
                    onChange={(e) => setAddress({ ...address, state: e.target.value })}
                    required
                  />
                </label>
                <label>
                  PIN code
                  <input
                    value={address.pin}
                    onChange={(e) => setAddress({ ...address, pin: e.target.value })}
                    inputMode="numeric"
                    maxLength={6}
                    pattern="[1-9][0-9]{5}"
                    placeholder="6-digit PIN"
                    required
                  />
                </label>
                <div className="profileActions">
                  <button type="submit" className="profileSave">
                    Save address
                  </button>
                  {savedNotice && <span className="profileSavedNote">{savedNotice}</span>}
                </div>
              </form>
            </>
          )}

          {tab === 'wallet' && (
            <>
              <h2 className="profileHeading">Wallet Details</h2>
              <div className="walletCard">
                <div>
                  <small>OFFHOUR Store Credit</small>
                  <strong>{money(0)}</strong>
                </div>
                <a href="?page=shop">Use at checkout →</a>
              </div>
              <form
                className="profileForm"
                onSubmit={(e) => {
                  e.preventDefault()
                  saveSection('ohWalletPrefs', wallet, 'Wallet preferences saved.')
                }}
              >
                <label>
                  Default payment method
                  <select value="UPI" disabled><option value="UPI">UPI</option></select>
                </label>
                <label>
                  Saved UPI ID (optional)
                  <input
                    value={wallet.upi}
                    onChange={(e) => setWallet({ ...wallet, upi: e.target.value })}
                    placeholder="name@upi"
                  />
                </label>
                <div className="profileActions">
                  <button type="submit" className="profileSave">
                    Save preferences
                  </button>
                  {savedNotice && <span className="profileSavedNote">{savedNotice}</span>}
                </div>
              </form>
            </>
          )}

          {tab === 'account' && (
            <>
              <h2 className="profileHeading">Account details</h2>
              <form
                className="profileForm"
                onSubmit={(e) => {
                  e.preventDefault()
                  saveSection('ohAccountDetails', account, 'Account details saved.')
                }}
              >
                <label>
                  Full name
                  <input
                    value={account.name}
                    onChange={(e) => setAccount({ ...account, name: e.target.value })}
                    placeholder="Your name"
                  />
                </label>
                <label>
                  Email address
                  <input
                    type="email"
                    value={account.email}
                    onChange={(e) => setAccount({ ...account, email: e.target.value })}
                    placeholder="you@example.com"
                  />
                </label>
                <label>
                  {member.email ? 'Email address' : 'Mobile number'}
                  <input
                    value={member.email || `+91 ${member.phone}`}
                    readOnly
                  />
                </label>
                <label>
                  Saved wishlist items
                  <input value={`${member.saved?.length || 0} item(s)`} readOnly />
                </label>
                <div className="profileActions">
                  <button type="submit" className="profileSave">
                    Save details
                  </button>
                  {savedNotice && <span className="profileSavedNote">{savedNotice}</span>}
                </div>
              </form>

              <hr className="profileDivider" />

              <h2 className="profileHeading">Change password</h2>
              <form className="profileForm" onSubmit={handleChangePassword}>
                <label className="full">
                  Current password
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  />
                </label>
                <label>
                  New password
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={pwForm.confirmPassword}
                    onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  />
                </label>
                <div className="profileActions">
                  <button type="submit" className="profileSave" disabled={pwBusy}>
                    {pwBusy ? 'Updating…' : 'Update password'}
                  </button>
                  {pwStatus.error && <span className="profileErrorNote">{pwStatus.error}</span>}
                  {pwStatus.ok && <span className="profileSavedNote">{pwStatus.ok}</span>}
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
