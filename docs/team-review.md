# Team review, 31 December 2026

Four reviewers looked at the app: a designer, a product researcher, a growth and money researcher, and a speed auditor. This page is what they found, in the order worth acting on. Numbers marked "estimate" are the reviewer's own; the rest link to a source. The reviewers read code and public pages. Nobody tested with real users yet.

## Done already from this review

- The first screen shows a real before and after (a sample person made by the image model, so it is nobody's face) in place of the cartoon, and the button is visible without scrolling.
- A line under the first button says where the photo goes.
- Your own chat messages were hidden: they shared a style with the floating photo. Fixed.
- The picture instructions are no longer shown on screen.
- Men get men's haircuts. The data only held women's cuts; 51 researched men's cuts were added and a question asks which styles to show.
- Outfits can be drawn on the photo, in the person's best colours.
- Two more designs, "Studio" and "Gloss", sit beside the first one behind a switch in the top bar.

## Decisions for you

1. **Free-key chat and personal details.** Chat sends a short text summary of the person's skin and hair to Google on the free key. The growth reviewer reports that [Google's terms](https://aistudio.google.com/docs/terms) say not to send personal information on the unpaid tier and that people may review it. I have not checked the terms myself. Moving chat to the paid key costs about a tenth of a cent per answer.
2. **Free pictures per person.** Today each visitor can draw 12 pictures a day, about 50 to 80 cents. The suggestion: 2 free pictures once, 2 more for inviting a friend, and a $10 a day cap across everyone.
3. **Pack price.** [A comparable app](https://apps.apple.com/us/app/id6740768797) lists 30 styles for $5.99 to $8.99. A pack of 8 for $9.99 looks expensive beside it. Suggested: 20 pictures for $6.99 (estimate).
4. **Which design.** Use the switch, pick one, and the other two get deleted.

## Design: what to change next

1. **Make Try on visual.** Show each cut as a picture card you can swipe, not a paragraph. Show the result full width with a slider between before and after, then Save, Share and Try another. Ask for consent in a sheet the first time, in place of buttons that start switched off.
2. **Shorten the plan.** Lead with a summary, then "Do this tonight" in three steps, then each finding as a closed card that opens. Put the timers inside their steps.
3. **Make the face map tappable.** The areas light up on hover, which barely works on a phone. Use numbered pins that scroll to their finding.
4. **Show progress while drawing.** Fifteen seconds of "Drawing you…" feels long. Shimmer over the photo with changing captions.
5. **Accessibility.** Outlines on answers and chips are too faint (1.5 to 1 by day; 3 to 1 is the floor). Tabs need arrow keys. Focus should move to the new heading when the screen changes.

## Features: what to add, in order

| Feature | What the person gets | Effort | Running cost |
|---|---|---|---|
| A or B cuts to share | One picture of two cuts, "which one?", to send to friends | Small | Two paid pictures |
| Tonight's routine | Tick off steps, a reminder, a streak that forgives a missed day | Medium | Free |
| Clash warnings | "Do not use these two on the same night" inside the routine | Small | Free |
| Salon card | The picture plus the words to say to the stylist | Small | Free |
| "Same you" check | Catches a picture that changed the face or skin tone, and redraws free | Medium | A second picture when it fails |
| My shelf | Fit products you own into the routine | Medium | Free |
| Photo diary | Lined-up photos over weeks, no score | Medium | Free |
| Does this colour suit me | Point the camera at clothes in a shop | Medium | Free |

Evidence is thin: mostly app-store listings and reviews, for example [reviewers praising reminders and clash checks](https://apps.apple.com/us/app/id1428570992). One small trial found [text reminders alone did not improve routine-keeping](https://pubmed.ncbi.nlm.nih.gov/22521201/).

Do not copy: face scores or "glow ratings" ([a psychologist's warning](https://fortune.com/2024/07/01/looksmaxxing-apps-rate-teen-boys-faces-mental-health/)), "toxic ingredient" scores ([why they mislead](https://www.marieclaire.co.uk/beauty/skincare/beauty-scanning-apps)), and pay-to-reveal results.

## Speed and being found

Measured on a local build: one JavaScript file of 824 kB (241 kB compressed), no code loaded later.

1. **Stop fetching the hair model on the consent screen.** About 16 MB (the code's own figure, not measured) is fetched before a photo is chosen. Small fix.
2. **Split the big file.** Load the face analysis, the Supabase client and the datasets only when needed. Estimate: first load drops from 241 kB to about 100 kB. Medium.
3. **Host the model files yourself** with long caching, so no third-party site is needed. Medium.
4. **Add the missing page tags.** There is no description, no social preview picture, no favicon, no manifest, no robots file. A shared link shows nothing today. Small.

## Money

- A subscription converts about 2% of free users by day 35 ([RevenueCat's 2026 report](https://www.revenuecat.com/state-of-subscription-apps-2026/), mostly app-store data, so treat it as a ceiling for a website).
- A haircut is an occasional decision, so a one-time pack fits better than a monthly plan. Lead with the pack and offer Premium second.
- Affiliate links are pocket money: [Amazon pays 3% on beauty](https://affiliate-program.amazon.com/help/node/topic/GRXPHT8U84RAYDXZ) with a 24-hour window.
- Sketch per 1,000 visitors (all estimates): 450 finish a reading, 250 draw two free pictures ($20), 7 pay, about $62 comes in, about $31 is left in month one. Break-even is about 0.6% of readings paying.
- Sell the pack early. The launch plan never tests whether anyone pays.

## Marketing, in order

1. **Your own short videos.** Ten "which cut?" slideshows of a consenting adult. Working looks like one in ten passing 10,000 views (estimate).
2. **The share loop.** The A or B picture with a voting link. Only the person taps share; the link is unlisted and expires; "AI preview" is written into the picture.
3. **Small creators** (2,000 to 20,000 followers) who are planning a haircut. Free access has to be disclosed ([FTC guides](https://ftc.gov/endorsementguides)).
4. **Search pages and Pinterest.** "Haircuts for a round face" and similar, one page per face shape.
5. **Stylists.** A printable card with a QR code.

## Risks

1. **Face and health data law.** A 2026 ruling [revived a lawsuit over virtual try-on](https://www.law360.com/articles/2499706), and [Washington's health-data law](https://app.leg.wa.gov/RCW/default.aspx?cite=19.373) may reach skin analysis. Get a lawyer's view before a US launch.
2. **Cost of free pictures.** New guest sessions get around the per-person cap. Needs a bot check and a global daily spend cap before the link is shared.
3. **Under-18s.** Google's terms reportedly bar services likely to be used by under-18s, so marketing has to target adults, not only tick an age box.
4. **Refunds and renewals.** Use Stripe's cancel page, send a renewal email, and refund failed pictures at once.
