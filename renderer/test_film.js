/* s1 · hook 0–1.6: headline rises, prompt bar enters (linear rise + inertial bounce, width from a square),
   types with a human cadence, click → needle zoom INTO the send button; the speed peak lands on the cut (1.6). */
(function () {
  const { E, p, el, glyphs, riseGlyphs, cadence, typedN, caretOn, rise, zoom, about } = FILM;
  const CUT = 1.6, PROMPT = 'Ship the launch film tonight', BX = 1400, BY = 700;   // button centre ON SCREEN = zoom pivot = bg flood origin
  FILM.ACTION = [BX, BY];                                                            // index.html floods the background from here
  const T = cadence(PROMPT, .55, 1.05);
  let S = {};
  FILM.scene({
    id: 's1', t0: 0, t1: CUT, post: 0,
    zoom: (lt) => zoom(lt, 1.22, CUT, 1, 9, E.in(4)),       // dominant scale for __qa (log-slope must keep its sign across the cut)
    build(root) {
      S.null = el('div', 'position:absolute;inset:0;transform-origin:0 0', root);          // the "null": zoom lives here, not on the objects
      const h = el('div', 'position:absolute;left:0;right:0;top:250px;text-align:center;font-size:150px;color:#131415', S.null);
      h.className = 'disp'; S.g = glyphs(h, 'launch.');
      S.bar = el('div', 'position:absolute;left:960px;top:700px;height:120px;border-radius:60px;background:#fff;box-shadow:0 24px 60px rgba(40,30,90,.14),0 0 0 2px rgba(19,20,21,.06)', S.null);
      S.txt = el('div', 'position:absolute;left:58px;top:38px;font-size:38px;color:#131415;white-space:pre', S.bar); S.txt.className = 'mono';
      S.caret = el('div', 'position:absolute;top:30px;width:3px;height:60px;background:#6B4BFF', S.bar);
      S.btn = el('div', 'position:absolute;width:92px;height:92px;border-radius:46px;background:linear-gradient(100deg,#8A5CFF,#5B6CFF,#3EB6FF);top:14px', S.bar);
    },
    update(lt) {
      riseGlyphs(S.g, lt, .05, .04, .55);
      // entrance: rise 217 px linearly then inertial bounce; width grows from a square around a fixed centre
      const W = 120 + (1000 - 120) * E.width(p(lt, .12, .62)), y = 640 + rise(lt - .1, 217);
      S.bar.style.width = W + 'px'; S.bar.style.marginLeft = -W / 2 + 'px'; S.bar.style.top = y + 'px';
      S.btn.style.left = (W - 106) + 'px';
      S.btn.style.transform = `rotate(${360 * E.width(p(lt, .12, .62))}deg) scale(${1 - .08 * Math.sin(Math.PI * p(lt, 1.12, 1.24))})`;   // click squash
      const n = typedN(T, lt); S.txt.textContent = PROMPT.slice(0, n);
      S.caret.style.left = (62 + S.txt.offsetWidth) + 'px';               // offsetWidth ignores transforms
      S.caret.style.opacity = lt < .53 ? 0 : caretOn(lt, 1.05);
      const z = zoom(lt, 1.22, CUT, 1, 9, E.in(4));                                        // needle INTO the button
      S.null.style.transform = about(BX, BY, z);
    },
  });
  FILM.cue('click', 1.12, 'ui'); FILM.cue('riser→cut', CUT, 'riser');
})();
/* s2 · reveal 1.6–3.0: the camera KEEPS flying forward — the new shot starts small (.38) and decelerates in, so the
   zoom direction does not flip at the cut. The title's animation CLOCK starts 0.12 s before the cut (lt = −0.12) so the
   first frames after the cut are already moving — but nothing of s2 is visible before the cut (no pre-roll overlay). */
(function () {
  const { E, el, glyphs, riseGlyphs, zoom, about, pop } = FILM;
  const T0 = 1.6;
  let S = {};
  FILM.scene({
    id: 's2', t0: T0, t1: 3.0,
    zoom: (lt) => zoom(lt, 0, .75, .38, 1, E.out(3)),
    build(root) {
      S.null = el('div', 'position:absolute;inset:0;transform-origin:0 0', root);
      const h = el('div', 'position:absolute;left:0;right:0;top:330px;text-align:center;font-size:170px;color:#F0F0F2', S.null);
      h.className = 'disp'; S.g = glyphs(h, 'ships today');
      const s = el('div', 'position:absolute;left:0;right:0;top:540px;text-align:center;font-size:86px;color:#B9B2FF', S.null);
      s.className = 'serif'; S.sub = glyphs(s, 'in one prompt.');
      S.pill = el('div', 'position:absolute;left:760px;top:720px;width:400px;height:96px;border-radius:48px;background:linear-gradient(100deg,#8A5CFF,#5B6CFF,#3EB6FF);color:#fff;font:700 36px "Inter Tight";display:flex;align-items:center;justify-content:center', S.null, 'Try it free');
    },
    update(lt) {
      S.null.style.transform = about(960, 540, zoom(lt, 0, .75, .38, 1, E.out(3)));
      riseGlyphs(S.g, lt, -.12, .03, .5);
      riseGlyphs(S.sub, lt, .25, .03, .5);
      const k = pop(lt, .62, .5);                       // spring only on an entrance
      S.pill.style.transform = `scale(${.6 + .4 * k})`; S.pill.style.opacity = Math.min(1, k * 3);
    },
  });
  FILM.cue('cut hit', T0, 'hit'); FILM.cue('pill pop', T0 + .62, 'ui');
})();
  FILM.fonts = ['800 100px "Inter Tight"', '700 100px "Inter Tight"', '500 100px "Inter Tight"', 'italic 400 100px "Instrument Serif"', '500 100px "Geist Mono"'];
  FILM.BG = {
    states: {
      L0: { base: '#F3F3F7', blobs: [['#E2DCFF', .9], ['#F4E7FF', .8], ['#E0EBFF', .85], ['#FFFFFF', .7]], dots: 'rgba(19,20,21,.08)' },
      D1: { base: '#0B0B10', blobs: [['#2C1F7C', .85], ['#101A46', .9], ['#3B1658', .7], ['#1C1548', .8]], dots: 'rgba(240,240,242,.06)' },
    },
    start: 'L0',
    flows: [[1.42, 1.95, 'L0', 'D1', FILM.ACTION]],   // the new world floods out of the button the user just pressed (its SCREEN position)
    fringe: ['#8A5CFF', '#5B6CFF', '#3EB6FF'],
  };
  // in-scene camera only; neutral (rotation 0) inside every transition window
  FILM.CAM = [
    { t0: 0, t1: 1.1, a: { cx: 1000, cy: 590, s: 1.08, rx: 9, ry: -7, rz: -1 }, b: {}, ease: FILM.E.bez(.3, .3, .15, 1) },
    { t0: 1.1, t1: 1.9, a: {}, b: {} },
    { t0: 1.9, t1: 3.0, a: {}, b: { s: 1.03, ry: -1.5, rx: .8 }, ease: FILM.E.glide },
  ];
  FILM.start({ dur: 3.0, fps: 30 });
