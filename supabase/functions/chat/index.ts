// POST { question, context } -> { text }: a free-form beauty question.
import { serve } from '../_shared/serve.ts'
import { CHAT_ROUTES, DAILY_MESSAGES, parseChat } from '../_shared/shared.ts'

serve({
  kind: 'message',
  cap: DAILY_MESSAGES,
  routes: CHAT_ROUTES,
  patience: 20,
  parse: parseChat,
  field: 'text',
  refusal: 'I can’t answer that one. Ask me about your face, skin or hair.',
})
