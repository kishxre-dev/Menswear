# OFFHOUR local store and release checks

Use npm run dev to start the local store. Open http://localhost:5174/ for Lighthouse and http://localhost:5175/ for Vite hot reload. The preview serves the build made at startup. After editing code run npm run build again before measuring. For a standalone preview use npm run preview or Start OFFHOUR.cmd with the dev server stopped.


Open Start OFFHOUR.cmd on Windows with Node 26 installed. Keep the console running. Browse http://localhost:5174/ and use /?page=admin with the private data/admin-key.txt generated at first start. Do not share the key or data/offhour.sqlite. An extracted source package starts with a fresh database. The earlier standalone HTML and RIFT remain independent. Browser bags and guest history use the current origin.

Run npm install, then npm run dev (watch mode) or npm start. The standalone npm start server defaults to port 5173. For development use the ports listed above. Run only one server at a time. Backend files are in server/, storefront files in public/, and campaign and product photos in public/images/. Keep data/ private and backed up.

## Store configuration

- catalog.cjs owns sample INR prices, list prices, names and size ranges. Keep existing item indices stable. Check all names, images, variants, list prices, tax, free delivery and COD coverage before release. Seed quantity is 10 per size. Set real counts in Inventory. Do not reseed by deleting the database.
- server.cjs owns checkout, pricing checks, SQLite reservations, order status and Razorpay Payment Links. Use server environment variables RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET with test credentials first. No keys are shipped. Check successful, interrupted, expired and duplicate payments in test mode. Reconciliation polls the provider every two minutes and on order refresh. Customers return to Orders in the original browser. Paid-order refunds and courier booking require manual operations. Do not enable real payment until reconciliation, failure handling and refunds are tested.
- commerce.js and commerce.css own bag, checkout, order history and inventory. template.html contains storefront, GSAP and runway. render.cjs owns initial HTML and discovery metadata.
- Local preview only. Before launch configure an HTTPS reverse proxy to loopback with upstream Host set to 127.0.0.1:5173 and PUBLIC_URL set to the HTTPS origin without trailing slash. Keep only explicitly public assets served. Restrict admin access, add rate limits and audited admin identities, protect backups and test restores. Review guest access recovery, personal data retention, fulfilment, refunds, shipping, legal terms and contact details. Configure OFFHOUR_ADMIN in the server secret manager.
- Back up the stopped database and server files together before upgrades. Retain all live orders for reconciliation.

## OS2 search implementation and local QA

Audience is English-speaking menswear shoppers using INR. Goal is a confirmed order. Initial baseline was a file-only JS prototype. No live analytics baseline or verified search demand. Query targets below are hypotheses.

| Priority | URL or file | Status and evidence | Owner and release check |
|---|---|---|---|
| P0 | /?page=checkout | Pass locally for COD, duplicate retry, price tampering, stock rollback and cancellation | Store owner to confirm business settings |
| P0 | server.cjs | Unknown for provider payments, refunds and hosting | Developer to test provider and secure deployment |
| P1 | / and /?page=shop | Pass for public HTML, product links and canonical. Target men's streetwear and shopping queries | SEO owner to inspect rendered links at launch |
| P1 | /?product=pulse-tee and 19 other products | Pass for local JSON-LD, price and stock metadata. Target item, fit and colour questions | Merchant to approve facts and provide individual product photo URLs before merchant feed submission |
| P1 | /?page=outfits | Pass for animated look and product access. Target matching outfit questions | Check mobile after launch |
| P1 | /sitemap.xml | Pass for 23 local destinations and missing product 404. Cart, checkout, orders and admin use noindex | Developer to check production domain and robots.txt |
| P2 | Search Console, Bing, analytics, field performance | Unknown. No accounts connected or submissions made | Owner to verify domain, submit sitemap, test rich results and measure confirmed orders separately from clicks |

Visible answers explain separate top and waist sizes, automatic savings and guest order status. No fabricated review data. Search visibility and AI citations remain unverified. Check crawlable content, mobile performance and actual buyer questions after launch. No local business listing or alternate language targeting assumed.

References
- https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
- https://developers.google.com/search/docs/appearance/structured-data/product-snippet
- https://razorpay.com/docs/api/payments/payment-links/create-standard/


