# True Beauty AI: V1 build plan

Status: approved to start P0. Revised 2026-12-31 so the free tier runs on the user's device at zero API cost.
Source spec: [spec.md](spec.md). The spec is a suggestion. This plan overrides it, and section 4 lists every override.

## 0. Where it stands and what changed (2026-12-31, second revision)

This section overrides the sections below wherever they disagree. The growth plan is in [growth.md](growth.md).

**The point of the product.** True Beauty tells a person what their skin and hair need, and what to do and buy about it. "Your skin looks dry: this kind of cleanser, this cream, this night step." "Your scalp is flaky: this shampoo active, left on this long." Face-shape styling, colours and occasion plans come second. A beauty expert lives in the app as a dataset, so the person is never asked to be one.

**How it works, and what it costs.**

| Part | Where it runs | Cost |
|---|---|---|
| Reading the photo: face shape, colouring, eight skin and hair signals, hair length and volume | On the phone (two small neural models plus measurement) | Zero |
| The expertise: 12 skin concerns, 8 hair concerns, 4 hair textures, 6 face shapes | Three researched JSON datasets in `src/knowledge/` | Zero |
| The plan: findings, routine, products, "because your face is oval" advice, answers to questions | Rules over the reading, the answers and the datasets | Zero |
| Haircut and hair-colour pictures on the person's own photo | Gemini image model, through a Supabase function | About 4 cents a picture |
| Questions the plan cannot answer | Gemini small text model, through a Supabase function | About a tenth of a cent |

Everything paid is open for testing, with a daily cap of 12 pictures and 60 messages a person. The paywall comes later (P6).

**Who answers what, cheapest first.** The order lives in one place, `supabase/functions/_shared/shared.ts`.

1. **The app itself, on the phone.** The plan, the routine, the products and any question the datasets cover. Free, and nothing leaves the device.
2. **Gemini on the free key.** Chat questions the app cannot answer (`gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`). No billing. It sends the question and a text summary, never the photo. Google may use free-tier text to improve its products, so say so in the privacy text before launch.
3. **Gemini on the paid key.** Chat only when the free key is used up or busy. Every picture (`gemini-nano-banana-3`, then `gemini-3.1-flash-image`), because the free tier gives image models no allowance. The photo therefore only ever travels on the paid key.

**Built and checked.**

- Photo to findings: the app says what it noticed, pre-ticks the answers it could see ("my guess from your photo"), and asks ten short questions. Each finding says why it happens, what to do, which product type and ingredient strength to use, what to skip, how long it takes, and when to see a dermatologist.
- The face map: the photo zooms to the face, every checked area is marked, and each finding shows the crop of the photo it is about. On a phone the photo tucks into the corner when the person scrolls.
- Routine (morning, night, weekly) with one new product at a time, icing and brushing timers, a shop list grouped by need, face-shape advice with its reasons, colours, occasion plans, and question answering.
- "See it on you": four looks with the full instruction the image model will get. The photo leaves the device only after the person agrees.
- 78 automated tests pass. The whole flow was run on a real portrait in a browser at phone and desktop sizes.

**Not done, in order of importance.**

1. **Gemini works; the owner has two settings to paste.** Real calls were made on 2026-12-31: a chat answer on the free key in about 2 seconds, and a haircut drawn on a portrait on the paid key in about 15 seconds. Both functions (`look`, `chat`) are deployed with the tiers below and answer "Not connected yet" until the keys are set. (a) In Supabase, Edge Functions, Secrets: add `GEMINI_KEY_FREE` and `GEMINI_KEY_PAID` (both values are in the git-ignored `supabase/.env.local`). (b) Nothing to paste in Vercel: its Supabase integration already sets `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and the app reads those names (`vite.config.ts`, `src/lib/supabase.ts`). The functions were deployed from the dashboard editor as one bundled file each; `supabase functions deploy look chat` from the repo replaces them with the same code.
1a. **One design** (the three-skin switch is gone; the direction and its reasons are in `docs/design-direction.md`; the frame and the photo's journey are in `src/shell.css`, components in `src/index.css`, motion in `src/motion.css`). The photo shrinks into the top bar as the page scrolls, follows the finding being read, and wears lip and blush colours on the device. Try on also draws outfits now, and a question asks whether to show women's styles, men's styles or both. The team's findings on design, features, speed, money and marketing are in `docs/team-review.md`.
2. **Photo signals are first guesses.** Every threshold needs tuning on real selfies across skin tones, ages and lighting. The app only ever pre-ticks an answer; the person confirms. Least reliable: spots, greys, frizz and hair texture. Skin depth still reads too light on bright photos.
3. **The datasets were not read by a professional.** Skin and hair come from the American Academy of Dermatology, Cleveland Clinic, DermNet, NHS and FDA pages, with sources kept in the JSON. Style comes from stylist and optician guides; earrings, brows and some makeup lines there are unsourced. Have a dermatologist and a stylist read them before launch.
4. **Dandruff, thinning and breakage come from answers only.** A front selfie cannot show them. A second photo of the parting is the next step.
5. **Cost exposure before going public.** A new guest session gets a fresh daily cap. Add a bot check and a spend limit on the Google account before sharing the link widely.
6. **Wording is British in the app and American in the datasets.** Pick American for a United States launch.
7. The live camera is still untested by the builder. The face library reports usage metrics to Google (not images); disclose it. Real products wait for the shop.

## 1. What we are building

A mobile-first web app. A user takes a selfie, answers a few questions, and gets a free, warm, personal guide for their face: colours to wear, haircuts, and glow tips. The app remembers what it learns about each user and gets more useful over time. Native iOS and Android apps come later from the same code. Shopify comes in V2.

The rule that shapes everything: **free users never trigger a paid AI call.** The free analysis is ordinary code running in the user's browser. Paid AI is used only for Premium subscribers, and only for things code cannot do.

## 2. Free and Premium

| Feature | Tier | Where it runs | Cost to you per use |
|---|---|---|---|
| Selfie check (one face, enough light) | Free | On the device | Nothing |
| Face shape, undertone, depth, contrast | Free | On the device | Nothing |
| Colour palette, colours for work and for going out | Free | On the device, from rule tables | Nothing |
| Haircut and glow suggestions | Free | On the device, from rule tables | Nothing |
| Answers to common style questions (a fixed list) | Free | On the device, from rule tables | Nothing |
| Memory of answers, corrections and past readings | Free | Database | No AI cost |
| AI pictures of you in a haircut or colour | Premium | Image AI | About $0.04 per picture |
| Ask your stylist anything, in your own words | Premium | Text AI | About $0.001 per message |
| A longer guide written for you personally | Premium | Text AI | About $0.001 to $0.01, once per scan |

Prices are published list prices as of 2026-12-31, not measured.

Free is not completely free to run. Hosting and the database have small fixed costs, and both have free starting tiers. What disappears is the cost that grows with every free scan.

Premium has hard monthly caps so a subscriber can never cost more than they pay. Proposed: 20 pictures and 300 stylist messages a month. Worst case that is about 20 × $0.04 + 300 × $0.001 = $1.10 in AI cost per subscriber per month, computed from list prices.

## 3. How the free analysis works without AI

1. **Find the face.** MediaPipe Face Landmarker runs in the browser and returns 478 points on the face. It is free and also runs on iOS and Android.
2. **Measure face shape.** Distances between points (face length, forehead, cheekbones, jaw) go through a small rules table to give oval, round, square, heart, diamond or oblong.
3. **Read colour.** The code samples skin from both cheeks and the forehead, eye colour from the irises, and hair from above the forehead. It corrects for the colour of the light using the whites of the eyes.
4. **Classify.** Undertone, depth and contrast come from those colour values. Together they pick one of 12 seasonal palettes.
5. **Cross-check with the questions.** The questionnaire asks things a photo cannot show reliably, such as whether gold or silver suits the user better. If the photo and the answers disagree, the app asks instead of guessing.
6. **Build the guide.** Palettes, haircuts by face shape and hair type, and glow tips by skin type are all written once, in tables. The guide is assembled from them.

What this buys beyond cost: the photo never leaves the phone for free users, the same photo always gives the same answer, results appear in about a second, and bots cannot run up a bill.

What it costs: the writing is assembled from prepared text, so it is less varied than AI writing. Undertone from a phone camera is sensitive to lighting, which is why step 5 exists and why the user can always correct a reading. The thresholds need tuning against real photos across all skin tones before launch.

## 4. Changes to the spec

| # | Spec says | Problem | Plan does |
|---|---|---|---|
| 1 | Free analysis is a vision AI call per scan. | Every free user costs money, and bots can drain the budget. | Free analysis runs on the device with rule tables. No AI call. |
| 2 | Free selfie is uploaded, then deleted. Paid generation uses the stored selfie. | A free user who pays has no photo on the server. | Free selfies never leave the device. Premium uploads the photo only when a picture is requested, with consent, and keeps it 24h. |
| 3 | $9.99 sets `is_paid_unlocked`. Gate is `credits > 0 OR unlocked`. | One purchase allows unlimited generations. | Premium has a monthly allowance. Extra pictures use purchased credits. The boolean is removed. |
| 4 | Routes take `scan_id`, `job_id`, `user_id` from the client. | Anyone holding an id can read a report or spend credits. | Every row has an owner, enforced by Postgres row-level security. The server takes the user from the session. |
| 5 | Guests are tracked by cookie and can pay. | A cleared cookie loses paid credits. | Guests use anonymous sign-in. Email sign-in is required before paying and keeps the same user id. |
| 6 | Check credits, then deduct. Check webhook processed, then grant. | Two concurrent requests both pass. Double spend and double grant. | Append-only credit ledger. Debit, grant and refund each run in one SQL transaction with a unique key. |
| 7 | `credits_to_grant` travels in Stripe metadata. | The client can influence what it is granted. | Price and credits are looked up on the server. Grant requires payment confirmed. Refund and dispute events claw credits back. |
| 8 | Failed job refunds a credit. | A crashed job is stuck forever. A retry can pay twice. | Jobs store the provider request id and attempts. A scheduled sweep fails stuck jobs and refunds each once. |
| 9 | No consent, no age gate, no deletion. | Face photos are regulated as biometric data in several US states. | Consent before the camera opens, 18+ gate, "delete everything". See section 8. |
| 10 | LLM output is used directly, including image prompts. | Text in a photo or forged answers can steer the image prompt. | Image prompts are built on the server from a fixed list of looks. No free text reaches the image model. |
| 11 | No memory in the data model. | The "personal AI that learns" cannot be built. | A `memories` table of editable facts feeds every guide and every stylist answer. |
| 12 | Generated images are stored permanently at a user-accessible URL. | Permanent public face images. | Private bucket, short-lived signed links, deleted with the account. |
| 13 | IP rate limits and Turnstile protect the free scan. | They protected an AI budget that no longer exists. | A bot check on anonymous sign-in only. Rate limits and spend caps apply to Premium calls. |

## 5. Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Vite, React, TypeScript, static single-page app | Ships to any static host. The same bundle goes inside a native shell later. |
| UI | Tailwind with design tokens, Motion for animation | Tokens carry the design to native unchanged. |
| On-device analysis | MediaPipe Face Landmarker plus our own rules module | Free, private, and available on web, iOS and Android. |
| Auth | Supabase anonymous sign-in, upgraded by magic link | The user id survives the upgrade, so history and credits follow the user. |
| Database | Supabase Postgres with row-level security | The credit ledger needs real transactions. |
| Server | Supabase Edge Functions | Hold the AI and Stripe keys. Only Premium features call them. |
| Storage | Supabase private buckets, hourly purge | Only Premium photos and generated pictures are stored. |
| Payments | Stripe on web: a subscription and one-time credit packs | In-app purchase is added for the native apps. |
| Mobile later | Capacitor wraps the same app | Adds native camera, haptics, push and in-app purchase. |

Not Flutter and Firebase. The web app ships first and the guide is text-heavy, which Flutter's own documentation says its web output handles poorly. Postgres is also a better fit than Firestore for a money ledger.

## 6. Data model

All tables have `created_at` and are owned by `user_id`. Users read their own rows. Only Edge Functions write to `payments`, `subscriptions`, `credit_ledger` and `generation_jobs`.

```
profiles         user_id PK, age_confirmed_at, style_presentation
consents         user_id, kind (photo_on_device | photo_upload | vendor_sharing | memory | marketing),
                 policy_version, granted_at, revoked_at
scans            id, user_id, questionnaire jsonb, reading jsonb, season, matching_tags text[] (GIN index)
memories         id, user_id, key, value, source (questionnaire | correction | feedback | chat),
                 scan_id NULL
subscriptions    id, user_id, provider (stripe | apple | google), provider_ref UNIQUE,
                 status (active | past_due | canceled), period_start, period_end
payments         id, user_id, provider, provider_ref UNIQUE, package_id, amount_cents, currency,
                 status (paid | refunded | disputed)
credit_ledger    id, user_id, delta, reason (purchase | generation | refund | redo),
                 payment_id NULL, job_id NULL, UNIQUE (job_id, reason), UNIQUE (payment_id, reason)
generation_jobs  id, user_id, scan_id, look_kind, look_index, request_key UNIQUE, paid_by (allowance | credit),
                 status (pending | processing | completed | failed), provider_request_id,
                 attempts, photo_path, photo_expires_at, output_path, error, completed_at
ai_usage         user_id, period_start, kind (image | message), count
```

`scans.reading` holds numbers and labels from the on-device analysis. It never holds a photo.

Entitlement for a picture: if the user has an active subscription and has pictures left in this period, use the allowance. Otherwise debit one purchased credit. A balance is the sum of ledger rows. Ledger rows are never updated or deleted, and purchased credits never expire, which Apple also requires.

Memory stores facts, not photos. Examples: "prefers low maintenance", "corrected undertone to cool", "liked the collarbone lob". Each fact is visible on Home, can be edited or forgotten, and feeds the next guide. Forgetting deletes the row; nothing is kept behind a flag.

## 7. AI providers (Premium only)

Picks come from web research on 2026-12-31. None has been run on real faces yet.

| Job | First pick | Published cost | Backup | Open risk |
|---|---|---|---|---|
| Makeover pictures | Nano Banana 3 (Google, also on fal) | about $0.04 per picture | GPT Image 2.6, about $0.21 | Likeness is untested. One unconfirmed report says outfit changes on real people get refused. |
| Stylist chat and the longer guide | Claude Haiku 5.5 | about $0.001 per message | Gemini 3.5 Flash-Lite | Answers must stay inside the safety rules in section 8. |

Provider rules that shape the build: the prompt never asks for ethnicity or other sensitive traits. Only paid API tiers are used, because unpaid tiers can allow human review of inputs. The 18+ gate and consent step satisfy the providers' terms on minors and face data.

## 8. Safety and legal rules built into V1

Items marked (lawyer) need a real lawyer before launch. This plan is not legal advice.

- **Consent first.** No photo is captured until the user agrees to a plain statement of what happens to it. For free users that statement is short and true: the photo is analysed on the phone and is not uploaded. Premium adds a separate consent that names the AI vendors and the 24h retention. (lawyer: wording, and whether Illinois, Texas and Washington rules apply even to on-device analysis)
- **Launch area.** US only at first, with Illinois blocked until a lawyer approves. (lawyer)
- **18+ only.** Neutral birthdate gate.
- **No face recognition.** The app never stores face embeddings or matches identities.
- **Delete everything.** One button removes readings, generated pictures, memory and the account.
- **Skin tone.** When a user wants to look lighter, fairer or darker, the app helps with undertone-matched makeup, clothing colour, lighting, sun protection, bronzer and sunless tanner. It never recommends bleaching, hydroquinone, mercury or steroid creams, or tanning beds, and generated pictures never change skin tone. The FDA says no over-the-counter skin-lightening product is legally marketed in the US. The app never ranks skin tones.
- **No medical claims.** The guide says "looks" and "feels". It never diagnoses. Skincare advice carries "cosmetic guidance, not medical advice".
- **Kind tone.** No scores, no "flaws", no age guesses. Readings are shown as words, never numbers. Strengths first.
- **Makeover misuse.** The user confirms the photo is of themselves. Looks come from a fixed list. Inputs and outputs pass a nudity and minor filter.
- **AI label.** Every generated picture carries a visible "AI preview" label.
- **Refunds.** Policy shown at checkout. One free redo per picture. Money back when paid pictures cannot be delivered.

## 9. Experience

The first direction, Golden Hour (cream paper, serif, terracotta), was dropped as too close to the standard AI-generated look. A reference survey and a brainstorm produced three replacements:

| Direction | Idea | Signature moment |
|---|---|---|
| Your Field | The app starts neutral, then repaints itself in the user's own colours. Every user's app looks different. | After the reveal, colour floods out from the portrait and takes over the screen. |
| The Proof | A photographer's contact sheet, marked up in the user's favour. | Readings slide into place on the photo, then the palette appears from them. |
| The Fitting | A real colour-drape session. Fabric is the interface. | Swipe under the chin to pull the next cloth across. |

The prototype builds Your Field, with The Proof's reading strips as its first reveal card, because the on-device readings are real measurements and showing them makes the palette feel earned. The Fitting needs reliable shoulder detection on real selfies and is held back. For the same reason V1 never draws colour over a real photo: the selfie is shown untouched and the colour fills the screen around it.

Type: Syne for headlines, Figtree for body, both free. Neutral grey stage `#E4E4E2`, ink `#121212`, photo surround `#FAFAF8`. All other colour comes from the user's palette. Text on a colour is black or white, whichever has the higher contrast.

Screens, in order: Welcome, Consent and 18+, Camera, Questions, Analysis, Reveal, Guide, Save, Premium, My Looks, Home. Navigation is three tabs (Home, Looks, Me) with a centre Scan button. One primary button sits in the bottom third of every screen. Every gesture also has a button. WCAG 2.2 AA, reduced-motion support.

## 10. Build sequence

Each step is one pull request that ends in something you can see and check on a phone-sized browser.

```
P0 prototypes ─► P1 scaffold ─► P2 capture ─► P3 on-device analysis ─► P4 guide ─► P5 account, memory, home
                                                                                      │
                                                                                      ▼
                                           P6 payments ─► P7 Premium pictures ─► P8 Premium stylist ─► P9 launch
```

Everything through P5 is the complete free product and makes no AI call. P4 and P6 can run in parallel once P3 and P5 are in.

### P0. Prototypes (throwaway)

- [ ] **Look and feel.** Clickable Welcome, Reveal and Guide. Pass: you approve the direction. Lives in `prototype/index.html`.
- [ ] **On-device analysis.** A page that analyses a selfie in the browser and shows the readings. Pass: your own selfie gives a believable reading, and the same face in three lightings gives the same undertone. Lives in `prototype/analyze.html`.
- [ ] **Likeness (Premium).** Run the image model on 20+ consented, diverse selfies. Pass: the person is still clearly themselves and skin tone is unchanged. Needs AI keys and test photos from you.

### P1. Scaffold

Built 2026-12-31. Not yet committed.

- [x] Builds: Vite app, design tokens, schema from section 6 with row-level security, guest sign-in on first tap, CI running typecheck, tests and build
- [x] Unit: 16 tests. User A cannot read, change or delete user B's rows; users cannot write credits or payments; the ledger rejects a duplicate `(job_id, reason)` and any update; deleting a user removes everything
- [x] Live: Welcome renders at 390px, 375px and on a short screen
- [x] Live: a real guest session, against the hosted project. A guest can save and read their own scan; saving under someone else's id, giving yourself credits, and reading without signing in are all refused
- Backend: Supabase project "Wonder Web Studio Project", hosted in London (eu-west-2), in a Supabase account separate from the older apps. Guest sign-in is on. A project's region cannot be changed, so create a US-hosted project and rerun the migration before launch
- [ ] CI has not run on GitHub yet, because nothing is pushed
- Moved to P2: the bot check on guest sign-in. Do not publish the app with guest sign-in on until it is in.

### P2. Consent and capture

- [ ] Builds: Welcome, Consent and 18+, Camera with live coaching, upload fallback
- [ ] Unit: the selfie check rejects zero faces, two faces and a black frame
- [ ] Live: deny camera permission and still complete capture by upload; a consent row is written

### P3. On-device analysis

- [ ] Builds: the analysis module (face shape, undertone, depth, contrast, season), the Questions screen, the cross-check between photo and answers, and the rule tables for palettes, haircuts and glow tips
- [ ] Unit: fixed inputs give fixed outputs for every rule; a colour cast does not flip the undertone; banned ingredients appear nowhere in the tables
- [ ] Live: turn the network off after the page loads and complete a full analysis. This is the proof that free costs nothing.
- [ ] Perf: reading ready in under 2s on a mid-range phone
- [ ] Inclusivity: readings checked on consented photos across the full range of skin tones before the thresholds are frozen

### P4. Guide

- [ ] Builds: Analysis wait, Reveal, Guide, "Not me?" corrections saved as memories
- [ ] Live: correct the undertone and see the guide change and stay changed
- [ ] Review gate: you review the reveal on your own phone before merge

### P5. Account, memory and Home

- [ ] Builds: magic-link upgrade that keeps the user id, Home, memory chips with edit and forget, the fixed list of answered questions, "delete everything"
- [ ] Unit: delete removes every row and file for the user
- [ ] Live: scan as a guest, sign in by email, see the same guide on a second device

### P6. Payments

Stripe side set up 2026-12-31, in a separate account named "True Beauty AI Subscription" (United States, `acct_1UsU2HCqZcyXbDzU`). It is not activated: no business, tax or bank details are entered, so it can take test payments only. Everything below lives in its default sandbox (`acct_1UsTj3Cfb2rOecch`). The server must use that sandbox's keys and find prices by lookup key, not by id.

| Sells | Lookup key | Price (placeholder) | Price id (sandbox) |
|---|---|---|---|
| True Beauty AI Premium | `premium_monthly` | $7.99 a month | `price_1UsU46Cfb2rOecchPX9hck57` |
| Picture pack (8) | `pack_8` | $9.99 once | `price_1UsU5TCfb2rOecchHJI89sC6` |

- [ ] Blocked on you: confirm the two prices; activate the Stripe account before launch (business, tax and bank details are yours to enter)

- [ ] Builds: Premium sheet, subscription checkout, credit-pack checkout, Stripe webhook, ledger, refund and dispute handling
- [ ] Unit: the same webhook delivered twice grants once; an unpaid session grants nothing; a cancelled subscription ends the allowance at period end
- [ ] Live: subscribe with a Stripe test card and see Premium active

### P7. Premium pictures

- [ ] Depends on: P0 likeness passed
- [ ] Builds: photo upload with consent, job creation with allowance or credit, provider call, completion handler, stuck-job sweep, hourly photo purge, My Looks, AI label, free redo
- [ ] Unit: two simultaneous requests with one credit create one job; a failed job refunds once; the 21st picture in a month uses a credit, not the allowance
- [ ] Live: generate a look end to end; kill a job mid-run and see the credit come back
- [ ] Perf: first picture visible in under 30s
- [ ] Review gate: you review real outputs before merge

### P8. Premium stylist

- [ ] Builds: "Ask your stylist" chat and the longer personal guide, both grounded in the user's reading and memories, with the monthly cap and the safety rules from section 8 in the prompt and in an output filter
- [ ] Unit: a free user's request is refused before any AI call; message 301 in a month is refused; an answer naming a banned ingredient is blocked
- [ ] Live: ask three questions and get answers that use your palette and remembered facts
- [ ] This step can be cut from V1 if time is tight. Premium would then launch with pictures only.

### P9. Launch

- [ ] Builds: privacy, retention and refund pages, region gate, deploy
- [ ] Live: full free run, then a Premium purchase with a real card, then refund it
- [ ] Blocked on you: lawyer review of consent wording; written confirmation from Stripe that this category is accepted

## 11. Ways to make money

| # | Idea | Risk to trust | When |
|---|---|---|---|
| 1 | Premium subscription: AI pictures, stylist chat, longer guide | Low to medium | V1 |
| 2 | One-time credit packs for extra pictures | Medium | V1 |
| 3 | Your own products through Shopify | High. Must be labelled "sold by us", and the analysis must not know what is in stock. | V2 |
| 4 | Event packs: wedding, interview, date night | Low | V1.1 |
| 5 | Salon-ready haircut card to show a stylist | Low | V1.1 |
| 6 | Labelled affiliate links for products you do not sell | Medium | Later |
| 7 | Review by a human stylist | Low | Later |
| 8 | Licensing to salons and brands | Medium | Later |

Proposed prices, for you to set: Premium at $7.99 a month, packs at $9.99 for 8 pictures. Never: selling face data, ads targeted on face data, or paid placement in recommendations.

## 12. Not in V1

Shopify, native apps, in-app purchase, public sharing gallery, EU and UK launch.

## 13. Unproven

- Whether on-device code reads undertone reliably from phone selfies in ordinary lighting. P0 tests it, and the questionnaire cross-check is the fallback.
- Whether the rule-based guide feels personal enough that people come back. Settled by showing it to real users.
- Whether image models keep a person's likeness and skin tone well enough to charge for. P0 tests it.
- Whether state biometric laws apply to analysis that never leaves the device, and what the consent must say. A lawyer settles it.
- Whether Apple accepts a Capacitor app. Settled when the native build starts.
