# True Beauty AI — Functional & Technical Specification

## 1. Executive Overview & Product Scope

**True Beauty AI** is a web-based AI personal styling and beauty analysis application. It analyzes a user's facial features and questionnaire inputs to deliver a personalized glow-up blueprint (color palette, haircuts, and product categories) for free, monetizes via Stripe-gated AI image generation (visualizing the user in their recommended looks), and scales into V2 with automated Shopify product matching and one-click checkout.

### Version Scope

* **Version 1 (Standalone Application — Immediate Build):**
  * Photo capture/upload and validation.
  * Short structured intake questionnaire.
  * **Free Tier:** Multimodal AI facial analysis outputting exact color palettes, haircut recommendations, styling advice, and product category recommendations.
  * **Paid Tier (Stripe):** Identity-preserving AI image generation showing the user with their recommended haircuts, colors, and outfits.
* **Version 2 (Commerce Expansion — Later Phase):**
  * Shopify Storefront API integration.
  * Automated mapping of AI analysis tags to live Shopify inventory.
  * Pre-populated, one-click Shopify checkout links containing all recommended products.

---

## 2. System Architecture Overview

To keep V1 fast to build, scalable, and ready for V2 commerce, the system should be structured into modular services:

1. **Client Application (Web App):** Handles camera access, file upload, questionnaire state, report rendering, Stripe Checkout redirects, and polling for async image generation jobs.
2. **Backend API Server:** Orchestrates validation, AI vision calls, database persistence, Stripe webhooks, credit management, and image generation queues.
3. **Vision AI Engine:** Multimodal LLM (e.g., Gemini 2.5 Pro/Flash or GPT-4o Vision) forced to return strict JSON analysis.
4. **Image Generation Engine:** Identity-preserving diffusion/image-editing model (e.g., Flux + PuLID/InstantID, Fal.ai, or Replicate endpoints) running asynchronously via background workers.
5. **Payment Service:** Stripe Checkout & Webhooks for one-time unlocks or credit packs.
6. **Database & Ephemeral Storage:** Relational DB (PostgreSQL/Supabase) for user profiles, reports, and payment ledgers; short-lived object storage (S3/R2 with auto-expiration rules) for temporary image processing.

---

## 3. V1 Core Functionality (Free Tier)

### 3.1 Photo Capture & Pre-Processing Pipeline

Users can either take a live photo via device camera or upload an existing photo. Before sending the image to a paid Vision API, the backend executes a validation pipeline:

* **Format & Size Normalization:** Convert to JPEG/WebP, resize to max `1024px` on the longest edge to minimize API latency and token cost.
* **Pre-Flight Quality Checks:**
  * Confirm a single human face is detected.
  * Check basic exposure/brightness (reject pitch-black or heavily blown-out images).
  * Reject heavy obstructions (sunglasses, masks) with a clear retry prompt.
* **Privacy & Ephemeral Handling:**
  * For free-tier users, the image is processed in memory or deleted from temporary storage immediately after analysis completes.
  * If a user opts into paid image generation, the reference image is stored in a private, encrypted bucket with an automatic **24-hour TTL (Time-To-Live)** deletion policy.

### 3.2 Intake Questionnaire Engine

A lightweight 5-to-7 question intake form captures attributes that a 2D photo cannot reliably determine. The payload is stored as structured JSON:

```json
{
  "gender_presentation": "female | male | non-binary",
  "hair_texture": "straight | wavy | curly | coily",
  "hair_density": "fine | medium | thick",
  "skin_type": "oily | dry | combination | sensitive | normal",
  "primary_goals": ["better_haircut", "color_palette", "skincare_routine", "wardrobe_upgrade"],
  "maintenance_level": "low | medium | high",
  "budget_tier": "budget | mid_range | luxury"
}
```

### 3.3 Multimodal AI Analysis Engine

The backend sends the validated photo + questionnaire JSON to the Vision LLM using a strict system prompt and **Structured Output (JSON Schema enforcement)** so the response never breaks downstream parsing or V2 Shopify matching.

#### Required AI Analysis Output Schema

```json
{
  "profile_summary": {
    "face_shape": "oval | round | square | heart | diamond | oblong",
    "skin_undertone": "warm | cool | neutral | olive",
    "contrast_level": "low | medium | high",
    "seasonal_palette": "Deep Autumn",
    "metal_tone": "gold | silver | mixed"
  },
  "color_recommendations": {
    "best_colors": [
      { "name": "Burnt Terracotta", "hex": "#C85A32", "usage": "Tops, dresses, outerwear" },
      { "name": "Forest Emerald", "hex": "#1B4D3E", "usage": "Statement pieces, evening wear" }
    ],
    "avoid_colors": [
      { "name": "Icy Pastel Pink", "hex": "#F4C2C2", "reason": "Washes out warm undertone" }
    ]
  },
  "haircut_recommendations": [
    {
      "name": "Long Layered Curtain Bangs",
      "why_it_works": "Softens jawline angles and adds movement without overwhelming face length.",
      "styling_tip": "Blow-dry away from the face with a round brush.",
      "hair_color_suggestion": "Warm Honey Balayage",
      "image_gen_prompt_snippet": "long layered hair with soft curtain bangs, warm honey brown highlights"
    }
  ],
  "product_recommendations": [
    {
      "category": "Skincare",
      "product_type": "Hydrating Niacinamide Serum",
      "why_it_suits_user": "Balances combination skin and evens tone.",
      "shopify_match_tags": ["skincare", "combination-skin", "serum"]
    },
    {
      "category": "Accessories",
      "product_type": "Chunky Gold Hoop Earrings",
      "why_it_suits_user": "Gold complements warm undertones and balances face proportions.",
      "shopify_match_tags": ["jewelry", "gold-tone", "warm-undertone"]
    }
  ],
  "global_matching_tags": [
    "warm-undertone",
    "deep-autumn",
    "gold-jewelry",
    "combination-skin",
    "wavy-hair"
  ]
}
```

### 3.4 Free Report Generation & Persistence

* Every completed scan generates a unique `scan_id` (UUID) saved in the database.
* Users can view their full text-based report (face shape, color hex swatches, haircut breakdowns, and product types) immediately for free.
* Anonymous users are tracked via a secure session token/cookie and prompted to enter an email address (or sign in) to save their report permanently or proceed to paid image generation.

---

## 4. V1 Monetization: Paid AI Image Generation & Stripe Integration

All analysis is free to maximize top-of-funnel volume and viral sharing. **AI Image Generation** (seeing *yourself* with the recommended haircuts, colors, and outfits) sits behind a Stripe paywall.

### 4.1 Monetization Model Options

Implement a **Credit / Unlock System** backed by Stripe Checkout (one-time payments convert significantly better than subscriptions for impulse glow-up tools):

* **Single Glow-Up Pack (e.g., \$9.99):** Unlocks 6 to 10 generated makeover images for a specific `scan_id` (e.g., 3 haircut previews + 3 outfit/color palette previews).
* **Pro Credit Pack (e.g., \$19.99):** Grants 25 image generation credits usable across any hairstyle, color, or outfit combination.

### 4.2 Stripe Integration Architecture

1. **Checkout Initiation (`POST /api/stripe/create-checkout-session`):**
   * Accepts `scan_id`, `user_id` (or email), and `package_id`.
   * Creates a Stripe Checkout Session with `metadata: { user_id, scan_id, package_id, credits_to_grant }`.
   * Returns the Stripe Checkout `url` to redirect the user.
2. **Webhook Fulfillment (`POST /api/stripe/webhook`):**
   * Verifies the `Stripe-Signature` header using the webhook secret.
   * Listens for `checkout.session.completed`.
   * Idempotency check: Verifies `stripe_session_id` has not already been processed.
   * Atomically credits the user's account / unlocks `is_paid_unlocked = true` on the `scan_id` in the database.
3. **Entitlement Verification:**
   * Before triggering any image generation API call, the backend verifies `user.credits > 0` (or `scan.is_paid_unlocked == true`) and deducts credits inside a database transaction.

### 4.3 AI Image Generation Pipeline

Image generation is slow (10–30 seconds per image) and expensive, so it **must run asynchronously**:

1. **Job Creation (`POST /api/generate-image`):**
   * Validates user entitlement/credits.
   * Takes `scan_id` + selected recommendation (e.g., `haircut_index: 0` or `color_index: 1`).
   * Constructs a deterministic, identity-preserving prompt combining the user's `image_gen_prompt_snippet` and lighting/realism modifiers.
   * Inserts a row into `image_generation_jobs` with status `PENDING` and pushes the job to a queue (e.g., BullMQ, QStash, or serverless background webhook).
2. **Worker Execution:**
   * Passes the user's temporary reference photo + constructed prompt to an identity-preserving model (e.g., Flux Kontext / InstantID / PuLID via Fal.ai or Replicate).
   * Receives generated image, uploads to permanent user-accessible storage (S3/R2), and updates job status to `COMPLETED` with `output_image_url`.
   * On failure: Marks job `FAILED` and automatically **refunds the user's credit**.
3. **Client Polling / Realtime Updates:**
   * Client polls `GET /api/jobs/:job_id` (or subscribes via WebSockets/SSE) until status is `COMPLETED` and renders the generated makeover image with download/share capabilities.

---

## 5. Database Schema (Core Tables)

```sql
-- 1. Users (supports guest-to-registered upgrades)
users (
  id UUID PRIMARY KEY,
  email VARCHAR UNIQUE,
  stripe_customer_id VARCHAR,
  image_credits INT DEFAULT 0,
  created_at TIMESTAMP
)

-- 2. Scans & Free AI Reports
scans (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  temp_photo_url VARCHAR,            -- Auto-purged after 24h
  questionnaire_json JSONB NOT NULL,
  analysis_result_json JSONB NOT NULL,
  matching_tags TEXT[],              -- Indexed for V2 Shopify matching
  is_paid_unlocked BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP
)

-- 3. Stripe Transactions (Idempotency & Audit Log)
payments (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  scan_id UUID REFERENCES scans(id),
  stripe_session_id VARCHAR UNIQUE NOT NULL,
  amount_cents INT NOT NULL,
  currency VARCHAR(10),
  credits_granted INT NOT NULL,
  status VARCHAR(20),                -- 'completed', 'refunded'
  created_at TIMESTAMP
)

-- 4. Async Image Generation Jobs
image_generation_jobs (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  scan_id UUID REFERENCES scans(id),
  generation_type VARCHAR(50),       -- 'haircut', 'color_outfit', 'full_glowup'
  prompt_used TEXT,
  status VARCHAR(20),                -- 'pending', 'processing', 'completed', 'failed'
  output_image_url VARCHAR,
  error_message TEXT,
  created_at TIMESTAMP,
  completed_at TIMESTAMP
)
```

---

## 6. Security, Privacy & Cost Control

* **Abuse & Bot Prevention (Free Tier):**
  * Because the Vision AI scan is free, bots can drain API credits. Enforce IP-based rate limiting (e.g., max 3 free scans per IP per 24 hours) plus Cloudflare Turnstile or invisible CAPTCHA before photo upload.
* **Cost Guardrails:**
  * Use cost-efficient vision models (e.g., Gemini 2.5 Flash or GPT-4o-mini) for the free analysis tier to keep cost-per-scan under `$0.005–$0.01`.
  * Reserve higher-cost diffusion models strictly for Stripe-verified paid requests.
* **Data Privacy:**
  * Never expose raw S3/R2 buckets publicly for uploaded user selfies; use short-lived pre-signed URLs.
  * Enforce automated lifecycle rules on the temporary selfie bucket to permanently delete raw user photos after 24 hours.

---

## 7. V2 Roadmap: Shopify Integration & One-Click Checkout

Once V1 validates traffic and conversion, V2 connects the AI's structured recommendations directly to your Shopify store so users can buy their entire personalized kit in one click.

### 7.1 Shopify Catalog Preparation (Tagging Architecture)

Every product in Shopify must be tagged using the exact same controlled vocabulary as the V1 AI `global_matching_tags` and `shopify_match_tags` arrays:

* **Undertone Tags:** `warm-undertone`, `cool-undertone`, `neutral-undertone`
* **Season Tags:** `deep-autumn`, `soft-summer`, `bright-winter`, etc.
* **Category & Concern Tags:** `gold-jewelry`, `silver-jewelry`, `combination-skin`, `oily-skin`, `wavy-hair`, `anti-frizz`

### 7.2 Product Matching Engine (`GET /api/scans/:scan_id/products`)

* **Never let the LLM invent product URLs or SKUs.**
* Your backend reads `scans.matching_tags` and queries the **Shopify Storefront API (GraphQL)** to fetch live, in-stock products matching those tags.
* **Caching:** Cache the Shopify product catalog and variant IDs in Redis (refreshing every 15 minutes or via Shopify product-update webhooks) so product matching is instantaneous and avoids Shopify API rate limits.

### 7.3 Pre-Loaded Checkout & Direct Buy Links

There are two clean mechanisms to send users straight to a pre-filled Shopify checkout with all recommended products:

#### Option A: Shopify Storefront API `cartCreate` (Recommended)

1. User clicks **"Checkout Full Glow-Up Kit"** (or selects specific recommended items).
2. Backend calls the Shopify Storefront GraphQL `cartCreate` mutation passing an array of `merchandiseId` (Shopify Product Variant GIDs) and `quantity`:

   ```graphql
   mutation cartCreate($input: CartInput!) {
     cartCreate(input: $input) {
       cart {
         id
         checkoutUrl
       }
     }
   }
   ```
3. You can also attach a discount code (e.g., `GLOWUP15` for buying the full bundle) directly in the `cartCreate` payload.
4. Redirect the user immediately to the returned `checkoutUrl`—they land directly on Shopify's native checkout page with all recommended products already in the cart.

#### Option B: Shopify Cart Permalinks (Fastest Zero-API Fallback)

Construct a direct URL using Shopify Variant IDs:

```text
https://your-store.myshopify.com/cart/{variant_id_1}:1,{variant_id_2}:1,{variant_id_3}:1?discount=GLOWUP15
```

* Clicking this link immediately loads those exact products into Shopify Checkout with the bundle discount applied.

---

## 8. Implementation Milestones (V1 Build Sequence)

1. **Milestone 1: Core AI Pipeline**
   * Set up backend API, database schema, and Vision LLM integration.
   * Lock down the strict JSON output schema and test across 20+ diverse face photos to verify accuracy.
2. **Milestone 2: Free Report & Rate Limiting**
   * Connect photo upload/validation, questionnaire submission, report persistence, and IP/Turnstile rate limiting.
3. **Milestone 3: Stripe & Paid Image Generation**
   * Integrate Stripe Checkout Sessions + Webhook fulfillment + Credit ledger.
   * Build the async image generation worker and identity-preserving prompt pipeline.
4. **Milestone 4: Launch & V2 Prep**
   * Deploy V1, verify end-to-end free-to-paid conversion, and begin populating the Shopify catalog with matching tags for V2 rollout.