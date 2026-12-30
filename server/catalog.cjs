const names=['Night Hoodie','Roof Crew','Transit Tee'],prices=[2199,1699,1199]
const types=['Hoodies','Sweatshirts','T-shirts'],tones=['Black','Heather grey','Black']
const cuts=['Relaxed fit','Drop shoulder','Boxy fit']
const descriptions=['A roomy pullover with a deep hood, ribbed cuffs and a front pocket. Cut wide enough to layer over the Transit Tee.','A soft grey crewneck with dropped shoulders and a ribbed hem. Wear it loose over a longer tee.','A wide-cut black tee with elbow-length sleeves and a clean crew neck. Pair it with loose denim.']

names.push('Signal Flannel','Arc Bomber','Dawn Shirt','Fade Denim','Dock Cargos','Ice Denim','Line Trousers','Dune Chinos','Deep Denim')
prices.push(1699,3499,1499,2199,2099,2299,1799,1899,2399)
types.push('Shirts','Jackets','Shirts','Jeans','Cargos','Jeans','Trousers','Chinos','Jeans')
tones.push('Red check','Black','White','Charcoal','Black','Light blue','Black','Sand','Indigo')
cuts.push('Relaxed fit','Boxy fit','Camp collar','Baggy fit','Utility fit','Wide leg','Wide leg','Pleated','Relaxed fit')
descriptions.push('Red and black checks with a long hem and button cuffs.','A zip-front bomber with ribbed cuffs and a smooth black finish.','An open collar and short sleeves in crisp white.','Washed charcoal jeans with a loose, stacked leg.','Roomy black cargos with flap pockets at the thigh.','Pale blue denim with a generous leg opening.','A clean black trouser with a wide leg.','Sand-coloured chinos with front pleats.','Dark indigo jeans with contrast seams.')

const mrp=[2499,1999,1199,1999,3999,1499,2499,2499,2599,1799,2199,2699]
module.exports={names,prices,types,tones,cuts,descriptions,mrp,
sku:i=>'OH-'+String(i+1).padStart(3,'0'),
sizes:i=>i<6?['S','M','L','XL','XXL']:['28','30','32','34','36'],
quote(input){
 if(!Array.isArray(input)||!input.length||input.length>80)throw Error('Bag must contain 1 to 80 items')
 const lines=input.map(({i,size})=>{
 if(!Number.isInteger(i)||!names[i]||!this.sizes(i).includes(size))throw Error('Invalid product or size')
 return {i,size,amount:prices[i],sku:this.sku(i),name:names[i]}
 })
 const total=lines.reduce((n,l)=>n+l.amount,0)
 return {lines,total,savings:lines.reduce((n,l)=>n+mrp[l.i]-l.amount,0)}
}}
names.push('Pier Oxford','Port Zip','Grove Shirt','Pulse Tee','Echo Tee','Wine Tee','Signal Cap','Orbit Tee')
prices.push(1699,1999,1499,1199,1199,1299,699,1199)
mrp.push(1999,2499,1799,1499,1499,1599,899,1499)
types.push('Shirts','Hoodies','Shirts','T-shirts','T-shirts','T-shirts','Accessories','T-shirts')
tones.push('Blue stripe','Burgundy','Forest','Coal','Bone','Wine','Black','Bone')
cuts.push('Relaxed','Zip front','Camp collar','Oversized','Oversized','Oversized','One size','Oversized')
descriptions.push('A long-sleeved striped shirt with a button-down collar.','Burgundy zip hoodie with a front pocket.','Short sleeves and a relaxed open collar.','Washed charcoal tee with a lime back print.','A light tee with a wide black graphic.','Wine red tee with a cream graphic.','A curved peak cap with a lime emblem.','A bone tee with a vertical graphic print.')
module.exports.sizes=i=>i===18?['One size']:i>=6&&i<12?['28','30','32','34','36']:['S','M','L','XL','XXL']
names.push('Sky Dress Shirt','Slate Trousers','Pace Training Tee','Stride Joggers')
prices.push(1799,2199,999,1599)
mrp.push(1999,2499,1299,1899)
types.push('Shirts','Trousers','T-shirts','Joggers')
tones.push('Sky blue','Charcoal','Heather grey','Black')
cuts.push('Classic','Tailored','Athletic','Tapered')
descriptions.push('A pale blue dress shirt with a pointed collar and button cuffs.','Charcoal trousers with pressed creases and a straight leg.','A short sleeve crew neck for training days.','Tapered black joggers with an elastic waist and cuffed ankles.')
const priorSizes=module.exports.sizes
module.exports.sizes=i=>i===21?priorSizes(6):priorSizes(i)
names.push('Moss Overshirt')
prices.push(1899)
mrp.push(2299)
types.push('Shirts')
tones.push('Olive green')
cuts.push('Relaxed fit')
descriptions.push('A textured olive-green camp-collar overshirt with twin buttoned flap chest pockets and matte dark buttons. Wear it buttoned or layered open over a white tee.')
names.push('Ash Graphic Hoodie')
prices.push(2299)
mrp.push(2799)
types.push('Hoodies')
tones.push('Washed charcoal')
cuts.push('Oversized')
descriptions.push('A heavyweight washed charcoal hoodie with dropped shoulders, a kangaroo pocket, subtle chest embroidery and a bold cream graphic print on the back.')

names.push('Coast Linen Shirt')
prices.push(1699)
mrp.push(2099)
types.push('Shirts')
tones.push('Slate blue')
cuts.push('Camp collar')
descriptions.push('A breathable slate-blue linen camp-collar shirt with coconut buttons, a chest patch pocket and cream palm embroidery at the front and back yoke.')
names.push('Terracotta Camp Shirt')
prices.push(1599)
mrp.push(1999)
types.push('Shirts')
tones.push('Terracotta')
cuts.push('Camp collar')
descriptions.push('A textured terracotta camp-collar shirt with subtle woven stripes, coconut buttons and a chest patch pocket. Wear it open over a white tee or buttoned up.')

names.push('Indigo Denim Overshirt')
prices.push(1899)
mrp.push(2399)
types.push('Shirts')
tones.push('Indigo')
cuts.push('Relaxed fit')
descriptions.push('A washed indigo denim overshirt with snap buttons and twin chest pockets. Layer it open over a white tee.')

names.push('Mustard Knit Polo')
prices.push(1499)
mrp.push(1899)
types.push('T-shirts')
tones.push('Mustard')
cuts.push('Knitted')
descriptions.push('A mustard knitted polo with a ribbed collar and short sleeves. Pair it with cream trousers for an easy smart look.')

names.push('Black Cargo Joggers')
prices.push(1799)
mrp.push(2199)
types.push('Joggers')
tones.push('Black')
cuts.push('Utility fit')
descriptions.push('Black cargo joggers with flap side pockets and elastic cuffs. Built for all-day movement.')

names.push('Ivory Oxford Shirt')
prices.push(1799)
mrp.push(2199)
types.push('Shirts')
tones.push('Ivory')
cuts.push('Classic')
descriptions.push('An ivory Oxford shirt with a button-down collar and long sleeves. Tuck it into tailored trousers for office days.')

names.push('Olive Utility Jacket')
prices.push(2999)
mrp.push(3699)
types.push('Jackets')
tones.push('Olive')
cuts.push('Utility fit')
descriptions.push('An olive utility jacket with four flap pockets and a zip-plus-button front. Wear it open over a black tee.')

names.push('Washed Grey Graphic Tee')
prices.push(1199)
mrp.push(1499)
types.push('T-shirts')
tones.push('Washed grey')
cuts.push('Oversized')
descriptions.push('A washed grey oversized tee with a small chest print and a bold abstract back print.')

names.push('Navy Pleated Trousers')
prices.push(1999)
mrp.push(2499)
types.push('Trousers')
tones.push('Navy')
cuts.push('Pleated')
descriptions.push('Navy pleated tailored trousers with a tapered leg. Sharp with a tucked white shirt and loafers.')

names.push('Maroon Corduroy Shirt')
prices.push(1699)
mrp.push(2099)
types.push('Shirts')
tones.push('Maroon')
cuts.push('Relaxed fit')
descriptions.push('A maroon corduroy shirt with a chest pocket and sleeves you can roll to the elbow.')

names.push('Sage Linen Hoodie')
prices.push(1899)
mrp.push(2399)
types.push('Hoodies')
tones.push('Sage')
cuts.push('Oversized')
descriptions.push('A sage linen short-sleeve hoodie with drawstrings and a kangaroo pocket. Light, relaxed, made for warm days.')

const priorSizes2=module.exports.sizes
module.exports.sizes=i=>(i===30||i===34)?['28','30','32','34','36']:priorSizes2(i)

names.push('Night Hoodie - Burgundy')
prices.push(prices[0])
mrp.push(mrp[0])
types.push(types[0])
tones.push('Burgundy')
cuts.push(cuts[0])
descriptions.push('A relaxed burgundy pullover with a deep hood, ribbed cuffs and a front pocket.')
