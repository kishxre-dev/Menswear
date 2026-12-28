import { guestItems, guestKey } from './data/wishlist'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { names, slug, readCart, writeCart } from './data/catalog'
import { fitItemHTML, fitStock, bindFit } from './lib/fit'
import NoticeBar from './components/NoticeBar'
import Header from './components/Header'
import Footer, { ShoppingHelp } from './components/Footer'
import HomePage from './components/HomePage'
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
  const params = new URLSearchParams(window.location.search)
  const route = params.get('page')
  const productSlug = params.get('product')?.replaceAll(' ', '-')
  const id = productSlug ? names.findIndex((_, i) => slug(i) === productSlug) : -1
  const isShop = route === 'shop' || params.has('product')

  const [wishlist, setWishlist] = useState(() => member?.logged ? member.saved || [] : guestItems())
  const [cart, setCart] = useState(() => readCart())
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

  // Redirect ?page=cart -> ?page=shop&bag=open (matches original commerce.js)
  useEffect(() => {
    if (route === 'cart') {
      location.replace('?page=shop&bag=open')
      return
    }
    if (params.get('bag') === 'open') {
      history.replaceState(null, '', '?page=shop')
      openBag()
    }
  }, [route, openBag])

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
      if (e.persisted) location.reload()
      const latest = readCart()
      cartRef.current = latest
      setCart(latest)
    }
    const onStorage = (e) => {
      if (e.key === guestKey && !member?.logged) setWishlist(guestItems())
      if (e.key === 'memberChange') location.reload()
      if (e.key === 'offhour' && route !== 'checkout') {
        const latest = readCart()
        cartRef.current = latest
        setCart(latest)
      }
    }

    document.addEventListener('click', onClickCartLink)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('storage', onStorage)
    return () => {
      document.removeEventListener('click', onClickCartLink)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('storage', onStorage)
    }
  }, [openBag, openSearch, openAbout, showModal, getCart, pushToCart, route])

  let pageContent = null
  if (route === 'admin') {
    pageContent = <AdminPage />
  } else if (route === 'orders') {
    pageContent = <OrdersPage member={member} />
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
        {pageContent}
        {route !== 'admin' && route !== 'checkout' && route !== 'orders' && params.get('category') !== 'Wishlist' && <ShoppingHelp />}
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


