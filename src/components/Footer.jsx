import './Footer.css'

const faqCategories = ['Hoodies', 'Sweatshirts', 'T-shirts', 'Shirts', 'Jackets', 'Jeans', 'Cargos', 'Trousers', 'Chinos', 'Accessories', 'Joggers']

export function ShoppingHelp() {
  return (
    <section id="shoppingHelp" className="wrap answers">
      <h2>Shopping at OFFHOUR</h2>
      <details>
        <summary>How do I find clothes in my budget?</summary>
        <p>Choose your fit, style and price per piece in <a href="/#find-your-fit">Find your fit</a>. Prices are in Indian rupees. Open a product to check its available sizes.</p>
      </details>
      <details>
        <summary>Can I choose different sizes for a full outfit?</summary>
        <p>Yes. Choose your top size and trouser waist separately in <a href="/?page=outfits">Outfits</a>. Add either piece or the full look.</p>
      </details>
      <details>
        <summary>Where can I track an order?</summary>
        <p>Open <a href="/?page=orders">My orders</a> and sign in to view your order status.</p>
      </details>
      <details>
        <summary>Which categories can I shop?</summary>
        <p>
          {faqCategories.map((t, idx) => (
            <span key={t}>
              {idx > 0 && ' · '}
              <a href={'/?page=shop&category=' + encodeURIComponent(t)}>{t}</a>
            </span>
          ))}
        </p>
      </details>
    </section>
  )
}

export default function Footer({ onAbout, onOpenBag }) {
  return (
    <footer className="ohFooter" aria-label="OFFHOUR">
      <div className="ohFootMain">
        <a className="ohMark" href="/" aria-label="OFFHOUR home">
          OFFHOUR
        </a>
        <div>
          <h3>Shop</h3>
          <a href="?page=shop">Shop all</a>
          <a href="/#drop">New drop</a>
          <a href="?page=outfits">Outfits</a>
          <a href="?page=shop&category=Offers">Offers</a>
        </div>
        <div>
          <h3>Account</h3>
          <a href="?page=orders">My orders</a>
          <a href="?page=shop&category=Wishlist">Wishlist</a>
          <button type="button" onClick={onOpenBag}>View bag</button>
          <button type="button" onClick={onAbout}>Our story</button>
        </div>
        <div>
          <h3>Clothing</h3>
          {['Shirts', 'T-shirts', 'Hoodies', 'Jeans'].map(type =>
            <a key={type} href={'?page=shop&category=' + type}>{type}</a>
          )}
        </div>
        <div>
          <h3>Help</h3>
          <a href="/?page=policies&policy=refunds&section=help">Payments</a>
          <a href="/?page=policies&policy=shipping&section=help">Shipping</a>
          <a href="/?page=policies&policy=cancellation-returns&section=help">Cancellation &amp; Returns</a>
          <a href="/?page=policies&policy=faq&section=help">FAQ</a>
        </div>
        <div>
          <h3>Consumer Policy</h3>
          <a href="/?page=policies&policy=cancellation-returns&section=consumer">Cancellation &amp; Returns</a>
          <a href="/?page=policies&policy=terms&section=consumer">Terms Of Use</a>
          <a href="/?page=policies&policy=security&section=consumer">Security</a>
          <a href="/?page=policies&policy=privacy&section=consumer">Privacy</a>
        </div>
      </div>
      <div className="ohCredits">
        <span>© {new Date().getFullYear()} OFFHOUR</span>
        <a href="/?page=orders">Track order</a>
        <a href="/?page=policies">All policies</a>
        <a href="#">Back to top ↑</a>
      </div>
    </footer>
  )
}
