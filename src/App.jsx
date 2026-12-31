import { guestItems, guestKey } from './data/wishlist'
import { Fragment, startTransition, useLayoutEffect, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { names, slug, readCart, writeCart, refreshCatalog } from './data/catalog'
import { fitItemHTML, fitStock, bindFit } from './lib/fit'
import NoticeBar from './components/NoticeBar'
import Header from './components/Header'
import Footer, { ShoppingHelp } from './components/Footer'
import HomePage from './components/HomePage'
const PoliciesPage = lazy(() => import('./components/PoliciesPage'))
const ShopPage = lazy(() => import('./components/ShopPage'))
const ProductPage = lazy(() => import('./components/ProductPage'))
const OutfitsPage = lazy(() => import('./components/OutfitsPage'))
const MemberAuth = lazy(() => import('./components/MemberAuth'))
const CheckoutPage = lazy(() => import('./components/CheckoutPage'))
const OrdersPage = lazy(() => import('./components/OrdersPage'))
const AdminPage = lazy(() => import('./components/AdminPage'))
import BagDrawer from './components/BagDrawer'
import SearchModal from './components/SearchModal'
import MenuSheet from './components/MenuSheet'
import QuickDrawer from './components/QuickDrawer'

export default function App({ member }) {
  const [search, setSearch] = useState(() => location.search)
  const params = new URLSearchParams(search)
  const route = params.get('page')
  const pathname = window.location.pathname
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/') || route === 'admin'
  const productSlug = params.get('product')?.replaceAll(' ', '-')
  const id = productSlug ? names.findIndex((_, i) => slug(i) === productSlug) : -1
  const isShop = !isAdminRoute && (route === 'shop' || params.has('product'))

  const initialSearch = useRef(search)
  const initialTitle = useRef(document.title)
  const initialCanonical = useRef(document.querySelector('link[rel="canonical"]')?.href)
  useEffect(() => {
    const canonical = document.querySelector('link[rel="canonical"]')
    if (canonical) canonical.href = search === initialSearch.current ? initialCanonical.current : location.origin + location.pathname + search
    if (search === initialSearch.current) {
      document.title = initialTitle.current
      return
    }
    const label = id >= 0 ? names[id] : isShop ? params.get('category') || 'Shop' :
      ({checkout:'Checkout', orders:'Account', outfits:'Outfits', policies:'Policies'})[route]
    document.title = label ? label + ' - OFFHOUR' : 'OFFHOUR'
  }, [search])

  const [wishlist, setWishlist] = useState(() => member?.logged ? member.saved || [] : guestItems())
  const [cart, setCart] = useState(() => readCart())
  const [, setCatalogVersion] = useState(0)
  const cartRef = useRef(cart)
  cartRef.current = cart

  const bagDrawerRef = useRef(null)
  const searchRef = useRef(null)
  const menuSheetRef = useRef(null)
  const quickDrawerRef = useRef(null)
  const quickHeadingRef = useRef(null)
  const quickInsideRef = useRef(null)

  const handleCartChange = useCallback((nextCart) => {
    cartRef.current = nextCart
    writeCart(nextCart)
    setCart(nextCart)
  }, [])

  const getCart = useCallback(() => readCart(), [])

  const pushToCart = useCallback(
    (items) => {
      const next = [...readCart(), ...items]
      handleCartChange(next)
    },
    [handleCartChange]
  )

  const openBag = useCallback(() => {
    const side = bagDrawerRef.current
    if (!side || side.open) return
    document.querySelectorAll('dialog[open]').forEach((d) => d.close())
    side.showModal()
    side.dispatchEvent(new Event('oh:bag-open'))
  }, [])

  const openSearch = useCallback(() => {
    const box = searchRef.current
    if (!box) return
    box.showModal()
    box.dispatchEvent(new Event('oh:search-reset'))
  }, [])

  const openMenu = useCallback(() => {
    const sheet = menuSheetRef.current
    if (!sheet) return
    document.querySelector('[aria-label=Menu]')?.setAttribute('aria-expanded', 'true')
    sheet.showModal()
    sheet.scrollTop = 0
  }, [])

  const showModal = useCallback((title, html) => {
    const drawer = quickDrawerRef.current
    if (!drawer || !quickHeadingRef.current || !quickInsideRef.current) return
    quickHeadingRef.current.textContent = title
    quickInsideRef.current.innerHTML = html
    if (!drawer.open) drawer.showModal()
    drawer.scrollTop = 0
  }, [])

  const openAbout = useCallback(() => {
    showModal(
      'Offhour',
      '<p>Offhour is a Chennai streetwear concept. Our first drop pairs a boxy tee with two heavier layers for after dark.</p>'
    )
  }, [showModal])

  useLayoutEffect(() => {
    if (isAdminRoute || location.search !== search) return
    if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [search, isAdminRoute])

  // Keep store links in the same document, including links in drawer HTML.
  useEffect(() => {
    if (isAdminRoute) return
    function syncPage() {
      document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
      setSearch(location.search)
    }
    function followLink(event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey) return
      const a = event.target.closest('a[href]')
      if (!a || a.target || a.hasAttribute('download')) return
      if (!a.getAttribute('href')) return
      const url = new URL(a.href)
      if (url.origin !== location.origin || url.pathname !== location.pathname ||
          a.getAttribute('href').startsWith('#') || url.searchParams.has('paymentReturn')) return
      const page = url.searchParams.get('page')
      if (![null, 'shop', 'checkout', 'orders', 'outfits', 'policies'].includes(page)) return
      if (!page && url.search && !url.searchParams.has('product')) return
      if (url.hash && !url.search && !search && a.getAttribute('href').startsWith('/#')) return
      event.preventDefault()
      if (url.search !== location.search || url.hash !== location.hash) {
        history.pushState(null, '', url)
      }
      syncPage()
      if (!url.hash && url.search === search) window.scrollTo({top:0, behavior:'instant'})
      else if (url.search === search) window.dispatchEvent(new HashChangeEvent('hashchange'))
    }
    document.addEventListener('click', followLink)
    window.addEventListener('popstate', syncPage)
    return () => {
      document.removeEventListener('click', followLink)
      window.removeEventListener('popstate', syncPage)
    }
  }, [route, search])

  // Live storefront sync with Admin catalog changes
  useEffect(() => {
    if (isAdminRoute) return
    const sync = () => {
      refreshCatalog().then((changed) => {
        if (changed) setCatalogVersion((v) => v + 1)
      })
    }
    const timer = setInterval(sync, 20000)
    window.addEventListener('focus', sync)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', sync)
    }
  }, [isAdminRoute])

  // Redirect ?page=cart -> ?page=shop&bag=open (matches original commerce.js)
  useEffect(() => {
    if (route === 'cart') {
      history.replaceState(null, '', '?page=shop&bag=open')
      setSearch(location.search)
      return
    }
    if (params.get('bag') === 'open') {
      history.replaceState(null, '', '?page=shop')
      setSearch(location.search)
      openBag()
    }
  }, [search, route, openBag])

  // Global listeners & iframe bridge functions
  useEffect(() => {
    window.bag = openBag
    window.openSearch = openSearch
    window.about = openAbout
    window.pick = (i) => {
      showModal('Quick view', `<div class="fitQuick">${fitItemHTML(i, true)}</div>`)
      if (quickInsideRef.current) {
        bindFit(quickInsideRef.current, fitStock(), { getCart, pushToCart, openBag })
      }
    }

    const onClickCartLink = (e) => {
      if (e.target.closest('a[href="?page=cart"]') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        openBag()
      }
    }
    const onPageShow = (e) => {
      if (e.persisted && !member?.logged) setWishlist(guestItems())
      const latest = readCart()
      cartRef.current = latest
      setCart(latest)
    }
    const onStorage = (e) => {
      if (e.key === guestKey && !member?.logged) setWishlist(guestItems())
      if (e.key === 'memberChange') location.reload()
      if (e.key === 'offhour') {
        const latest = readCart()
        cartRef.current = latest
        setCart(latest)
      }
    }

    const onClickHashLink = (e) => {
      const a = e.target.closest('a[href^="/#"], a[href^="#"]')
      if (e.defaultPrevented || !a || e.ctrlKey || e.metaKey || route || isShop) return
      const hash = a.getAttribute('href').replace(/^\//, '')
      if (hash.length < 2) return
      const target = document.getElementById(hash.slice(1))
      if (!target) return
      e.preventDefault()
      if (location.hash !== hash) history.pushState(null, '', '/' + hash)
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    const scrollToHash = () => {
      if (!location.hash || route || isShop) return
      requestAnimationFrame(() => {
        const target = document.getElementById(location.hash.slice(1))
        if (target) target.scrollIntoView({ behavior: 'auto', block: 'start' })
      })
    }
    scrollToHash()

    document.addEventListener('click', onClickHashLink)
    window.addEventListener('hashchange', scrollToHash)
    document.addEventListener('click', onClickCartLink)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('storage', onStorage)
    return () => {
      document.removeEventListener('click', onClickHashLink)
      window.removeEventListener('hashchange', scrollToHash)
      document.removeEventListener('click', onClickCartLink)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('storage', onStorage)
    }
  }, [openBag, openSearch, openAbout, showModal, getCart, pushToCart, route, search])

  if (isAdminRoute) {
    return (
      <Suspense fallback={<main aria-busy="true" aria-label="Loading admin" className="routePending" />}>
        <AdminPage member={member} />
      </Suspense>
    )
  }

  let pageContent = null
  if (route === 'policies') {
    pageContent = <PoliciesPage />
  } else if (route === 'orders') {
    pageContent = <OrdersPage member={member} pushToCart={pushToCart} openBag={openBag} />
  } else if (route === 'checkout') {
    pageContent = member?.logged
      ? <CheckoutPage member={member} onCartChange={handleCartChange} />
      : <MemberAuth checkout />
  } else if (route === 'outfits') {
    pageContent = (
      <OutfitsPage
        getCart={getCart}
        pushToCart={pushToCart}
        openBag={openBag}
        drawerRef={quickDrawerRef}
      />
    )
  } else if (isShop && id >= 0) {
    pageContent = (
      <ProductPage member={member} saved={wishlist} onSaved={setWishlist} id={id} onShowModal={showModal} pushToCart={pushToCart} openBag={openBag} />
    )
  } else if (isShop) {
    pageContent = <ShopPage params={params} member={member} items={wishlist} onSaved={setWishlist} />
  } else {
    pageContent = (
      <HomePage
        member={member}
        saved={wishlist}
        onSaved={setWishlist}
        onShowModal={showModal}
        getCart={getCart}
        pushToCart={pushToCart}
        openBag={openBag}
      />
    )
  }

  return (
    <>
      <NoticeBar />
      <Header
        route={route}
        isShop={isShop}
        cartCount={cart.length}
        member={{...member, saved: wishlist}}
        onOpenSearch={openSearch}
        onOpenBag={openBag}
        onOpenMenu={openMenu}
      />
      <Suspense fallback={<main aria-busy="true" aria-label="Loading page" className="routePending" />}>
        <Fragment key={search}>{pageContent}</Fragment>
        {route !== 'policies' && route !== 'admin' && route !== 'checkout' && route !== 'orders' && params.get('category') !== 'Wishlist' && <ShoppingHelp />}
        <Footer onAbout={openAbout} onOpenBag={openBag} />
      </Suspense>
      <BagDrawer
        dialogRef={bagDrawerRef}
        route={route}
        member={member}
        onCartChange={handleCartChange}
      />
      <SearchModal dialogRef={searchRef} />
      <MenuSheet dialogRef={menuSheetRef} member={member} onAbout={openAbout} onSearch={openSearch} />
      <QuickDrawer
        dialogRef={quickDrawerRef}
        headingRef={quickHeadingRef}
        insideRef={quickInsideRef}
      />
    </>
  )
}


