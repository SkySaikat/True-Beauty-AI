# Design direction (one design)

Written 31 December 2026 after the founder rejected three earlier skins. This is the brief both builders work from.

## The idea: the mirror that stays

The person's own face is the one constant on screen, the way the body is on the founder's reference site (a longevity clinic template: one subject stays while text steps through findings, and the subject zooms to each spot with a glowing marker). Everything else is quiet so the face and the change to it are the show. The promise of the product is "this is where your look changes", so every screen should either read the face or show it changed.

## What the founder said (their words)

- "The app is very flickery. When you scroll, the animation, the movements, all of it is very clunky."
- "the image at the top itself should shrink down and go to the corner. The component stays consistent."
- "the colors are so generic."
- "Look at how smooth everything feels."
- "when they use this, it will be like, 'This is where everything will change.' We can have effects... Even when they are doing makeup, it will put this kind of color, blushes."
- "push the design to a very phenomenal level."

## Tokens

Day
- paper `#FBF3F0` (page), with a fine static grain overlay at about 6% (one tiny inline SVG noise, `pointer-events: none`)
- card `#FFFFFF` at 72% over paper for glass surfaces; solid `#FFFBF9` for plain cards
- sunk `#F3E4E0` (wells, tracks, unselected chips)
- ink `#24161A`; ink-2 `#6F6064` (secondary text); ink-3 `#B4A4A6` (tertiary, the tinted second line of a headline)
- rose `#E58FA5` (brand tint: markers' halo, selected chips, the before/after handle), rose-deep `#A8405F` (rose text on paper, 5.5:1)
- glow `#E2F05A` (the one spark: the dot on a face marker, the primary button's arrow chip, progress). Never as text, never large.
- line `rgb(36 22 26 / .10)`

Night
- paper `#171012`, card `#221A1D`, sunk `#2B2125`, ink `#F8ECEA`, ink-2 `#B9A9AC`, ink-3 `#7D6E72`, rose `#E58FA5`, rose-deep `#F2B3C2`, glow `#E2F05A`, line `rgb(248 236 234 / .12)`

## Type

- Display: Inter Tight Variable, weight 250 to 300, tracking -0.04em, line-height 1.0. Sizes: hero clamp(40px, 11cqw, 84px), screen title clamp(32px, 8.5cqw, 56px), section 26px, card title 19px (weight 500, tracking -0.01em).
- A headline may run two lines: the first in ink, the second in ink-3 or rose-deep. That is the only headline accent.
- Body: Inter Variable 400, 16px/1.5, ink. Secondary 14px ink-2.
- Label: Inter 500, 11px, uppercase, tracking 0.14em, ink-2. Used sparingly, one per section at most.
- Numbers that matter (timers, counts): Inter Tight 250, large.

## Shape and material

- Controls are capsules (999px). Cards 28px. Photo frame 32px on a phone, full-bleed on desktop.
- Primary button: ink fill, paper text, with a small circle at its right end holding an arrow, in glow. Secondary: sunk fill, ink text. Text links: ink with a 1px underline offset 3px.
- No drop shadows on cards. Depth is paper, card, sunk. Only floating things (tab bar, top bar, sheet) get glass: card at 72%, blur 20px, saturate 1.4, 1px line.
- Face markers: a 10px glow dot with a slow soft rose halo pulse (opacity and scale only), a hairline to a small glass label.

## Layout

- Phone: the photo is a rounded frame at the top. As the page scrolls, that same element shrinks and travels to the top-right corner, ending as a 40px circle inside a slim glass top bar that shows the tab's name. It is driven by scroll position, transform only.
- Desktop (900px and wider): two columns, the photo fixed on the left filling the height, the plan scrolling on the right. No shrinking.
- Tab bar: floating glass capsule at the bottom on a phone, at the top of the right column on desktop, one sliding pill (ink fill, paper label).
- One column of content, 20px side padding, 8px spacing grid, sections separated by space and a label, not boxes inside boxes.

## Motion

- Two easings only: `--ease-out: cubic-bezier(.16, 1, .3, 1)` for things the person moves (220ms), `--ease-reveal: cubic-bezier(.6, 0, .3, 1)` for reveals (700 to 1100ms).
- Scroll is the timeline: the photo's shrink and the face's zoom follow scroll, they are never triggered pop-ins.
- Smooth wheel scrolling on pointer devices with Lenis (already installed); native scrolling on touch.
- Content reveals once as it first enters (opacity and 12px translate, 500ms), never again, never on tab change. Tab panels cross-fade in 160ms with no blank frame.
- Only transform, opacity and clip-path animate. Nothing animates height, width or layout. Everything is interruptible and respects reduced motion.

## The transformation moments

1. Welcome: the sample person's before and after with a divider that drifts by itself and can be dragged, and two small glass chips ("Now", "New cut").
2. Reading: markers land on the face one at a time as the findings are named.
3. Plan: as each finding scrolls into view the photo eases to that area and its marker lights.
4. Style: tapping a lip or blush colour paints it on the person's own photo, on the device.
5. Try on: the drawn picture is revealed by a sweep from the original, then stays draggable as a before and after.

## Measured causes of flicker to design out (from a profiling pass)

1. Try on tap without consent jumped the page to the checkbox. Ask for consent inside the tapped card.
2. The photo frame changed size by layout when entering or leaving the Style tab (about 55 layouts, 31 to 41 canvas clears per tap). Keep one frame size; animate transform; redraw once.
3. Tab change jumped scroll to 0 in one frame and showed a blank panel for 1 to 3 frames; fast taps restarted from blank. Keep panels mounted, never blank, interruptible.
4. The page shifted 7px sideways between questions when the scrollbar appeared. Use `scrollbar-gutter: stable`.
5. Screen changes animated the stage's height for 18 to 31 frames. No height transitions.
6. Drawing a haircut moved the card 225px down then 46px up. Reserve the picture's box before it loads.
7. The top strip toggled on and off at its threshold. Replaced by the scroll-driven photo.
8. Hovering a finding re-rendered the whole app. Keep highlight state inside the stage, off React state in App.
