# Parts kit — proven code from films that passed the owner's review

These come from our own launch films (frame-accurate rebuilds of SaaS reference ads that the owner approved). They show the
quality bar: layered UI built in DOM/SVG, glass objects with highlights and an edge-on sliver, a background canvas with soft
colour fields, words that make room as they arrive, typing state machines, cursors that press, camera moves on a parent "null"
wrapper, and timing taken from the reference at the same timecodes. Reuse these patterns freely — adapt sizes to `FILM.W`/`FILM.H`
(the example is 1920×1080), your palette, your copy and your fonts. Do not copy the example's brand, text or colours.

## Helper: a centred line of words (each arriving word opens its own space, leaving words close it)
```js
// a centred line of words; arriving words open their own space, leaving words close it. toks: {txt|node,w,h, at, out, c, wt}
function words(parent, toks, size, o = {}) {
  const row = el('div', 'position:absolute;left:0;top:0', parent)
  const T = toks.map((k) => {
    if (k.node) { const e = el('div', `position:absolute;left:0;top:${-k.h / 2}px;width:${k.w}px;height:${k.h}px`, row); k.node(e); return Object.assign({ e }, k) }
    const e = el('div', `position:absolute;left:0;top:${-size * .62}px;font:${k.wt || o.wt || 500} ${size}px Geist;letter-spacing:-.025em;white-space:pre;line-height:${size * 1.24}px;color:${k.c || o.c || INKT}`, row, k.txt)
    return Object.assign({ e }, k)
  })
  const rt = o.rt ?? .3, gap = size * (o.gap ?? .26)
  return {
    row, T,
    update(lt, cx = CX) {
      T.forEach((k) => { if (!k.node && k.w == null) k.w = k.e.offsetWidth })
      const room = (k) => (k.at ? E.smooth(p(lt, k.at, k.at + rt)) : 1) * (k.out != null ? 1 - E.smooth(p(lt, k.out, k.out + rt)) : 1)
      const vis = T.filter((k) => lt >= (k.at || 0) && (k.out == null || lt < k.out + rt))
      const tw = vis.reduce((a, k, j) => a + (k.w + (j ? gap : 0)) * room(k), 0)
      let x = cx - tw / 2
      T.forEach((k) => {
        const on = vis.includes(k); k.e.style.visibility = on ? 'visible' : 'hidden'; if (!on) return
        const j = vis.indexOf(k), rm = room(k); if (j) x += gap * rm
        const qa = k.at ? E.soft(p(lt, k.at, k.at + (o.fade ?? .3))) : 1, ql = k.out != null ? E.smooth(p(lt, k.out, k.out + rt)) : 0
        tfm(k.e, `translate(${x}px,0)`); op(k.e, Math.min(1, qa * 1.3) * (1 - ql)); if (!k.node) blur(k.e, (1 - qa) * (o.blur ?? 10) + ql * 10)
        x += k.w * rm
      })
    },
  }
}
```

## Helper: a typing state machine (type → select → delete → retype) with a camera that follows the line
```js
    update(lt, t) {
      // text state machine (reference beats): type 1 → select → delete → backspace → type 2
      const L1 = COPY.line1, keep = L1.length - COPY.line1sel.length
      let txt = '', sel = '', caretAt = 0
      if (lt < 3.45) { const n = typedN(cadence(L1, .42, 3.45, 11), lt); txt = L1.slice(0, n) }
      else if (lt < 3.7) txt = L1
      else if (lt < 4.5) { const k = Math.round(COPY.line1sel.length * E.smooth(p(lt, 3.7, 4.0))); txt = L1.slice(0, L1.length - k); sel = L1.slice(L1.length - k) }
      else if (lt < 5.75) { const base = L1.slice(0, keep).replace(/,\s*$/, ''); const n = Math.round(base.length * (1 - p(FILM.TQ(lt), 5.0, 5.75))); txt = base.slice(0, n) }
      else if (lt < 6.2) txt = ''
      else { const n = typedN(cadence(COPY.line2, 6.2, 7.3, 22), lt); txt = COPY.line2.slice(0, n) }
      s.a.textContent = txt; s.sel.textContent = sel; s.line.appendChild(s.car); s.car.style.opacity = caretOn(lt, lt < 3.45 || (lt > 6.2 && lt < 7.3) ? 99 : 0, 2.2)
      const lw = s.line.offsetWidth
      // camera on the text: zoom out as the line grows, punch in on the second line, whip at the end
      const z = kf(lt, [[0, 3.0], [1.0, 1.55, E.smooth], [1.8, 1.0, E.smooth], [4.6, 1.0], [5.5, 1.22, E.smooth], [6.2, 1.0, E.smooth], [6.5, 1.42, E.out(3)], [7.55, 1.62, E.glide], [8.0, 6, E.in(3)]])
      tfm(s.cam, about(CX, CY, z)); s.line.style.left = (CX - lw / 2) + 'px'; s.line.style.top = (CY - 50) + 'px'
      blur(s.cam, 22 * E.in(2)(p(lt, 7.6, 8.0)))
```

## Helper: a line that whips in and settles (cut-to-cut kinetic type)
```js
// M · 51.1–53.35 (ref 78.5) "Onlar keyframe sürükler" whips in on white, then N · 53.35–55.85 "Sen sadece yazarsın"
const whipLine = (key, txt, color, size) => { let s = {}
  sc(key, {
    build(r) { s.t = el('div', `position:absolute;left:0;right:0;top:${CY - size * .7}px;text-align:center;font:500 ${size}px Geist;letter-spacing:-.025em;line-height:${size * 1.4}px;color:${color};white-space:nowrap`, r, txt) },
    update(lt, t) {
      const w = E.out(4)(p(lt, 0, .3)), d = S[key][1] - S[key][0]
      tfm(s.t, `translateX(${(1 - w) * -700}px) scale(${lerp(1.9, 1, w) * kf(lt, [[.3, 1], [d - .2, .84, E.glide], [d, .7, E.in(2)]])})`)
      blur(s.t, (1 - w) * 14 + 10 * E.in(2)(p(lt, d - .2, d))); op(s.t, 1 - E.in(2)(p(lt, d - .15, d)))
      BG = { a: 'bloom', t }
    },
  })
}
whipLine('they', COPY.they, INKT, 108)
whipLine('you', COPY.you, BLUE, 128)
```

## A complete approved film (23 s, 1920×1080): a shot-for-shot rebuild of a SaaS reference with the owner's brand
Read it for structure: editable tables at the top (COPY, scene windows S), shared pieces (background canvas, glass star, pointer,
cards), one block per shot whose update(lt) is a pure function of time, transitions that hide the cut at peak speed.
```js
/* Motion — "Doks" replica (23.1 s, 1920×1080, 30 fps).
   A frame-accurate rebuild of the Doks.AI SaaS ad (ref/reference.mp4, 20.07 s, 1280×720): same cut points, camera moves,
   typing, cursor path and transitions, re-dressed for Motion: lime on near-black, the Vesper sparkle as the glass
   star, our own copy and icons. After the reference's end card (20.07 s) a 3 s Motion × Partner card.
   Every reference position was measured on its 1280×720 frames and scaled ×1.5. Engine: FILM (higgsfield-motion-saas). */

/* ================================================================ editable tables */
const LIME = '#D1FE17', PALE = '#EEFFB8', INK = '#0B0C0A'
const COPY = {
  brand: ['Your', 'Brand'],
  headline: 'Yaz, video olsun.',
  placeholder: 'Vesper’a bir video anlat…',
  button: 'Oluştur',
  ask: 'Ürünüm için 12 sn’lik bir tanıtım yap',
  plan: ['Film planın hazır:', '1. Kanca: “Videonu bir cümleyle yaz”', '   logo düşer, yazı yazılır, kapanış gelir'],
  planCode: 'render film.js · 360 kare · blur ×4',
  cards: ['Vesper · Motion', 'Film planı', 'Vesper'],
  cardQ: 'Ürünüm için 12 sn’lik tanıtım?',
  cardA: 'Vesper şöyle kurguladı:',
  cardB: ['Kanca: “Videonu bir cümleyle yaz” ve logo ekrana düşer', 'Sahneler açılır, kapanış ekranı, adresimle biter'],
  styles: ['Süreç görünümü', 'Sohbet görünümü'],
  chat: ['Merhaba! Bugün ne çekelim?', 'Logoma bir intro yapar mısın?', 'Tabii: 3 sahne, 6 saniye. Hemen başlıyorum.'],
  formats: 'Her formatta üret',
  formatsSub: 'Ne istersen anlat',
  future: ['Motion', 'tasarımın', 'geleceği', 'burada'],
  tag: ['Yaz,', 'video olsun.'],
  cta: 'Hemen başla',
  url: 'your-domain.com/motion',
  partner: 'Partner',
}
// scene windows (s) = the reference's cut points; collab is ours
const S = {
  hero: [0, 1.30], stack: [1.30, 3.37], ask: [3.37, 4.57], chat: [4.57, 7.43], styles: [7.43, 9.07], formats: [9.07, 11.57],
  icons: [11.57, 12.57], star: [12.57, 13.67], future: [13.67, 16.23], tag: [16.23, 17.73], end: [17.73, 20.07], collab: [20.07, 23.1],
}
const DUR = 23.1
const PARTNER = '__PARTNER_PNG__'   // assets/partner.png (319×118), inlined by tool.mjs

/* ================================================================ setup */
const { E, p, kf, el, cadence, typedN, caretOn, zoom, about } = FILM
const W = FILM.W, H = FILM.H, CX = W / 2, CY = H / 2
const clamp = FILM.clamp, lerp = (a, b, q) => a + (b - a) * q
FILM.fonts = ['700 100px Geist', '600 100px Geist', '500 100px Geist', '400 100px Geist', '500 100px "Geist Mono"', '400 100px "Geist Mono"']
FILM.css(`
  #film{background:${INK}}
  .g{font-family:Geist,sans-serif;color:#F2F4EE}
  .m{font-family:"Geist Mono",monospace}
  .ab{position:absolute}
  .row{display:flex;align-items:center;white-space:nowrap}
`)
const tfm = (e, s) => { e.style.transform = s }
const op = (e, v) => { e.style.opacity = v }

/* ================================================================ background canvas (glows, the lime ring, the blueprint grid) */
const bgc = document.createElement('canvas'); bgc.width = W; bgc.height = H
bgc.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%'
document.getElementById('film').insertBefore(bgc, document.getElementById('world'))
const bx = bgc.getContext('2d')
let BG = {}
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})` }
function glow(x, y, r, c, a) {
  const g = bx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(c, a)); g.addColorStop(.45, rgba(c, a * .42)); g.addColorStop(1, rgba(c, 0))
  bx.fillStyle = g; bx.fillRect(0, 0, W, H)
}
// the signature arc: an elliptical ring of lime light, brightest on its inner edge, soft outside; spot = a hot area at angle
function ring(o) {
  const { cx, cy, rx, ry, band, a = 1 } = o, R = rx + band * 2.4, st = (r) => clamp(r / R, 0, 1)
  bx.save(); bx.translate(cx, cy); bx.scale(1, ry / rx)
  const g = bx.createRadialGradient(0, 0, 0, 0, 0, R)
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(st(rx - band * 1.15), 'rgba(209,254,23,0)')
  g.addColorStop(st(rx - band * .5), `rgba(226,255,140,${.55 * a})`); g.addColorStop(st(rx - band * .05), `rgba(209,254,23,${.92 * a})`)
  g.addColorStop(st(rx + band * .55), `rgba(150,196,12,${.5 * a})`); g.addColorStop(st(rx + band * 1.4), `rgba(70,96,6,${.16 * a})`); g.addColorStop(1, 'rgba(40,56,4,0)')
  bx.fillStyle = g; bx.beginPath(); bx.arc(0, 0, R, 0, 7); bx.fill()
  if (o.spot != null) {
    const sx = Math.cos(o.spot) * rx, sy = Math.sin(o.spot) * rx, h = bx.createRadialGradient(sx, sy, 0, sx, sy, band * 3.2)
    h.addColorStop(0, `rgba(240,255,190,${.38 * a})`); h.addColorStop(1, 'rgba(240,255,190,0)')
    bx.globalCompositeOperation = 'lighter'; bx.fillStyle = h; bx.fillRect(-R, -R, 2 * R, 2 * R); bx.globalCompositeOperation = 'source-over'
  }
  bx.restore()
  if (o.fade) { const [y0, y1, fa] = o.fade, f = bx.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, rgba(INK, fa)); f.addColorStop(1, rgba(INK, 0)); bx.fillStyle = f; bx.fillRect(0, 0, W, Math.max(y0, y1)) }
}
function grid(o) {
  const { ox, oy, sp, a } = o
  bx.strokeStyle = `rgba(214,236,200,${a})`; bx.lineWidth = 1.5; bx.beginPath()
  for (let x = ((ox % sp) + sp) % sp; x < W; x += sp) { bx.moveTo(x, 0); bx.lineTo(x, H) }
  for (let y = ((oy % sp) + sp) % sp; y < H; y += sp) { bx.moveTo(0, y); bx.lineTo(W, y) }
  bx.stroke()
  const i0 = Math.floor(-ox / sp), j0 = Math.floor(-oy / sp)
  for (let i = i0 - 1; i < i0 + W / sp + 2; i++) for (let j = j0 - 1; j < j0 + H / sp + 2; j++) {
    if (FILM.hash(i * 7.3 + j * 13.1) < .62) continue
    const x = ox + i * sp, y = oy + j * sp
    bx.save(); bx.translate(x, y); bx.rotate(Math.PI / 4); bx.fillStyle = `rgba(150,190,60,${a * 2.2})`; bx.fillRect(-11, -11, 22, 22); bx.restore()
  }
}
function drawBG() {
  const b = BG
  bx.globalCompositeOperation = 'source-over'; bx.fillStyle = b.base || INK; bx.fillRect(0, 0, W, H)
  ;(b.glows || []).forEach((g) => glow(...g))
  if (b.grid) grid(b.grid)
  if (b.ring) ring(b.ring)
  if (b.vig !== 0) { const v = bx.createRadialGradient(CX, CY, H * .45, CX, CY, H * 1.15); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${b.vig || .55})`); bx.fillStyle = v; bx.fillRect(0, 0, W, H) }
}

/* ================================================================ shared pieces */
// Brand mark: two offset half discs (traced from assets/brand-mark.png, 1024 grid)
const MARK = (fill = '#F2F2F2') => `<svg viewBox="0 0 1024 1024" width="100%" height="100%"><path d="M491 88A352 352 0 0 0 491 792Z" fill="${fill}"/><path d="M532 232A352 352 0 0 1 532 936Z" fill="${fill}"/></svg>`
// flat sparkle (Vesper's icon): a four-point star and a small plus
const SPARK = (c = LIME) => `<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M10 6C10.7 10.5 12.5 12.3 17 13C12.5 13.7 10.7 15.5 10 20C9.3 15.5 7.5 13.7 3 13C7.5 12.3 9.3 10.5 10 6Z" fill="${c}"/><path d="M18 2.5v5M15.5 5h5" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/></svg>`
const SEARCH = (c) => `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>`
const PERSON = (c) => `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${c}" stroke-width="1.7"><circle cx="12" cy="9" r="3.6"/><path d="M5.5 19.5c1.2-3.3 3.6-4.8 6.5-4.8s5.3 1.5 6.5 4.8"/></svg>`
const REFRESH = (c) => `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"><path d="M19 8.5A7.5 7.5 0 0 0 5.6 7.4M5 15.5a7.5 7.5 0 0 0 13.4 1.1"/><path d="M19 4v4.5h-4.5M5 20v-4.5h4.5"/></svg>`
const PLAYI = (c) => `<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M8 5.5v13l10.5-6.5z" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/></svg>`
const logoDot = (parent, size, bg = '#fff', fg = '#111') => { const d = el('div', `width:${size}px;height:${size}px;border-radius:50%;background:${bg};display:grid;place-items:center;flex:none`, parent); el('div', `width:${size * .58}px;height:${size * .58}px`, d, MARK(fg)); return d }
const ico = (parent, size, svg) => el('div', `width:${size}px;height:${size}px;flex:none`, parent, svg)

// the glass star (3D-looking Vesper sparkle). set(angY): flips around Y like a coin; edge-on shows a bright sliver
const STAR = 'M100 0C104 72 128 96 200 100C128 104 104 128 100 200C96 128 72 104 0 100C72 96 96 72 100 0Z'
let nGS = 0
function gstar(parent, size) {
  const id = 'gs' + nGS++
  const w = el('div', `position:absolute;left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px;filter:drop-shadow(0 0 ${size * .07}px rgba(209,254,23,.45)) drop-shadow(0 ${size * .05}px ${size * .08}px rgba(0,0,0,.5))`, parent)
  const face = el('div', 'position:absolute;inset:0', w, `<svg viewBox="0 0 200 200" width="100%" height="100%" style="overflow:visible"><defs>
    <linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C4EE22"/><stop offset=".38" stop-color="#4A6A06"/><stop offset=".55" stop-color="#2A3F03"/><stop offset=".8" stop-color="#7FAA0A"/><stop offset="1" stop-color="#E6FF96"/></linearGradient>
    <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4FFD0"/><stop offset=".4" stop-color="#D1FE17"/><stop offset=".7" stop-color="#6E930A"/><stop offset="1" stop-color="#E8FF9C"/></linearGradient>
    <linearGradient id="${id}b" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2803"/><stop offset=".5" stop-color="#9BC80E"/><stop offset="1" stop-color="#F4FFD0"/></linearGradient></defs>
    <path d="${STAR}" fill="url(#${id}a)" stroke="url(#${id}r)" stroke-width="5" stroke-linejoin="round"/>
    <path d="${STAR}" fill="url(#${id}b)" transform="translate(100 100) scale(.42) translate(-100 -100)" opacity=".85"/>
    <path d="M98 16C100 56 106 80 118 92" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".85"/>
    <path d="M22 100C70 97 92 93 98 86" stroke="#fff" stroke-width="3.5" stroke-linecap="round" fill="none" opacity=".45"/></svg>`)
  const edge = el('div', `position:absolute;left:50%;top:4%;height:92%;width:${size * .09}px;margin-left:${-size * .045}px;border-radius:${size * .05}px;background:linear-gradient(90deg,#2c3c04,#F2FFC8 42%,#D1FE17 62%,#26340a)`, w)
  return {
    w,
    set(angY, rz = 0, s = 1) {
      const c = Math.cos(angY), f = (c < 0 ? -1 : 1) * Math.max(.05, Math.abs(c)), e = 1 - Math.min(1, Math.abs(c) / .3)
      face.style.transform = `scaleX(${f})`; edge.style.opacity = e; edge.style.transform = `scaleX(${.5 + .5 * e})`
      w.style.transform = `rotate(${rz}deg) scale(${s})`
    },
  }
}
// one global spin for the star after 12.6 s: edge-on at 12.8, half a turn per 0.42 s, a slow in-plane wobble
const spin = (t) => Math.PI / 2 + (t - 12.8) * Math.PI / .42
const wob = (t) => 5 * Math.sin(t * 1.9)

// macOS pointer living inside a scene (it zooms with the scene's camera, like the reference's touch ring)
const PTR = '<svg width="44" height="47" viewBox="0 0 24 26"><path d="M5 3v19.6l4.7-4.4 3.1 7.1 3.6-1.6-3-6.9h6.6z" fill="#fff"/><path d="M6.6 6.8v12.1l3.6-3.4 3.4 7.7 1-.45-3.35-7.6h5.05z" fill="#000"/></svg>'
function pointer(parent) {
  const c = el('div', 'position:absolute;left:0;top:0;width:44px;height:47px;z-index:60;filter:drop-shadow(0 3px 5px rgba(0,0,0,.55))', parent, PTR)
  const rip = el('div', 'position:absolute;left:-40px;top:-40px;width:80px;height:80px;border-radius:50%;border:2px solid rgba(209,254,23,.9);z-index:59', parent)
  return {
    set(t, keys, press) {
      const [x, y] = kf(t, keys.map(([tt, a, b, e]) => [tt, [a, b], e]))
      const vis = t >= keys[0][0] - 1e-6
      c.style.visibility = vis ? 'visible' : 'hidden'
      const pr = press && t >= press && t < press + .12 ? .9 : press && t >= press + .12 && t < press + .3 ? .9 + .1 * E.soft(p(t, press + .12, press + .3)) : 1
      c.style.transform = `translate(${x - 9}px,${y - 6}px) scale(${pr})`
      const rq = press ? p(t, press, press + .45) : 0
      rip.style.visibility = rq > 0 && rq < 1 ? 'visible' : 'hidden'
      rip.style.transform = `translate(${x}px,${y}px) scale(${.3 + 1.1 * E.out(2)(rq)})`; rip.style.opacity = 1 - rq
    },
  }
}

// a chat card (front card of the stack; the devices' "inline" screen)
function chatCard(parent, w, o = {}) {
  const k = o.k || 1, f = (v) => v * k
  const c = el('div', `position:absolute;left:0;top:0;width:${w}px;padding:${f(24)}px ${f(30)}px;box-sizing:border-box;font-family:Geist`, parent)
  const hd = el('div', `display:flex;align-items:center;gap:${f(18)}px;padding-bottom:${f(20)}px;border-bottom:${f(2)}px solid rgba(255,255,255,.12)`, c)
  logoDot(hd, f(54)); el('div', `flex:1;font:500 ${f(36)}px Geist;color:#F4F6F0`, hd, o.title || COPY.cards[2]); ico(hd, f(30), REFRESH('#9aa092'))
  const q = el('div', `display:flex;align-items:center;gap:${f(22)}px;margin-top:${f(26)}px`, c)
  const qa = el('div', `width:${f(44)}px;height:${f(44)}px;border-radius:${f(9)}px;border:${f(2)}px solid rgba(255,255,255,.35);display:grid;place-items:center;flex:none`, q); ico(qa, f(30), PERSON('#d9dcd2'))
  el('div', `font:400 ${f(27)}px Geist;color:#C9CCC2`, q, o.q || COPY.cardQ)
  const a = el('div', `display:flex;align-items:flex-start;gap:${f(22)}px;margin-top:${f(30)}px`, c)
  const aa = el('div', `width:${f(44)}px;height:${f(44)}px;border-radius:${f(9)}px;background:${PALE};display:grid;place-items:center;flex:none`, a); ico(aa, f(28), SPARK('#33420a'))
  const body = el('div', `font:400 ${f(27)}px Geist;color:#F2F4EE;line-height:1.45`, a)
  el('div', '', body, o.a || COPY.cardA)
  ;(o.b || COPY.cardB).forEach((s) => el('div', `margin-top:${f(14)}px;padding-left:${f(26)}px;text-indent:-${f(20)}px;font-size:${f(25)}px;color:#BFC3B7`, body, '•&nbsp;&nbsp;' + s))
  return c
}

/* ================================================================ scenes */
const sc = (key, def) => FILM.scene(Object.assign({ id: key, t0: S[key][0], t1: S[key][1] }, def))

// A · 0–1.30 hero: arc of lime light, lockup + headline, the tilted chat panel rises in, glass stars; zoom-out into the cut
;(() => { let s = {}
  const PW = 975
  sc('hero', {
    zoom: (lt) => zoom(lt, 1.05, 1.3, 1, .8, E.in(3)),
    build(r) {
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.floor = el('div', 'position:absolute;left:0;top:0', s.n, `<svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${(() => {
        let g = ''; for (let i = 0; i < 6; i++) { const y = 700 + 30 * i * (1 + i * .25); g += `<line x1="430" x2="1490" y1="${y}" y2="${y}" stroke="rgba(220,255,160,.16)" stroke-width="1.5"/>` }
        for (let i = -7; i <= 7; i++) g += `<line x1="${960 + i * 70}" y1="700" x2="${960 + i * 120}" y2="930" stroke="rgba(220,255,160,.16)" stroke-width="1.5"/>`
        return g })()}</svg>`)
      s.logo = el('div', 'position:absolute;left:0;top:0;display:flex;align-items:center;gap:14px;white-space:nowrap', s.n)
      ico(s.logo, 56, MARK(LIME)); el('div', `font:600 52px Geist;letter-spacing:-.03em;color:${LIME}`, s.logo, COPY.brand.join(' '))
      s.head = el('div', `position:absolute;left:0;top:0;font:700 176px Geist;letter-spacing:-.045em;white-space:nowrap;background:linear-gradient(95deg,${LIME} 10%,${PALE} 70%,#ffffff);-webkit-background-clip:text;background-clip:text;color:transparent;padding:0 8px`, s.n, COPY.headline)
      // panel (origin = its top centre; tilted back like a laptop screen seen from above)
      s.pw = el('div', `position:absolute;left:0;top:0;width:${PW}px;height:900px;transform-origin:${PW / 2}px 0`, s.n)
      s.panel = el('div', `position:absolute;inset:0;border-radius:44px 44px 0 0;background:linear-gradient(180deg,#1d201a,#121410 60%);border:3px solid rgba(209,254,23,.75);box-shadow:0 0 50px rgba(209,254,23,.35),inset 0 1px 0 rgba(255,255,255,.08);font-family:Geist;overflow:hidden`, s.pw)
      const sr = el('div', 'position:absolute;left:44px;right:44px;top:30px;height:70px;display:flex;align-items:center;gap:20px', s.panel)
      ico(sr, 32, SEARCH('#e8ecdf')); el('div', 'flex:1;font:500 31px Geist;color:#EEF1E8', sr, COPY.placeholder)
      const bt = el('div', `height:56px;padding:0 24px;border-radius:12px;border:2px solid ${LIME};display:flex;align-items:center;gap:10px;font:500 26px Geist;color:#F2F4EE`, sr); ico(bt, 28, SPARK()); el('span', '', bt, COPY.button)
      el('div', 'position:absolute;left:44px;right:44px;top:122px;height:2px;background:rgba(255,255,255,.1)', s.panel)
      const u = el('div', 'position:absolute;left:44px;top:150px;display:flex;align-items:center;gap:26px', s.panel)
      const ua = el('div', 'width:64px;height:64px;border-radius:50%;border:2px solid rgba(255,255,255,.45);display:grid;place-items:center', u); ico(ua, 36, PERSON('#e8ecdf'))
      el('div', 'padding:14px 26px;border-radius:14px;background:#2a2d27;font:400 29px Geist;color:#EEF1E8', u, COPY.ask)
      s.ans = el('div', 'position:absolute;left:44px;top:250px;display:flex;align-items:flex-start;gap:26px', s.panel)
      const aa = el('div', `width:64px;height:64px;border-radius:50%;border:2px solid rgba(209,254,23,.7);display:grid;place-items:center;flex:none`, s.ans); ico(aa, 34, SPARK())
      const body = el('div', 'padding-top:10px;font:400 29px Geist;color:#E9ECE2;line-height:1.5', s.ans)
      s.lines = COPY.plan.map((t) => el('div', 'white-space:pre', body, t))
      s.lines.push(el('div', 'margin-top:24px;font:400 26px "Geist Mono";color:#7f8577', body, COPY.planCode))
      s.sm = el('div', 'position:absolute;left:1515px;top:735px', s.n); s.st1 = gstar(s.sm, 110)
      s.bg = el('div', 'position:absolute;left:0;top:0', s.n); s.st2 = gstar(s.bg, 330)
    },
    update(lt) {
      const ry = kf(lt, [[0, 215], [.1, 215], [.62, -150, E.smooth], [1.3, -185, E.lin]])
      const hy = kf(lt, [[0, 622], [.1, 622], [.62, 300, E.smooth], [1.3, 318, E.lin]]), hs = kf(lt, [[0, 1], [.1, 1], [.62, .74, E.smooth], [1.3, .7, E.lin]])
      const hw = s.head.offsetWidth, lw = s.logo.offsetWidth
      tfm(s.head, `translate(${CX - hw / 2}px,${hy - 105}px) scale(${hs})`); s.head.style.transformOrigin = `${hw / 2}px 105px`
      const ly = hy - 200 * hs
      tfm(s.logo, `translate(${CX - lw / 2}px,${ly - 30}px) scale(${.9 + .1 * hs})`); s.logo.style.transformOrigin = `${lw / 2}px 30px`
      op(s.floor, 1 - E.smooth(p(lt, .08, .4))); tfm(s.floor, `translateY(${(hy - 622) * 1.1}px)`)
      const py = kf(lt, [[.12, 1110], [.62, 575, E.out(2.2)], [1.0, 548, E.glide], [1.3, 556, E.lin]]), ps = kf(lt, [[.12, 1.22], [.8, 1, E.out(2)]])
      tfm(s.pw, `translate(${CX - PW / 2}px,${py}px) scale(${ps}) perspective(1500px) rotateX(34deg)`)
      s.lines.forEach((l, i) => { const q = E.soft(p(lt, .5 + .13 * i, .85 + .13 * i)); op(l, q); tfm(l, `translateY(${(1 - q) * 14}px)`) })
      op(s.ans, E.soft(p(lt, .42, .7)))
      // stars
      const q1 = E.soft(p(lt, .45, .9)); tfm(s.sm, `translate(${(py - 548) * .2}px,${py - 548}px)`); s.st1.set(lt * 5 + .6, -14, q1)
      const sp = kf(lt, [[.72, [250, 1300]], [1.25, [455, 975], E.out(2)]]); tfm(s.bg, `translate(${sp[0]}px,${sp[1]}px)`)
      s.st2.set(lt * 4.2 + 1.1, -30 + lt * 12, E.soft(p(lt, .7, 1.1)))
      // zoom out into the cut (speed peak on the cut; the next shot keeps zooming out)
      const z = zoom(lt, 1.05, 1.3, 1, .8, E.in(3))
      tfm(s.n, about(CX, 1000, z))
      BG = { ring: { cx: CX, cy: 1000 + (ry - 1000) * z, rx: 1060 * z, ry: 700 * z, band: 200 * z, spot: 2.3 - lt * .3, a: .9, fade: [0, 380, .6] }, glows: [[CX, 900, 800, LIME, .07]], vig: .5 }
    },
  })
})()

// B · 1.30–3.37 the search pill and the stack of cards; glass stars; cursor drifts up; needle INTO the button
;(() => { let s = {}
  const PX = 953, PY = 261, BXc = 1312
  sc('stack', {
    zoom: (lt) => zoom(lt, 0, .45, 1.55, 1, E.out(3)) * zoom(lt, 1.87, 2.07, 1, 2.6, E.in(4)),
    build(r) {
      s.n1 = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', s.n1)
      const pill = el('div', `position:absolute;left:${PX - 551}px;top:${PY - 81}px;width:1103px;height:162px;border-radius:81px;background:linear-gradient(180deg,rgba(18,22,14,.92),rgba(10,12,9,.92));border:2.5px solid rgba(209,254,23,.5);box-shadow:0 0 60px rgba(209,254,23,.18)`, s.n)
      const ir = el('div', 'position:absolute;left:78px;top:0;height:100%;display:flex;align-items:center;gap:30px', pill); ico(ir, 46, SEARCH(LIME))
      el('div', 'font:400 42px Geist;color:rgba(232,240,220,.55)', ir, COPY.placeholder)
      s.btn = el('div', `position:absolute;left:${BXc - (PX - 551) - 109}px;top:39px;width:218px;height:84px;border-radius:42px;border:2.5px solid ${LIME};background:#0f120c;display:flex;align-items:center;justify-content:center;gap:12px;font:500 36px Geist;color:#F4F6F0;box-shadow:0 0 24px rgba(209,254,23,.35)`, pill)
      ico(s.btn, 38, SPARK()); el('span', '', s.btn, COPY.button)
      // cards: back (pale), middle (lime), front (dark chat)
      s.c1 = el('div', `position:absolute;left:528px;top:453px;width:860px;height:300px;border-radius:22px;background:${PALE};box-shadow:0 0 40px rgba(209,254,23,.25)`, s.n)
      const h1 = el('div', 'position:absolute;left:34px;right:34px;top:20px;display:flex;align-items:center;gap:20px', s.c1); logoDot(h1, 52, '#fff'); el('div', 'flex:1;font:500 34px Geist;color:#1b2104', h1, COPY.cards[0]); ico(h1, 30, REFRESH('#55602a'))
      s.c2 = el('div', `position:absolute;left:440px;top:528px;width:1023px;height:300px;border-radius:22px;background:${LIME};box-shadow:0 0 60px rgba(209,254,23,.4)`, s.n)
      const h2 = el('div', 'position:absolute;left:36px;right:36px;top:26px;display:flex;align-items:center;gap:26px', s.c2); logoDot(h2, 70, '#fff'); el('div', 'flex:1;font:500 42px Geist;color:#141a02', h2, COPY.cards[1]); ico(h2, 40, PLAYI('#1c2404')); ico(h2, 40, REFRESH('#1c2404'))
      s.c3 = el('div', `position:absolute;left:372px;top:665px;width:1151px;height:620px;border-radius:24px;background:linear-gradient(180deg,#1c1e1a,#131512);border:3px solid rgba(209,254,23,.55);box-shadow:0 -10px 60px rgba(0,0,0,.45),0 0 40px rgba(209,254,23,.2);overflow:hidden`, s.n)
      chatCard(s.c3, 1151)
      s.sa = el('div', 'position:absolute;left:262px;top:840px', s.n); s.st1 = gstar(s.sa, 345)
      s.sb = el('div', 'position:absolute;left:1560px;top:975px', s.n); s.st2 = gstar(s.sb, 180)
      s.ptr = pointer(s.n)
    },
    update(lt, t) {
      tfm(s.c1, `translateY(${kf(lt, [[0, 330], [.45, 0, E.soft]])}px)`)
      tfm(s.c2, `translateY(${kf(lt, [[0, 380], [.08, 380], [.55, 0, E.soft]])}px)`)
      tfm(s.c3, `translateY(${kf(lt, [[0, 560], [.25, 560], [.78, 0, E.soft]])}px)`)
      const a = kf(lt, [[.5, [130, 1320]], [1.1, [262, 840], E.soft]]); tfm(s.sa, `translate(${a[0] - 262}px,${a[1] - 840}px)`); s.st1.set(t * 2.2 + .4, -24 + 6 * Math.sin(t * 2), E.soft(p(lt, .5, .9)))
      const b = kf(lt, [[.7, [1700, 1250]], [1.25, [1560, 975], E.soft]]); tfm(s.sb, `translate(${b[0] - 1560}px,${b[1] - 975}px)`); s.st2.set(t * 2.8 + 2, 20 + 8 * Math.sin(t * 2.4), E.soft(p(lt, .7, 1.05)))
      s.ptr.set(lt, [[.5, 1500, 880], [1.3, 1668, 455, E.smooth], [2.07, 1395, 300, E.glide]])
      const z1 = zoom(lt, 0, .45, 1.55, 1, E.out(3)) * (1 - .03 * E.glide(p(lt, .45, 1.9)))
      tfm(s.n1, about(PX, 340, z1)); tfm(s.n, about(BXc, PY, zoom(lt, 1.87, 2.07, 1, 2.6, E.in(4))))
      BG = { glows: [[960, 520, 900, LIME, .26], [1500, 280, 650, '#9fd400', .1], [300, 900, 700, '#3a5004', .2]], vig: .6 }
    },
  })
})()

// C · 3.37–4.57 close-up on the button: the cursor clicks, it fills lime, outline rings ripple out of the pill
;(() => { let s = {}
  const BX = 842, BY = 486
  sc('ask', {
    zoom: (lt) => zoom(lt, 0, .35, .88, 1, E.out(3)) * zoom(lt, .95, 1.2, 1, 1.12, E.in(3)),
    build(r) {
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.rings = [0, 1, 2].map(() => el('div', 'position:absolute;left:-600px;top:357px;width:1755px;height:265px;border-radius:133px;border:2.5px solid rgba(209,254,23,.55);box-sizing:border-box', s.n))
      const pill = el('div', `position:absolute;left:-600px;top:357px;width:1755px;height:265px;border-radius:133px;background:linear-gradient(180deg,#121610,#0b0d09);border:3px solid rgba(209,254,23,.55);box-shadow:0 0 90px rgba(209,254,23,.22);box-sizing:border-box`, s.n)
      el('div', 'position:absolute;right:870px;top:0;height:100%;display:flex;align-items:center;font:400 68px Geist;color:rgba(232,240,220,.5);white-space:nowrap', pill, COPY.placeholder)
      s.btn = el('div', `position:absolute;left:${BX - 175}px;top:${BY - 69}px;width:350px;height:138px;border-radius:69px;border:3.5px solid ${LIME};background:#0f120c;display:flex;align-items:center;justify-content:center;gap:18px;font:500 58px Geist;color:#F4F6F0;box-sizing:border-box`, s.n)
      s.bi = ico(s.btn, 60, SPARK()); s.bt = el('span', '', s.btn, COPY.button)
      s.ptr = pointer(s.n)
    },
    update(lt) {
      const press = .6, on = lt >= press + .05
      s.btn.style.background = on ? LIME : '#0f120c'; s.bt.style.color = on ? '#141a03' : '#F4F6F0'; s.bi.innerHTML = SPARK(on ? '#141a03' : LIME)
      s.btn.style.boxShadow = on ? `0 0 ${60 + 40 * Math.sin(Math.PI * p(lt, press, press + .6))}px rgba(209,254,23,.6)` : '0 0 30px rgba(209,254,23,.3)'
      tfm(s.btn, `scale(${on ? 1 + .05 * Math.sin(Math.PI * p(lt, press + .05, press + .35)) : lt >= press ? .96 : 1})`)
      s.rings.forEach((g, k) => { const q = p(lt, .74 + .07 * k, 1.12 + .07 * k), d = (k + 1) * 34 * E.out(3)(q); g.style.inset = ''; tfm(g, `translate(${0}px,0)`); g.style.left = (-600 - d) + 'px'; g.style.top = (357 - d) + 'px'; g.style.width = (1755 + 2 * d) + 'px'; g.style.height = (265 + 2 * d) + 'px'; g.style.borderRadius = (133 + d) + 'px'; op(g, q > 0 ? (.9 - .45 * q) * (1 - .25 * k) : 0) })
      s.ptr.set(lt, [[0, 1070, 690], [.52, 905, 520, E.smooth], [.8, 935, 545, E.glide], [1.2, 1240, 610, E.glide]], press)
      const z = zoom(lt, 0, .35, .88, 1, E.out(3)) * (1 + .04 * E.glide(p(lt, .35, .95))) * zoom(lt, .95, 1.2, 1, 1.12, E.in(3))
      tfm(s.n, about(BX, BY, z, 30 * E.glide(p(lt, .3, 1.2)), -14 * E.glide(p(lt, .3, 1.2))))
      BG = { glows: [[620, 330, 780, LIME, .3], [1500, 820, 800, '#47630a', .3], [1200, 150, 600, '#7aa10a', .14]], vig: .6 }
    },
  })
})()

// D · 4.57–7.43 the button became a lit bar on a blueprint grid → it turns into the prompt: typing, "•••", the plan streams in
;(() => { let s = {}
  const X0 = 536, X1 = 1448, QT = 360, QH = 143, AT = QT + QH + 75
  sc('chat', {
    zoom: (lt) => zoom(lt, 0, .4, .92, 1, E.out(3)) * (1 + .05 * E.glide(p(lt, .4, 2.86))),
    build(r) {
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.halo = el('div', `position:absolute;left:${X0 - 120}px;width:${X1 - X0 + 240}px;height:300px;border-radius:50%;background:radial-gradient(closest-side,rgba(209,254,23,.38),rgba(209,254,23,0));filter:blur(10px)`, s.n)
      s.box = el('div', `position:absolute;left:${X0}px;width:${X1 - X0}px;box-sizing:border-box;border-radius:12px`, s.n)
      s.fill = el('div', `position:absolute;inset:0;border-radius:10px;background:linear-gradient(90deg,#C9F94A,${PALE} 45%,#D7FF3C)`, s.box)
      s.q = el('div', 'position:absolute;left:40px;top:0;height:100%;display:flex;align-items:center;font:400 38px Geist;color:#F4F6F0;white-space:pre', s.box)
      s.caret = el('span', `display:inline-block;width:3px;height:1.05em;margin-left:3px;background:${LIME};vertical-align:-.15em`)
      s.ua = el('div', 'position:absolute;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;border:2.5px solid rgba(209,254,23,.6);background:rgba(209,254,23,.08);display:grid;place-items:center;box-shadow:0 0 30px rgba(209,254,23,.25)', s.n)
      s.uaS = ico(s.ua, 56, SPARK()); s.uaP = ico(s.ua, 60, PERSON(PALE)); s.uaP.style.position = 'absolute'
      s.aa = el('div', `position:absolute;left:${440 - 56}px;top:${AT + 48 - 56}px;width:112px;height:112px;border-radius:50%;border:2.5px solid rgba(209,254,23,.6);background:rgba(209,254,23,.08);display:grid;place-items:center`, s.n); ico(s.aa, 56, SPARK())
      s.ab = el('div', `position:absolute;left:${X0}px;top:${AT}px;width:${X1 - X0}px;border-radius:12px;border:2.5px solid rgba(209,254,23,.5);background:rgba(14,17,11,.9);box-shadow:0 0 40px rgba(209,254,23,.15);overflow:hidden;box-sizing:border-box`, s.n)
      s.dots = [0, 1, 2].map((i) => el('div', `position:absolute;left:${44 + i * 28}px;top:24px;width:14px;height:14px;border-radius:50%;background:${LIME}`, s.ab))
      s.ans = [...COPY.plan, COPY.planCode].map((t, i) => el('div', `position:absolute;left:44px;top:${34 + i * 62 + (i === 3 ? 22 : 0)}px;white-space:pre;font:400 ${i === 3 ? 30 : 36}px ${i === 3 ? '"Geist Mono"' : 'Geist'};color:${i === 0 ? '#F4F6F0' : i === 3 ? '#7f8577' : '#C9CDC0'}`, s.ab, t))
      s.ptr = pointer(s.n)
    },
    update(lt, t) {
      // bar → question box (lt .80 → .98)
      const m = E.smooth(p(lt, .8, .98))
      const top = lerp(472, QT, m), h = lerp(218, QH, m)
      s.box.style.top = top + 'px'; s.box.style.height = h + 'px'
      s.box.style.border = `${lerp(4, 2.5, m)}px solid ${m < .5 ? '#F4FFD0' : LIME}`
      s.box.style.background = 'rgba(14,17,11,.92)'
      s.box.style.boxShadow = `0 0 ${lerp(80, 50, m)}px rgba(209,254,23,${lerp(.6, .35, m)})`
      op(s.fill, 1 - m)
      s.halo.style.top = (top - 150 + h / 2 - 40) + 'px'; op(s.halo, .55 + .45 * m)
      // avatar: the sparkle beside the bar moves up and becomes the user
      const ay = lerp(581, QT + QH / 2, m); s.ua.style.left = '440px'; s.ua.style.top = ay + 'px'
      tfm(s.ua, `scale(${E.soft(p(lt, .05, .45))})`); op(s.uaS, 1 - m); op(s.uaP, m)
      const T1 = cadence(COPY.ask, .95, 1.32, 77), n = typedN(T1, lt)
      s.q.textContent = COPY.ask.slice(0, n); if (lt >= .95) s.q.appendChild(s.caret); s.caret.style.opacity = caretOn(lt, 1.32, 2.4)
      // answer
      const ap = E.soft(p(lt, 1.0, 1.3)); op(s.ab, ap); op(s.aa, ap); tfm(s.ab, `translateY(${(1 - ap) * 16}px)`); tfm(s.aa, `scale(${.6 + .4 * ap})`)
      s.ab.style.height = lerp(62, 330, E.soft(p(lt, 1.7, 2.15))) + 'px'
      const thinking = lt < 1.72
      s.dots.forEach((d, i) => { op(d, thinking ? .45 + .55 * Math.max(0, Math.sin(t * 9 - i * .9)) : 0); tfm(d, `translateY(${thinking ? -5 * Math.max(0, Math.sin(t * 9 - i * .9)) : 0}px)`) })
      s.ans.forEach((a, i) => { const q = E.soft(p(lt, 1.72 + .13 * i, 2.05 + .13 * i)); op(a, q * (i === 3 ? .8 : 1)); tfm(a, `translateY(${(1 - q) * 14}px)`); a.style.filter = `blur(${(1 - q) * 6}px)` })
      s.ptr.set(lt, [[.12, 1300, 800], [.9, 1335, 775, E.glide], [1.45, 1700, 700, E.smooth], [1.8, 2050, 760, E.in(2)]])
      const z = zoom(lt, 0, .4, .92, 1, E.out(3)) * (1 + .05 * E.glide(p(lt, .4, 2.86)))
      tfm(s.n, about(992, 560, z, 0, -48 * E.glide(p(lt, .9, 2.86))))
      BG = { base: '#0a0b09', grid: { ox: 145 - 30 * lt, oy: 90 - 50 * E.glide(p(lt, .9, 2.86)), sp: 233, a: .07 }, glows: [[992, 520, 760, LIME, .1]], vig: .65 }
    },
  })
})()

// E · 7.43–9.07 the widget styles: a carousel of tilted tablets on lime light; it swings from "Süreç" to "Sohbet"
;(() => { let s = {}
  const DW = 825, DH = 820
  sc('styles', {
    zoom: (lt) => zoom(lt, 0, 1.64, 1.32, 1, E.out(2)),
    build(r) {
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.dev = [-2, -1, 0, 1, 2].map((i) => {
        const d = el('div', `position:absolute;left:${-DW / 2}px;top:${-DH / 2}px;width:${DW}px;height:${DH}px`, s.n)
        const frame = el('div', `position:absolute;inset:0;border-radius:64px;background:#090a08;border:3px solid rgba(225,255,150,.5);box-shadow:0 40px 90px rgba(0,0,0,.45);padding:24px;box-sizing:border-box`, d)
        const scr = el('div', `position:relative;width:100%;height:100%;border-radius:44px;overflow:hidden;background:${i === -1 ? '#050605' : '#1c1d1b'}`, frame)
        if (i === -1) {
          const hd = el('div', `position:absolute;left:0;right:0;top:0;height:120px;background:${PALE};display:flex;align-items:center;gap:20px;padding:0 36px`, scr); logoDot(hd, 56, '#fff'); el('div', 'font:500 36px Geist;color:#1b2104', hd, 'Vesper · çevrimiçi')
          const b = (txt, right, top, bg, c) => el('div', `position:absolute;${right ? 'right:36px' : 'left:110px'};top:${top}px;max-width:470px;padding:20px 28px;border-radius:18px;background:${bg};font:400 30px Geist;line-height:1.35;color:${c}`, scr, txt)
          const av = (top) => { const a = el('div', `position:absolute;left:30px;top:${top}px;width:58px;height:58px;border-radius:50%;background:${PALE};display:grid;place-items:center`, scr); ico(a, 30, MARK('#1b2104')) }
          av(160); b(COPY.chat[0], 0, 150, '#2a2c28', '#ECEEE7'); b(COPY.chat[1], 1, 300, PALE, '#1b2104'); av(450); b(COPY.chat[2], 0, 440, '#2a2c28', '#ECEEE7')
        } else chatCard(scr, DW - 48, { k: .92, title: 'Vesper', q: 'Logoma 6 sn’lik bir intro yap', a: 'İşte planım:', b: ['Kanca: logo karanlıkta parlar', 'Logo dönerek yerine oturur', 'Bitiş kartı ve adresin'] })
        const lab = el('div', `position:absolute;left:50%;top:-120px;transform:translateX(-50%);padding:16px 30px;border-radius:14px;background:rgba(10,13,7,.82);border:2px solid rgba(255,255,255,.2);font:500 40px Geist;color:#F2F4EE;white-space:nowrap`, d, COPY.styles[i === -1 ? 1 : 0])
        return { i, d, lab }
      })
    },
    update(lt) {
      const k = kf(lt, [[0, -.04], [.78, -.22, E.glide], [1.1, -.78, E.smooth], [1.64, -.86, E.glide]])
      s.dev.forEach(({ i, d, lab }) => {
        const a = i - k, th = a * 34 * Math.PI / 180, x = CX + 1250 * Math.sin(th), y = 644 + 900 * (1 - Math.cos(th))
        tfm(d, `translate(${x}px,${y}px) rotate(${a * 31}deg)`); op(lab, Math.max(0, 1 - Math.abs(a) * 1.6))
        d.style.visibility = Math.abs(a) < 2.2 ? 'visible' : 'hidden'
      })
      const z = zoom(lt, 0, 1.64, 1.26, 1, E.out(2))
      tfm(s.n, about(CX, -250, z, 0, 0, kf(lt, [[0, -1], [1.64, -2]])))
      BG = { base: '#121a06', glows: [[1350, 120, 1300, '#8fbf0c', .55], [380, 280, 900, '#5d7f08', .45], [960, 1150, 900, '#0B0C0A', .6]], vig: .5 }
    },
  })
})()

// tile icons (own, no third-party logos) for the format grid
const TILES = [
  ['play', LIME], ['type', '#F4F6F0'], ['mark', LIME], ['phone', PALE],
  ['square', '#9fb3ff'], ['spark', LIME], ['box', '#d9dcd2'], ['pad', '#d9dcd2'],
  ['film', '#8c9284'], ['type2', '#8c9284'], ['mega', '#8c9284'], ['globe', '#8c9284'],
]
const TILE_SVG = (k, c) => ({
  play: `<svg viewBox="0 0 64 64"><rect x="6" y="14" width="52" height="36" rx="10" fill="${c}"/><path d="M27 23v18l15-9z" fill="#141a03"/></svg>`,
  type: `<svg viewBox="0 0 64 64"><text x="32" y="44" text-anchor="middle" font-family="Geist" font-weight="700" font-size="34" fill="${c}">Aa</text></svg>`,
  mark: MARK(c),
  phone: `<svg viewBox="0 0 64 64"><rect x="19" y="6" width="26" height="52" rx="6" fill="none" stroke="${c}" stroke-width="4"/><rect x="24" y="13" width="16" height="30" rx="2" fill="${LIME}"/></svg>`,
  square: `<svg viewBox="0 0 64 64"><rect x="12" y="12" width="40" height="40" rx="8" fill="none" stroke="${c}" stroke-width="4.5"/><path d="M22 40l8-10 6 7 4-5 6 8z" fill="${c}"/></svg>`,
  spark: SPARK(c),
  box: `<svg viewBox="0 0 64 64" fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round"><path d="M32 8l22 11v26L32 56 10 45V19z"/><path d="M10 19l22 11 22-11M32 30v26"/></svg>`,
  pad: `<svg viewBox="0 0 64 64"><path d="M14 20h36c6 0 9 5 10 12l2 12c1 6-5 9-9 4l-5-6H16l-5 6c-4 5-10 2-9-4l2-12c1-7 4-12 10-12z" fill="${c}"/><path d="M20 28v10M15 33h10" stroke="#141614" stroke-width="3.5" stroke-linecap="round"/><circle cx="43" cy="30" r="3" fill="#141614"/><circle cx="49" cy="36" r="3" fill="#141614"/></svg>`,
  film: `<svg viewBox="0 0 64 64"><rect x="10" y="10" width="44" height="44" rx="6" fill="none" stroke="${c}" stroke-width="4"/><path d="M20 10v44M44 10v44M10 24h10M10 40h10M44 24h10M44 40h10" stroke="${c}" stroke-width="4"/></svg>`,
  type2: `<svg viewBox="0 0 64 64"><text x="32" y="44" text-anchor="middle" font-family="Geist" font-weight="500" font-size="34" fill="${c}">Aa</text></svg>`,
  mega: `<svg viewBox="0 0 64 64" fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round"><path d="M10 26v12h10l20 12V14L20 26z"/><path d="M48 24c4 4 4 12 0 16"/></svg>`,
  globe: `<svg viewBox="0 0 64 64" fill="none" stroke="${c}" stroke-width="4"><circle cx="32" cy="32" r="22"/><path d="M10 32h44M32 10c-8 8-8 36 0 44M32 10c8 8 8 36 0 44"/></svg>`,
})[k]
function tileGrid(parent, tw, gap, o = {}) {
  const g = el('div', `position:absolute;left:0;top:0;width:${4 * tw + 3 * gap}px`, parent)
  const tiles = TILES.map(([k, c], i) => {
    const row = Math.floor(i / 4), col = i % 4
    const t = el('div', `position:absolute;left:${col * (tw + gap)}px;top:${row * (tw * .92 + gap)}px;width:${tw}px;height:${tw * .92}px;border-radius:${tw * .24}px;background:#0e0f0d;border:${Math.max(2, tw * .018)}px solid rgba(240,245,230,${[.62, .3, .14][row]});box-sizing:border-box;display:grid;place-items:center`, g)
    const ic = el('div', `width:${tw * .5}px;height:${tw * .5}px;opacity:${[1, .55, .22][row]}`, t, TILE_SVG(k, c)); return t
  })
  return { g, tiles }
}

// F · 9.07–11.57 "Her formatta üret": header wipes in, the card's tiles pop; at 10.52 the camera tips forward over the card
;(() => { let s = {}
  sc('formats', {
    build(r) {
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.hd = el('div', 'position:absolute;left:0;top:0;display:flex;align-items:center;gap:20px;white-space:nowrap', s.n)
      const sw = el('div', 'position:relative;width:70px;height:70px', s.hd); s.sw = el('div', 'position:absolute;left:35px;top:35px', sw); s.st = gstar(s.sw, 76)
      s.ht = el('div', `font:500 64px Geist;letter-spacing:-.02em;color:${LIME}`, s.hd, COPY.formats)
      s.card = el('div', `position:absolute;left:0;top:0;width:930px;height:640px;border-radius:44px;-webkit-mask:linear-gradient(#000 62%,transparent 100%);mask:linear-gradient(#000 62%,transparent 100%);background:linear-gradient(180deg,rgba(18,21,15,.96),rgba(11,12,10,.96));border:3px solid rgba(209,254,23,.85);box-shadow:0 0 50px rgba(209,254,23,.25);box-sizing:border-box;transform-origin:0 0`, s.n)
      s.sub = el('div', `position:absolute;left:0;right:0;top:44px;text-align:center;font:400 42px Geist;color:#cfe88c;letter-spacing:.01em`, s.card, COPY.formatsSub)
      const tg = tileGrid(s.card, 128, 34); s.tg = tg; tg.g.style.left = (930 - (4 * 128 + 3 * 34)) / 2 + 'px'; tg.g.style.top = '130px'
    },
    update(lt, t) {
      // camera: flat and slowly backing off, then a 0.1 s tip forward over the card (10.52) and a long settle
      const tip = E.in(2.5)(p(lt, 1.43, 1.53)), set = E.out(3)(p(lt, 1.53, 2.5))
      const flatS = 1 - .12 * E.glide(p(lt, 0, 1.43))
      const S = tip < 1 ? lerp(flatS, 1.66, tip) : lerp(1.66, 1.44, set), th = tip < 1 ? lerp(0, 30, tip) : lerp(30, 36, set)
      const topY = tip < 1 ? lerp(270 + (1 - flatS) * 220, 470, tip) : lerp(470, 352, set)
      tfm(s.card, `translate(${CX}px,${topY}px) scale(${S}) perspective(1500px) rotateX(${th}deg) translateX(-465px)`)
      const hs = tip < 1 ? lerp(flatS, 1.12, tip) : lerp(1.12, 1.07, set), hy = tip < 1 ? lerp(165 + (1 - flatS) * 120, 290, tip) : lerp(290, 210, set)
      const hw = s.hd.offsetWidth; s.hd.style.transformOrigin = `${hw / 2}px 35px`; tfm(s.hd, `translate(${CX - hw / 2}px,${hy - 35}px) scale(${hs})`)
      const wq = E.smooth(p(lt, -.12, .55)); s.ht.style.clipPath = `inset(-20% ${(1 - wq) * 100}% -20% 0)`; s.ht.style.filter = `blur(${(1 - wq) * 6}px)`
      s.st.set(t * 4, wob(t), E.soft(p(lt, 0, .3)))
      s.tg.tiles.forEach((ti, i) => { const q = FILM.pop(lt, .06 + .045 * i, .5); op(ti, Math.min(1, q * 1.6)); tfm(ti, `scale(${.7 + .3 * q})`) })
      op(s.sub, E.soft(p(lt, .02, .4)))
      BG = { base: '#0a0b09', glows: [[960, -150, 1000, LIME, .16], [960, 1250, 1000, '#6c8f08', .3]], vig: .55 }
    },
  })
})()

// G · 11.57–12.57 extreme close-up: the tiles in steep perspective, the camera slides along them
;(() => { let s = {}
  sc('icons', {
    build(r) {
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.pl = el('div', 'position:absolute;left:0;top:0;width:1500px;height:1400px;transform-origin:0 0', s.n)
      s.edge = el('div', `position:absolute;left:-60px;top:-160px;width:1700px;height:1600px;border-radius:90px;border:5px solid rgba(209,254,23,.9);box-shadow:0 0 50px rgba(209,254,23,.35)`, s.pl)
      el('div', `position:absolute;left:120px;top:-90px;font:400 92px Geist;color:#cfe88c;white-space:nowrap`, s.pl, COPY.formatsSub)
      const tg = tileGrid(s.pl, 300, 70); tg.g.style.left = '30px'; tg.g.style.top = '60px'
      s.refl = el('div', 'position:absolute;left:0;top:1160px;width:1500px;height:400px;opacity:.16;filter:blur(2px)', s.pl); const rg = tileGrid(s.refl, 300, 70); rg.g.style.left = '30px'
    },
    update(lt) {
      const dx = 60 * E.glide(p(lt, 0, 1)), dy = -28 * E.glide(p(lt, 0, 1))
      tfm(s.pl, `translate(${-40 + dx}px,${250 + dy}px) perspective(1600px) rotateX(26deg) rotateY(-16deg) rotateZ(-12deg) scale(.96)`)
      BG = { base: '#0a0b09', glows: [[960, 1300, 1000, '#6c8f08', .45]], vig: .45 }
    },
  })
})()

// H · 12.57–13.67 the glass star alone: it spins like a coin and recedes
;(() => { let s = {}
  sc('star', {
    zoom: (lt) => zoom(lt, 0, 1.1, 1, .088, E.out(1.3)),
    build(r) { s.w = el('div', `position:absolute;left:${CX}px;top:${CY}px`, r); s.st = gstar(s.w, 820) },
    update(lt, t) {
      const z = zoom(lt, 0, 1.1, 1, .088, E.out(1.3))
      s.st.set(spin(t), wob(t), z); tfm(s.w, `translate(${-20 * E.glide(p(lt, .4, 1.1))}px,0)`)
      BG = { base: '#0a0b09', glows: [[960, 1350, 1000, '#5d7f08', .32]], vig: .4 }
    },
  })
})()

// a kinetic line: tokens (words + the star) re-centre smoothly whenever a word arrives
function kinetic(parent, toks, size) {
  const row = el('div', 'position:absolute;left:0;top:0', parent)
  const T = toks.map((k) => {
    if (k.star) { const w = el('div', `position:absolute;left:0;top:0;width:${size * 2}px;height:${size * 2}px`, row); const h = el('div', `position:absolute;left:${size}px;top:${size}px`, w); return Object.assign({ e: w, st: gstar(h, size * 1.55), w: size * 2 }, k) }
    const e = el('div', `position:absolute;left:0;top:0;font:${k.wt || 600} ${size}px Geist;letter-spacing:-.02em;white-space:nowrap;color:${k.c || LIME};line-height:${size * 2}px`, row, k.txt)
    return Object.assign({ e }, k)
  })
  return {
    row, T,
    update(lt, t) {
      T.forEach((k) => { if (!k.star && k.w == null) k.w = k.e.offsetWidth })
      const gap = size * .3, pos = new Map(), vis = T.filter((k) => lt >= (k.at || 0))
      const room = (k) => (k.at ? E.smooth(p(lt, k.at, k.at + .3)) : 1)        // an arriving word opens its own space
      const tw = vis.reduce((a, k, j) => a + (k.w + (j ? gap : 0)) * room(k), 0)
      let x = CX - tw / 2; vis.forEach((k, j) => { if (j) x += gap * room(k); pos.set(k, x); x += k.w * room(k) })
      T.forEach((k) => {
        const on = lt >= (k.at || 0); k.e.style.visibility = on ? 'visible' : 'hidden'; if (!on) return
        const q = E.soft(p(lt, k.at || 0, (k.at || 0) + .22)), x = pos.get(k) ?? 0
        if (k.star) { tfm(k.e, `translate(${x}px,${-size}px)`); k.st.set(spin(t), wob(t) * .6) }
        else { const rm = room(k); tfm(k.e, `translate(${x}px,${-size}px)`); op(k.e, k.at ? Math.min(1, q * 1.4) : 1); k.e.style.clipPath = rm < 1 ? `inset(-30% ${(1 - rm) * 100}% -30% 0)` : 'none'; k.e.style.filter = k.at && q < 1 ? `blur(${(1 - q) * 5}px)` : 'none' }
      })
    },
  }
}

// I · 13.67–16.23 the line writes itself around the star: "Motion tasarımın geleceği ✦ burada"
;(() => { let s = {}
  sc('future', {
    build(r) {
      s.w = el('div', `position:absolute;left:0;top:${CY}px`, r)
      const [a, b, c, d] = COPY.future
      s.k = kinetic(s.w, [{ txt: a, at: 0 }, { txt: b, at: .43 }, { txt: c, at: .73 }, { star: 1, at: 0 }, { txt: d, at: 1.11, c: '#F4F6F0', wt: 500 }], 52)
    },
    update(lt, t) { s.k.update(lt, t); BG = { base: '#0a0b09', glows: [[960, 1400, 1100, '#5d7f08', .28]], vig: .4 } },
  })
})()

// J · 16.23–17.73 the tagline "Yaz, ✦ video olsun."
;(() => { let s = {}
  sc('tag', {
    build(r) {
      s.z = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.w = el('div', `position:absolute;left:0;top:${CY}px`, s.z)
      s.k = kinetic(s.w, [{ txt: COPY.tag[0], at: 0 }, { star: 1, at: 0 }, { txt: COPY.tag[1], at: 0, c: '#F4F6F0', wt: 500 }], 56)
    },
    update(lt, t) {
      s.k.update(lt, t); tfm(s.z, about(CX, CY, 1 + .035 * E.glide(p(lt, 0, 1.5))))
      BG = { base: '#0a0b09', glows: [[960, 1400, 1100, '#5d7f08', .28]], vig: .4 }
    },
  })
})()

// K · 17.73–20.07 end card: the lime arc, the Motion lockup, "✦ Hemen başla"
;(() => { let s = {}
  sc('end', {
    zoom: (lt) => zoom(lt, 0, .5, 1.06, 1, E.out(3)) * zoom(lt, 2.04, 2.34, 1, 1.2, E.in(3)),
    build(r) {
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.lock = el('div', 'position:absolute;left:0;top:0;display:flex;align-items:center;gap:26px;white-space:nowrap', s.n)
      ico(s.lock, 112, MARK(LIME)); el('div', `font:600 118px Geist;letter-spacing:-.045em;color:#F4F6F0`, s.lock, `${COPY.brand[0]} <span style="color:${LIME}">${COPY.brand[1]}</span>`)
      s.cta = el('div', 'position:absolute;left:0;top:0;display:flex;align-items:center;gap:12px;white-space:nowrap;font:400 52px Geist;color:#F2F4EE', s.n); ico(s.cta, 46, SPARK()); el('span', '', s.cta, COPY.cta)
    },
    update(lt) {
      const lw = s.lock.offsetWidth, cw = s.cta.offsetWidth
      tfm(s.lock, `translate(${CX - lw / 2}px,${495 - 60}px)`)
      const q = E.soft(p(lt, .28, .75)); tfm(s.cta, `translate(${CX - cw / 2}px,${630 - 30 + (1 - q) * 22}px)`); op(s.cta, q); s.cta.style.filter = `blur(${(1 - q) * 8}px)`
      const z = zoom(lt, 0, .5, 1.06, 1, E.out(3)) * zoom(lt, 2.04, 2.34, 1, 1.2, E.in(3))
      tfm(s.n, about(CX, 540, z)); s.n.style.filter = lt > 2.1 ? `blur(${6 * p(lt, 2.1, 2.34)}px)` : 'none'
      BG = { ring: { cx: 950, cy: 330 - 20 * E.glide(p(lt, 0, 2.34)), rx: 1050 * z, ry: 730 * z, band: 210, spot: 2.4 - .45 * E.glide(p(lt, 0, 2.34)), a: .72, fade: [0, 700, .96] }, vig: .4 }
    },
  })
})()

// L · 20.07–23.1 collab card: Motion × Partner (as in the Vesper launch film), the address pill under it
;(() => { let s = {}; const PW = 420, PH = 420 * 118 / 319
  sc('collab', {
    zoom: (lt) => zoom(lt, 0, .5, .9, 1, E.out(3)),
    build(r) {
      s.n = el('div', 'position:absolute;inset:0;transform-origin:0 0', r)
      s.row = el('div', 'position:absolute;left:0;right:0;top:390px;height:180px;display:flex;justify-content:center;align-items:center;gap:64px', s.n)
      s.a = el('div', 'display:flex;align-items:center;gap:22px;white-space:nowrap', s.row)
      ico(s.a, 92, MARK(LIME)); el('div', 'font:600 88px Geist;letter-spacing:-.045em;color:#F6F6F2', s.a, `${COPY.brand[0]} <span style="color:${LIME}">${COPY.brand[1]}</span>`)
      s.x = el('div', 'font:200 100px Geist;color:#c9cbc2;line-height:1', s.row, '×')
      s.b = el('div', `position:relative;width:${PW}px;height:${PH}px`, s.row)
      el('div', `position:absolute;inset:0;background:url(${PARTNER}) center/100% 100% no-repeat`, s.b)
      s.sheen = el('div', `position:absolute;inset:0;-webkit-mask:url(${PARTNER}) center/100% 100% no-repeat;mask:url(${PARTNER}) center/100% 100% no-repeat`, s.b)
      s.sub = el('div', 'position:absolute;left:0;right:0;top:630px;text-align:center;font:500 36px Geist;color:#dfe3e0', s.n, `Motion <span style="color:#8d9086;font-weight:300">×</span> ${COPY.partner}`)
      s.pill = el('div', `position:absolute;left:50%;top:720px;display:flex;align-items:center;gap:14px;padding:18px 34px;border-radius:999px;background:rgba(209,254,23,.1);border:1.5px solid rgba(209,254,23,.5);white-space:nowrap;font:500 34px Geist;color:#F6F6F2`, s.n)
      ico(s.pill, 34, SPARK()); el('span', '', s.pill, COPY.url)
    },
    update(lt) {
      const a = kf(lt, [[0, -900], [.45, 0, E.out(4)], [3.03, -16, E.lin]]), b = kf(lt, [[0, 900], [.45, 0, E.out(4)], [3.03, 16, E.lin]])
      tfm(s.a, `translateX(${a}px)`); tfm(s.b, `translateX(${b}px)`)
      const xq = E.soft(p(lt, .3, .62)); tfm(s.x, `scale(${xq}) rotate(${(1 - xq) * 90}deg)`)
      const sh = p(lt, .7, 1.5) * 140; s.sheen.style.background = `linear-gradient(105deg,rgba(255,255,255,0) ${sh - 30}%,rgba(255,255,255,.75) ${sh - 15}%,rgba(255,255,255,0) ${sh}%)`
      const q = E.out(3)(p(lt, .55, .95)); op(s.sub, Math.min(1, q * 1.5)); tfm(s.sub, `translateY(${(1 - q) * 20}px)`); s.sub.style.filter = `blur(${(1 - q) * 8}px)`
      const pq = E.soft(p(lt, .95, 1.45)); op(s.pill, pq); tfm(s.pill, `translateX(-50%) translateY(${(1 - pq) * 24}px) scale(${.96 + .04 * pq})`)
      tfm(s.n, about(CX, CY, zoom(lt, 0, .5, .9, 1, E.out(3))))
      BG = { ring: { cx: 950, cy: 310, rx: 1050, ry: 730, band: 210, spot: 1.95 - .3 * E.glide(p(lt, 0, 3)), a: .4, fade: [0, 700, .96] }, vig: .45 }
    },
  })
})()

// sound cues (sound/score.py keeps its own copy of these times)
;[[1.30, 'cut'], [3.37, 'cut'], [3.97, 'click'], [4.57, 'hit'], [7.43, 'cut'], [8.55, 'whoosh'], [9.07, 'cut'], [10.52, 'whoosh'], [11.57, 'cut'],
  [12.57, 'hit'], [13.67, 'ui'], [16.23, 'cut'], [17.73, 'hit'], [20.07, 'hit']].forEach(([t, k]) => FILM.cue(k, t, k))

FILM.start({ dur: DUR }).then(() => {
  const seek = window.__seek
  window.__seek = async (t) => {
    t = clamp(t, 0, DUR - 1e-4)
    await seek(t)
    drawBG()
  }
})

```
