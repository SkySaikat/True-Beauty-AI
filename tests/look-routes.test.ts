import { describe, expect, it } from 'vitest'
import photo from '../src/assets/sample-before.jpg?inline' // 600 x 800, progressive
import { drawSize, isUsedUp, jpegSize, LOOK_ROUTES, parseLook, pickDrawn, SMALL_SIDE } from '../supabase/functions/_shared/shared'

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const sample = photo.slice(photo.indexOf(',') + 1)
/** The start of a JPEG of this size: an app segment, then the frame header. */
const jpeg = (width: number, height: number) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 0, 0, 0])
const look = (small?: unknown) => {
  const parsed = parseLook({ photo, prompt: 'a bob', small })
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.value
}
const small = `data:image/jpeg;base64,${base64(jpeg(382, 510))}`
const [cloudflare, google] = LOOK_ROUTES

describe('the small copy', () => {
  it('reads a real photo’s size', () => expect(jpegSize(Uint8Array.from(atob(sample), (c) => c.charCodeAt(0)))).toEqual([600, 800]))
  it('is kept when it really is small', () => expect(look(small).small?.size).toEqual([382, 510]))
  it('is dropped, not refused, when it is too large, not a JPEG or not a picture', () => {
    expect(look(photo).small).toBeUndefined()
    expect(look(`data:image/jpeg;base64,${base64(jpeg(SMALL_SIDE + 1, 300))}`).small).toBeUndefined()
    expect(look(small.replace('jpeg', 'png')).small).toBeUndefined()
    expect(look('data:image/jpeg;base64,AAAA').small).toBeUndefined()
    expect(look('data:image/jpeg;base64,A').small).toBeUndefined() // not even base64
    expect(look(42).small).toBeUndefined()
  })
})

describe('the Cloudflare route', () => {
  it('comes first and needs both its secrets', () => expect(cloudflare!.keys).toEqual(['CLOUDFLARE_AI_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']))
  it('draws at the photo’s own shape', () => {
    expect(drawSize([382, 510])).toEqual([768, 1024])
    expect(drawSize([510, 287])).toEqual([1024, 576])
  })
  it('sends the small copy, the instruction and the size, with the token in the header only', () => {
    const call = cloudflare!.call(look(small), ['the-token', 'the account'])!
    expect(call.url).toBe('https://api.cloudflare.com/client/v4/accounts/the%20account/ai/run/@cf/black-forest-labs/flux-2-klein-4b')
    expect(call.headers).toEqual({ authorization: 'Bearer the-token' })
    // the token saved with the words Cloudflare's page shows in front of it
    expect(cloudflare!.call(look(small), ['Authorization: Bearer the-token', 'a'])!.headers).toEqual({ authorization: 'Bearer the-token' })
    const form = call.body as FormData
    expect(form.get('prompt')).toMatch(/Never change their skin tone.*Instruction: a bob$/s)
    expect((form.get('input_image_0') as File).size).toBe(jpeg(382, 510).length)
    expect([form.get('width'), form.get('height')]).toEqual(['768', '1024'])
  })
  it('steps aside when there is no small copy, and Google still gets the full photo', () => {
    expect(cloudflare!.call(look(), ['t', 'a'])).toBeUndefined()
    const body = JSON.parse(google!.call(look(), ['key'])!.body as string) as { input: { data?: string }[] }
    expect(body.input[1]!.data).toBe(sample)
  })
  it('reads the picture out of the answer', () => {
    expect(pickDrawn({ result: { image: '/9j/abc' }, success: true })).toBe('data:image/jpeg;base64,/9j/abc')
    expect(pickDrawn({ result: { image: 'iVBORabc' } })).toBe('data:image/png;base64,iVBORabc')
    expect(pickDrawn({ success: false, errors: [{ code: 3036 }] })).toBeUndefined()
  })
  it('knows when the free allowance is used up', () => {
    expect(isUsedUp({ success: false, errors: [{ code: 3036, message: 'x' }] })).toBe(true)
    expect(isUsedUp({ success: false, errors: [{ code: 3040 }] })).toBe(false)
    expect(isUsedUp(null)).toBe(false)
  })
})
