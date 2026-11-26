# Colour and light (condensed from the higgsfield-motion handbook, "Цвет и свет")

## Colour is roles, not hex
Build the palette with `PAL.derive({ seed, seed2?, mood, scheme })` (OKLCH, deterministic) and `PAL.apply(theme)`; then use the
roles (`theme.bg`, `theme.fg`, `theme.accent` … or the CSS variables `var(--bg)`, `var(--fg)`, `var(--accent)` …). If the user gives
a brand colour it is the `seed`; if not, pick one seed that fits the story. Never hard-code a palette in scenes; derive tints with
`PAL.mix(a, b, p)` and `PAL.alpha(hex, a)`.

| Role | Use | Rule |
|---|---|---|
| bg / bgSunken / bgRaised / card / input / overlay | base, wells, panels, cards | dark scheme: base L .13–.18; light: near white |
| fg / fgMuted / fgSubtle | primary / secondary / meta text | fg ≥7:1; muted ≥4.5:1; subtle ≥3:1 and **never must-read** |
| accent | the seed itself — CTA, the active / selected thing, the payoff | never shifted; one meaning for the whole film |
| accentText | the accent used as text | ≥4.5:1 (PAL lifts it when the seed is too dark/light) |
| onAccent | text / icons on an accent fill | — |
| accentDeep / accentCore / accentGlow | bevel lip, hot core of an emitter, glow colour | glow = core + multi-scale halo |
| fillOnly (flag) | the accent fails 3:1 on bg (e.g. lime on white) | then the accent is only a FILL (pill, chip, block), never thin text or a line <12 px |
| accent2 / accent2Text | ONE second meaning (change, metric, "past/future") | ≥90° of hue from the accent, ≤6 % of the frame, never on the logo or the main CTA |
| positive / negative / warning | states | keep ≥35° of hue from the accent; one colour = one meaning |
| line / lineStrong / lineEssential | hairlines, container strokes, meaningful borders | decorative lines need no contrast; meaningful ones ≥3:1 |
| atmos / atmos2 | soft blooms (rgba) | 6–16 % on dark, pastel haze on light |

## Area budget
- Neutrals take **85–95 %** of the frame; a frame may have no accent at all.
- Accent share by mood (`theme.budget`): calm 3/6 %, luxury 2/4 %, energetic 7/12 %, playful 8/14 %, technical 4/8 %, editorial 3/6 %
  (target / max). Hard ceiling 18 %. Glow pools don't count.
- Objects + echoes per frame: calm/luxury 1+0, energetic 1+2, playful 2+1, technical/editorial 1+1 — still ONE focus.
- Full-frame accent flood: energetic/playful at most once per 15 s (a bumper); other moods only on the end card.
- Magenta, blue and red read brighter than their lightness: give them 20–30 % less area than cyan or yellow-green.

## Dark and light scenes
- Dark is for spectacle (the hero, one headline, glowing accents); light is for reading (dense UI, multi-line copy).
- Polarity switches only at an act boundary, on the beat, through a wipe or a flash — never mid-shot. After a dark→light cut bring the
  key accent element in ~0.3 s later (the eye re-adapts).
- On light backgrounds a low-contrast accent is a fill only; additive glow clips there — use a coloured soft shadow instead
  (y 12, blur 40, 25–35 %). Cards on paper need a shadow (ink 6–14 %, blur 48–96, y 16–32) + a 1 px stroke.
- Greys next to a large accent area get a hint of the accent hue (simultaneous contrast).

## Light
- One light model per film (flat | soft | rim | emissive); key light from top or top-left.
- An emitter = hot core (`accentCore`) + halo at several scales (blur 4/12/32/96/240 px with falling strength). Within 200 px of a
  light source the background stays dark.
- Gradients are built in OKLCH (`PAL.mix`). A hue→hue gradient is fine only if its midpoint stays near the palette hue; otherwise
  separate the hues spatially through a neutral (lime → magenta muddies through brown).
- Grain subtle (≤.04) or none, seeded per frame. Banding: big soft gradients need a little grain.
- Pure white cores read cheap — tint them (`accentCore`).
