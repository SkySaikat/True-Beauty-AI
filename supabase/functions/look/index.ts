// POST { photo, prompt } -> { image }: draws the prompt on the person's own photo.
import { serve } from '../_shared/serve.ts'
import { DAILY_PICTURES, lookRequest, parseLook, pickImage } from '../_shared/shared.ts'

serve({
  kind: 'image',
  cap: DAILY_PICTURES,
  parse: parseLook,
  request: lookRequest,
  field: 'image',
  pick: pickImage,
  refusal: 'I couldn’t draw that one. Try a different look or another photo.',
})
