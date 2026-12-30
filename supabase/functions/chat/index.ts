// POST { question, context } -> { text }: a free-form beauty question.
import { serve } from '../_shared/serve.ts'
import { CHAT_ROUTES, chatRequest, DAILY_MESSAGES, parseChat, pickText } from '../_shared/shared.ts'

serve({
  kind: 'message',
  cap: DAILY_MESSAGES,
  routes: CHAT_ROUTES,
  patience: 20,
  parse: parseChat,
  request: chatRequest,
  field: 'text',
  pick: pickText,
  refusal: 'I can’t answer that one. Ask me about your face, skin or hair.',
})
