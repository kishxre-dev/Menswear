import { useEffect } from 'react'
import { groups, sessionAction } from '../data/catalog'
import { clearLegacyProfileStorage } from '../lib/profileStore'

const catUrl = (t) => '?page=shop' + (t ? '&category=' + encodeURIComponent(t) : '')

export default function MenuSheet({ dialogRef, member, onAbout, onSearch }) {
  useEffect(() => {
    const sheet = dialogRef.current
    if (!sheet) return
    const onClose = () => {
      document.querySelector('[aria-label=Menu]')?.setAttribute('aria-expanded', 'false')
    }
    const onClick = (e) => {
      if (e.target.closest('[data-about]')) {
        sheet.close()
        onAbout()
        return
      }
      if (e.target.closest('a,.sheetTop button') || (e.target === sheet && e.clientX > sheet.getBoundingClientRect().right)) {
        sheet.close()
      }
    }
    sheet.addEventListener('close', onClose)
    sheet.addEventListener('click', onClick)
    return () => {
      sheet.removeEventListener('close', onClose)
      sheet.removeEventListener('click', onClick)
    }
  }, [dialogRef, onAbout])

  const handleLogout = async () => {
    await sessionAction('logout')
    clearLegacyProfileStorage()
    localStorage.memberChange = crypto.randomUUID()
    location.replace('?')
  }

  return (
    <dialog ref={dialogRef} id="menuSheet" aria-label="Main menu">
      <div className="sheetTop">
        <button type="button" aria-label="Search categories and products" onClick={() => { dialogRef.current.close(); onSearch() }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        </button>
        <button type="button" aria-label="Close menu">×</button>
      </div>
      <nav className="sheetLinks" aria-label="Shop">
        <a href="?">Home</a>
        <a href="?#drop">New arrivals</a>
        <a href="?page=outfits">Outfits</a>
        <a href="?page=shop">Shop all</a>
        {Object.entries(groups).map(([name, values]) => (
          <details key={name}>
            <summary>{name}</summary>
            {values.map(t => <a key={t} href={catUrl(t)}>{t}</a>)}
          </details>
        ))}
        <a className="sheetOffer" href={catUrl('Offers')}>Offers</a>
      </nav>
      <div className="sheetAccount">
        <a href="?page=orders">My orders</a>
        <a href={catUrl('Wishlist')}>Wishlist</a>
        <button type="button" data-about="">
          About OFFHOUR
        </button>
        {member?.logged ? (
          <button type="button" data-logout="" onClick={handleLogout}>
            Log out
          </button>
        ) : (
          <a href="?page=orders">Log in / Register</a>
        )}
      </div>
    </dialog>
  )
}

