import { useEffect, useState } from 'react'
import { groups, sessionAction } from '../data/catalog'
import { clearLegacyProfileStorage } from '../lib/profileStore'

const catUrl = (t) => '?page=shop' + (t ? '&category=' + encodeURIComponent(t) : '')

export default function MenuSheet({ dialogRef, member, onAbout, onSearch }) {
  const [activeGroup, setActiveGroup] = useState(null)
  useEffect(() => {
    const sheet = dialogRef.current
    if (!sheet) return
    const onClose = () => {
      setActiveGroup(null)
      document.querySelector('[aria-label=Menu]')?.setAttribute('aria-expanded', 'false')
    }
    const onClick = (e) => {
      if (e.target.closest('[data-about]')) {
        sheet.close()
        onAbout()
        return
      }
      if (e.target.closest('a,[data-close-menu]') || (e.target === sheet && e.clientX > sheet.getBoundingClientRect().right)) {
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
      <div className="drawerBar">
        <a href="?" aria-label="OFFHOUR home">OFFHOUR</a>
        <button type="button" data-close-menu="" aria-label="Close menu">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4 4 20"/></svg>
        </button>
      </div>
      <button type="button" className="drawerSearch" onClick={() => { dialogRef.current.close(); onSearch() }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        Search products
      </button>
      <nav className="drawerShop" aria-label="Shop">
        <a href="/#drop">New in</a>
        <a href="?page=shop">Shop all</a>
        {Object.entries(groups).map(([name, values]) => (
          <div key={name} className="drawerGroup">
            <button type="button" aria-expanded={activeGroup === name} aria-controls={'drawer-' + name}
              onClick={() => setActiveGroup(current => current === name ? null : name)}>
              {name}
            </button>
            <div className="drawerPanel" id={'drawer-' + name} inert={activeGroup !== name}>
              <div>{values.map(t => <a key={t} href={catUrl(t)}>{t}</a>)}</div>
            </div>
          </div>
        ))}
        <a href="?page=outfits">Outfits</a>
        <a className="drawerSale" href={catUrl('Offers')}>Sale</a>
      </nav>
      <nav className="drawerAccount" aria-label="Account">
        <a href={catUrl('Wishlist')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z"/></svg>
          Wishlist
        </a>
        <a href="?page=orders">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/></svg>
          My orders
        </a>
      </nav>
      <div className="drawerFoot">
        <button type="button" data-about="">About OFFHOUR</button>
        {member?.logged ? <button type="button" onClick={handleLogout}>Log out</button>
          : <a href="?page=orders">Log in / Register</a>}
      </div>
    </dialog>
  )
}

