import type { Colour, Guide, SeasonId } from '../types'

// Each colour is "Name #hex". The "wear it as" line comes from the colour's slot in its list.
type Row = {
  tagline: string
  metal: string
  best: string // 8
  neutrals: string // 4
  accents: string // 3
  avoid: string // 3
  lips: string // 3: everyday, polished, statement
  blush: string
  hair: string // 2
}

const SEASONS: Record<SeasonId, Row> = {
  'light-spring': {
    tagline: 'Fresh, sunny and soft. Think morning light.', metal: 'Yellow gold',
    best: 'Peach #FFBE98, Light coral #F88379, Aqua #7FD4C9, Buttercup #F9E076, Periwinkle #A3B1E6, Apple green #9CCB5B, Warm pink #F78FA7, Light turquoise #5FCFD1',
    neutrals: 'Ivory #FFF4DC, Camel #C9A06D, Warm dove grey #B9AFA3, Light warm navy #3F5A84',
    accents: 'Poppy #F0624D, Clear teal #1FA3A3, Daffodil #FFD84D',
    avoid: 'Black #111111, Burgundy #6D1F35, Charcoal #3A3B3E',
    lips: 'Peach nude #E29A84, Coral pink #E97A7A, Warm watermelon #E2546B',
    blush: 'Apricot #F4A482', hair: 'Honey blonde #C99A55, Strawberry gold #C07C50',
  },
  'warm-spring': {
    tagline: 'Golden, lively, all warmth.', metal: 'Yellow gold',
    best: 'Tangerine #F28500, Coral #FF6F61, Golden yellow #F4C430, Leaf green #6DA34D, Warm turquoise #1BB5B0, Salmon #FA8C74, Tomato red #E3492B, Peacock blue #0E7C9B',
    neutrals: 'Cream #FBEBC8, Golden tan #C19256, Chocolate #6B4429, Warm navy #2C4A6E',
    accents: 'Mango #FFA62B, Lime leaf #A4C639, Poppy red #E8432E',
    avoid: 'Icy pink #F6D5E5, Black #111111, Blue grey #7A8799',
    lips: 'Warm nude #C9806A, Coral #E8685A, Tomato red #CF3A2A',
    blush: 'Warm peach #EE9670', hair: 'Copper #B5612F, Golden caramel #A9713B',
  },
  'clear-spring': {
    tagline: 'Bright and crisp. Colour is your thing.', metal: 'Bright gold',
    best: 'Hot coral #FF5A5F, Bright turquoise #00BFC4, Kelly green #2EAD4B, Sunflower #FFCC00, Watermelon #F7486A, Cobalt #1F5FD1, Scarlet #E62E2D, Bright violet #7D4CC2',
    neutrals: 'Ivory #FFF6E3, Black #14141A, Bright navy #1E2F6B, Warm stone #C6B39A',
    accents: 'Electric aqua #00D1D1, Tangerine #FF7F11, Hot pink #FF3D8A',
    avoid: 'Dusty mauve #A58794, Muted olive #7A7750, Greige #A89F91',
    lips: 'Pink coral #E66A70, Poppy #E0443E, Clear red #D11F2F',
    blush: 'Bright peach pink #F5837A', hair: 'Glossy chestnut #7A3E22, Warm espresso #3B241A',
  },
  'light-summer': {
    tagline: 'Airy, cool and gentle.', metal: 'Silver or rose gold',
    best: 'Powder blue #A9C6E8, Rose pink #E8A0B4, Lavender #B7A7D9, Mint #A6DCC9, Soft raspberry #C95C80, Sky blue #86B7E0, Orchid #C79AC9, Seafoam #7FC4B8',
    neutrals: 'Soft white #F5F3EF, Dove grey #B7BAC1, Rose beige #C9B2A8, Grey navy #4B5A78',
    accents: 'Watermelon pink #E56B85, Periwinkle #8E9DD6, Cool aqua #5BBFC4',
    avoid: 'Orange #E8751A, Black #111111, Mustard #C9952B',
    lips: 'Rose nude #C98A8E, Soft berry #B9607A, Raspberry #B8436A',
    blush: 'Ballet pink #E7A0AE', hair: 'Ash blonde #B7A184, Cool beige brown #8A7263',
  },
  'cool-summer': {
    tagline: 'Cool, calm and very put together.', metal: 'Silver',
    best: 'Cornflower #6A8FD0, Raspberry #B23A68, Plum #7E4A78, Blue green #2E8B8B, Cool rose #D6718F, Slate blue #5A6FA8, Soft fuchsia #BF4F92, Spruce #2F6F68',
    neutrals: 'Soft white #F4F4F2, Cool grey #8E949F, Cocoa taupe #7C6A68, Navy #27375C',
    accents: 'Berry #A32E5E, Lilac #B49BD6, Teal blue #1F7A99',
    avoid: 'Orange #E8751A, Golden yellow #F2BC1B, Rust #A8481F',
    lips: 'Mauve rose #B4707F, Berry pink #A9466A, Blue red #A61E45',
    blush: 'Cool rose #D07C93', hair: 'Ash brown #5E4B42, Cool mocha #4A3735',
  },
  'soft-summer': {
    tagline: 'Muted, misty and quietly elegant.', metal: 'Brushed silver or rose gold',
    best: 'Dusty rose #C4848F, Sage #9CAF98, Smoky blue #6F8AA6, Mauve #9E7A92, Muted teal #4F8486, Soft plum #76566F, Heather #A495B5, Rosewood #9D5B63',
    neutrals: 'Oyster #E6E0D6, Mushroom #9C9089, Pewter #6E737B, Soft navy #3D4A66',
    accents: 'Muted raspberry #A64D6B, Jade mist #6FA396, Dusty periwinkle #8489B8',
    avoid: 'Neon pink #FF2D95, Bright orange #FF6A00, Black #111111',
    lips: 'Rose taupe #AD7575, Dusty rose #B0606F, Muted berry #8F3F5A',
    blush: 'Dusty pink #C9848C', hair: 'Mushroom brown #7D6A5F, Smoky dark brown #4C3D39',
  },
  'soft-autumn': {
    tagline: 'Earthy, mellow and warm like a knit.', metal: 'Matte gold',
    best: 'Terracotta rose #BC6F5C, Sage olive #8A8F63, Muted teal #3F7F7A, Warm salmon #D58A74, Soft mustard #C09A45, Moss #6F7D4E, Dusty coral #C9735F, Faded denim #5F7F96',
    neutrals: 'Oatmeal #DCCCAE, Khaki #9A8761, Mushroom brown #7A6554, Coffee #53392C',
    accents: 'Burnt coral #C45D43, Antique gold #B28A3C, Deep aqua #2F7373',
    avoid: 'Fuchsia #D4158A, Black #111111, Icy blue #CFE3F5',
    lips: 'Caramel nude #B07560, Terracotta #A95A47, Brick rose #9B443F',
    blush: 'Soft terracotta #C57B66', hair: 'Toffee #8F653F, Soft chestnut #6A4330',
  },
  'warm-autumn': {
    tagline: 'Rich spice and golden hour.', metal: 'Antique gold',
    best: 'Rust #B5501F, Mustard #C9952B, Olive #6B7030, Burnt orange #CC5A1E, Teal #13686A, Brick #9E3B2B, Pumpkin #D9731A, Forest #2F5D34',
    neutrals: 'Warm cream #EFE0C2, Camel #B78A52, Chocolate #4A2E22, Olive brown #5A4A2A',
    accents: 'Marigold #E6A21C, Tomato spice #BF3B1F, Peacock #0F5E74',
    avoid: 'Icy pink #F4C2D7, Cool grey #AEB4C0, Stark white #FFFFFF',
    lips: 'Cinnamon nude #A9654C, Spiced brick #9D4331, Warm red #AE2E1F',
    blush: 'Burnt apricot #C9734F', hair: 'Auburn #7E3320, Warm chestnut #6B3A22',
  },
  'deep-autumn': {
    tagline: 'Deep, warm and magnetic.', metal: 'Gold',
    best: 'Burnt terracotta #C85A32, Deep teal #1F5A63, Forest emerald #1B4D3E, Mustard gold #C9952B, Warm burgundy #6E2233, Olive #5E6B45, Brick red #943126, Aubergine #4B2840',
    neutrals: 'Warm cream #EFE0C2, Chocolate #4A2E22, Bronze khaki #6D5B35, Ink navy #1F2A40',
    accents: 'Flame #C7431C, Antique gold #B8892E, Peacock #0C5F6B',
    avoid: 'Icy pink #F4C2C2, Cool grey #B8BEC6, Stark white #FFFFFF',
    lips: 'Deep nude #94573F, Brick #8E3A2E, Mahogany red #7C1F1E',
    blush: 'Terracotta #B45F46', hair: 'Warm honey balayage #9A6A38, Mahogany #4E2218',
  },
  'deep-winter': {
    tagline: 'Bold, deep and sharp.', metal: 'Silver or white gold',
    best: 'True red #C8102E, Emerald #00684A, Sapphire #0F3D91, Deep plum #4E1F55, Fuchsia #C2185B, Pine #0B4F45, Wine #6B0F2B, Royal purple #4B2E83',
    neutrals: 'Black #0E0E10, Optic white #FFFFFF, Charcoal #33363D, Midnight navy #141C3A',
    accents: 'Icy pink #F7D6E6, Electric blue #1456D9, Crimson #A8002A',
    avoid: 'Camel #C19A6B, Peach #FFC4A0, Mustard #C9952B',
    lips: 'Plum nude #8E4E5C, Berry #8A1F4C, Deep blue red #8B0F27',
    blush: 'Deep berry #9E3D5C', hair: 'Blue black #14141C, Cool dark espresso #2A1D1C',
  },
  'cool-winter': {
    tagline: 'Icy, clear and striking.', metal: 'Silver or platinum',
    best: 'Ruby #B80F4A, Royal blue #2446A8, Magenta #B5106F, Cool emerald #007A5E, Icy violet #B9B4EA, Blackberry #43183F, Peacock blue #00667F, Cherry #C1123C',
    neutrals: 'Pure white #FFFFFF, Black #101014, Steel grey #6C727F, Navy #172554',
    accents: 'Icy blue #CDE4F7, Hot pink #E0218A, Violet #5B2A9D',
    avoid: 'Orange #E8751A, Warm cream #EFE0C2, Olive #6B7030',
    lips: 'Cool rose #A85873, Raspberry wine #94234F, Cherry red #AD0E35',
    blush: 'Cool pink #C4567E', hair: 'Cool black brown #1D1516, Burgundy brown #3E1C28',
  },
  'clear-winter': {
    tagline: 'High contrast and jewel bright.', metal: 'Polished silver',
    best: 'Bright red #D50032, Cobalt #0047AB, Shocking pink #E3007B, Bright emerald #009B6A, Ultraviolet #5F259F, Lemon ice #F6F08A, Turquoise #00A6B4, Cyan blue #0085CA',
    neutrals: 'Optic white #FFFFFF, Jet black #0B0B0D, Cool charcoal #2F333B, Ink navy #101D4A',
    accents: 'Icy aqua #C6F1EE, Fuchsia #D1007F, Electric violet #7A2BD6',
    avoid: 'Dusty sage #A3AD97, Oatmeal #DCCCAE, Muted rust #9C5B43',
    lips: 'Pink berry #B64A6E, Fuchsia rose #BE1E6A, Bright blue red #C3002F',
    blush: 'Clear pink #E0567F', hair: 'Glossy black #101012, Deep cherry brown #3D1620',
  },
}

const WEAR = {
  best: ['a top that sits near your face', 'a dress when you want to be noticed', 'your everyday knit', 'a shirt for work days', 'a scarf or earrings', 'a jacket or coat', 'a weekend or gym piece', 'something for the evening'],
  neutrals: ['your white: tees and shirts', 'coats, bags and belts', 'trousers and suiting', 'your go-to dark'],
  accents: ['a bag or shoes', 'nails or eyeliner', 'one statement accessory'],
  avoid: ['love it? Keep it below the waist', 'swap it for your own dark or bright', 'add your colour between it and your face'],
  lips: ['your everyday lip', 'your meeting or lunch lip', 'your going-out lip'],
  blush: ['a little on the apples of your cheeks, blended up'],
  hair: ['a gloss or all-over shade to ask your stylist about', 'soft dimension to ask your stylist about'],
}

const parse = (list: string, wear: string[]): Colour[] =>
  list.split(', ').map((item, i) => {
    const cut = item.lastIndexOf(' ')
    return { name: item.slice(0, cut), hex: item.slice(cut + 1), wear: wear[i % wear.length]! }
  })

export const seasonName = (id: SeasonId): string =>
  id.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ')

export function season(id: SeasonId): { tagline: string; palette: Guide['palette']; hairColours: Colour[] } {
  const r = SEASONS[id]
  return {
    tagline: r.tagline,
    hairColours: parse(r.hair, WEAR.hair),
    palette: {
      best: parse(r.best, WEAR.best),
      neutrals: parse(r.neutrals, WEAR.neutrals),
      accents: parse(r.accents, WEAR.accents),
      avoid: parse(r.avoid, WEAR.avoid),
      metal: r.metal,
      lips: parse(r.lips, WEAR.lips),
      blush: parse(r.blush, WEAR.blush)[0]!,
    },
  }
}
