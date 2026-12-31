import type { Guide } from '../types'
import { inkOn } from './colour'

/** Draws the season and palette as a story-sized picture. The photo is never on it. */
async function drawCard(guide: Guide): Promise<Blob> {
  await document.fonts.load('300 150px "Inter Tight Variable"')
  const W = 1080
  const H = 1920
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const { best, neutrals, accents } = guide.palette
  const field = best[0]!.hex

  ctx.fillStyle = field
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = (neutrals[0] ?? best[1]!).hex
  ctx.fillRect(70, 150, W - 140, 980)
  ctx.fillStyle = (accents[0] ?? best[2]!).hex
  ctx.fillRect(190, 300, W - 380, 760)

  const tiles = best.slice(0, 8)
  const size = (W - 140) / 4
  tiles.forEach((c, i) => {
    ctx.fillStyle = c.hex
    ctx.fillRect(70 + (i % 4) * size, 1130 + Math.floor(i / 4) * size, size, size)
  })

  ctx.fillStyle = inkOn((accents[0] ?? best[2]!).hex)
  ctx.font = '500 40px "Inter Variable", sans-serif'
  ctx.fillText('I am a', 250, 420)
  ctx.font = '300 150px "Inter Tight Variable", sans-serif'
  guide.seasonName.split(' ').forEach((word, i) => ctx.fillText(word, 240, 590 + i * 150, W - 480))

  ctx.fillStyle = inkOn(field)
  ctx.font = '300 54px "Inter Tight Variable", sans-serif'
  ctx.fillText('True Beauty', 70, 1800)
  ctx.font = '400 38px "Inter Variable", sans-serif'
  ctx.fillText('One selfie. Find your colours.', 70, 1856)

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png'))
}

/** Shares the card through the phone's share sheet, or saves it where there is none. Returns what happened. */
export async function shareCard(guide: Guide): Promise<string> {
  const file = new File([await drawCard(guide)], 'my-colours.png', { type: 'image/png' })
  const text = `I'm a ${guide.seasonName}. Find yours: ${location.origin}`
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text })
      return 'Shared.'
    } catch {
      return '' // the person closed the share sheet
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  URL.revokeObjectURL(link.href)
  return 'Saved to your downloads.'
}
