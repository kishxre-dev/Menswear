const account=window.member
const mascot=k=>'<div aria-hidden="true" class="clockArt '+k+'"></div>'
const emptyView=k=>`<section class="noPieces">${mascot(k)}<h2>${k==='wish'?'Your wishlist is empty':'No orders yet'}</h2><p>${k==='wish'?'Tap the heart on a piece to save it here.':'Your order details and delivery status will appear here.'}</p><a href="?page=shop">Continue shopping →</a></section>`
async function sessionAction(action,data={}){
 const res=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const result=await res.json()
 if(!res.ok)throw Error(result.error)
 return result
}
function signIn(host,wish,register=false){
 host.className='memberScreen'
 host.innerHTML=`<div class="memberCard"><div class="campaign"><b>OFFHOUR</b><span>ON YOUR<br><i>OWN TIME.</i></span></div>
 <form id="memberForm"><h1>${register?'Create account':'Welcome back'}</h1>
 <p>${sessionStorage.ohPlaced&&!wish?'Order confirmed. Sign in and link your guest orders to see the details.':wish?'Sign in to save your favourite pieces.':'Sign in to view and track your orders.'}</p>
 <label>Mobile number<div class="authField"><span>+91</span><input required type="tel" autocomplete="username" name="phone" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" placeholder="10-digit mobile number"></div></label>
 <label>Password<div class="authField"><input required name="password" type="password" minlength="8" maxlength="128" autocomplete="${register?'new':'current'}-password" placeholder="At least 8 characters"><button type="button" id="revealPass">Show</button></div></label>
 ${!wish?'<label class="claim"><input type="checkbox" name="claim"> Link guest orders from this browser to my account</label>':''}
 <div role="alert"></div><button class="authSubmit">${register?'Create account':'Log in'} →</button>
 <div class="switchMode">${register?'Already a member?':'New to OFFHOUR?'} <button type="button">${register?'Log in':'Register now'}</button></div>
 <a href="?page=shop">Continue shopping</a></form></div>`
 const f=host.querySelector('form'),pass=f.elements.password
 f.querySelector('#revealPass').onclick=e=>{pass.type=pass.type==='password'?'text':'password';e.target.textContent=pass.type==='password'?'Show':'Hide'}
 f.querySelector('.switchMode button').onclick=()=>{const phone=f.elements.phone.value;signIn(host,wish,!register);host.querySelector('[name=phone]').value=phone}
 f.onsubmit=async e=>{
 e.preventDefault()
 const submit=f.querySelector('.authSubmit')
 submit.disabled=true
 try{
 await sessionAction(register?'register':'login',{phone:f.elements.phone.value,password:pass.value,claim:!!f.elements.claim?.checked,token:localStorage.ohGuest})
 localStorage.memberChange=crypto.randomUUID();if(f.elements.claim?.checked){localStorage.ohGuest=crypto.randomUUID();delete sessionStorage.ohPlaced}
 if(wish&&sessionStorage.wantItem){
 await sessionAction('favourite',{item:Number(sessionStorage.wantItem),save:true})
 delete sessionStorage.wantItem
 }
 location.reload()
 }catch(err){f.querySelector('[role=alert]').textContent=err.message;submit.disabled=false}
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
window.addEventListener('storage',e=>{if(e.key==='memberChange')location.reload()})
document.addEventListener('click',async e=>{
 if(!e.target.closest('[data-logout]'))return
 await sessionAction('logout')
 localStorage.memberChange=crypto.randomUUID()
 delete sessionStorage.wantItem
 location.replace('?')
})
;(()=>{
const route=params.get('page')
const el=document.createElement('main')
const token=localStorage.ohGuest||(localStorage.ohGuest=crypto.randomUUID())
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const api=async(path,d={})=>{
 const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...d})})
 const data=await r.json()
 if(!r.ok)throw Error(data.error)
 return data
}
const fail=e=>{const alert=document.querySelector('#msg');if(alert)alert.textContent=e.message}
const animate=()=>{if(canMove())gsap.from('.commerce h1,.block,.entry',{opacity:0,y:24,stagger:.04,duration:.48,clearProps:'all'})}
const lines=()=>cart.map(([i,size])=>({i,size}))
const orderHTML=(o,admin=false)=>`<article class="receipt"><div class="split"><b>#${o.id.slice(0,8).toUpperCase()} · ${new Date(o.date).toLocaleDateString('en-IN')}</b><mark>${o.status}</mark></div>
${o.lines.map(l=>'<div class="split"><a href="'+link(l.i)+'">'+l.name+' · '+l.size+'</a>'+money(l.amount)+'</div>').join('')}
<div class="split"><b>${o.payment}</b><strong>${money(o.total)}</strong></div>
<p>${['name','address','city','state','pin','phone'].map(k=>esc(o.customer[k])).join(', ')}</p>
${!admin&&o.url&&o.url.startsWith('https://')?'<a class="pill" href="'+esc(o.url)+'">Pay with Razorpay ↗</a>':''}
${admin?({Confirmed:['Packed','Cancelled'],Packed:['Shipped','Cancelled'],Shipped:['Delivered']}[o.status]||[]).filter(s=>s!=='Cancelled'||o.payment!=='Paid').map(s=>'<button class="mini" data-order="'+o.id+'" data-next="'+s+'">Mark '+s+'</button>').join(''):''}</article>`
const side=document.createElement('dialog')
side.id='bagDrawer'
side.className='commerce purchasePage'
side.setAttribute('aria-labelledby','bagTitle')
side.innerHTML='<div class="bagHead"><h2 id="bagTitle"></h2><button aria-label="Close bag">×</button></div><div class="bagShip">Free delivery on your order</div><div role="alert" class="bagError"></div><div class="bagBody"></div>'
document.body.append(side)
const sideArea=side.querySelector('.bagBody')
let openedWith,revision=0
function setCount(){
 side.querySelector('#bagTitle').textContent='Your bag ('+cart.length+')'
 side.querySelector('.bagShip').hidden=!cart.length
}
const bagError=e=>side.querySelector('.bagError').textContent=e.message
side.querySelector('button').onclick=()=>side.close()
side.onclick=e=>{
 if(e.clientX<side.getBoundingClientRect().left||e.target.closest('.back')){e.preventDefault();side.close()}
}
side.onclose=async()=>{
 if(route!=='checkout'||openedWith===JSON.stringify(cart))return
 const old=document.querySelector('#addressForm')
 const values=old&&new FormData(old)
 if(old)old.inert=true
 try{
 await basket(true)
 const form=document.querySelector('#addressForm')
 if(form&&values){
 for(const [key,value] of values)form.elements[key].value=value
 form.dispatchEvent(new Event('change'))
 }
 }catch(e){fail(e)}finally{if(old)old.inert=false}
}
window.bag=()=>{
 if(side.open)return
 document.querySelectorAll('dialog[open]').forEach(d=>d.close())
 openedWith=JSON.stringify(cart)
 setCount()
 sideArea.innerHTML='<p class="bagLoading">Updating your bag…</p>'
 side.showModal()
 basket(false).catch(bagError)
}
document.addEventListener('click',e=>{
 if(e.target.closest('a[href="?page=cart"]')&&!e.ctrlKey&&!e.metaKey){e.preventDefault();bag()}
})
if(route==='cart'){location.replace('?page=shop&bag=open');return}
if(params.get('bag')==='open'){
 history.replaceState(null,'','?page=shop')
 bag()
}
if(route!=='checkout')window.addEventListener('storage',e=>{
 if(e.key!=='offhour')return
 cart=JSON.parse(e.newValue||'[]')
 count.textContent=cart.length
 if(side.open)basket(false).catch(bagError)
})

async function basket(check){
 const area=check?$('#bodyArea'):sideArea
 const ticket=check?0:++revision
 if(check)$('#msg').textContent=''
 else{setCount();side.querySelector('.bagError').textContent=''}
 if(!cart.length){
 area.innerHTML='<section class="emptyBag">'+mascot('bagArt')+'<h2>Your bag is empty</h2><p>Find your next look.</p><div class="bagCategories">'+['Shirts','Jeans','Hoodies','T-shirts'].map(t=>'<a href="?page=shop&category='+t+'">'+t+'</a>').join('')+'</div><a class="pill" href="?page=shop">Continue shopping →</a>'+(!account.logged?'<a class="loginLink" href="?page=orders">Log in</a>':'')+'</section>'
 return
 }
 const snapshot=JSON.stringify(cart)
 const [{stock,online},q]=await Promise.all([api('stock'),api('quote',{lines:lines()})])
 if(!check&&ticket!==revision)return
 const groups=new Map()
 for(const [i,s] of cart){const k=i+'_'+s;groups.set(k,(groups.get(k)||0)+1)}
 let blocked=false
 const sizes=i=>stock.filter(x=>x.sku==='OH-'+String(i+1).padStart(3,'0'))
 const qty=(i,s)=>groups.get(i+'_'+s)||0
 const rows=Array.from(groups,([k,n])=>{
 const [a,s]=k.split('_'),i=Number(a),variants=sizes(i),max=variants.find(x=>x.size===s)?.qty||0
 if(n>max)blocked=true
 return `<article class="entry"><a href="${link(i)}">${flat(i)}</a>
 <div><small>${types[i]} · ${tones[i]}</small><a href="${link(i)}"><strong>${names[i]}</strong></a>
 ${check?'<p>Size '+s+' &nbsp; / &nbsp; Qty '+n+'</p>':`<div class="adjust">
 <select aria-label="Size for ${names[i]}" data-size="${k}">${variants.map(v=>'<option value="'+v.size+'" '+(v.size===s?'selected':v.qty<qty(i,v.size)+n?'disabled':'')+'>Size '+v.size+'</option>').join('')}</select>
 <div><button data-k="${k}" data-op="minus" aria-label="Decrease quantity" ${n===1?'disabled':''}>−</button><b>${n}</b><button data-k="${k}" data-op="plus" aria-label="Increase quantity" ${n>=max||cart.length>=80?'disabled':''}>+</button></div></div>
 <button data-k="${k}" data-op="remove">Remove</button>`}
 ${n>max?'<p class="bad">'+(max?'Only '+max+' available':'Sold out')+'</p>':''}</div>
 <div><b>${money(prices[i]*n)}</b>${mrp[i]>prices[i]?'<br><s>'+money(mrp[i]*n)+'</s>':''}</div></article>`
 }).join('')
 const summary=`<aside class="block"><h2>Order summary</h2><small>${cart.length} item${cart.length===1?'':'s'}</small>${check?rows:''}
 <div class="bill"><div class="split">List price <span>${money(q.total+q.savings)}</span></div><div class="split">Offer savings <mark>−${money(q.savings)}</mark></div><div class="split">Delivery <span>Free</span></div></div>
 <div class="split grand">Total <b>${money(q.total)}</b></div>
 ${blocked?'<p class="bad">Update the unavailable items in your bag to continue.</p>':check?'<button type="submit" form="addressForm" class="pill" id="submitOrder">Place order · '+money(q.total)+'</button>':'<a class="pill" href="?page=checkout">Proceed to checkout →</a>'}
 <a class="back" href="${check?'?page=cart':'?page=shop'}">${check?'Edit bag':'Continue shopping'}</a></aside>`
 const fields=[['name','Full name','name'],['phone','Mobile number','tel','[6-9][0-9]{9}'],['address','House, street and area','street-address'],['city','City','address-level2'],['state','State','address-level1'],['pin','PIN code','postal-code','[1-9][0-9]{5}']]
 area.innerHTML='<div class="layout">'+(check?`<form id="addressForm"><h2>Delivery address</h2><div class="fields">${fields.map(([k,t,ac,pattern])=>'<label>'+t+'<input name="'+k+'" required autocomplete="'+ac+'" '+(pattern?'inputmode="numeric" maxlength="'+(k==='phone'?10:6)+'" placeholder="'+(k==='phone'?'10-digit mobile number':'6-digit PIN')+'" pattern="'+pattern+'"':'maxlength="200" pattern=".*\\S.*"')+'></label>').join('')}</div><h2>Payment method</h2><label class="pay"><input type="radio" name="method" value="COD" checked> Cash on delivery</label>${online?'<label class="pay"><input type="radio" name="method" value="Online"> Razorpay · UPI or card</label>':''}</form>`:'<section>'+rows+'</section>')+summary+'</div>'
 if(!check){
 area.querySelectorAll('[data-op],[data-size]').forEach(b=>{
 const update=async()=>{
 const k=b.dataset.k||b.dataset.size
 const match=x=>x.join('_')===k
 const before=cart.slice()
 if(b.dataset.size)cart=cart.map(x=>match(x)?[x[0],b.value]:x)
 else if(b.dataset.op==='plus')cart.push(cart.find(match))
 else if(b.dataset.op==='minus')cart.splice(cart.findIndex(match),1)
 else cart=cart.filter(x=>!match(x))
 const scroll=area.querySelector("section").scrollTop
 area.inert=true
 save()
 try{await basket(false);area.querySelector("section").scrollTop=scroll}
 catch(err){cart=before;save();setCount();if(b.dataset.size)b.value=k.split('_')[1];bagError(err)}
 finally{area.inert=false}
 }
 if(b.dataset.size)b.onchange=update;else b.onclick=update
 })
 return
 }
 const form=$('#addressForm'),btn=$('#submitOrder')
 if(blocked){form.onsubmit=e=>e.preventDefault();return}
 form.onchange=()=>{btn.textContent=(form.elements.method.value==='Online'?'Pay now':'Place order')+' · '+money(q.total)}
 form.onsubmit=async e=>{
 e.preventDefault()
 if(btn.disabled)return
 if(snapshot!==JSON.stringify(cart)||snapshot!==localStorage.offhour){fail(Error('Your bag has changed. Refresh to review it.'));$('#msg').scrollIntoView();return}
 btn.disabled=true;btn.textContent='Placing order…'
 try{
 const payload={...Object.fromEntries(new FormData(form)),lines:lines(),expected:q.total}
 const key=JSON.stringify([payload.lines,q.total])
 if(localStorage.ohKey!==key||!localStorage.ohId){localStorage.ohKey=key;localStorage.ohId=crypto.randomUUID()}
 const o=await api('checkout',{...payload,id:localStorage.ohId})
 cart=[];save();delete localStorage.ohId;delete localStorage.ohKey
 if(!account.logged&&!o.url)sessionStorage.ohPlaced='yes';location.replace(o.url||'?page=orders')
 }catch(err){fail(err);btn.disabled=false;btn.textContent='Retry order';$('#msg').scrollIntoView()}
 }
}
let password=''
async function admin(action='list',data={}){
 const {stock,orders}=await api('admin/'+action,{...data,password})
 $('#msg').textContent=action==='list'?'':'Saved'
 $('#bodyArea').innerHTML=`<div class="split"><h2>${orders.length} orders</h2><button class="mini" onclick="location.reload()">Sign out</button></div><div class="layout"><div>${orders.map(o=>orderHTML(o,true)).join('')||'<p>No orders yet.</p>'}</div><div><h2>Inventory</h2>
 ${names.map((n,i)=>{const sku='OH-'+String(i+1).padStart(3,'0'),rows=stock.filter(x=>x.sku===sku);return '<details '+(sku===data.sku?'open':'')+'><summary>'+sku+' · '+n+' ('+rows.reduce((s,x)=>s+x.qty,0)+')</summary>'+rows.map(x=>'<form class="split" data-sku="'+sku+'" data-size="'+x.size+'" data-old="'+x.qty+'">'+x.size+'<input aria-label="Stock" type="number" required min="0" max="99999" value="'+x.qty+'"><button class="mini">Save</button></form>').join('')+'</details>'}).join('')}</div></div>`
 el.querySelectorAll('[data-sku]').forEach(f=>f.onsubmit=e=>{e.preventDefault();admin('stock',{...f.dataset,old:+f.dataset.old,qty:f.querySelector('input').valueAsNumber}).catch(fail)})
 el.querySelectorAll('[data-order]').forEach(b=>b.onclick=async()=>{if(await window.storeDialog.confirm({title:'Update order?',message:'Mark order #'+b.dataset.order.slice(0,8)+' as '+b.dataset.next+'?',action:'Mark as '+b.dataset.next.toLowerCase(),danger:b.dataset.next==='Cancelled'}))admin('status',{id:b.dataset.order,status:b.dataset.next}).catch(fail)})
}
async function init(){
 const label={cart:'Your bag',checkout:'Checkout',admin:'Store admin',orders:'My orders'}[route]
 if(label){
 $('.hero').replaceWith(el);$('#drop').remove();$('#collections').remove()
 el.className='wrap store commerce'
 el.innerHTML='<h1 class="title">'+label+'<span class="burst">✸</span></h1><p id="msg" role="alert"></p><div id="bodyArea"></div>'
 if(route==='cart'||route==='checkout'){
 el.classList.add('purchasePage')
 el.insertAdjacentHTML('afterbegin','<div class="path"><a href="?">Home</a> / <a href="?page=shop">Shop all</a> / '+(route==='checkout'?'<a href="?page=cart">Your bag</a> / Checkout':'Your bag')+'</div>')
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 window.addEventListener('storage',e=>{if(e.key==='offhour')location.reload()})
 }
 if(route==='admin'){
 $('#bodyArea').innerHTML='<form class="block" id="login"><label>Admin key<input type="password" required autocomplete="current-password"></label><button class="pill">Sign in ↗</button></form>'
 $('#login').onsubmit=e=>{e.preventDefault();password=$('#login input').value;admin().catch(fail)}
 }else if(route==='orders'){
 if(!account.logged)return signIn(el,false);el.classList.add('purchasePage');const list=await api('orders')
 $('#bodyArea').innerHTML=list.map(o=>orderHTML(o)).join('')||emptyView('parcel')
 }else await basket(route==='checkout')
 animate();return
 }
 if(id>=0){
 const {stock}=await api('stock')
 const buttons=Array.from(document.querySelectorAll('.sizes button'))
 for(const b of buttons)b.disabled=!stock.some(x=>x.sku==='OH-'+String(id+1).padStart(3,'0')&&x.size===b.innerText&&x.qty>0)
 $('#add').disabled=buttons.every(b=>b.disabled)
 $('.info').insertAdjacentHTML('beforeend','<details><summary>Which sizes are available?</summary><p>'+ (buttons.filter(b=>!b.disabled).map(b=>b.innerText).join(', ')||'Sold out')+'</p></details>')
 }else if(!route){
 $('#drop').insertAdjacentHTML('beforebegin','<a class="sale" href="?product=pulse-tee"><span>Graphic tees</span><b>Pulse Tee · <s>₹1,499</s> ₹1,199 ↗</b></a>')
 }
}
init().catch(fail)
})()
;(()=>{
const box=document.createElement('dialog')
box.id='finder'
box.setAttribute('aria-labelledby','findTitle')
box.innerHTML=`<div class="findTop"><div class="row"><h2 id="findTitle">Search <span>✸</span></h2><button aria-label="Close search" class="dismiss">×</button></div>
<div class="query"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg><input autocomplete="off" autofocus aria-label="Search products" placeholder="Search by product, colour or fit" enterkeyhint="search"><button class="reset" hidden>Clear</button></div>
<div class="shortcuts">${['T-shirts','Hoodies','Shirts','Jeans','Cargos'].map(t=>'<button aria-pressed="false">'+t+'</button>').join('')}</div></div>
<div class="findMeta row"><b aria-live="polite"></b><a href="?page=shop">Shop all ↗</a></div><div class="findGrid"></div>`
document.body.append(box)
const input=box.querySelector('input'),grid=box.querySelector('.findGrid'),chips=box.querySelectorAll('.shortcuts button'),clear=box.querySelector('.reset')
let category=''
const clean=s=>s.toLowerCase().replace(/[-–]/g,'').trim()
function update(){
 const q=clean(input.value)
 const found=q||category?names.map((_,i)=>i).filter(i=>(!category||types[i]===category)&&q.split(/\s+/).every(w=>clean([names[i],types[i],tones[i],cuts[i],'OH-'+String(i+1).padStart(3,'0')].join(' ')).includes(w))):[15,13,10,12]
 clear.hidden=!input.value&&!category
 chips.forEach(c=>c.setAttribute('aria-pressed',category===c.textContent))
 box.querySelector('.findMeta b').textContent=q||category?found.length+' result'+(found.length===1?'':'s'):'Featured pieces'
 grid.innerHTML=found.map(i=>`<a href="${link(i)}"><div class="findPic">${flat(i)}</div><strong>${names[i]}</strong><small>${tones[i]}</small><div>${money(prices[i])} ${mrp[i]>prices[i]?'<s>'+money(mrp[i])+'</s>':''}</div></a>`).join('')||'<div class="notFound">No pieces found. Try another colour or category.<br><button>Reset search ↗</button></div>'
 grid.scrollTop=0
 if(!found.length)grid.querySelector('button').onclick=reset
}
function reset(){input.value='';category='';update();input.focus()}
chips.forEach(c=>c.onclick=()=>{category=category===c.textContent?'':c.textContent;update()})
input.oninput=update
input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)grid.querySelector('a')?.click();if(e.key==='ArrowDown'){e.preventDefault();grid.querySelector('a')?.focus()}}
clear.onclick=reset
box.querySelector('.dismiss').onclick=()=>box.close()
box.onclick=e=>{if(e.target===box){const r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close()}}
window.openSearch=()=>{box.showModal();reset()}
})()
;(()=>{
 if(routeName()==='shop'){
 const chosen=params.get('category')
 if(['Pants','Shirts','Formal','Casual','Streetwear','Activewear'].includes(chosen))document.querySelector('[data-filter="'+chosen+'"]')?.click()
 return
 }
 function routeName(){return params.get('page')}
 if(!document.querySelector('.hero')||routeName())return
 const edit=document.createElement('section')
 edit.className='duo wrap'
 edit.setAttribute('aria-label','Shirts and pants')
 edit.innerHTML='<div class="switcher"><button>Shirts</button><button>Pants</button><a href="?page=outfits">View outfits ↗</a></div><div class="spread"></div>'
 document.querySelector('.hero').after(edit)
 const spread=edit.querySelector('.spread')
 const buttons=edit.querySelectorAll('button')
 function select(n){
 const category=['Shirts','Pants'][n],ids=n?[8,7]:[12,14]
 buttons.forEach((b,k)=>b.setAttribute('aria-pressed',n===k))
 spread.innerHTML='<a class="poster" href="'+link(ids[0])+'" aria-label="'+names[ids[0]]+'" style="background-position:'+(n?'right':'left')+' top"></a><div class="rack"><h2>'+category+'<i>✸</i></h2><div class="picks">'+ids.map(piece).join('')+'</div><a class="allPieces" href="?page=shop&category='+category+'">Shop all '+category.toLowerCase()+' <span>↗</span></a></div>'
 if(canMove())gsap.from(spread.querySelectorAll('.poster,h2,.piece'),{opacity:0,y:16,duration:.45,stagger:.06,clearProps:'opacity,transform'})
 }
 buttons.forEach((b,i)=>b.onclick=()=>select(i))
 select(0)

 if(canMove())gsap.from(edit,{scrollTrigger:{trigger:edit,start:'top 91%',once:true},opacity:0,y:48,duration:.7,stagger:.12,ease:'power3.out',clearProps:'all'})
 ScrollTrigger.refresh()
})()

;(()=>{
const model=document.querySelector('#wear')
if(!model)return
const buttons=[...document.querySelectorAll('.garment')]
let pair=[3,8]
const hero=model.closest('.mix')
const campaign=document.createElement('section')
campaign.className='trio'
campaign.hidden=true
campaign.innerHTML='<img alt="Three menswear looks with a blue dress shirt, ivory camp shirt and burgundy hoodie" src="/images/trio.webp"><div><small>OFFHOUR &nbsp; / &nbsp; MENSWEAR</small><h2>FROM WORK<br>TO WEEKEND<span>.</span></h2><a href="?page=shop">Shop the collection &nbsp; ↗</a></div>'
const deck=document.createElement('div')
deck.className='campaignDeck'
deck.setAttribute('aria-label','OFFHOUR collections')
deck.setAttribute('role','region')
hero.before(deck)
const third=document.createElement('section')
third.className='trio'
third.hidden=true
third.innerHTML='<img src="/images/crew.webp" alt="Three friends in a flannel shirt, green camp shirt and black bomber jacket"><div><small>OFFHOUR &nbsp; / &nbsp; THE CASUAL EDIT</small><h2>OFF THE<br>CLOCK<span>.</span></h2><a href="?page=shop&category=Shirts">Shop shirts &nbsp; ↗</a></div>'
function poster(theme,title,order){
 const panel=document.createElement('section')
 panel.className='lookPoster '+theme
 panel.hidden=true
 panel.innerHTML='<h2>'+title+'</h2>'+order.map(n=>'<i aria-hidden="true" style="background-image:url(/runway'+(n<3?1:2)+'.png);background-position:'+n%3*50+'% center"></i>').join('')+'<a href="?page=outfits">Shop outfits ↗</a>'
 return panel
}
const lineup=poster('lineup','OFFHOUR STUDIO',[0,3,1,5,4,2])
const night=poster('nightEdit','AFTER DARK',[2,0,4])
const slides=[hero,campaign,third,lineup,night],labels=['Mix & Match','Work to Weekend','Off the Clock','Studio','After Dark']
const switcher=document.createElement('div')
switcher.className='heroSwitch'
const tabs=labels.map((label,i)=>{
 const tab=document.createElement('button')
 tab.textContent=label
 tab.setAttribute('aria-label',label)
 tab.setAttribute('aria-pressed',i===0)
 tab.onclick=()=>go(i)
 switcher.append(tab)
 return tab
})
const play=document.createElement('button')
play.className='slidePlay'
switcher.append(play)
deck.append(...slides,switcher)
let current=0,timer,transition,gesture,paused=!canMove(),visible=true,hover=false,held=false
function schedule(){
 clearTimeout(timer)
 if(paused||document.hidden||!visible||held||hover||deck.querySelector(':focus-visible:not(.slidePlay)')||document.querySelector('dialog[open]'))return
 timer=setTimeout(()=>go((current+1)%slides.length,1),current===0?7500:5500)
}
function go(i,direction=(i-current+slides.length)%slides.length===1?1:-1){
 transition?.progress(1)
 if(current===i){schedule();return}
 const from=slides[current],to=slides[i]
 current=i
 tabs.forEach((t,n)=>t.setAttribute('aria-pressed',n===i))
 from.inert=true
 to.hidden=false
 to.inert=false
 const finish=()=>{from.hidden=true;gsap.set([from,to],{clearProps:'transform'});transition=null}
 if(canMove()){
 transition=gsap.timeline({defaults:{duration:.78,ease:'power3.inOut'},onComplete:finish})
 .fromTo(to,{xPercent:direction*100},{xPercent:0},0)
 .to(from,{xPercent:-direction*100},0)
 }else finish()
 schedule()
}
function setPlayback(){
 play.setAttribute('aria-label',paused?'Play banners':'Pause banners')
 play.textContent=paused?'▶':'Ⅱ'
 schedule()
}
play.onclick=()=>{paused=!paused;setPlayback()}
deck.addEventListener('pointerdown',e=>{
 if(!e.isPrimary)return
 held=true;schedule()
 if(e.pointerType==='touch'&&!transition&&!e.target.closest('.garment,button,a'))gesture={x:e.clientX,y:e.clientY,id:e.pointerId}
})
function release(e){
 if(!held||!e.isPrimary)return
 held=false
 if(gesture?.id===e.pointerId&&e.type==='pointerup'){
 const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y
 if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.3){
 const dir=dx<0?1:-1
 go((current+dir+slides.length)%slides.length,dir)
 }
 }
 gesture=null;schedule()
}
window.addEventListener('pointerup',release)
window.addEventListener('pointercancel',release)
hero.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'&&e.target.closest('.garment,#buildFit')){hover=true;schedule()}})
hero.addEventListener('pointerout',e=>{if(hover&&e.target.closest('.garment,#buildFit')){hover=false;schedule()}})
deck.addEventListener('focusin',schedule)
deck.addEventListener('focusout',()=>queueMicrotask(schedule))
document.addEventListener('visibilitychange',schedule)
new MutationObserver(schedule).observe(document.body,{attributes:true,attributeFilter:['open'],subtree:true})
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule()}).observe(deck)
setPlayback()

let swap
function changeOutfit(i){
 if(pair.includes(i))return
 swap?.progress(1)
 const previous=model.style.backgroundPositionX
 pair[i<6?0:1]=i
 render()
 if(!canMove())return
 const next=model.style.backgroundPositionX
 const old=document.createElement('span'),fresh=document.createElement('span')
 old.style.backgroundPositionX=previous
 fresh.style.backgroundPositionX=next
 model.append(old,fresh)
 model.style.backgroundImage='none'
 const phase={edge:-15}
 const angle=i<6?'171deg':'9deg'
 function sweep(){
 const p=phase.edge
 old.style.maskImage='linear-gradient('+angle+',transparent '+(p-5)+'%,black '+(p+4)+'%)'
 fresh.style.maskImage='linear-gradient('+angle+',black '+(p-4)+'%,transparent '+(p+5)+'%)'
 }
 sweep()
 swap=gsap.to(phase,{edge:115,duration:.58,ease:'power2.inOut',onUpdate:sweep,onComplete(){
 model.style.removeProperty('background-image')
 old.remove();fresh.remove();swap=null
 }})
}

function render(){
 document.getElementById('fitNames').textContent=pair.map(i=>names[i]).join(' + ')
 model.style.backgroundPositionX=((pair[0]===0?2:0)+(pair[1]===10?1:0))*100/3+'%'
 model.setAttribute('aria-label',pair.map(i=>names[i]).join(' with '))
 for(const b of buttons)b.setAttribute('aria-pressed',pair.includes(+b.dataset.id))
}
for(const b of buttons){
 const i=+b.dataset.id
 b.title=names[i]
 b.setAttribute('aria-label',names[i])
 let start,drag=false
 function choose(){changeOutfit(i)}
 b.onclick=e=>{if(!drag||!e.detail)choose()}
 b.onpointerdown=e=>{
 if(e.button||!e.isPrimary)return
 drag=false
 start=e
 b.setPointerCapture(e.pointerId)
 }
 b.onpointermove=e=>{
 if(start?.pointerId!==e.pointerId)return
 const x=e.clientX-start.clientX,y=e.clientY-start.clientY
 if(Math.hypot(x,y)>5)drag=true
 if(!drag)return
 b.classList.add('moving')
 b.style.translate=x+'px '+y+'px'
 }
 b.onpointercancel=b.onpointerup=e=>{
 if(start?.pointerId!==e.pointerId)return
 start=null
 b.classList.remove('moving')
 b.style.translate=''
 const r=model.getBoundingClientRect()
 if(drag&&e.type==='pointerup'&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)choose()
 }
}
render()
if(canMove())gsap.from(buttons,{opacity:0,y:24,stagger:.09,duration:.5,clearProps:'transform,opacity'})
document.querySelector('#buildFit').onclick=async()=>{
 const ids=[...pair]
 show('Build a look','<form id="mixBuy">'+ids.map((i,k)=>'<div class="line"><a href="'+link(i)+'">'+names[i]+' ↗<br>'+money(prices[i])+'</a><select required aria-label="'+names[i]+' size"><option value="">'+(k?'Waist (in)':'Size')+'</option>'+(k?['28','30','32','34','36']:['S','M','L','XL','XXL']).map(s=>'<option>'+s+'</option>').join('')+'</select></div>').join('')+'<p role="status">Checking stock…</p><button class="pill" disabled>Add both to bag · '+money(prices[ids[0]]+prices[ids[1]])+'</button></form>')
 const f=document.querySelector('#mixBuy'),msg=f.querySelector('p'),submit=f.querySelector('button')
 try{
 const res=await fetch('/api/stock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:localStorage.ohGuest})})
 const {stock}=await res.json()
 const lists=[...f.querySelectorAll('select')]
 lists.forEach((s,k)=>{
 const i=ids[k]
 for(const opt of [...s.options].slice(1)){
 const qty=stock.find(x=>x.sku==='OH-'+String(i+1).padStart(3,'0')&&x.size===opt.value)?.qty||0
 opt.disabled=qty<=cart.filter(([j,size])=>j===i&&size===opt.value).length
 }
 })
 if(cart.length>78){msg.textContent='Make room for two items in your bag.';return}
 if(lists.some(s=>[...s.options].slice(1).every(o=>o.disabled))){msg.textContent='This combination is sold out. Try another piece.';return}
 msg.textContent=''
 submit.disabled=false
 f.onsubmit=e=>{
 e.preventDefault()
 submit.disabled=true
 ids.forEach((i,k)=>cart.push([i,lists[k].value]))
 save()
 bag()
 }
 }catch{msg.textContent='Unable to check sizes. Reopen to retry.'}
}
})()
;(()=>{
const shopUrl='?page=shop', url=t=>shopUrl+(t?'&category='+encodeURIComponent(t):'')
const groups={
 Collections:['Formal','Casual','Streetwear','Activewear','Accessories'],
 Topwear:['Shirts','T-shirts','Hoodies','Sweatshirts','Jackets'],
 Bottomwear:['Jeans','Chinos','Cargos','Trousers','Joggers']
}
const nav=$('header nav'), tools=$('header .tools')
const anchor=t=>'<a href="'+url(t)+'">'+(t||'All collections')+'</a>'
const pictures=[[12,15],[14,0],[8,10]]
const feature=i=>'<a class="featurePic" href="'+url(types[i])+'">'+flat(i)+'<strong>'+types[i]+' ↗</strong></a>'
nav.innerHTML=Object.entries(groups).map(([name,links],k)=>
 '<div class="navGroup"><a href="'+url(['','Topwear','Pants'][k])+'">'+name+'</a><button aria-label="Toggle '+name+'" aria-expanded="false">⌄</button><div class="mega"><div><small>MEN’S '+name.toUpperCase()+'</small>'+['',...links].map(anchor).join('')+'</div>'+pictures[k].map(feature).join('')+'<a class="offerBox" href="'+url('Offers')+'"><small>OFFHOUR OFFERS</small><b>Save up to ₹500</b>On selected pieces<span>Shop offers ↗</span></a></div></div>'
).join('')+'<a href="?page=outfits">Outfits</a>'
tools.insertAdjacentHTML('afterbegin','<a class="myOrders" href="?page=orders">Orders</a>')
tools.firstElementChild.nextElementSibling.insertAdjacentHTML('afterend','<a aria-label="Wishlist" href="'+url('Wishlist')+'"><svg viewBox="0 0 24 24"><path d="M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z"/></svg></a>')
let active,leaveTimer
function toggle(g){ clearTimeout(leaveTimer);
 if(active){active.classList.remove('expanded');active.querySelector('button').setAttribute('aria-expanded','false')}
 active=g
 if(g){g.classList.add('expanded');g.querySelector('button').setAttribute('aria-expanded','true')}
}
for(const g of nav.querySelectorAll('.navGroup')){
 g.onpointerenter=e=>{if(e.pointerType==='mouse')toggle(g)}
 g.onpointerleave=e=>{if(e.pointerType==='mouse')g.leave=setTimeout(()=>{if(active===g&&!g.matches(':hover'))toggle()},160)}
 g.querySelector('button').onclick=()=>toggle(active===g?null:g)
 g.onfocusout=e=>{if(!g.contains(e.relatedTarget)&&active===g)toggle()}
}
document.addEventListener('pointerdown',e=>{if(!active?.contains(e.target))toggle()})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active){active.querySelector('button').focus();toggle()}})
const menuButton=tools.querySelector('[aria-label=Menu]')
const menuSheet=document.createElement('dialog')
menuSheet.id='menuSheet'
menuSheet.setAttribute('aria-label','Main menu')
menuButton.setAttribute('aria-controls','menuSheet')
menuButton.setAttribute('aria-expanded','false')
menuSheet.innerHTML=`<div class="sheetTop"><a href="?" class="brand">OFFHOUR</a><button aria-label="Close menu">×</button></div>
<nav class="sheetLinks" aria-label="Shop">
<a href="?page=shop"><svg aria-hidden="true" viewBox="0 0 48 48"><path d="M16 6L3 14l6 11 6-4-1 20h22l-2-20 6 3 5-12-14-6Q24 16 16 6Z"/><path stroke="red" d="M24 17v13m-6-7h12m-10-5 9 10m0-10-9 10"/></svg>Shop all</a>
<details><summary><svg aria-hidden="true" viewBox="0 0 48 48"><path d="M19 12a5 5 0 1 1 7 5l-2 2v4L4 34q-2 4 3 4h34q5 0 2-4L24 23"/><path stroke="red" d="M9 18l4 2m-2-9 4 5m21-4-3 5"/></svg>Categories</summary>
<div class="categoryGrid"><a href="?#drop">New drop</a>${Object.entries(groups).map(([name,values],i)=>anchor(['','Topwear','Pants'][i])+values.map(anchor).join('')).join('')}</div></details>
<a href="?page=outfits"><svg aria-hidden="true" viewBox="0 0 48 48"><path fill="#161616" d="M18 14h21l6 28-11 1-6-19-3 19H14Z"/><path fill="white" d="M10 5 1 11l4 8 4-2-1 14h18l-1-14 4 2 4-9-10-5q-6 7-13 0Z"/><path stroke="red" d="M12 19q4-6 8-2t-7 6l9-2"/></svg>Outfits</a>
<a class="sheetOffer" href="${url('Offers')}"><svg aria-hidden="true" viewBox="0 0 48 48"><path fill="#ef0035" stroke="#ef0035" d="M23 2l5 10 10-6-2 12 10 3-8 7 5 11-12-2-6 9-6-10-12 4 4-12-10-6 11-5-3-11 11 6Z"/><path stroke="white" d="m18 30 12-13m-12 1a2 2 0 1 0 4 0 2 2 0 1 0-4 0m9 11a2 2 0 1 0 4 0 2 2 0 1 0-4 0"/></svg>Offers</a></nav>
<div class="sheetAccount"><a href="?page=orders">My orders</a><a href="${url('Wishlist')}">Wishlist</a><button data-about>About OFFHOUR</button>${account.logged?'<button data-logout>Log out</button>':'<a href="?page=orders">Log in / Register</a>'}</div>`
document.body.append(menuSheet)
menuButton.onclick=()=>{
 toggle()
 menuButton.setAttribute('aria-expanded','true')
 menuSheet.showModal()
 menuSheet.scrollTop=0
}
menuSheet.onclose=()=>menuButton.setAttribute('aria-expanded','false')
menuSheet.onclick=e=>{
 if(e.target.closest('[data-about]')){menuSheet.close();about();return}
 if(e.target.closest('a,.sheetTop button')||e.target===menuSheet&&e.clientX<menuSheet.getBoundingClientRect().left)menuSheet.close()
}
if(account.logged){
 const out=document.createElement('button');out.dataset.logout='';out.textContent='Log out';out.className='myOrders';tools.prepend(out)
}

if(!isShop||id>=0||!$('.store'))return
const store=$('.store')
store.classList.add('catalogue')
const category=params.get('category')
const all=names.map((_,i)=>i)
const valid=[...Object.values(groups).flat(),'Pants','Offers','Wishlist','Topwear']
const scope=valid.includes(category)?category:''
const title=scope||'All men collection'
if(scope==='Wishlist'&&!account.logged)return signIn(store,true)
let saved=new Set(account.saved)
if(scope==='Wishlist'&&!saved.size){store.innerHTML=emptyView('wish');return}
const sale=i=>mrp[i]>prices[i]
const matches=i=>!scope||types[i]===scope||moodItems[scope]?.includes(i)||(scope==='Pants'&&groups.Bottomwear.includes(types[i]))||(scope==='Topwear'&&groups.Topwear.includes(types[i]))||(scope==='Offers'&&sale(i))||(scope==='Wishlist'&&saved.has(i))
const base=all.filter(matches)
const colors=['Black','Grey','Black','Red','Black','White','Grey','Black','Blue','Black','Beige','Blue','Blue','Burgundy','Green','Black','Beige','Burgundy','Black','Beige','Blue','Grey','Grey','Black']
const swatches={Blue:'#496994',Grey:'#888',Red:'#be2828',Beige:'#dbc8a7',Burgundy:'#682636',Green:'#244936'}
function options(label,values){
 return '<fieldset><legend>'+label+'</legend>'+[...new Set(base.map(i=>values[i]))].sort().map(v=>'<label><input type="checkbox" name="'+label+'" value="'+v+'">'+(label==='Colour'?'<i style="background:'+(swatches[v]||v)+'"></i>':'')+v+'<small>'+base.filter(i=>values[i]===v).length+'</small></label>').join('')+'</fieldset>'
}
document.title=title+' — OFFHOUR'
store.innerHTML=`<div class="path"><a href="?">Home</a> / ${scope?anchor('')+' / ':''}${title}</div>
<div class="browse"><details class="refine" open><summary>Filters</summary><form>
<button type="reset">Clear all</button>
<fieldset><legend>Availability</legend><label><input type="checkbox" name="ready" disabled>In stock</label><label><input type="checkbox" name="sale">On sale</label></fieldset>
<fieldset><legend>Size</legend><div class="sizePick">Loading sizes…</div></fieldset>
${options('Colour',colors)}${options('Category',types)}</form></details>
<section><div class="catalogTop"><h1>${title}</h1><span aria-live="polite"></span><select aria-label="Sort products" id="sort"><option>Featured</option><option>Price low to high</option><option>Price high to low</option></select></div><div class="items"></div></section></div>`
const form=store.querySelector('form'),items=$('.items'),sort=$('#sort'),panel=$('.refine')
const narrow=matchMedia('(max-width:760px)')
narrow.onchange=()=>panel.open=!narrow.matches
narrow.onchange()
let stock
function draw(){
 const f=new FormData(form)
 const has=(k,v)=>!f.has(k)||f.getAll(k).includes(v)
 const list=base.filter(i=>matches(i)&&has('Category',types[i])&&has('Colour',colors[i])&&(!f.has('sale')||sale(i))&&(!(f.has('Size')||f.has('ready'))||stock[i].some(s=>has('Size',s))))
 if(sort.selectedIndex)list.sort((a,b)=>(prices[a]-prices[b])*(sort.selectedIndex===1?1:-1))
 $('.catalogTop span').textContent='('+list.length+' product'+(list.length===1?'':'s')+')'
 items.innerHTML=list.map(i=>`<article><a href="${link(i)}"><div class="pack">${flat(i)}${stock&&!stock[i].length?'<em>Sold out</em>':sale(i)?'<em>−'+money(mrp[i]-prices[i])+'</em>':''}</div><b>${names[i]}</b><small>${types[i]} · ${tones[i]}</small><strong>${money(prices[i])}</strong> ${sale(i)?'<s>'+money(mrp[i])+'</s>':''}</a><button data-like="${i}" aria-label="Save ${names[i]}" aria-pressed="${saved.has(i)}">♥</button></article>`).join('')||'<p>No pieces here yet. '+anchor('')+'</p>'
}
items.onclick=async e=>{
 const btn=e.target.closest('[data-like]')
 if(!btn)return
 const i=+btn.dataset.like
 if(!account.logged){sessionStorage.wantItem=String(i);location.href=url('Wishlist');return}
 btn.disabled=true
 try{saved=new Set(await sessionAction('favourite',{item:i,save:!saved.has(i)}))}
 catch(err){window.storeDialog.wishlistError(err);return}finally{btn.disabled=false}
 if(scope==='Wishlist'&&!saved.size){store.innerHTML=emptyView('wish');return}
 btn.setAttribute('aria-pressed',saved.has(i))
 if(scope==='Wishlist')draw()
}
form.onchange=sort.onchange=draw
form.onreset=()=>setTimeout(draw)
draw()
fetch('/api/stock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:localStorage.ohGuest})}).then(r=>r.json()).then(data=>{
 stock=all.map(i=>data.stock.filter(x=>x.sku==='OH-'+String(i+1).padStart(3,'0')&&x.qty>0).map(x=>x.size))
 form.elements.ready.disabled=false
 $('.sizePick').innerHTML=['S','M','L','XL','XXL',...waist,'One size'].filter(s=>base.some(i=>stock[i].includes(s))).map(s=>'<label><input type="checkbox" name="Size" value="'+s+'"><span>'+s+'</span></label>').join('')||'No available sizes'
 draw()
}).catch(()=>$('.sizePick').textContent='Sizes unavailable')
})()


;(()=>{
const frame=document.getElementById('fits')
if(!frame)return
const media=matchMedia('(max-width:940px)')
const stage=document.createElement('main')
stage.id='lookMobile'
stage.innerHTML=`<div class="lookIntro"><h1>OUTFITS</h1><span>Swipe to browse. Tap a model to shop.</span></div>
<div class="lookTrack">${titles.map((name,i)=>`<button aria-label="Shop ${name}" style="background-image:url(/images/runway${i<3?1:2}.webp);background-position:${i%3*50}% center"></button>`).join('')}</div>
<div class="lookControls"><button aria-label="Previous outfit">←</button><div aria-live="polite"></div><button aria-label="Next outfit">→</button></div>`
frame.before(stage)
const sheet=document.createElement('dialog')
sheet.id='lookPanel'
sheet.setAttribute('aria-labelledby','lookName')
document.body.append(sheet)
const track=stage.querySelector('.lookTrack'),cards=[...track.children],controls=stage.querySelector('.lookControls')
let index=0,start=null,blockUntil=0
function render(){
 cards.forEach((card,i)=>{
 const d=(i-index+9)%6-3
 card.dataset.pos=d
 card.hidden=Math.abs(d)>1
 card.tabIndex=d===0?0:-1
 })
 controls.children[1].innerHTML='<small>0'+(index+1)+' / 06</small><strong>'+titles[index]+'</strong>'
}
function change(step){index=(index+6+step)%6;render()}
controls.firstElementChild.onclick=()=>change(-1)
controls.lastElementChild.onclick=()=>change(1)
stage.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){change(e.key==='ArrowRight'?1:-1);cards[index].focus({preventScroll:true})}}
function openPiece(i){
 if(sheet.open||performance.now()<blockUntil)return
 index=i;render()
 const ids=sets[i]
 sheet.innerHTML=`<div class="sheetTop"><h2 id="lookName">${titles[i]}</h2><button aria-label="Close outfit">×</button></div>
 <div class="lookPieces">${ids.map(v=>fitItem(v)).join('')}</div>
 <div class="fitFoot"><div class="fitStatus" role="status"></div><button class="fitAdd" data-buy="${ids}">Add full outfit · ${money(prices[ids[0]]+prices[ids[1]])}</button></div>`
 sheet.querySelector('.sheetTop button').onclick=()=>sheet.close()
 sheet.querySelectorAll('.fitPic').forEach((b,j)=>b.onclick=()=>pick(ids[j]))
 bindFit(sheet,fitStock())
 sheet.showModal()
 sheet.scrollTop=0
}
sheet.onpointerdown=e=>{if(e.target===sheet&&e.clientX<sheet.getBoundingClientRect().left)sheet.close()}
document.getElementById('drawer').addEventListener('close',()=>{
 if(sheet.open)sheet.querySelectorAll('.fitOptions button').forEach(b=>b.setAttribute('aria-pressed',fitChoice[b.closest('[data-item]').dataset.item]===b.textContent))
})
cards.forEach((card,i)=>card.onclick=()=>openPiece(i))
track.onpointerdown=e=>{if(e.isPrimary&&!e.button){blockUntil=0;start={x:e.clientX,y:e.clientY,id:e.pointerId,card:cards.indexOf(e.target.closest('button'))}}}
track.onpointermove=e=>{
 if(start?.id!==e.pointerId)return
 const dx=e.clientX-start.x
 if(Math.abs(dx)>9){track.setPointerCapture(e.pointerId);track.style.translate=Math.max(-58,Math.min(58,dx*.35))+'px 0'}
}
track.onpointerup=track.onpointercancel=e=>{
 if(start?.id!==e.pointerId)return
 const dx=e.clientX-start.x,dy=e.clientY-start.y
 const card=start.card;start=null;track.style.translate='';if(e.type==='pointerup'&&e.pointerType==='touch'&&card>=0&&Math.abs(dx)<=9&&Math.abs(dy)<=9){openPiece(card);return}
 if(Math.abs(dx)>9||Math.abs(dy)>9)blockUntil=performance.now()+220
 if(e.type==='pointerup'&&Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy))change(dx<0?1:-1)
}
function switchLayout(){
 if(!media.matches&&sheet.open)sheet.close()
 frame.style.display=media.matches?'none':'block'
 stage.hidden=!media.matches
 if(media.matches){if(frame.isConnected)frame.remove();render()}
 else if(!frame.isConnected)stage.after(frame)
}
media.addEventListener('change',switchLayout)
switchLayout()
})()



