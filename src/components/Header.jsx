import './MinimalNav.css'
import DesktopNav from './DesktopNav'

export default function Header({ route, isShop, cartCount, member, onOpenSearch, onOpenBag, onOpenMenu }) {
  const isHome = !route && !isShop

  return (
    <header className={`siteHeader minimalNav${isHome ? ' isHome' : ''}`}>
      <div className="headerInner">
        <DesktopNav />
        <div className="navStart">
          <button type="button" aria-label="Menu" aria-controls="menuSheet" aria-expanded="false" onClick={onOpenMenu}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h20M2 12h20M2 18h20"/></svg></button>
          <a aria-label="Wishlist" href="?page=shop&category=Wishlist">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z"/></svg>
            {member?.saved?.length > 0 && <sup>{member.saved.length}</sup>}
          </a>
        </div>
        <a href="?" className="minimalBrand" aria-label="OFFHOUR home">OFFHOUR</a>
        <div className="navEnd">
          <button type="button" aria-label="Search" aria-controls="finder" aria-haspopup="dialog" onClick={onOpenSearch}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          </button>
          <a aria-label="Wishlist" href="?page=shop&category=Wishlist">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z"/></svg>
            {member?.saved?.length > 0 && <sup>{member.saved.length}</sup>}
          </a>

          <a aria-label="My orders" href="?page=orders"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4.5"/><path d="M3.5 21a8.5 8.5 0 0 1 17 0"/></svg></a>
          <button type="button" aria-label="Bag" aria-description={cartCount + " items"} onClick={onOpenBag}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 3h3l4 12h11l3-9H5M8 15l-2 3h14"/><circle cx="9" cy="21" r="1"/><circle cx="18" cy="21" r="1"/></svg>
            {cartCount > 0 && <sup id="count" aria-hidden="true">{cartCount}</sup>}
          </button>
        </div>
      </div>
    </header>
  )
}


