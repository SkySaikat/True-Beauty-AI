import type { Answers, BestieContext, Colour, FaceShape, OccasionId, OccasionPlan } from '../types'

export const OCCASIONS: { id: OccasionId; label: string }[] = [
  { id: 'date', label: 'Date' },
  { id: 'interview', label: 'Interview' },
  { id: 'night-out', label: 'Night out' },
  { id: 'wedding-guest', label: 'Wedding guest' },
  { id: 'photo-day', label: 'Photo day' },
  { id: 'everyday', label: 'Everyday' },
]

type Len = Answers['hairLength']
type Look = {
  title: string
  headline: string
  finish: Record<Len, string>
  colours: ['best' | 'neutrals' | 'accents' | 'lips' | 'blush', number, string][]
  daytime: boolean
  extra: string
}

const LOOKS: Record<OccasionId, Look> = {
  date: {
    title: 'Date night', headline: 'Soft, warm and totally you. Let us get you there.', daytime: false,
    finish: { short: 'push one side back and leave a little texture on top.', medium: 'tuck one side behind your ear and let the rest fall.', long: 'sweep it all over one shoulder.' },
    colours: [['best', 1, 'your top or dress'], ['lips', 2, 'your lip'], ['accents', 2, 'one little accessory']],
    extra: 'Tap a bit of blush high on your cheeks.',
  },
  interview: {
    title: 'Interview', headline: 'Calm, sharp and ready. Hair off your face, eyes on you.', daytime: true,
    finish: { short: 'comb it neatly off your forehead.', medium: 'put it back in a low, smooth tie.', long: 'put it back in a low ponytail or bun.' },
    colours: [['neutrals', 3, 'your blazer or trousers'], ['best', 3, 'your shirt'], ['lips', 0, 'your lip']],
    extra: 'Keep makeup simple and comfortable so you can forget about it.',
  },
  'night-out': {
    title: 'Night out', headline: 'Turn it up. Tonight is for a bit of drama.', daytime: false,
    finish: { short: 'rough it up with your fingers for height.', medium: 'flip your part over for big volume.', long: 'go big and loose with lots of volume.' },
    colours: [['best', 7, 'your main piece'], ['accents', 0, 'shoes or a bag'], ['lips', 2, 'your lip']],
    extra: 'Add a swipe of liner or shimmer if you feel like it.',
  },
  'wedding-guest': {
    title: 'Wedding guest', headline: 'Polished, happy and not upstaging anyone. Much.', daytime: true,
    finish: { short: 'smooth one side down and add a pretty clip.', medium: 'pin it half up with a clip.', long: 'put it up in a soft, low twist.' },
    colours: [['best', 1, 'your outfit'], ['accents', 1, 'nails or a clutch'], ['blush', 0, 'your cheeks']],
    extra: 'Pack your lip colour for a top-up after the food.',
  },
  'photo-day': {
    title: 'Photo day', headline: 'The camera gets the good you. Here is how.', daytime: true,
    finish: { short: 'shape it with a dab of cream and check the sides.', medium: 'bring a little forward on each side to frame you.', long: 'bring the lengths forward over both shoulders.' },
    colours: [['best', 0, 'the top in frame'], ['best', 4, 'earrings or a scarf'], ['lips', 1, 'your lip']],
    extra: 'Blot any shine right before the shot.',
  },
  everyday: {
    title: 'Everyday', headline: 'Easy, fast and still very you.', daytime: true,
    finish: { short: 'run your fingers through it and go.', medium: 'clip the front back if it bugs you.', long: 'put it back in a loose, easy tie.' },
    colours: [['best', 2, 'your top'], ['neutrals', 1, 'your coat or bag'], ['lips', 0, 'your lip']],
    extra: 'A swipe of tinted balm and you are done.',
  },
}

const PREP: Record<Answers['hairTexture'], string> = {
  straight: 'Smooth it with a heat protectant',
  wavy: 'Scrunch in a little cream to wake up your waves',
  curly: 'Refresh your curls with water and leave-in',
  coily: 'Moisturise and define your coils',
}
const DATE_PREP: Record<Answers['hairTexture'], string> = {
  straight: 'Do loose curls with heat protectant',
  wavy: 'Do curls today: scrunch up your waves',
  curly: 'Do your curls: water, leave-in, hands off while they dry',
  coily: 'Do a twist-out or define your coils',
}

const FRAME: Record<FaceShape, string> = {
  oval: 'Your oval shape can take it, so wear it with confidence.',
  round: 'Keep some height on top to flatter your round shape.',
  square: 'Leave a soft piece near your jaw.',
  heart: 'Leave softness around your chin.',
  oblong: 'Keep a bit of width at the sides.',
  diamond: 'Let a few pieces soften your forehead.',
}

export function planOccasion({ reading, answers, guide }: BestieContext, occasion: OccasionId): OccasionPlan {
  const look = LOOKS[occasion]
  const prep = occasion === 'date' ? DATE_PREP : PREP
  const hair = `${prep[answers.hairTexture]}, then ${look.finish[answers.hairLength]} ${FRAME[reading.faceShape.shape]}`
  const colours: Colour[] = look.colours.map(([list, i, wear]) => {
    const c = list === 'blush' ? guide.palette.blush : guide.palette[list][i]!
    return { ...c, wear }
  })
  const product = (id: string) => guide.routine.am.find((s) => s.id === id)!.product.replace(/^./, (c) => c.toLowerCase())
  const cool = guide.routine.ice.seconds
    ? `Ice for up to ${guide.routine.ice.seconds} seconds, wrapped in cloth and moving. Skip it if you are red today.`
    : 'Skip the ice. Press a cool, damp cloth on for a moment.'
  const face = [
    cool,
    `Smooth on your ${product('moisturise')}.`,
    look.daytime ? `Finish with your ${product('sunscreen')}.` : look.extra,
  ]
  if (look.daytime) face.push(look.extra)
  const lip = colours.find((c) => c.wear === 'your lip')?.name.toLowerCase() ?? guide.palette.lips[1]!.name.toLowerCase()
  const timeline = occasion === 'everyday'
    ? [
        { when: 'Tonight', todo: 'Cleanse, moisturise and brush for two minutes.' },
        { when: 'Morning', todo: 'Moisturiser, sunscreen, then hair.' },
        { when: 'Midday', todo: 'Top up sunscreen if you are outside.' },
        { when: 'Evening', todo: 'Wash the day off.' },
      ]
    : [
        { when: 'The night before', todo: 'Try the outfit, do your night routine and get some sleep. Nothing new on your skin.' },
        { when: '2 hours before', todo: 'Start your hair.' },
        { when: '45 minutes before', todo: 'Cool your face, moisturise and get dressed.' },
        { when: '15 minutes before', todo: `Brush your teeth for two minutes, then ${lip} on your lips.` },
      ]
  return { id: occasion, title: look.title, headline: look.headline, hair, colours, face, timeline }
}
