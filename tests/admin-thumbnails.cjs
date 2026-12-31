// Run after npm run build with Playwright available to Node.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'msedge'})
try{
const p=await b.newPage()
p.setDefaultTimeout(4500)
p.on('pageerror',e=>console.log(e.message))
const lines=[14,1,7,...Array.from({length:36},(_,i)=>i).filter(i=>![14,1,7].includes(i))].map(i=>({i,name:'Product '+i,sku:'OH-036B',size:'XL',amount:1799}))
const order={id:'9639AA69',status:'Confirmed',customer:{name:'Sample',city:'Chennai',state:'Tamil Nadu',address:'Example address',pin:'600001'},lines,total:10794,date:new Date(),payment:'COD'}
await p.route('**/*',r=>{
 const url=new URL(r.request().url())
 const path=url.pathname
 if(path.startsWith('/api/'))return r.fulfill({json:path.endsWith('me')?{authenticated:true}:path.endsWith('list')?{orders:[order],stock:[],products:[],stats:{totalOrders:1,revenue:0,lowStockCount:0}}:[]})
 const file=path==='/admin'?'/index.html':path
 if(url.host==='localhost' && require('fs').existsSync('dist'+file))return r.fulfill({path:'dist'+file})
 return r.abort()
})
await p.goto('http://localhost/admin')
await p.locator('.ohNavBtn').filter({hasText:'Orders'}).click()
await p.click('.orderActions button:last-child')
await p.waitForSelector('.orderDialog[open]')
for(const width of [1440,390,320]){
 await p.setViewportSize({width,height:800})
 const crops = await p.locator('.orderDialog .boardPhoto, .packingStack .boardPhoto').evaluateAll(nodes=>nodes.map(node=>{
   if(node.tagName==='IMG')return getComputedStyle(node).objectFit
   const photo=node.querySelector('.photo')
   const css=getComputedStyle(photo)
   return [css.backgroundImage.split("/").pop().split(".")[0],css.backgroundSize,css.backgroundPosition,photo.offsetWidth===node.clientWidth]
 }))
 assert.equal(crops.length,39)
 // Grove Shirt, Roof Crew and Dock Cargos use two different sheets.
 const expected=[['set2','300% 300%','50% 0%',true],['pieces','300% 300%','50% 0%',true],['pieces','300% 300%','0% 100%',true]]
 assert.deepEqual(crops.slice(0,3),expected)
 assert.deepEqual(crops.slice(3,6),expected)
 for(const [,size,,fits] of crops.slice(3,27)){
   assert.match(size,/^[23]00% [23]00%$/)
   assert.ok(fits)
 }
 for(const fit of crops.slice(27))assert.equal(fit,'contain')
 console.log(width,'PASS')
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

