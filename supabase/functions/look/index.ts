// POST { photo, small?, prompt } -> { image }: draws the prompt on the person's own photo.
import { serve } from '../_shared/serve.ts'
import { DAILY_PICTURES, LOOK_ROUTES, parseLook } from '../_shared/shared.ts'

serve({
  kind: 'image',
  cap: DAILY_PICTURES,
  routes: LOOK_ROUTES,
  patience: 50,
  parse: parseLook,
  field: 'image',
  refusal: 'I couldn’t draw that one. Try a different look or another photo.',
})
