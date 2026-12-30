export const CATEGORY_SUBCATEGORIES = {
  Shirts: ['Formal Shirts', 'Casual Shirts', 'Linen Shirts', 'Overshirts'],
  'T-shirts': ['Round-neck', 'V-neck', 'Graphic Tees', 'Polo T-shirts'],
  Hoodies: ['Pullover Hoodies', 'Zip-up Hoodies'],
  Sweatshirts: ['Crewneck', 'Oversized Sweatshirts'],
  Jackets: ['Denim Jackets', 'Bomber Jackets', 'Leather Jackets'],
  Jeans: ['Slim Fit', 'Straight Fit', 'Relaxed Fit', 'Baggy Jeans'],
  'Cotton Pants': ['Regular Fit', 'Slim Fit', 'Relaxed Fit'],
  Cargos: ['Slim Cargos', 'Baggy Cargos', 'Parachute Cargos'],
  Trousers: ['Formal Pants', 'Pleated Pants', 'Wide-leg Pants'],
  Joggers: ['Cotton Joggers', 'Track Joggers'],
  Shorts: ['Denim Shorts', 'Cotton Shorts', 'Cargo Shorts'],
  Vests: ['Sleeveless Innerwear', 'Cotton Vests'],
  Underwear: ['Briefs', 'Boxers', 'Trunks'],
}

export const CATEGORIES = Object.keys(CATEGORY_SUBCATEGORIES)

export const BOTTOM_CATEGORIES = new Set([
  'Jeans',
  'Cotton Pants',
  'Cargos',
  'Trousers',
  'Joggers',
  'Shorts',
  'Chinos',
])

export const ATTRIBUTE_DEFINITIONS = {
  packOf: { label: 'Pack Of', type: 'text', placeholder: '1' },
  fit: {
    label: 'Fit',
    type: 'select',
    options: ['Regular Fit', 'Slim Fit', 'Relaxed Fit', 'Classic', 'Oversized', 'Boxy Fit', 'Straight Fit', 'Baggy Fit', 'Tapered', 'Tailored', 'Athletic'],
  },
  fabric: {
    label: 'Fabric',
    type: 'select',
    options: ['100% Cotton', 'Cotton Blend', 'Linen', 'Cotton Linen', 'Oxford Cotton', 'Corduroy', 'Denim', 'Cotton Denim', 'Cotton Fleece', 'Heavyweight Fleece', 'French Terry', 'Twill', 'Leather', 'Faux Leather', 'Polyester Blend', 'Modal Cotton'],
  },
  sleeve: {
    label: 'Sleeve',
    type: 'select',
    options: ['Full Sleeve', 'Half Sleeve', 'Elbow Sleeve', 'Three-Quarter Sleeve', 'Roll-Up Sleeve', 'Sleeveless'],
  },
  sleeveType: {
    label: 'Sleeve Type',
    type: 'select',
    options: ['Sleeveless', 'Cutaway', 'Wide Strap', 'Racerback'],
  },
  neckType: {
    label: 'Neck Type',
    type: 'select',
    options: ['Round Neck', 'Crew Neck', 'V-Neck', 'Polo Collar', 'Henley Neck', 'Scoop Neck', 'U-Neck'],
  },
  collar: {
    label: 'Collar',
    type: 'select',
    options: ['Spread Collar', 'Button-Down', 'Camp Collar', 'Cuban Collar', 'Mandarin Collar', 'Pointed Collar', 'Cutaway Collar'],
  },
  collarType: {
    label: 'Collar Type',
    type: 'select',
    options: ['Spread Collar', 'Ribbed Collar', 'Biker Collar', 'Stand Collar', 'Hooded', 'Notch Lapel', 'No Collar'],
  },
  hoodType: {
    label: 'Hood Type',
    type: 'select',
    options: ['Drawstring Hood', 'Double-Lined Hood', 'Structured Hood', 'Drop Hood'],
  },
  closureType: {
    label: 'Closure Type',
    type: 'select',
    options: ['Button', 'Zipper', 'Pull-On', 'Drawstring', 'Elasticated', 'Button & Zip', 'Snap Button'],
  },
  waistType: {
    label: 'Waist Type',
    type: 'select',
    options: ['Buttoned Waist', 'Elasticated Waist', 'Drawstring Waist', 'Belt Loops', 'Semi-Elasticated'],
  },
  waistbandType: {
    label: 'Waistband Type',
    type: 'select',
    options: ['Outer Elastic', 'Inner Elastic', 'Microfiber Waistband', 'Covered Elastic'],
  },
  rise: {
    label: 'Rise',
    type: 'select',
    options: ['Mid Rise', 'High Rise', 'Low Rise'],
  },
  length: {
    label: 'Length',
    type: 'select',
    options: ['Full Length', 'Ankle Length', 'Cropped', 'Above Knee', 'Knee Length', 'Mid Thigh'],
  },
  pocketType: {
    label: 'Pocket Type',
    type: 'select',
    options: ['Flap Cargo Pockets', 'Side Seam Pockets', 'Slant Pockets', '6-Pocket', 'Zippered Pockets', 'Patch Pockets'],
  },
  pleatType: {
    label: 'Pleat Type',
    type: 'select',
    options: ['Single Pleat', 'Double Pleat', 'Flat Front', 'Box Pleat'],
  },
  pattern: {
    label: 'Pattern',
    type: 'select',
    options: ['Solid', 'Striped', 'Checkered', 'Graphic', 'Textured', 'Washed', 'Printed', 'Colourblock'],
  },
  fabricCare: {
    label: 'Fabric Care',
    type: 'select',
    options: ['Gentle Machine Wash', 'Cold Machine Wash', 'Hand Wash Only', 'Dry Clean Only', 'Do Not Bleach'],
  },
  suitableFor: {
    label: 'Suitable For',
    type: 'select',
    options: ['Casual', 'Formal', 'Streetwear', 'Everyday Wear', 'Evening', 'Activewear', 'Innerwear', 'Travel'],
  },
}

// Ordered category-specific attributes (Brand, Size, and Colour are handled alongside general/variant fields and rendered in order)
export const CATEGORY_ATTRIBUTES = {
  Shirts: ['packOf', 'fit', 'fabric', 'sleeve', 'pattern', 'collar', 'fabricCare', 'suitableFor'],
  'T-shirts': ['packOf', 'fit', 'fabric', 'neckType', 'sleeve', 'pattern', 'fabricCare', 'suitableFor'],
  Hoodies: ['packOf', 'fit', 'fabric', 'closureType', 'hoodType', 'sleeve', 'pattern', 'fabricCare', 'suitableFor'],
  Sweatshirts: ['packOf', 'fit', 'fabric', 'neckType', 'sleeve', 'pattern', 'fabricCare', 'suitableFor'],
  Jackets: ['packOf', 'fit', 'fabric', 'closureType', 'collarType', 'sleeve', 'pattern', 'fabricCare', 'suitableFor'],
  Jeans: ['packOf', 'fit', 'fabric', 'waistType', 'rise', 'length', 'closureType', 'pattern', 'fabricCare', 'suitableFor'],
  'Cotton Pants': ['packOf', 'fit', 'fabric', 'waistType', 'rise', 'length', 'closureType', 'pattern', 'fabricCare', 'suitableFor'],
  Cargos: ['packOf', 'fit', 'fabric', 'waistType', 'rise', 'length', 'closureType', 'pocketType', 'pattern', 'fabricCare', 'suitableFor'],
  Trousers: ['packOf', 'fit', 'fabric', 'waistType', 'rise', 'length', 'pleatType', 'closureType', 'fabricCare', 'suitableFor'],
  Joggers: ['packOf', 'fit', 'fabric', 'waistType', 'length', 'closureType', 'pocketType', 'fabricCare', 'suitableFor'],
  Shorts: ['packOf', 'fit', 'fabric', 'waistType', 'length', 'closureType', 'pocketType', 'pattern', 'fabricCare', 'suitableFor'],
  Vests: ['packOf', 'fabric', 'neckType', 'sleeveType', 'pattern', 'fabricCare', 'suitableFor'],
  Underwear: ['packOf', 'fit', 'fabric', 'waistbandType', 'pattern', 'fabricCare', 'suitableFor'],
}

export function getCategoryAttributes(category) {
  return CATEGORY_ATTRIBUTES[category] || ['packOf', 'fit', 'fabric', 'pattern', 'fabricCare', 'suitableFor']
}
