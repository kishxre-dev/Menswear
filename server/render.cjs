const fs = require('fs')
const path = require('path')
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const json = value => JSON.stringify(value).replaceAll('<', '\\u003c')
const policies = '/?page=policies'
const policyUrl = topic => policies + '&policy=' + topic.id
const individualPolicies = require('../src/data/policies.json')
const topics = require('../src/data/policyPages.mjs').default(individualPolicies)
const shop = '/?page=shop'
const outfits = '/?page=outfits'
const categoryUrl = type => shop + '&category=' + encodeURIComponent(type)
const productUrl = name => '/?product=' + encodeURIComponent(name.toLowerCase().replaceAll(' ', '-'))
const categoryTypes = ['Shirts','T-shirts','Hoodies','Sweatshirts','Jackets','Jeans','Cargos','Trousers','Chinos','Joggers','Accessories']
const productPhotos = ['terracotta-shirt','indigo-denim-overshirt','mustard-knit-polo','black-cargo-joggers','ivory-oxford-shirt','olive-utility-jacket','washed-grey-graphic-tee','navy-pleated-trousers','maroon-corduroy-shirt','sage-linen-hoodie','night-hoodie-burgundy']

module.exports = (c, getRemovedSet, port, images, pool) => {
  const base = process.env.PUBLIC_URL || (port === 5174 ? 'http://localhost:' : 'http://127.0.0.1:') + port
  const firstView = fs.readFileSync(fs.existsSync('dist/fit-check.html') ? 'dist/fit-check.html' : 'src/components/fit-check.html','utf8')
  const preview = `<div class="storeNotice">Free delivery across India <span>·</span> <a href="/#drop">Shop new arrivals</a></div>
    <header class="siteHeader minimalNav"><a href="/" class="minimalBrand" style="margin:auto">OFFHOUR</a></header>
    <div class="campaignDeck" inert><section class="hero mix" id="fitCheck" aria-label="Fit Check">${firstView}</section></div>`
  const org = { '@type':'Organization', '@id':base+'/#organization', name:'OFFHOUR', url:base+'/',
    address:{ '@type':'PostalAddress', addressLocality:'Chennai', addressCountry:'IN' } }
  const site = { '@type':'WebSite', '@id':base+'/#website', url:base+'/', name:'OFFHOUR', publisher:{'@id':org['@id']} }
  function inventory() {
    const hidden = getRemovedSet()
    const urls = c.names.map((name,i) => name && !hidden.has(i) ? productUrl(name) : null)
    const ids = [...urls.keys()].filter(i => urls[i])
    const categories = categoryTypes.filter(type => ids.some(i => c.types[i] === type))
    return {urls, ids, categories}
  }
  function imageFor(i) {
    const file = images.get(i) || (productPhotos[i-27] && '/products/'+productPhotos[i-27]+'-front.webp') ||
      ({24:'/moss-shirt-front.webp',25:'/ash-hoodie-front.webp',26:'/custom-OH-027-front.webp'})[i]
    if (!file) return
    if (/^https:\/\//.test(file)) return file
    return file.startsWith('/') && !file.startsWith('//') ? base+file : undefined
  }
  return {
    base,
    get pages() {
      const {urls, ids, categories} = inventory()
      return [...new Set(['/', shop, outfits, policies, ...topics.map(policyUrl), ...categories.map(categoryUrl), ...ids.map(i=>urls[i])])]
    },
    async renderPage(req,res) {
      const {urls, ids, categories} = inventory()
      const parsedUrl = new URL(req.originalUrl, base)
      const q = parsedUrl.searchParams
      const isAdminPath = parsedUrl.pathname === '/admin' || parsedUrl.pathname.startsWith('/admin/')
      const page = isAdminPath ? 'admin' : q.get('page')
      const isFaq = page === 'policies' && q.get('policy') === 'faq'
      const group = q.get('section')
      const groupTitle = group === 'help' ? 'Help' : group === 'consumer' ? 'Consumer Policy' : 'Consumer policies'
      const groupIds = group === 'help' ? ['refunds', 'shipping', 'cancellation-returns', 'faq'] :
        group === 'consumer' ? ['cancellation-returns', 'terms', 'security', 'privacy'] : null
      const policy = page === 'policies' && topics.find(t => t.id === q.get('policy'))
      const category = page === 'shop' ? q.get('category') : null
      const privatePage = isAdminPath || ['checkout','orders','cart','admin'].includes(page) || category === 'Wishlist'
      const i = q.has('product') ? urls.indexOf(productUrl(q.get('product'))) : -1
      if ((page === 'policies' && q.has('policy') && !policy && !isFaq) || (q.has('product') && i < 0) || (!privatePage && page && !['shop','outfits','policies'].includes(page))) {
        return res.status(404).type('html').send('<h1>Page not found</h1><a href="/">OFFHOUR home</a>')
      }
      const type = categories.includes(category) ? category : null
      const route = i >= 0 ? urls[i] : page === 'shop' ? (type ? categoryUrl(type) : shop) : page === 'outfits' ? outfits : isFaq ? policies + '&policy=faq' : policy ? policyUrl(policy) : page === 'policies' ? policies : '/'
      const canonical = base + route
      const listed = type ? ids.filter(k => c.types[k] === type) : ids
      const heading = privatePage ? category || page : i >= 0 ? c.names[i] + ' · ' + c.tones[i] :
        isFaq ? 'FAQ' : policy ? policy.title : route === policies ? groupTitle : type ? 'Men’s '+type : route === outfits ? 'Shop complete men’s outfits' :
        route === shop ? 'Shop men’s clothing and accessories' : 'Men’s streetwear, shirts and denim'
      const title = heading + ' | OFFHOUR'
      const desc = i >= 0 ? [c.descriptions[i], c.cuts[i], '₹'+c.prices[i]+' INR'].filter(Boolean).join(' · ') :
        isFaq ? 'Shopping, sizing, outfits and order tracking at OFFHOUR.' : policy ? policy.summary : route === policies && group === 'help' ? 'Payment, shipping, cancellation and shopping help at OFFHOUR.' :
        route === policies ? 'Read about OFFHOUR delivery, cancellations, returns, exchanges, refunds, privacy and shopping terms.' :
        type ? 'Explore men’s '+type.toLowerCase()+' at OFFHOUR. Compare fits, colours and available sizes, starting at ₹'+Math.min(...listed.map(k=>c.prices[k]))+'.' :
        route === outfits ? 'Browse OFFHOUR outfits. Choose a top size and trouser waist separately, then add one piece or the full look to your bag.' :
        route === shop ? 'Browse OFFHOUR clothing by category, colour, size and price. Compare shirts, tees, cargos, denim and hoodies in Indian rupees.' :
        'Discover OFFHOUR menswear from Chennai, India. Shop streetwear, shirts and denim, or find a look by fit, style and budget.'
      const image = i >= 0 ? imageFor(i) : base+'/trio.webp'
      const graph = [org, site]
      const sizes = i < 0 ? [] : (await pool.query('SELECT size FROM stock WHERE sku = $1 AND qty > 0', [c.sku(i)])).rows.map(row => row.size)
      if (i >= 0) graph.push({
        '@type':'Product', name:c.names[i], url:canonical, image, description:desc, sku:c.sku(i),
        color:c.tones[i], category:c.types[i], brand:{'@type':'Brand',name:'OFFHOUR'},
        offers:{'@type':'Offer',url:canonical,priceCurrency:'INR',price:c.prices[i],seller:{'@id':org['@id']},
          availability:'https://schema.org/'+(sizes.length ? 'InStock' : 'OutOfStock')}
      })
      if (page === 'shop' && i < 0 && (!category || type)) graph.push({
        '@type':'CollectionPage', name:heading, description:desc, url:canonical, isPartOf:{'@id':site['@id']},
        mainEntity:{'@type':'ItemList',itemListElement:listed.map((k,n)=>({'@type':'ListItem',position:n+1,name:c.names[k],url:base+urls[k]}))}
      })
      if (i >= 0 || type) graph.push({'@type':'BreadcrumbList',itemListElement:
        [['Home','/'],['Shop',shop],[heading,route]].map(([name,p],n)=>({'@type':'ListItem',position:n+1,name,item:base+p}))})
      const head = [
        '<title>'+escape(title)+'</title>',
        '<meta name="description" content="'+escape(desc)+'">',
        privatePage ? '<meta name="robots" content="noindex,nofollow">' : [
          '<link rel="canonical" href="'+escape(canonical)+'">',
          '<meta property="og:title" content="'+escape(title)+'">',
          '<meta property="og:description" content="'+escape(desc)+'">',
          '<meta property="og:url" content="'+escape(canonical)+'">',
          '<meta property="og:type" content="website">',
          image ? '<meta property="og:image" content="'+escape(image)+'"><meta name="twitter:card" content="summary_large_image">' : '',
          '<script type="application/ld+json">'+json({'@context':'https://schema.org','@graph':graph})+'</script>',
          route === '/' ? '<link rel="preload" as="image" href="/products/cards/fit-first.webp" media="(min-width: 761px)" fetchpriority="high"><link rel="preload" as="image" href="/products/cards/fit-mobile.webp" media="(max-width: 760px)" fetchpriority="high">' : ''
        ].join('\n')
      ].join('\n')
      const links = isFaq ? '<a href="/?page=orders">My orders</a>' : policy ? policy.sections.map(([heading, ...paragraphs]) =>
        '<h2>'+escape(heading)+'</h2>'+paragraphs.map(text => '<p>'+escape(text)+'</p>').join('')).join('') :
        route === policies && groupIds ? groupIds.map(id => {
          const title = id === 'faq' ? 'FAQ' : topics.find(t => t.id === id).title
          return '<a href="'+escape(policies+'&policy='+id+'&section='+group)+'">'+escape(title)+'</a>'
        }).join(' ') :
        route === policies ? individualPolicies.map(t => '<a href="'+escape(policyUrl(t))+'">'+escape(t.title)+'</a>').join(' ') : listed.map(k=>'<a href="'+escape(urls[k])+'">'+escape(c.names[k])+' · ₹'+c.prices[k]+'</a>').join(' ')
      const content = privatePage ? '' : '<main id="searchCopy" class="wrap"><h1>'+escape(heading)+'</h1><p>'+escape(desc)+'</p>'+
        (i >= 0 ? '<p>Available sizes · '+escape(sizes.join(', ') || 'Sold out')+'</p><a href="/?page=shop">Shop all</a>' : links)+'</main>'
      const help = privatePage || (page === 'policies' && !isFaq) ? '' : `<section id="shoppingHelp" class="wrap answers"><h2>Shopping at OFFHOUR</h2>
        <details><summary>How do I find clothes in my budget?</summary><p>Choose your fit, style and price per piece in <a href="/#find-your-fit">Find your fit</a>. Prices are in Indian rupees. Open a product to check its available sizes.</p></details>
        <details><summary>Can I choose different sizes for a full outfit?</summary><p>Yes. Choose your top size and trouser waist separately in <a href="/?page=outfits">Outfits</a>. Add either piece or the full look.</p></details>
        <details><summary>Where can I track an order?</summary><p>Open <a href="/?page=orders">My orders</a> and sign in. For a guest order, use the browser you checked out with and select the option to link guest orders.</p></details>
        <details><summary>Which categories can I shop?</summary><p>${categories.map(t=>'<a href="'+escape(categoryUrl(t))+'">'+escape(t)+'</a>').join(' · ')}</p></details>
      </section>`
      const template = fs.readFileSync(fs.existsSync('dist/index.html') ? path.resolve('dist/index.html') : 'index.html','utf8')
      const parts = {HOME_PREVIEW:!privatePage && route === "/" ? preview : "", HEAD_TAGS:head, SEARCH_CONTENT:content, SHOPPING_HELP:help, MEMBER_SCRIPT:'<script>window.member='+json(req.member)+';window.storeCatalog='+json(req.storeCatalog)+'</script>'}
      res.type('html').send(template.replace(/<!--([A-Z_]+)-->/g,(match,key)=>parts[key] ?? match))
    }
  }
}
