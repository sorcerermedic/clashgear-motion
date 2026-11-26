/* PAL — colour roles derived in OKLCH from 1–2 brand seeds (higgsfield-motion "Цвет и свет": colour is ROLES, not hex).
   PAL.derive({ seed: '#D1FE17', seed2?: '#ED1572', mood: 'energetic', scheme: 'dark' }) → theme
   theme: bg, bgSunken, bgRaised, card, input, overlay, fg, fgMuted, fgSubtle, line, lineStrong, lineEssential,
          accent (= the exact seed, never shifted), accentText, onAccent, accentDeep, accentCore, accentGlow, accentEdge,
          accent2, accent2Text, positive, negative, warning, atmos, atmos2, fillOnly (accent fails 3:1 on bg → fill only),
          budget {target, max, objects, echoes, second} (% of frame for the accent), mood, scheme
   PAL.apply(theme) writes them as CSS variables (--bg, --fg, --accent, …) on :root and returns theme.
   PAL.mix(a, b, p) mixes two hex colours in OKLCH; PAL.alpha(hex, a) → rgba(); PAL.contrast(a, b) → WCAG ratio.
   Deterministic: the same input always gives the same palette. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hexToRgb = (h) => { h = String(h || '#888').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => v / 255); };
  const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const fromLin = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  function rgbToOklch([r, g, b]) {
    r = toLin(r); g = toLin(g); b = toLin(b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
  }
  function oklchToRgbRaw(L, C, H) {
    const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  }
  // gamut-map by lowering chroma (keeps lightness and hue)
  function oklch(L, C, H) {
    L = clamp(L, 0, 1); let lo = 0, hi = Math.max(0, C), rgb = oklchToRgbRaw(L, hi, H);
    const inG = (c) => c.every((v) => v >= -1e-4 && v <= 1 + 1e-4);
    if (!inG(rgb)) { for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (inG(oklchToRgbRaw(L, mid, H))) lo = mid; else hi = mid; } rgb = oklchToRgbRaw(L, lo, H); }
    return '#' + rgb.map((v) => Math.round(clamp(fromLin(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  const lum = (hex) => { const [r, g, b] = hexToRgb(hex).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const lch = (hex) => rgbToOklch(hexToRgb(hex));
  // move L (keeping hue/chroma) until the colour reaches `ratio` against `bg`; direction away from bg
  function reach(hex, bg, ratio) {
    let [L, C, H] = lch(hex); const up = lum(bg) < 0.25;
    for (let i = 0; i < 60 && contrast(oklch(L, C, H), bg) < ratio; i++) L += up ? 0.012 : -0.012;
    return oklch(L, C, H);
  }
  const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const BUDGET = { calm: [3, 6, 1, 0, 0], luxury: [2, 4, 1, 0, 0], energetic: [7, 12, 1, 2, 5], playful: [8, 14, 2, 1, 6], technical: [4, 8, 1, 1, 3], editorial: [3, 6, 1, 1, 0] };

  function derive(o = {}) {
    const mood = BUDGET[o.mood] ? o.mood : 'energetic', scheme = o.scheme === 'light' ? 'light' : 'dark';
    const seed = /^#?[0-9a-f]{3,6}$/i.test(o.seed || '') ? ('#' + String(o.seed).replace('#', '')).toUpperCase() : '#D1FE17';
    const [sL, sC, sH] = lch(seed), dark = scheme === 'dark', T = {};
    // neutrals: 85–95 % of the frame, tinted very slightly toward the seed hue
    const nC = Math.min(0.018, sC * 0.08), nH = sH;
    if (dark) {
      const base = o.mood === 'luxury' ? 0.13 : 0.155;
      T.bg = oklch(base, nC, nH); T.bgSunken = oklch(base - 0.045, nC, nH); T.bgRaised = oklch(base + 0.04, nC, nH);
      T.card = oklch(base + 0.06, nC, nH); T.input = oklch(base + 0.1, nC, nH); T.overlay = oklch(base + 0.08, nC, nH);
      T.fg = oklch(0.955, nC * 0.6, nH); T.fgMuted = oklch(0.76, nC * 0.6, nH); T.fgSubtle = oklch(0.6, nC * 0.6, nH);
    } else {
      T.bg = oklch(0.985, nC * 0.4, nH); T.bgSunken = oklch(0.945, nC * 0.6, nH); T.bgRaised = '#FFFFFF';
      T.card = '#FFFFFF'; T.input = oklch(0.955, nC * 0.6, nH); T.overlay = oklch(0.97, nC * 0.4, nH);
      T.fg = oklch(0.2, nC, nH); T.fgMuted = oklch(0.47, nC, nH); T.fgSubtle = oklch(0.6, nC, nH);
    }
    T.fgMuted = reach(T.fgMuted, T.bg, 4.5); T.fgSubtle = reach(T.fgSubtle, T.bg, 3);
    T.line = dark ? 'rgba(255,255,255,.09)' : 'rgba(19,19,19,.10)'; T.lineStrong = dark ? 'rgba(255,255,255,.18)' : 'rgba(19,19,19,.2)';
    T.lineEssential = reach(dark ? oklch(0.5, nC, nH) : oklch(0.62, nC, nH), T.bg, 3);
    // accent: the seed itself, never shifted; text/edge variants are derived when it lacks contrast
    T.accent = seed; T.fillOnly = contrast(seed, T.bg) < 3;
    T.accentText = contrast(seed, T.bg) >= 4.5 ? seed : reach(seed, T.bg, 4.5);
    T.accentEdge = T.fillOnly ? reach(seed, T.bg, 3) : seed;
    const ink = dark ? T.bg : oklch(0.17, nC, nH);
    T.onAccent = contrast(ink, seed) >= contrast('#FFFFFF', seed) ? (contrast('#131313', seed) > contrast(ink, seed) ? '#131313' : ink) : '#FFFFFF';
    T.accentDeep = oklch(sL - 0.3, sC, sH); T.accentCore = oklch(0.975, Math.max(0.012, 0.25 * sC), sH); T.accentGlow = oklch(sL - 0.08, sC, sH);
    // second accent: ≥90° of hue away, one meaning per film
    let s2 = /^#?[0-9a-f]{3,6}$/i.test(o.seed2 || '') ? ('#' + String(o.seed2).replace('#', '')).toUpperCase() : null;
    if (!s2 || hueDist(lch(s2)[2], sH) < 90) s2 = oklch(clamp(sL, 0.6, 0.72), Math.max(0.16, sC), (sH + 150) % 360);
    T.accent2 = s2; T.accent2Text = contrast(s2, T.bg) >= 4.5 ? s2 : reach(s2, T.bg, 4.5);
    // states keep ≥35° from the accent hue
    const away = (h, alt) => (hueDist(h, sH) < 35 ? alt : h);
    T.positive = reach(oklch(dark ? 0.78 : 0.55, 0.17, away(145, 165)), T.bg, 3);
    T.negative = reach(oklch(dark ? 0.68 : 0.55, 0.19, away(25, 5)), T.bg, 3);
    T.warning = dark ? '#F2C66D' : '#805500';
    T.atmos = `rgba(${hexToRgb(seed).map((v) => Math.round(v * 255)).join(',')},${dark ? 0.12 : 0.08})`;
    T.atmos2 = `rgba(${hexToRgb(s2).map((v) => Math.round(v * 255)).join(',')},${dark ? 0.1 : 0.07})`;
    const [tg, mx, obj, echo, second] = BUDGET[mood];
    T.budget = { target: tg, max: Math.min(18, mx), objects: obj, echoes: echo, second };
    T.mood = mood; T.scheme = scheme;
    return T;
  }
  function apply(T) {
    const r = document.documentElement.style;
    for (const [k, v] of Object.entries(T)) if (typeof v === 'string') r.setProperty('--' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), v);   // accentText → --accent-text, accent2Text → --accent2-text
    return T;
  }
  const mix = (a, b, p) => { const [l1, c1, h1] = lch(a), [l2, c2, h2] = lch(b); let dh = h2 - h1; if (dh > 180) dh -= 360; if (dh < -180) dh += 360; return oklch(l1 + (l2 - l1) * p, c1 + (c2 - c1) * p, h1 + dh * p); };
  const alpha = (hex, a) => `rgba(${hexToRgb(hex).map((v) => Math.round(v * 255)).join(',')},${a})`;
  window.PAL = { derive, apply, mix, alpha, contrast, oklch, lch };
})();
