/* Jr. character core: vector rig, motion engine, expressions, actions and behaviour brain.
   No dependencies. Exposes window.JR and the <junior-agent> custom element.
   Layers: GEO (vector paths) -> Rig (render + springs + keyframes) -> JuniorAgent (API, copy) -> Brain (state machine). */
(function (G) {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const f1 = v => Math.round(v * 10) / 10;
const pick = a => Array.isArray(a) ? a[Math.floor(Math.random() * a.length)] : a;
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- 1. Clock: one shared ticker, pausable, speed and reduced-motion aware ---------- */
const Clock = { speed: 1, paused: false, reduced: false, t: 0, _last: 0, subs: new Set() };
try { Clock.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
function frame(now) {
  const raw = Math.min(50, now - (Clock._last || now)); Clock._last = now;
  if (!Clock.paused) { const d = raw * Clock.speed; Clock.t += d; Clock.subs.forEach(fn => fn(d)); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- 2. Easing ---------- */
const E = {
  lin: t => t,
  i: t => t * t * t,
  o: t => 1 - (1 - t) ** 3,
  io: t => t < .5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2,
  soft: t => t < .5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2,
  back: t => { const c = 1.6, c3 = c + 1; return 1 + c3 * ((t - 1) ** 3) + c * ((t - 1) ** 2); },
  step: t => t < 1 ? 0 : 1
};
const EASE_CSS = { lin: 'linear', i: 'cubic-bezier(.55,0,1,.45)', o: 'cubic-bezier(.22,1,.36,1)', io: 'cubic-bezier(.65,0,.35,1)', soft: 'cubic-bezier(.45,0,.55,1)', back: 'cubic-bezier(.34,1.56,.64,1)' };

/* ---------- 3. Geometry (traced from the reference, 1536x1024 artboard units) ---------- */
const GEO = {
  head: 'M560,560C520,420 640,290 820,250C980,220 1110,290 1150,335C1200,400 1228,480 1226,560C1224,650 1180,730 1100,780C1010,835 880,845 780,825C720,812 680,790 645,752C600,700 575,630 560,560Z',
  cap: 'M555,540C690,455 920,345 1125,335L1152,333C1110,230 980,150 860,153C700,155 560,240 505,350C480,400 485,470 503,515C440,555 340,620 305,670C285,700 300,728 340,734C400,742 470,720 508,706C515,660 520,600 560,568Z',
  patch: 'M840,300L1003,256Q1009,255 1011,261L1030,314L862,358Q856,359 855,354Z',
  ear: { cx: 588, cy: 665, r: 72, a0: -48, a1: 30 },
  ear2: { cx: 1212, cy: 628, r: 58 },
  eyeL: { a: [832, 530], b: [948, 492] },
  eyeR: { a: [1027, 478], b: [1135, 445] },
  mouth: { cx: 1055, cy: 625, ang: -20, w: 112 },
  pivot: [870, 560], base: [870, 835], capPivot: [800, 330]
};
['eyeL', 'eyeR'].forEach(k => { const e = GEO[k]; e.cx = (e.a[0] + e.b[0]) / 2; e.cy = (e.a[1] + e.b[1]) / 2; e.ang = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180 / Math.PI; e.len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]); });
const FRAMES = { stage: [180, -150, 1240, 1240], tight: [262, 0, 1000, 1000] };

/* Hand construction: primitives unioned by drawing a black outline pass, then a white fill pass.
   e = ellipse (cx,cy,rx,ry); c = capsule (x1,y1,x2,y2,r). Right hand, fingers up, thumb toward the head (-x). */
const POSES = {
  open: { p: [['e', 0, 18, 44, 40], ['c', -30, 0, -42, -58, 12], ['c', -9, -8, -14, -78, 12], ['c', 12, -8, 15, -75, 12], ['c', 30, 0, 39, -52, 11], ['c', -36, 26, -70, 2, 12]], d: [] },
  point: { p: [['e', 0, 14, 42, 40], ['c', -16, -8, -19, -98, 12], ['c', 0, -20, 30, -20, 14]], d: ['M-38,12Q-14,22 12,8', 'M8,-34L8,-14'] },
  fist: { p: [['e', 0, 8, 44, 40], ['c', -26, -26, 26, -26, 17]], d: ['M-8,-42L-8,-22', 'M10,-42L10,-22', 'M-38,4Q-8,14 18,-2'] },
  thumb: { p: [['e', 0, 8, 44, 40], ['c', -24, -22, 24, -22, 16], ['c', -32, -8, -38, -74, 13]], d: ['M0,-36L0,-14', 'M16,-36L16,-14'] }
};

/* ---------- 4. Parameters and springs ---------- */
const P0 = { hx: 0, hy: 0, hr: 0, sx: 1, sy: 1, op: 1, yaw: 0, pitch: 0, capR: 0, capY: 0, capX: 0,
  openL: 1, openR: 1, browL: 0, browR: 0, knit: 0, tiltL: 0, tiltR: 0, curveL: 0, curveR: 0, gx: .55, gy: .15, pupil: 1,
  mSmile: .5, mW: 1, mTilt: .35, mOpen: 0, mX: 0, mY: 0, ear: 0,
  hL: 0, hLx: 420, hLy: 760, hLr: -20, hR: 0, hRx: 1300, hRy: 720, hRr: 20 };
const D0 = { hLp: 'open', hRp: 'open', fx: '', prop: '' };
const SPR = { def: [170, 22], eye: [520, 44], head: [130, 18], squash: [300, 15], cap: [150, 15], hand: [210, 23] };
const CH = {};
for (const k in P0) CH[k] = SPR.def;
['gx', 'gy', 'openL', 'openR', 'pupil', 'browL', 'browR'].forEach(k => CH[k] = SPR.eye);
['hx', 'hy', 'hr', 'yaw', 'pitch'].forEach(k => CH[k] = SPR.head);
['sx', 'sy'].forEach(k => CH[k] = SPR.squash);
['capR', 'capY', 'capX'].forEach(k => CH[k] = SPR.cap);
for (const k in P0) if (/^h[LR]/.test(k)) CH[k] = SPR.hand;
const INT_KEYS = ['hx', 'hy', 'hr', 'sx', 'sy', 'capR', 'capY', 'browL', 'browR', 'knit', 'mSmile', 'mTilt', 'mOpen', 'pitch', 'yaw', 'tiltL', 'tiltR'];
const INTENSITY = { subtle: .6, normal: 1, expressive: 1.3 };

/* ---------- 5. Expression library (deltas from the signature neutral) ---------- */
const X = (group, label, p, extra) => Object.assign({ group, label, p }, extra || {});
const EXPRESSIONS = {
  neutral: X('Everyday', 'Neutral', {}, { note: 'The signature: half-lidded, one corner up. Attitude while still.' }),
  idle: X('Everyday', 'Idle', { gx: .35, openL: .9, openR: .9, mSmile: .42 }, { note: 'Resting state between moments.' }),
  friendly: X('Everyday', 'Friendly', { mSmile: .9, mTilt: .12, mW: 1.08, openL: .82, openR: .82, browL: .2, browR: .2, hr: -3 }),
  listening: X('Attention', 'Listening', { hr: 5, gx: .2, gy: .05, mSmile: .28, mTilt: .1, mW: .85, openL: 1.08, openR: 1.08, ear: -6 }, { note: 'Head tilts toward you, mouth relaxes.' }),
  curious: X('Attention', 'Curious', { hr: 8, browL: .25, browR: .7, openL: 1.08, openR: 1.25, gx: .95, gy: -.15, mSmile: .12, mTilt: .5, mW: .72 }),
  interested: X('Attention', 'Interested', { hy: -6, openL: 1.15, openR: 1.15, browL: .4, browR: .4, mSmile: .45, pupil: 1.08, gx: .3 }),
  thinking: X('Thinking', 'Thinking', { gx: -.6, gy: -.9, browL: .15, browR: .5, hr: -5, mSmile: -.05, mTilt: .45, mW: .6, mX: 10 }, { fx: 'dots', intro: 'glanceUp' }),
  concentrating: X('Thinking', 'Concentrating', { openL: .62, openR: .62, knit: 6, gx: .45, gy: .65, pitch: .25, mSmile: 0, mW: .55, mTilt: .05 }),
  reading: X('Thinking', 'Reading', { gy: .8, gx: -.2, pitch: .35, openL: .72, openR: .72, mSmile: .2, mW: .8 }, { intro: 'reading' }),
  lookingAround: X('Attention', 'Looking around', { gx: -.9, yaw: .2, browL: .2, browR: .2, mSmile: .3 }, { intro: 'lookAround' }),
  waiting: X('Attention', 'Waiting', { gx: .05, gy: -.35, openL: .85, openR: .85, mSmile: .25, mTilt: .55, hr: -4 }),
  processing: X('Thinking', 'Processing', { gx: .8, gy: -.75, openL: .95, openR: .95, mSmile: .1, mW: .7 }, { fx: 'dots', intro: 'processing' }),
  confused: X('Reaction', 'Slightly confused', { hr: -9, browL: -.1, browR: .65, tiltR: -6, mSmile: -.2, mTilt: -.45, mW: .7, gx: .4 }),
  realizing: X('Reaction', 'Realizing', { openL: 1.35, openR: 1.35, browL: .6, browR: .6, mOpen: .3, mW: .45, mSmile: 0, pupil: .85, hy: -10 }, { fx: 'ticks' }),
  idea: X('Reaction', 'Having an idea', { openL: 1.25, openR: 1.25, browL: .55, browR: .55, mSmile: .7, mTilt: .7, hy: -12, hR: 1, hRx: 1265, hRy: 450, hRr: 8 }, { d: { hRp: 'point' }, fx: 'ticks', intro: 'idea' }),
  impressed: X('Approval', 'Quietly impressed', { hr: -6, browL: .5, browR: .5, openL: 1.05, openR: 1.05, mSmile: .15, mW: .5, mOpen: .18, mTilt: .1 }),
  smirk: X('Attitude', 'Smirking', { mSmile: .38, mTilt: 1.1, mW: .85, openL: .74, openR: .74, browR: .25, hr: 3 }, { intro: 'sideEye' }),
  wink: X('Attitude', 'Winking', { openR: 0, curveR: .5, mSmile: .8, mTilt: .85, hr: 5 }, { intro: 'wink' }),
  reassuring: X('Support', 'Reassuring', { mSmile: .75, mTilt: .25, openL: .68, openR: .68, browL: .15, browR: .15, gx: .3, hr: -4 }, { intro: 'nod' }),
  proud: X('Approval', 'Proud', { hr: -8, hy: -4, openL: .45, openR: .45, curveL: .3, curveR: .3, mSmile: .85, mTilt: .35, browL: .1, browR: .1 }, { intro: 'proud' }),
  relieved: X('Support', 'Relieved', { openL: .12, openR: .12, curveL: -.35, curveR: -.35, mSmile: .5, mW: .9, hy: 6, hr: 3 }, { intro: 'sigh' }),
  excited: X('Celebration', 'Excited', { openL: 1.3, openR: 1.3, browL: .5, browR: .5, mSmile: 1, mOpen: .5, mW: 1.05, mTilt: .2, hy: -10, pupil: 1.1 }, { intro: 'smallWin' }),
  celebrating: X('Celebration', 'Celebrating', { openL: 0, openR: 0, curveL: 1, curveR: 1, mSmile: 1, mOpen: .7, mW: 1.1, hy: -14, hr: -6 }, { intro: 'celebrate' }),
  determined: X('Attitude', 'Determined', { knit: 10, openL: .78, openR: .78, mSmile: .05, mTilt: .5, mW: .8, pitch: .1, hy: -2 }),
  empathetic: X('Support', 'Empathetic', { knit: -9, openL: .8, openR: .8, browL: .25, browR: .25, mSmile: .25, mTilt: 0, mW: .75, hr: 7, gx: .3 }),
  embarrassed: X('Reaction', 'Slightly embarrassed', { gx: -.8, gy: .6, openL: .8, openR: .8, knit: -5, mSmile: .3, mTilt: -.5, mW: .7, hr: 6 }, { fx: 'drop' }),
  skeptical: X('Attitude', 'Skeptical', { openL: .88, openR: .42, browL: .55, browR: -.1, mSmile: -.1, mTilt: .6, mW: .65, gx: .3, hr: -4 }),
  calm: X('Support', 'Calm', { openL: .35, openR: .35, curveL: -.2, curveR: -.2, mSmile: .45, mTilt: .3 }),
  unimpressed: X('Attitude', 'Playfully unimpressed', { openL: .48, openR: .48, gx: .3, mSmile: -.12, mTilt: 0, mW: .7, browL: -.1, browR: -.1 }, { intro: 'sideEye' }),
  focused: X('Thinking', 'Focused', { openL: .7, openR: .7, knit: 4, gx: .6, gy: .3, mSmile: .05, mW: .55, mTilt: .2 }),
  confident: X('Attitude', 'Confident', { hr: -5, hy: -3, openL: .75, openR: .75, mSmile: .7, mTilt: .9, browR: .15, capR: -3 }),
  surprised: X('Reaction', 'Surprised', { openL: 1.5, openR: 1.5, browL: .9, browR: .9, pupil: .75, mOpen: .85, mW: .5, mSmile: 0, hy: -12 }, { fx: 'ticks', intro: 'surprise' })
};

/* ---------- 6. Action library (pose-to-pose keyframes; '=' start value, '~' live target, '+n'/'-n' relative) ---------- */
const eyes = fr => ({ openL: fr, openR: fr });
const both = (a, b, fr) => ({ [a]: fr, [b]: fr });
/* Hadar's drawn turnaround (2026-12-20): 15 head views, centred on 0,0 at her drawing scale. */
const VIEWS = {
  left: '<g transform="scale(.88) translate(-279 -142)"><g transform="translate(480 0) scale(-1 1)"><path d="M155 145C110 169 48 199 59 219C65 230 125 212 167 191Z" fill="#000" stroke="#000"/><path d="M151 160C130 65 258 16 316 87C374 156 347 224 274 234C213 242 163 220 151 160Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M146 164C105 59 270 -11 324 94C268 103 201 134 146 164Z" fill="#000" stroke="#000"/><path d="M291 72Q295 71 299 71L310 87L302 89Z" fill="white" stroke="#000"/><g transform="translate(48 -13)"><path d="M182 171.5C167 158 145 169 145 189C145 212 173 225 191 205.5" fill="white" stroke="#000" stroke-width="7.6"/></g><g transform="translate(317 130) rotate(-15)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-17 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><path d="M315 179Q332 176 339 162" fill="none" stroke="#000" stroke-width="5.6"/></g></g>',
  left45: '<g transform="scale(.88) translate(-261 -142)"><g transform="translate(480 0) scale(-1 1)"><path d="M155 141C129 158 80 185 85 203C88 216 120 210 157 199Z" fill="#000" stroke="#000"/><path d="M151 144C155 55 267 23 322 90C374 160 347 222 276 233.4C227 242 174 227 151 173Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M147 158C104 60 272 -10 327 96C274 99 206 125 147 158Z" fill="#000" stroke="#000"/><path d="M239.3 85Q264 76.5 288.7 72.4L295.9 90.8Q270 96 245.7 103.5Z" fill="white" stroke="#000"/><path d="M182 171.5C167 158 145 169 145 189C145 212 173 225 191 205.5" fill="white" stroke="#000" stroke-width="7.6"/><g transform="translate(262 145) rotate(-15.5)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><g transform="translate(315 131) rotate(-14)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-20 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><path d="M289.5 185.3Q307 184 315.5 171.3" fill="none" stroke="#000" stroke-width="5.6"/></g></g>',
  front: '<g transform="scale(.88) translate(-240 -142)"><path d="M144 139C144 66 336 66 336 139C337 200 296 235 240 235C184 235 143 200 144 139Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M140 137C130 14 350 14 340 137Q240 105 140 137Z" fill="#000" stroke="#000"/><path d="M213 111L214 91Q240 88 266 91L267 111Q240 108 213 111" fill="white" stroke="#000"/><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/><g transform="translate(480 0) scale(-1 1)"><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/></g><g transform="translate(210 148) rotate(3)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><g transform="translate(480 0) scale(-1 1)"><g transform="translate(210 148) rotate(3)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g></g><path d="M228 190Q245 195 257 183" fill="none" stroke="#000" stroke-width="5.6"/></g>',
  right45: '<g transform="scale(.88) translate(-219 -142)"><path d="M155 141C129 158 80 185 85 203C88 216 120 210 157 199Z" fill="#000" stroke="#000"/><path d="M151 144C155 55 267 23 322 90C374 160 347 222 276 233.4C227 242 174 227 151 173Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M147 158C104 60 272 -10 327 96C274 99 206 125 147 158Z" fill="#000" stroke="#000"/><path d="M239.3 85Q264 76.5 288.7 72.4L295.9 90.8Q270 96 245.7 103.5Z" fill="white" stroke="#000"/><path d="M182 171.5C167 158 145 169 145 189C145 212 173 225 191 205.5" fill="white" stroke="#000" stroke-width="7.6"/><g transform="translate(262 145) rotate(-15.5)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><g transform="translate(315 131) rotate(-14)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-20 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><path d="M289.5 185.3Q307 184 315.5 171.3" fill="none" stroke="#000" stroke-width="5.6"/></g>',
  right: '<g transform="scale(.88) translate(-201 -142)"><path d="M155 145C110 169 48 199 59 219C65 230 125 212 167 191Z" fill="#000" stroke="#000"/><path d="M151 160C130 65 258 16 316 87C374 156 347 224 274 234C213 242 163 220 151 160Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M146 164C105 59 270 -11 324 94C268 103 201 134 146 164Z" fill="#000" stroke="#000"/><path d="M291 72Q295 71 299 71L310 87L302 89Z" fill="white" stroke="#000"/><g transform="translate(48 -13)"><path d="M182 171.5C167 158 145 169 145 189C145 212 173 225 191 205.5" fill="white" stroke="#000" stroke-width="7.6"/></g><g transform="translate(317 130) rotate(-15)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-17 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><path d="M315 179Q332 176 339 162" fill="none" stroke="#000" stroke-width="5.6"/></g>',
  left135: '<g transform="scale(.88) translate(-274 -142)"><g transform="translate(480 0) scale(-1 1)"><path d="M151 144C155 55 267 23 322 90C374 160 347 222 276 233.4C227 242 174 227 151 173Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M147 158C104 60 272 -10 327 96C274 99 206 125 147 158Z" fill="#000" stroke="#000"/><g transform="translate(132 -27)"><path d="M182 171.5C167 158 145 169 145 189C145 212 173 225 191 205.5" fill="white" stroke="#000" stroke-width="7.6"/></g><path d="M147 144C101 166 53 203 77 212C99 222 210 180 261 106Q198 115 147 144" fill="#000" stroke="#000"/></g></g>',
  left160: '<g transform="scale(.88) translate(-245 -142)"><g transform="translate(480 0) scale(-1 1)"><g transform="rotate(-10 240 140)"><path d="M144 139C144 66 336 66 336 139C337 200 296 235 240 235C184 235 143 200 144 139Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M140 137C130 14 350 14 340 137Q240 105 140 137Z" fill="#000" stroke="#000"/><g transform="translate(480 0) scale(-1 1)"><g transform="translate(-14 -18)"><path d="M182 171.5C167 158 145 169 145 189C145 212 173 225 191 205.5" fill="white" stroke="#000" stroke-width="7.6"/></g></g><path d="M140 128C94 161 155 185 229 167Q289 154 306 115Q223 100 140 128" fill="#000" stroke="#000"/></g></g></g>',
  back: '<g transform="scale(.88) translate(-240 -142)"><path d="M144 139C144 66 336 66 336 139C337 200 296 235 240 235C184 235 143 200 144 139Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/><g transform="translate(480 0) scale(-1 1)"><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/></g><path d="M140 137C130 14 350 14 340 137Q240 105 140 137Z" fill="#000" stroke="#000"/><path d="M140 130C127 180 353 180 340 130Q240 103 140 130" fill="#000" stroke="#000"/></g>',
  right160: '<g transform="scale(.88) translate(-235 -142)"><g transform="rotate(-10 240 140)"><path d="M144 139C144 66 336 66 336 139C337 200 296 235 240 235C184 235 143 200 144 139Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M140 137C130 14 350 14 340 137Q240 105 140 137Z" fill="#000" stroke="#000"/><g transform="translate(480 0) scale(-1 1)"><g transform="translate(-14 -18)"><path d="M182 171.5C167 158 145 169 145 189C145 212 173 225 191 205.5" fill="white" stroke="#000" stroke-width="7.6"/></g></g><path d="M140 128C94 161 155 185 229 167Q289 154 306 115Q223 100 140 128" fill="#000" stroke="#000"/></g></g>',
  right135: '<g transform="scale(.88) translate(-206 -142)"><path d="M151 144C155 55 267 23 322 90C374 160 347 222 276 233.4C227 242 174 227 151 173Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M147 158C104 60 272 -10 327 96C274 99 206 125 147 158Z" fill="#000" stroke="#000"/><g transform="translate(132 -27)"><path d="M182 171.5C167 158 145 169 145 189C145 212 173 225 191 205.5" fill="white" stroke="#000" stroke-width="7.6"/></g><path d="M147 144C101 166 53 203 77 212C99 222 210 180 261 106Q198 115 147 144" fill="#000" stroke="#000"/></g>',
  top: '<g transform="scale(.88) translate(-240 -142)"><path d="M154 132C130 -20 350 -20 326 132Z" fill="#000" stroke="#000"/><ellipse cx="142" cy="158" rx="17" ry="23" fill="white" stroke="#000" stroke-width="7.6"/><ellipse cx="338" cy="158" rx="17" ry="23" fill="white" stroke="#000" stroke-width="7.6"/><ellipse cx="240" cy="155" rx="101" ry="90" fill="#000" stroke="#000"/><path d="M214 225Q240 232 266 225L265 237Q240 244 215 237Z" fill="white" stroke="#000"/></g>',
  down: '<g transform="scale(.88) translate(-240 -142)"><path d="M144 139C144 66 336 66 336 139C337 200 296 235 240 235C184 235 143 200 144 139Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/><g transform="translate(480 0) scale(-1 1)"><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/></g><path d="M140 136C120 8 360 8 340 136Q240 165 140 136Z" fill="#000" stroke="#000"/><g transform="translate(0 26)"><path d="M213 111L214 91Q240 88 266 91L267 111Q240 108 213 111" fill="white" stroke="#000"/></g><g transform="translate(0 23)"><g transform="translate(210 148) rotate(3)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><g transform="translate(480 0) scale(-1 1)"><g transform="translate(210 148) rotate(3)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g></g><path d="M228 190Q245 195 257 183" fill="none" stroke="#000" stroke-width="5.6"/></g></g>',
  tilt: '<g transform="scale(.88) translate(-240 -142)"><g transform="rotate(-16 240 140)"><path d="M144 139C144 66 336 66 336 139C337 200 296 235 240 235C184 235 143 200 144 139Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M140 137C130 14 350 14 340 137Q240 105 140 137Z" fill="#000" stroke="#000"/><path d="M213 111L214 91Q240 88 266 91L267 111Q240 108 213 111" fill="white" stroke="#000"/><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/><g transform="translate(480 0) scale(-1 1)"><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/></g><g transform="translate(210 148) rotate(3)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><g transform="translate(480 0) scale(-1 1)"><g transform="translate(210 148) rotate(3)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g></g><path d="M228 190Q245 195 257 183" fill="none" stroke="#000" stroke-width="5.6"/></g></g>',
  up: '<g transform="scale(.88) translate(-240 -142)"><path d="M144 139C144 66 336 66 336 139C337 200 296 235 240 235C184 235 143 200 144 139Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/><g transform="translate(480 0) scale(-1 1)"><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/></g><path d="M140 140C134 21 346 21 340 140Q240 60 140 140Z" fill="#000" stroke="#000"/><g transform="translate(0 -16) scale(1 .95)"><path d="M213 111L214 91Q240 88 266 91L267 111Q240 108 213 111" fill="white" stroke="#000"/></g><g transform="translate(0 -23)"><g transform="translate(210 148) rotate(3)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g><g transform="translate(480 0) scale(-1 1)"><g transform="translate(210 148) rotate(3)"><path d="M-8 0 C-8 15 8 15 8 0Z" fill="#000" stroke="#000"/><path d="M-22 0H9" fill="none" stroke="#000" stroke-width="5.4"/></g></g><path d="M228 190Q245 195 257 183" fill="none" stroke="#000" stroke-width="5.6"/></g></g>',
  bottom: '<g transform="scale(.88) translate(-240 -142)"><path d="M154 132C130 -20 350 -20 326 132Z" fill="#000" stroke="#000"/><ellipse cx="240" cy="155" rx="101" ry="90" fill="#000" stroke="#000"/><path d="M144 162C144 68 336 68 336 162C336 266 144 266 144 162Z" fill="white" stroke="#000" stroke-width="7.6"/><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/><g transform="translate(480 0) scale(-1 1)"><path d="M150 151C128 140 128 182 154 180" fill="white" stroke="#000" stroke-width="7.6"/></g></g>'
};
const VIEW_T = 'translate(762 494) scale(3.97)';
const A = (group, label, dur, tracks, extra) => Object.assign({ group, label, dur, tracks }, extra || {});
const ACTIONS = {
  blink: A('Idle', 'Blink', 160, eyes([[0, '='], [60, 0, 'i'], [160, '~', 'o']]), { key: 70 }),
  doubleBlink: A('Idle', 'Double blink', 420, eyes([[0, '='], [55, 0, 'i'], [130, '~', 'o'], [230, '~'], [285, 0, 'i'], [400, '~', 'o']])),
  slowBlink: A('Signature', 'The slow blink', 1500, Object.assign(eyes([[0, '='], [450, .04, 'io'], [800, .04], [1250, '~', 'io']]),
    { mSmile: [[0, '='], [600, '+0.3', 'io'], [1500, '+0.3']], pitch: [[0, '='], [500, .12, 'io'], [1100, 0, 'io']] }), { note: 'A trust signal. Used when you come back, never repeated within a session.' }),
  glance: A('Idle', 'Glance', 1400, { gx: [[0, '='], [150, -.85, 'o'], [1000, -.85], [1180, '~', 'io']], gy: [[0, '='], [150, .25, 'o'], [1000, .25], [1180, '~', 'io']], hr: [[0, '='], [140, '='], [450, '-2.5', 'io'], [1050, '-2.5'], [1400, '~', 'io']] }, { note: 'Eyes lead, head follows 140ms later.' }),
  glanceUp: A('Idle', 'Glance up', 1300, { gx: [[0, '='], [150, .1, 'o'], [1000, .1], [1200, '~', 'io']], gy: [[0, '='], [150, -.95, 'o'], [1000, -.95], [1200, '~', 'io']], pitch: [[0, '='], [200, '='], [500, -.12, 'io'], [1000, -.12], [1300, '~', 'io']] }),
  lookAround: A('Idle', 'Looking around', 2400, Object.assign({ gx: [[0, '='], [180, -1, 'o'], [800, -1], [980, 1, 'io'], [1600, 1], [1780, '~', 'io']],
    yaw: [[0, '='], [200, '='], [600, .25, 'io'], [1000, .25], [1400, -.25, 'io'], [1800, -.25], [2300, '~', 'io']],
    hr: [[0, '='], [600, '-3', 'io'], [1400, '+3', 'io'], [2300, '~', 'io']] }, eyes([[0, '='], [900, '~'], [950, .1], [1030, '~']]))),
  nod: A('Gesture', 'Nod', 560, Object.assign({ pitch: [[0, '='], [170, .32, 'io'], [340, -.06, 'io'], [560, '~', 'o']], hy: [[0, '='], [170, '+10', 'io'], [340, '-2', 'io'], [560, '~', 'o']] }, eyes([[0, '='], [170, '-0.15'], [400, '~']]))),
  /* Turnaround: swaps to Hadar's drawn views. Discrete like hand-drawn animation; the squash sells the turn. */
  turnToYou: A('Turnaround', 'Turns to face you', 1900, { sy: [[0, '='], [70, .94, 'o'], [240, '~', 'back']], hy: [[0, '='], [70, '+6', 'o'], [240, '~', 'back']] }, { ev: [[0, 'view', 'front'], [1750, 'view', null]], key: 600, note: 'Squares up and looks straight at you. Only when you call him or he needs a decision.' }),
  yesNod: A('Turnaround', 'Front nod (got it)', 1100, { hy: [[0, '='], [160, '+10', 'io'], [330, '-2', 'io'], [480, '+10', 'io'], [640, '~', 'o']] }, { ev: [[0, 'view', 'front'], [160, 'view', 'down'], [330, 'view', 'front'], [480, 'view', 'down'], [640, 'view', 'front'], [1050, 'view', null]], key: 330, note: 'Faces you and nods twice. Confirms he understood before he acts.' }),
  spin: A('Turnaround', 'Spin 360°', 1250, { hy: [[0, '='], [110, '+14', 'io'], [450, '-70', 'o'], [820, '+6', 'i'], [1050, '~', 'o']], sy: [[0, '='], [110, .9, 'io'], [300, 1.06, 'o'], [820, .92, 'i'], [1050, '~', 'back']] }, { ev: [[120, 'view', 'right'], [190, 'view', 'right135'], [260, 'view', 'right160'], [330, 'view', 'back'], [400, 'view', 'left160'], [470, 'view', 'left135'], [540, 'view', 'left'], [610, 'view', 'left45'], [680, 'view', 'front'], [820, 'view', null]], end: 'happy', key: 900, note: 'A full turn through his drawn views. Small-win energy, max once per session.' }),
  workAway: A('Turnaround', 'Turns away to work', 3100, { hy: [[0, '='], [200, '+8', 'io'], [2860, '+8'], [3100, '~', 'o']] }, { ev: [[60, 'view', 'right135'], [140, 'view', 'right160'], [220, 'view', 'back'], [200, 'say', ['Leave it with me.', 'On it.', 'Got this one.']], [2700, 'view', 'right160'], [2780, 'view', 'right135'], [2860, 'view', null]], key: 1200, note: 'Leave it with me: he turns his back and works, so he is not watching you. Turns back when the task is done.' }),
  tilt: A('Gesture', 'Head tilt', 1500, { hr: [[0, '='], [380, '+9', 'back'], [1100, '+9'], [1500, '~', 'io']], gx: [[0, '='], [200, '+0.15', 'o'], [1200, '+0.15'], [1500, '~']] }),
  capAdjust: A('Signature', 'Cap adjust', 1000, { hL: [[0, 0], [180, 1, 'back'], [780, 1], [1000, 0, 'i']], hLx: [[0, 300], [180, 350, 'o'], [400, 372, 'io'], [620, 352, 'io']], hLy: [[0, 780], [180, 700, 'o'], [400, 672, 'io'], [620, 696, 'io']], hLr: [[0, -40], [400, -62], [620, -44]],
    capR: [[0, '='], [260, '='], [420, '-7', 'io'], [600, '+3', 'o'], [760, '~', 'io']], capY: [[0, '='], [280, '='], [420, '-16', 'o'], [640, '~', 'io']],
    gx: [[0, '='], [150, -.7, 'o'], [750, -.7], [900, '~', 'io']], gy: [[0, '='], [150, -.7, 'o'], [750, -.7], [900, '~', 'io']], hr: [[0, '='], [400, '+3', 'io'], [900, '~', 'io']] }, { ev: [[0, 'pose', 'L:fist']], note: 'His "okay, let\'s go" tell. Two fingers on the brim, a quarter turn.' }),
  youGotThis: A('Moment', "You've got this", 2300, { yaw: [[0, '='], [420, .35, 'io'], [1750, .35], [2300, '~', 'io']], gx: [[0, '='], [260, .05, 'o'], [1850, .05], [2150, '~', 'io']], gy: [[0, '='], [260, 0, 'o'], [1850, 0], [2150, '~']],
    hr: [[0, '='], [420, '-3', 'io'], [2300, '~', 'io']], pitch: [[0, '='], [720, '='], [900, .28, 'io'], [1100, -.04, 'io'], [1280, 0, 'o'], [2300, '~']], hy: [[0, '='], [720, '='], [900, '+8', 'io'], [1100, '-1', 'io'], [1280, '~', 'o']],
    mTilt: [[0, '='], [1050, '='], [1300, 1.15, 'back'], [2300, 1]], mSmile: [[0, '='], [1050, '='], [1300, .6, 'o']], browR: [[0, '='], [1050, '='], [1200, .25], [1700, '~']],
    capR: [[0, '='], [1350, '='], [1500, '-5', 'o'], [1750, '~', 'io']] }, { ev: [[1100, 'say', ["You've got this.", 'You know your stuff.', 'Go show them.', "You're ready.", 'Go on, then.']]], end: 'confident', key: 1400 }),
  breathe: A('Moment', 'Breathe before the pitch', 8400, Object.assign(eyes([[0, '='], [600, .04, 'io'], [7600, .04], [8200, '~', 'io']]),
    both('curveL', 'curveR', [[0, '='], [600, -.25], [7600, -.25], [8200, '~']]),
    { sx: [[0, '='], [600, '='], [3400, 1.06, 'soft'], [4400, 1.06], [7400, .985, 'soft'], [8400, '~', 'io']], sy: [[0, '='], [600, '='], [3400, 1.09, 'soft'], [4400, 1.09], [7400, .98, 'soft'], [8400, '~', 'io']],
      capY: [[0, '='], [600, '='], [3400, -24, 'soft'], [4400, -24], [7400, '~', 'soft']], hy: [[0, '='], [600, '='], [3400, -14, 'soft'], [4400, -14], [7400, 4, 'soft'], [8400, '~']],
      mSmile: [[0, '='], [7400, '='], [8200, .72, 'o']], mOpen: [[0, '='], [4400, 0], [4800, .12], [7000, .1], [7400, 0]] }),
    { ev: [[0, 'emit', 'phase:Breathe in'], [3400, 'emit', 'phase:Hold'], [4400, 'emit', 'phase:And out'], [7400, 'emit', 'phase:done'], [7700, 'say', ['There you go.', 'Whenever you’re ready.']]], key: 3800, note: '3.2s in, 1s hold, 3s out. His body is the guide; the copy is optional.' }),
  proud: A('Moment', 'Quietly proud', 3200, Object.assign({ hr: [[0, '='], [600, -9, 'io']], hy: [[0, '='], [600, -6, 'io']] }, eyes([[0, '='], [700, '='], [1200, .45, 'io']]),
    both('curveL', 'curveR', [[0, '='], [700, '='], [1200, .3]]),
    { mSmile: [[0, '='], [800, '='], [2000, .9, 'soft']], mTilt: [[0, '='], [2000, .4, 'soft']], pitch: [[0, '='], [2000, '='], [2250, .18, 'io'], [2550, 0, 'io']],
      hL: [[0, 0], [1300, 0], [1600, 1, 'o']], hR: [[0, 0], [1300, 0], [1600, 1, 'o']], hLx: [[0, 800]], hLy: [[0, 960], [1600, 930]], hLr: [[0, 75]], hRx: [[0, 950]], hRy: [[0, 960], [1600, 925]], hRr: [[0, -75]] }),
    { ev: [[0, 'pose', 'L:fist'], [0, 'pose', 'R:fist'], [1500, 'say', ['Look at you.', 'You did that.', 'Pretty good, actually.', 'That was all you.']]], end: 'proud', key: 2400 }),
  smallWin: A('Moment', 'Small win', 1300, { browL: [[0, '='], [110, .6, 'o'], [380, '~', 'io']], browR: [[0, '='], [110, .6, 'o'], [380, '~', 'io']],
    hy: [[0, '='], [120, '+8', 'o'], [300, -34, 'o'], [520, 3, 'i'], [700, '~', 'o']], sy: [[0, '='], [120, .94], [300, 1.06], [520, .95], [700, '~', 'back']], sx: [[0, '='], [120, 1.03], [300, .97], [520, 1.04], [700, '~', 'back']],
    hR: [[0, 0], [200, 1, 'back'], [1000, 1], [1300, 0, 'i']], hRx: [[0, 1290], [200, 1255]], hRy: [[0, 840], [200, 720, 'o'], [420, 640, 'o'], [560, 730, 'io'], [700, 700]], hRr: [[0, 20], [420, -10], [560, 10]],
    mSmile: [[0, '='], [300, .8, 'o']], mTilt: [[0, '='], [300, .9]], openL: [[0, '='], [300, .7]], openR: [[0, '='], [300, .7]] },
    { ev: [[0, 'pose', 'R:fist'], [380, 'say', ['Nice.', 'There we go.', 'That’s progress.', 'One down.', 'Getting somewhere.']]], key: 320 }),
  celebrate: A('Celebration', 'Cap launch', 2800, Object.assign({
    hy: [[0, '='], [200, '+14', 'o'], [520, -105, 'o'], [880, 0, 'i'], [1100, '~', 'o']], sy: [[0, '='], [200, .9], [380, 1.1], [560, 1], [880, .9], [1150, '~', 'back']], sx: [[0, '='], [200, 1.07], [380, .93], [560, 1], [880, 1.08], [1150, '~', 'back']],
    capY: [[0, '='], [220, '='], [720, -210, 'o'], [1080, 0, 'i'], [1190, -14, 'o'], [1300, 0, 'i']], capX: [[0, '='], [1080, 22], [2150, 0, 'io']], capR: [[0, '='], [220, '='], [1080, 346, 'io'], [1700, 346], [2150, 360, 'io']],
    gy: [[0, '='], [300, -.9], [900, -.6], [1200, '~']],
    hL: [[0, 0], [380, 1, 'back'], [1450, 1], [1550, 0], [1650, 1, 'o'], [2250, 1], [2450, 0]], hR: [[0, 0], [380, 1, 'back'], [1450, 1], [1650, 0, 'i']],
    hLx: [[0, 600], [380, 640], [560, 800, 'io'], [680, 690], [820, 800], [940, 690], [1080, 800], [1250, 640], [1550, 560], [1650, 340], [1900, 365, 'io'], [2150, 345, 'io']],
    hRx: [[0, 1140], [380, 1100], [560, 940, 'io'], [680, 1050], [820, 940], [940, 1050], [1080, 940], [1250, 1100]],
    hLy: [[0, 120], [380, 20], [1450, 20], [1550, 700], [1650, 700], [1900, 672, 'io'], [2150, 696]], hRy: [[0, 120], [380, 20]], hLr: [[0, 70], [1550, 70], [1650, -45]], hRr: [[0, -70]],
    mOpen: [[0, '='], [250, .75, 'o'], [1400, .75], [1700, 0, 'io']], mSmile: [[0, '='], [250, 1]] },
    eyes([[0, '='], [250, 0, 'o'], [1400, 0], [1600, '~']]), both('curveL', 'curveR', [[0, '='], [250, 1], [1400, 1], [1600, '~']])),
    { ev: [[0, 'pose', 'L:open'], [0, 'pose', 'R:open'], [430, 'fx', 'confetti'], [1550, 'pose', 'L:fist'], [600, 'say', ['You made it happen.', 'Now that’s something.', 'Okay, that was good.', 'You built this.']]], end: 'confident', key: 700, note: 'Cap flies, lands crooked, he fixes it like nothing happened.' }),
  celebrateDance: A('Celebration', 'Tiny victory dance', 2600, Object.assign({
    hL: [[0, 0], [250, 1, 'back'], [2200, 1], [2500, 0]], hR: [[0, 0], [250, 1, 'back'], [2200, 1], [2500, 0]],
    hLx: [[0, 560]], hRx: [[0, 1180]], hLr: [[0, -10]], hRr: [[0, 10]],
    hLy: [[0, 620], [250, 330, 'o'], [550, 250, 'io'], [850, 350, 'io'], [1150, 250, 'io'], [1450, 350, 'io'], [1750, 250, 'io'], [2050, 330, 'io']],
    hRy: [[0, 620], [250, 300, 'o'], [550, 380, 'io'], [850, 260, 'io'], [1150, 380, 'io'], [1450, 260, 'io'], [1750, 380, 'io'], [2050, 330, 'io']],
    hr: [[0, '='], [250, '-8', 'io'], [550, '+8', 'io'], [850, '-8', 'io'], [1150, '+8', 'io'], [1450, '-8', 'io'], [1750, '+8', 'io'], [2200, '~', 'io']],
    hx: [[0, '='], [250, -14, 'io'], [550, 14, 'io'], [850, -14, 'io'], [1150, 14, 'io'], [1450, -14, 'io'], [1750, 14, 'io'], [2200, '~', 'io']],
    hy: [[0, '='], [400, -18, 'o'], [550, 0, 'i'], [700, -18, 'o'], [850, 0, 'i'], [1000, -18, 'o'], [1150, 0, 'i'], [1300, -18, 'o'], [1450, 0, 'i'], [2200, '~']],
    mOpen: [[0, '='], [250, .6], [2000, .6], [2300, '~']], mSmile: [[0, '='], [250, 1]] },
    eyes([[0, '='], [250, 0], [2000, 0], [2300, '~']]), both('curveL', 'curveR', [[0, '='], [250, 1], [2000, 1], [2300, '~']])),
    { ev: [[0, 'pose', 'L:fist'], [0, 'pose', 'R:fist'], [300, 'fx', 'confetti'], [500, 'say', ['That calls for a little celebration.', 'Team’s complete.', 'Now that’s something.']]], end: 'confident', key: 600 }),
  celebrateFlip: A('Signature', 'Cap flip', 2400, {
    hy: [[0, '='], [180, '+10'], [420, -60, 'o'], [700, 0, 'i'], [900, '~', 'o']], sy: [[0, '='], [180, .92], [420, 1.06], [700, .94], [900, '~', 'back']],
    capY: [[0, '='], [200, '='], [650, -230, 'o'], [1120, 0, 'i'], [1220, -10, 'o'], [1320, 0, 'i']], capR: [[0, '='], [200, '='], [1120, 368, 'io'], [1800, 368], [2200, 360, 'io']],
    gy: [[0, '='], [300, -1, 'o'], [650, -1], [1120, .3, 'i'], [1300, '~']], pitch: [[0, '='], [400, -.2], [900, '~']],
    openL: [[0, '='], [300, 1.3], [1150, 1.3], [1300, .7]], openR: [[0, '='], [300, 1.3], [1150, 1.3], [1300, .7]],
    mTilt: [[0, '='], [1200, '='], [1400, 1.15, 'back']], mSmile: [[1200, '='], [1400, .5]], hr: [[0, '='], [1750, '='], [1850, '+4'], [1950, '-3'], [2100, '~']] },
    { ev: [[1150, 'fx', 'ticks'], [1300, 'say', ['Nailed it.', 'Okay, that was good.']]], end: 'smirk', key: 600, note: 'A full rotation, a crooked landing, a smirk. He doesn\'t fix it right away.' }),
  idea: A('Moment', 'I have an idea', 2100, {
    gx: [[0, '='], [200, -.7, 'o'], [520, -.7], [620, .15, 'io'], [760, .15], [860, -.5, 'io'], [1100, -.5], [1500, .3, 'o']], gy: [[0, '='], [200, -.85, 'o'], [1100, -.8], [1500, 0, 'o']],
    hr: [[0, '='], [300, '-4', 'io'], [1100, '-4'], [1260, '+2', 'back']], mSmile: [[0, '='], [200, .05], [1150, .05], [1350, .75, 'o']], mW: [[0, '='], [200, .6], [1150, .6], [1350, 1]], mTilt: [[0, '='], [1150, .3], [1450, .85]],
    openL: [[0, '='], [1100, .9], [1180, 1.35, 'o'], [1600, 1.15, 'io']], openR: [[0, '='], [1100, .9], [1180, 1.35, 'o'], [1600, 1.15, 'io']],
    browL: [[0, '='], [1100, 0], [1180, .6, 'o'], [1700, .3]], browR: [[0, '='], [1100, 0], [1180, .6, 'o'], [1700, .3]], hy: [[0, '='], [1120, '='], [1240, -16, 'back']],
    hR: [[0, 0], [1150, 0], [1320, 1, 'back']], hRx: [[0, 1260]], hRy: [[0, 620], [1150, 580], [1320, 440, 'back']], hRr: [[0, 15], [1320, 8]] },
    { ev: [[0, 'pose', 'R:point'], [1180, 'fx', 'ticks'], [1450, 'say', ['Hear me out.', 'What if…', 'I have a thought.', 'Can I suggest something?']]], end: 'smirk', key: 1500, note: 'The pause at 1.1s is the point: nothing moves for 80ms, then everything does.' }),
  connect: A('Moment', 'Making a connection', 2700, Object.assign({
    gx: [[0, '='], [150, -1, 'o'], [700, -1], [850, 1, 'io'], [1350, 1], [1500, .3, 'io']], yaw: [[0, '='], [200, .15], [700, .15], [900, -.2], [1350, -.2], [1550, '~']], hr: [[0, '='], [200, '-4'], [700, '-4'], [900, '+4'], [1350, '+4'], [1550, '~']],
    hL: [[0, 0], [1500, 0], [1650, 1, 'back'], [2300, 1], [2600, 0]], hR: [[0, 0], [1500, 0], [1650, 1, 'back'], [2300, 1], [2600, 0]],
    hLx: [[0, 280], [1650, 260], [2200, 540, 'io']], hRx: [[0, 1460], [1650, 1480], [2200, 1200, 'io']], hLy: [[0, 640]], hRy: [[0, 640]], hLr: [[0, 90]], hRr: [[0, -90]],
    mTilt: [[0, '='], [1550, '='], [1900, 1.1, 'o']], browR: [[0, '='], [1550, '='], [1800, .35], [2400, .2]] }, eyes([[0, '='], [790, '~'], [830, .15], [900, '~']])),
    { ev: [[0, 'pose', 'L:fist'], [0, 'pose', 'R:fist'], [1650, 'emit', 'pull'], [2000, 'say', ['You two should meet.', 'I think you’ll like this one.', 'Someone worth knowing.', 'This could work.']]], end: 'smirk', key: 2000 }),
  leaveItWithMe: A('Moment', 'Leave it with me', 1700, { hL: [[0, 0], [180, 1, 'back'], [700, 1], [900, 0, 'i']], hLx: [[0, 300], [180, 350, 'o'], [400, 372, 'io'], [620, 352, 'io']], hLy: [[0, 780], [180, 700, 'o'], [400, 672, 'io'], [620, 696, 'io']], hLr: [[0, -40], [400, -62], [620, -44]],
    capR: [[0, '='], [260, '='], [420, '-8', 'io'], [600, '+2', 'o'], [760, '~', 'io']], capY: [[0, '='], [280, '='], [420, '-14', 'o'], [640, '~', 'io']],
    knit: [[0, '='], [800, 5]], openL: [[0, '='], [800, .72]], openR: [[0, '='], [800, .72]], mSmile: [[0, '='], [800, .1]], mW: [[0, '='], [800, .65]], gx: [[0, '='], [800, .6]], gy: [[0, '='], [800, .3]],
    pitch: [[0, '='], [900, '='], [1060, .25, 'io'], [1250, .02, 'io'], [1400, 0]] }, { ev: [[0, 'pose', 'L:fist'], [950, 'say', ['On it.', 'Let me take a look.', 'Give me a second.', 'I’ll check.']]], end: 'focused', key: 1100 }),
  didntWork: A('Moment', 'Something didn’t work', 2700, {
    gx: [[0, '='], [350, '='], [520, -.8, 'o'], [1100, -.8], [1280, .3, 'io']], gy: [[0, '='], [350, '='], [520, .6], [1100, .6], [1280, 0]], pitch: [[0, '='], [350, '='], [600, .15], [1100, .15], [1300, 0]],
    mTilt: [[0, '='], [600, '='], [850, -.5, 'io'], [2000, -.2]], mSmile: [[0, '='], [600, '='], [850, .15]], mW: [[0, '='], [600, '='], [850, .7]], knit: [[0, '='], [600, '='], [850, -7]],
    hL: [[0, 0], [1350, 0], [1500, 1, 'back'], [2200, 1], [2500, 0]], hR: [[0, 0], [1350, 0], [1500, 1, 'back'], [2200, 1], [2500, 0]],
    hLx: [[0, 440], [1500, 400]], hLy: [[0, 820], [1500, 740, 'o']], hLr: [[0, -70]], hRx: [[0, 1300], [1500, 1340]], hRy: [[0, 800], [1500, 720, 'o']], hRr: [[0, 70]],
    hy: [[0, '='], [1350, '='], [1500, -12, 'o'], [1900, -12], [2100, '~']], hr: [[0, '='], [1350, '='], [1500, '+4'], [1700, '-3'], [1900, '~']], browL: [[0, '='], [1350, '='], [1500, .45], [2000, .2]], browR: [[0, '='], [1350, '='], [1500, .45], [2000, .2]] },
    { ev: [[0, 'pose', 'L:open'], [0, 'pose', 'R:open'], [700, 'fx', 'drop'], [1500, 'say', ['That didn’t work.', 'Something’s off.', 'Let’s try that again.']], [2400, 'fxoff', 'drop']], end: 'reassuring', key: 1600, note: 'Looks at the broken thing, not at you. The shrug owns it.' }),
  peek: A('Context', 'Peek into the empty space', 2400, { hy: [[0, 320], [500, 150, 'o'], [1500, 150], [1900, '~', 'back']], hr: [[0, 18], [500, 14], [1500, 14], [1900, '~']], op: [[0, 0], [120, 1]],
    gx: [[0, .2], [600, -1, 'io'], [1000, -1], [1300, 1, 'io'], [1500, 1], [1700, .3]], openL: [[0, 1.1], [1900, '~']], openR: [[0, 1.1], [1900, '~']] }, { ev: [[1800, 'say', ['Start with what you have.', 'Even half an idea works.', 'What are you thinking?']]], key: 800 }),
  lean: A('Context', 'Lean on the input', 1200, { hy: [[0, '='], [600, 40, 'io']], hr: [[0, '='], [600, -10, 'io']], hL: [[0, 0], [400, 0], [650, 1, 'o']], hLx: [[0, 700]], hLy: [[0, 940], [650, 905]], hLr: [[0, 90]],
    openL: [[0, '='], [600, .75]], openR: [[0, '='], [600, .75]], mSmile: [[0, '='], [600, .55]] }, { ev: [[0, 'pose', 'L:open']], hold: true }),
  chinRest: A('Idle', 'Chin on hands', 3600, Object.assign({ hL: [[0, 0], [450, 1, 'o'], [3100, 1], [3600, 0, 'i']], hR: [[0, 0], [450, 1, 'o'], [3100, 1], [3600, 0, 'i']],
    hLx: [[0, 880]], hLy: [[0, 990], [450, 905]], hLr: [[0, 20]], hRx: [[0, 1000]], hRy: [[0, 980], [450, 895]], hRr: [[0, -20]],
    hy: [[0, '='], [450, 18, 'io'], [3100, 18], [3600, '~', 'io']], hr: [[0, '='], [450, -5, 'io'], [3100, -5], [3600, '~', 'io']], mSmile: [[0, '='], [450, .4]], gx: [[0, '='], [450, .2], [2000, .2], [2200, -.3, 'io'], [3000, -.3], [3300, '~']] }, eyes([[0, '='], [450, .7], [3100, .7], [3500, '~']])),
    { ev: [[0, 'pose', 'L:fist'], [0, 'pose', 'R:fist']] }),
  moveAside: A('Context', 'Step aside', 1400, { pitch: [[0, '='], [160, .22, 'io'], [360, 0, 'io']], hx: [[0, '='], [450, '='], [1100, 150, 'io']], sx: [[0, '='], [450, '='], [1100, .82, 'io']], sy: [[0, '='], [450, '='], [1100, .82, 'io']], hr: [[0, '='], [450, '='], [1100, 6]],
    openL: [[0, '='], [1100, .7]], openR: [[0, '='], [1100, .7]], mSmile: [[0, '='], [400, .45]] }, { ev: [[200, 'say', ['All yours.', 'Fair enough.', 'I’ll be here.']]], hold: true, note: 'Never offended. A nod, then he makes room.' }),
  wave: A('Gesture', 'Wave hello', 1700, { hR: [[0, 0], [200, 1, 'back'], [1400, 1], [1700, 0, 'i']], hRx: [[0, 1290]], hRy: [[0, 800], [200, 520, 'o']], hRr: [[0, 0], [200, -10], [400, 22, 'io'], [600, -10, 'io'], [800, 22, 'io'], [1000, -10, 'io'], [1200, 10, 'io']],
    mSmile: [[0, '='], [300, .85, 'o']], browL: [[0, '='], [200, .35], [1200, .15]], browR: [[0, '='], [200, .35], [1200, .15]], hr: [[0, '='], [300, '-4', 'back']] }, { ev: [[0, 'pose', 'R:open'], [300, 'say', ['Hey.', 'Hi. I’m Jr.']]] }),
  surprise: A('Reaction', 'Surprise', 900, { hy: [[0, '='], [100, '+6'], [260, -22, 'o'], [600, '~', 'back']], sy: [[0, '='], [100, .95], [260, 1.07], [600, '~']], sx: [[0, '='], [260, .96], [600, '~']],
    openL: [[0, '='], [200, 1.5, 'o'], [900, 1.3]], openR: [[0, '='], [200, 1.5, 'o'], [900, 1.3]], browL: [[0, '='], [200, .9, 'o']], browR: [[0, '='], [200, .9, 'o']], pupil: [[0, '='], [200, .8]], mOpen: [[0, '='], [200, .7, 'o'], [900, .5]], mW: [[0, '='], [200, .45]] }, { ev: [[200, 'fx', 'ticks']] }),
  sideEye: A('Signature', 'Side-eye pause', 1800, { gx: [[0, '='], [500, 1, 'soft'], [1500, 1], [1800, '~', 'io']], openL: [[0, '='], [500, .6]], openR: [[0, '='], [500, .6]], browR: [[0, '='], [1000, '='], [1100, .55, 'o'], [1600, .4]],
    mTilt: [[0, '='], [1000, '='], [1150, 1.2, 'back']], mSmile: [[0, '='], [1000, '='], [1150, .35]] }, { note: 'The 500ms hold before the smirk is the joke.' }),
  wink: A('Gesture', 'Wink', 750, { openR: [[0, '='], [120, 0, 'i'], [450, 0], [650, '~', 'o']], curveR: [[0, '='], [120, .5], [450, .5], [650, '~']], mTilt: [[0, '='], [150, 1.1]], hr: [[0, '='], [150, '+4', 'back'], [650, '~']] }),
  shrug: A('Gesture', 'Shrug', 1400, { hL: [[0, 0], [200, 1, 'back'], [1000, 1], [1300, 0]], hR: [[0, 0], [200, 1, 'back'], [1000, 1], [1300, 0]], hLx: [[0, 440], [200, 400]], hLy: [[0, 820], [200, 740, 'o']], hLr: [[0, -70]], hRx: [[0, 1300], [200, 1340]], hRy: [[0, 800], [200, 720, 'o']], hRr: [[0, 70]],
    hy: [[0, '='], [200, -12, 'o'], [700, -12], [1000, '~']], mTilt: [[0, '='], [200, -.4]], browL: [[0, '='], [200, .5], [900, '~']], browR: [[0, '='], [200, .5], [900, '~']] }, { ev: [[0, 'pose', 'L:open'], [0, 'pose', 'R:open']] }),
  dramatic: A('Signature', 'Dramatic gasp (deadpan)', 2000, { openL: [[0, '='], [150, 1.5, 'o'], [900, 1.5], [940, .55, 'step']], openR: [[0, '='], [150, 1.5, 'o'], [900, 1.5], [940, .55, 'step']],
    mOpen: [[0, '='], [150, .9, 'o'], [900, .9], [940, 0, 'step']], mW: [[0, '='], [150, .4], [900, .4], [940, .8, 'step']], mSmile: [[0, '='], [940, '='], [1400, '='], [1550, .3]], mTilt: [[0, '='], [1400, '='], [1550, 1.1, 'back']],
    hr: [[0, '='], [150, '-10', 'o'], [900, '-10'], [1100, '~', 'io']], gx: [[0, '='], [940, '='], [1300, 1, 'soft'], [1800, 1], [2000, '~']], browL: [[0, '='], [150, 1], [900, 1], [940, 0, 'step']], browR: [[0, '='], [150, 1], [900, 1], [940, 0, 'step']],
    hR: [[0, 0], [150, 1, 'back'], [900, 1], [1000, 0, 'i']], hRx: [[0, 1180]], hRy: [[0, 760], [150, 700]], hRr: [[0, -30]] }, { ev: [[0, 'pose', 'R:open'], [1500, 'say', ['Kidding.', 'Anyway.']]], note: 'Over-the-top for 900ms, then an instant deadpan. Comedic timing lives in the cut.' }),
  entrance: A('Context', 'Entrance', 700, { op: [[0, 0], [120, 1]], sx: [[0, .3], [380, 1.06, 'o'], [560, .98], [700, '~']], sy: [[0, .3], [380, 1.06, 'o'], [560, .98], [700, '~']], hy: [[0, 60], [380, -8, 'o'], [700, '~']],
    openL: [[0, 0], [400, 0], [520, '~', 'o']], openR: [[0, 0], [400, 0], [520, '~', 'o']] }),
  exit: A('Context', 'Exit', 460, { sx: [[0, '='], [120, 1.05], [460, .2, 'i']], sy: [[0, '='], [120, 1.05], [460, .2, 'i']], op: [[0, '='], [300, 1], [460, 0]] }, { hold: true }),
  hang: A('Context', 'Hang from a notification', 2400, { hL: [[0, 1]], hR: [[0, 1]], hLx: [[0, 720]], hLy: [[0, 150]], hLr: [[0, 0]], hRx: [[0, 1030]], hRy: [[0, 140]], hRr: [[0, 0]],
    hr: [[0, 0], [600, 4, 'io'], [1200, 0, 'io'], [1800, -4, 'io'], [2400, 0, 'io']], gx: [[0, -.2], [1000, -.2], [1300, .4, 'io'], [2400, .4]], gy: [[0, -.7], [1000, -.7], [1300, 0, 'io']] }, { ev: [[0, 'pose', 'L:open'], [0, 'pose', 'R:open']], loopable: true }),
  push: A('Context', 'Push a button', 1100, { hR: [[0, 0], [200, 1, 'o'], [900, 1], [1100, 0]], hRx: [[0, 1280], [200, 1280], [450, 1350, 'i'], [600, 1310, 'o']], hRy: [[0, 700]], hRr: [[0, 90]], gx: [[0, '='], [150, 1]], hr: [[0, '='], [450, '+4', 'o'], [800, '~']] }, { ev: [[0, 'pose', 'R:point'], [450, 'emit', 'press']] }),
  holdBrief: A('Context', 'Holding a brief', 2200, { hR: [[0, 0], [300, 1, 'back']], hRx: [[0, 1300]], hRy: [[0, 760], [300, 640, 'o']], hRr: [[0, -8]], gx: [[0, '='], [400, 1], [1400, 1], [1700, .3, 'io']], gy: [[0, '='], [400, .4], [1400, .4], [1700, 0]], mTilt: [[0, '='], [1700, '='], [1900, 1, 'back']] },
    { ev: [[0, 'pose', 'R:open'], [0, 'prop', 'brief']], hold: true }),
  reading: A('Thinking', 'Reading', 3000, { gx: [[0, -.6], [700, .6, 'lin'], [820, -.6, 'io'], [1520, .6, 'lin'], [1640, -.6, 'io'], [2340, .6, 'lin'], [2500, -.6, 'io'], [3000, -.6]], gy: [[0, .5], [800, .6], [1600, .7], [2400, .8], [2600, .5]] }, { loopable: true }),
  processing: A('Thinking', 'Processing', 2400, { gx: [[0, .6], [600, .9, 'io'], [1200, .4, 'io'], [1800, .8, 'io'], [2400, .6, 'io']], gy: [[0, -.7], [600, -.5, 'io'], [1200, -.9, 'io'], [1800, -.6, 'io'], [2400, -.7, 'io']], hr: [[0, 0], [1200, -2, 'io'], [2400, 0, 'io']] }, { loopable: true, note: 'Instead of a spinner: he looks for it. No fake progress.' }),
  sigh: A('Reaction', 'Relieved sigh', 1800, Object.assign({ sy: [[0, '='], [500, 1.05, 'soft'], [1300, .96, 'soft'], [1800, '~', 'io']], hy: [[0, '='], [500, -8, 'soft'], [1300, 8, 'soft'], [1800, '~']], mOpen: [[0, '='], [500, 0], [700, .15], [1300, 0]] }, eyes([[0, '='], [500, .1], [1300, .1], [1700, '~']]))),
  skepticalSquint: A('Reaction', 'Skeptical squint', 1300, { openR: [[0, '='], [300, .38, 'o'], [1000, .38], [1300, '~']], browL: [[0, '='], [300, .6], [1000, .6], [1300, '~']], mTilt: [[0, '='], [300, .8]], mSmile: [[0, '='], [300, -.1]], hr: [[0, '='], [300, '-5', 'o'], [1000, '-5'], [1300, '~']] })
};

/* ---------- 7. Level of detail: optically adjusted, not scaled ---------- */
function lodFor(size, frameW) {
  const upp = frameW / size;
  return {
    upp, sw: Math.max(30, upp * (size <= 40 ? .95 : 1.4)), fw: Math.max(21, upp * (size <= 40 ? 1 : 1.4)), pr: Math.max(32, upp * 1.35), hw: Math.max(20, upp * 1.2),
    lidK: size <= 20 ? .72 : size <= 32 ? .84 : size <= 64 ? .94 : 1, hook: size >= 48, patch: size >= 20, ear: size >= 20,
    mK: size <= 24 ? 1.18 : 1, hands: size >= 48, fx: size >= 64, gazeK: size <= 32 ? .6 : 1
  };
}

/* ---------- 8. Rig ---------- */
const IO = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(es => es.forEach(e => { if (e.target._rig) e.target._rig.visible = e.isIntersecting; })) : null;

class Rig {
  constructor(opts) {
    this.o = Object.assign({ size: 160, frame: 'auto', theme: 'light', hands: true, intensity: 'normal' }, opts || {});
    this.cur = Object.assign({}, P0); this.vel = {}; for (const k in P0) this.vel[k] = 0;
    this.tgt = Object.assign({}, P0); this.disc = Object.assign({}, D0); this.actDisc = {};
    this.expr = 'neutral'; this.act = null; this.offset = null; this.look = null;
    this.lagR = 0; this.lagRv = 0; this.lagY = 0; this.lagYv = 0;
    this.parts = []; this.fxOn = new Set(); this.fxT = {}; this.visible = true; this.dirty = true; this.onEvent = null;
    this.build(); this.setSize(this.o.size); this.setEmotion(this.o.emotion || 'neutral', true);
    this._tick = d => this.tick(d); Clock.subs.add(this._tick);
    if (IO) { this.svg._rig = this; IO.observe(this.svg); }
  }
  build() {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'jr-svg'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Jr.');
    svg.style.overflow = 'visible';
    const e = GEO.ear;
    svg.innerHTML = `<g class="r"><g class="kl" fill="none" stroke="#fff" stroke-linejoin="round" stroke-linecap="round" display="none"><g class="klh"><path d="${GEO.head}"/><circle cx="${e.cx}" cy="${e.cy}" r="${e.r}"/><g class="klc"><path d="${GEO.cap}"/></g></g></g>
<g class="h"><path class="head" d="${GEO.head}" fill="#fff" stroke="#000" stroke-linejoin="round"/>
<g class="face" stroke="#000" stroke-linecap="round" stroke-linejoin="round"><g class="eL"><path class="lid" fill="none"/><path class="pu" fill="#000" stroke="none"/></g><g class="eR"><path class="lid" fill="none"/><path class="pu" fill="#000" stroke="none"/></g><path class="mo"/></g>
<g class="c"><path class="cap" d="${GEO.cap}" fill="#000" stroke="#000" stroke-linejoin="round"/><path class="patch" d="${GEO.patch}" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/></g>
<g class="ear"><circle cx="${e.cx}" cy="${e.cy}" r="${e.r - 4}" fill="#fff"/><path fill="none" stroke="#000" stroke-linecap="round"/></g>
<g class="ear2" opacity="0"><circle fill="#fff"/><path fill="none" stroke="#000" stroke-linecap="round"/></g>
<g class="fxh" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round"></g></g>
<g class="vw" display="none" stroke-linecap="round" stroke-linejoin="round"><g class="vwk" display="none"></g><g class="vwv"></g></g>
<g class="hands"><g class="hl"></g><g class="hr"></g></g></g><g class="cf"></g>`;
    this.svg = svg;
    const q = s => svg.querySelector(s);
    Object.assign(this, { $r: q('.r'), $kl: q('.kl'), $klh: q('.klh'), $klc: q('.klc'), $h: q('.h'), $head: q('.head'), $c: q('.c'), $patch: q('.patch'), $ear: q('.ear'), $ear2: q('.ear2'), $face: q('.face'),
      $eL: q('.eL'), $eR: q('.eR'), $mo: q('.mo'), $fxh: q('.fxh'), $hands: q('.hands'), $vw: q('.vw'), $vwk: q('.vwk'), $vwv: q('.vwv'), $hl: q('.hl'), $hr: q('.hr'), $cf: q('.cf') });
    this.$lids = [this.$eL.querySelector('.lid'), this.$eR.querySelector('.lid')]; this.$pus = [this.$eL.querySelector('.pu'), this.$eR.querySelector('.pu')];
    // ear arc
    const r = e.r, p = a => [e.cx + r * Math.cos(a * Math.PI / 180), e.cy + r * Math.sin(a * Math.PI / 180)];
    const s = p(e.a0), t = p(e.a1);
    this.$ear.querySelector('path').setAttribute('d', `M${f1(s[0])},${f1(s[1])}A${r},${r} 0 1 0 ${f1(t[0])},${f1(t[1])}`);
    const e2 = GEO.ear2, q2 = a => [e2.cx + e2.r * Math.cos(a * Math.PI / 180), e2.cy + e2.r * Math.sin(a * Math.PI / 180)];
    const s2 = q2(228), t2 = q2(150);
    this.$ear2.querySelector('circle').setAttribute('cx', e2.cx); this.$ear2.querySelector('circle').setAttribute('cy', e2.cy); this.$ear2.querySelector('circle').setAttribute('r', e2.r - 4);
    this.$ear2.querySelector('path').setAttribute('d', `M${f1(s2[0])},${f1(s2[1])}A${e2.r},${e2.r} 0 1 1 ${f1(t2[0])},${f1(t2[1])}`);
    this.handPose = { L: '', R: '', prop: '' };
  }
  setSize(size) {
    this.o.size = size;
    const fr = (this.o.frame === 'auto' ? (size <= 64 ? 'tight' : 'stage') : this.o.frame);
    const vb = FRAMES[fr]; this.vb = vb;
    this.svg.setAttribute('viewBox', vb.join(' ')); this.svg.setAttribute('width', size); this.svg.setAttribute('height', size);
    const L = this.L = lodFor(size, vb[2]);
    this.$head.setAttribute('stroke-width', f1(L.sw)); this.$c.querySelector('.cap').setAttribute('stroke-width', f1(L.sw * .5));
    this.$ear.querySelector('path').setAttribute('stroke-width', f1(L.sw * .92)); this.$ear2.querySelector('path').setAttribute('stroke-width', f1(L.sw * .92));
    this.$face.setAttribute('stroke-width', f1(L.fw)); this.$fxh.setAttribute('stroke-width', f1(L.fw * .85));
    this.$patch.style.display = L.patch ? '' : 'none'; this.$ear.style.display = L.ear ? '' : 'none';
    this.setTheme(this.o.theme); this.handPose = { L: '', R: '', prop: '' }; this.dirty = true; this.render();
  }
  setTheme(theme) {
    this.o.theme = theme; const on = theme === 'dark';
    this.$kl.setAttribute('display', on && !this.view ? '' : 'none'); this.$vwk.setAttribute('display', on ? '' : 'none');
    const kw = Math.max(16, this.L.upp * 1.6); this.$kl.setAttribute('stroke-width', f1(this.L.sw + kw * 2)); this.$vwk.setAttribute('stroke-width', f1((26 + kw * 2) / 3.5));
    this.dirty = true;
  }
  setIntensity(i) { this.o.intensity = i; this.setEmotion(this.expr); }
  setEmotion(name, snap) {
    const x = EXPRESSIONS[name] || EXPRESSIONS.neutral; this.expr = EXPRESSIONS[name] ? name : 'neutral';
    const I = INTENSITY[this.o.intensity] || 1;
    const t = Object.assign({}, P0);
    for (const k in x.p) t[k] = INT_KEYS.includes(k) ? P0[k] + (x.p[k] - P0[k]) * I : x.p[k];
    this.base = t; this.disc = Object.assign({}, D0, x.d || {});
    this.fxOn = new Set(x.fx ? [x.fx] : []); this.fxT = {}; this.fxOn.forEach(n => this.fxT[n] = Clock.t);
    if (snap || Clock.reduced) { this.computeTarget(); Object.assign(this.cur, this.tgt); for (const k in this.vel) this.vel[k] = 0; this.lagR = this.cur.hr; this.lagY = this.cur.hy; }
    this.dirty = true;
  }
  computeTarget() {
    const t = this.tgt; Object.assign(t, this.base);
    if (this.offset) for (const k in this.offset) t[k] = this.offset[k];
    if (this.look && Clock.t < this.look.until) { t.gx = this.look.gx; t.gy = this.look.gy; if (this.look.hr != null) t.hr += this.look.hr; } else this.look = null;
  }
  setOffset(o) { this.offset = o; this.dirty = true; }
  lookAt(gx, gy, ms, hr) { this.look = { gx: clamp(gx, -1, 1), gy: clamp(gy, -1, 1), until: Clock.t + (ms || 1200), hr }; this.dirty = true; }
  play(name, opts) {
    const def = typeof name === 'string' ? ACTIONS[name] : name; if (!def) return;
    opts = opts || {};
    this.act = { def, name, t: 0, start: Object.assign({}, this.cur), loop: !!opts.loop, fired: new Set(), onDone: opts.onDone };
    this.actDisc = {}; this.dirty = true;
  }
  stop() { if (this.act) this.finish(true); }
  get busy() { return !!(this.act && !(this.act.def.hold && this.act.t >= this.act.def.dur)); }
  valOf(v, k, s) {
    if (typeof v === 'string') { if (v === '=') return s[k]; if (v === '~') return this.tgt[k]; return s[k] + parseFloat(v); }
    return v;
  }
  evalAction(dt) {
    const a = this.act, def = a.def;
    if (Clock.reduced) { if (a.t === 0) this.fireEvents(def.dur, true); }
    a.t += dt;
    const t = Clock.reduced ? (def.key != null ? def.key : def.dur * .5) : Math.min(a.t, def.dur);
    if (!Clock.reduced) this.fireEvents(t);
    const out = {}, I = INTENSITY[this.o.intensity] || 1;
    for (const k in def.tracks) {
      let fr = def.tracks[k]; if (fr[0][0] > 0) fr = [[0, '=']].concat(fr);
      let v;
      if (t >= fr[fr.length - 1][0]) v = this.valOf(fr[fr.length - 1][1], k, a.start);
      else for (let i = 0; i < fr.length - 1; i++) {
        if (t >= fr[i][0] && t < fr[i + 1][0]) {
          const u = (t - fr[i][0]) / (fr[i + 1][0] - fr[i][0]); const ez = E[fr[i + 1][2] || 'io'] || E.io;
          v = lerp(this.valOf(fr[i][1], k, a.start), this.valOf(fr[i + 1][1], k, a.start), ez(u)); break;
        }
      }
      if (I !== 1 && INT_KEYS.includes(k)) v = a.start[k] + (v - a.start[k]) * I;
      out[k] = v;
    }
    if (a.t >= def.dur && !(def.hold)) {
      if (a.loop) { a.t = 0; a.fired = new Set(); a.start = Object.assign({}, this.cur, out); }
      else if (!Clock.reduced || a.t >= def.dur) { this.finish(); }
    }
    return out;
  }
  fireEvents(t, all) {
    const a = this.act; (a.def.ev || []).forEach((e, i) => {
      if (a.fired.has(i) || (!all && e[0] > t)) return; a.fired.add(i);
      const [, type, arg] = e;
      if (type === 'pose') { const [s, p] = arg.split(':'); this.actDisc['h' + s + 'p'] = p; }
      else if (type === 'prop') this.actDisc.prop = arg;
      else if (type === 'fx') { if (arg === 'confetti') { if (!Clock.reduced) this.confetti(); } else { this.fxOn.add(arg); this.fxT[arg] = Clock.t; } }
      else if (type === 'fxoff') this.fxOn.delete(arg);
      else if (type === 'view') this.setView(arg);
      if (this.onEvent) this.onEvent(type, arg, a.name);
    });
  }
  finish(silent) {
    const a = this.act; this.act = null; this.actDisc = {}; if (this.view && !a.def.keepView) this.setView(null);
    ['capR', 'hr'].forEach(k => { const w = ((this.cur[k] + 180) % 360 + 360) % 360 - 180; if (Math.abs(w - this.cur[k]) > 1) { if (k === 'hr') this.lagR = w; this.cur[k] = w; } });
    (a.def.ev || []).forEach(e => { if (e[1] === 'fx' && e[2] !== 'confetti' && !(EXPRESSIONS[this.expr].fx === e[2])) this.fxOn.delete(e[2]); });
    if (!silent && a.def.end && this.autoEnd !== false) this.setEmotion(a.def.end);
    if (a.onDone && !silent) a.onDone();
    if (this.onEvent && !silent) this.onEvent('done', a.name, a.name);
    this.dirty = true;
  }
  /* Swap to one of Hadar's drawn views (or null for the live rig). Below 48px the live rig stays: it has the optical LOD. */
  setView(name) {
    const v = name && this.o.size >= 48 && VIEWS[name] ? name : null;
    if (v === (this.view || null)) return; this.view = v;
    if (v) { this.$vwv.innerHTML = VIEWS[v]; this.$vwk.innerHTML = VIEWS[v].replace(/<path /g, '<path fill="#fff" stroke="#fff" stroke-width="inherit" '); }
    this.$vw.setAttribute('display', v ? '' : 'none'); this.$h.setAttribute('display', v ? 'none' : '');
    this.setTheme(this.o.theme); this.dirty = true;
  }
  confetti() {
    const shapes = ['r', 'w', 's', 'c', 'r', 'w'];
    for (let i = 0; i < 22; i++) this.parts.push({ x: 870 + rnd(-60, 60), y: 260, vx: rnd(-650, 650), vy: rnd(-1250, -500), r: rnd(0, 360), vr: rnd(-500, 500), s: shapes[i % shapes.length], life: 0, max: rnd(1.5, 2.2) });
  }
  tick(dtMs) {
    if (!this.visible || !this.svg.isConnected) return;
    const dt = Math.min(dtMs, 40) / 1000;
    this.computeTarget();
    const over = this.act ? this.evalAction(dtMs) : null;
    let moving = !!over || this.parts.length > 0 || this.fxOn.size > 0;
    for (const k in P0) {
      if (over && k in over) { const v = over[k]; this.vel[k] = dt > 0 ? (v - this.cur[k]) / dt : 0; this.cur[k] = v; continue; }
      const x = this.cur[k], g = this.tgt[k];
      if (Clock.reduced) { if (x !== g) { this.cur[k] = g; moving = true; } this.vel[k] = 0; continue; }
      const [K, C] = CH[k]; let v = this.vel[k];
      const acc = K * (g - x) - C * v; v += acc * dt; const nx = x + v * dt;
      if (Math.abs(g - nx) < 1e-4 && Math.abs(v) < 1e-3) { this.cur[k] = g; this.vel[k] = 0; } else { this.cur[k] = nx; this.vel[k] = v; moving = true; }
    }
    // secondary motion: cap inertia (underdamped lag of head rotation and lift)
    if (!Clock.reduced) {
      let a = 95 * (this.cur.hr - this.lagR) - 9 * this.lagRv; this.lagRv += a * dt; this.lagR += this.lagRv * dt;
      a = 120 * (this.cur.hy - this.lagY) - 11 * this.lagYv; this.lagYv += a * dt; this.lagY += this.lagYv * dt;
      if (Math.abs(this.lagR - this.cur.hr) > .01 || Math.abs(this.lagRv) > .01 || Math.abs(this.lagY - this.cur.hy) > .05) moving = true;
    } else { this.lagR = this.cur.hr; this.lagY = this.cur.hy; }
    if (this.parts.length) this.stepParts(dt);
    if (moving || this.dirty) { this.render(); this.dirty = false; }
  }
  stepParts(dt) {
    this.parts.forEach(p => { p.vy += 2100 * dt; p.vx *= .985; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.life += dt; });
    this.parts = this.parts.filter(p => p.life < p.max);
    const w = f1(this.L.fw * .7);
    this.$cf.innerHTML = this.parts.map(p => {
      const o = f1(clamp((p.max - p.life) / .4, 0, 1)), tr = `translate(${f1(p.x)} ${f1(p.y)}) rotate(${f1(p.r)})`;
      if (p.s === 'r') return `<rect transform="${tr}" x="-14" y="-8" width="28" height="16" fill="#000" opacity="${o}"/>`;
      if (p.s === 'w') return `<rect transform="${tr}" x="-14" y="-8" width="28" height="16" fill="#fff" stroke="#000" stroke-width="${w}" opacity="${o}"/>`;
      if (p.s === 'c') return `<circle transform="${tr}" r="12" fill="#fff" stroke="#000" stroke-width="${w}" opacity="${o}"/>`;
      return `<path transform="${tr}" d="M-22,0q11,-14 22,0t22,0" fill="none" stroke="#000" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
    }).join('');
  }
  render() {
    const c = this.cur, L = this.L, [px, py] = GEO.pivot, [bx, by] = GEO.base;
    const disc = Object.assign({}, this.disc, this.actDisc);
    this.$r.setAttribute('transform', `translate(${f1(c.hx)} ${f1(c.hy)}) translate(${bx} ${by}) scale(${c.sx.toFixed(3)} ${c.sy.toFixed(3)}) translate(${-bx} ${-by})`);
    this.$r.setAttribute('opacity', clamp(c.op, 0, 1).toFixed(2));
    const hT = `rotate(${f1(c.hr)} ${px} ${py})`; this.$h.setAttribute('transform', hT); this.$klh.setAttribute('transform', hT); if (this.view) this.$vw.setAttribute('transform', hT + ' ' + VIEW_T);
    const capRel = (this.lagR - c.hr) * .55, capYRel = (this.lagY - c.hy) * .32;
    const cT = `translate(${f1(c.capX)} ${f1(c.capY + capYRel)}) rotate(${f1(c.capR + capRel)} ${GEO.capPivot[0]} ${GEO.capPivot[1]})`;
    this.$c.setAttribute('transform', cT); this.$klc.setAttribute('transform', cT);
    this.$patch.setAttribute('transform', `translate(${f1(-c.yaw * 60)} 0)`);
    this.$ear.setAttribute('transform', `translate(${f1(-c.yaw * 38)} ${f1(-c.pitch * 14)}) rotate(${f1(c.ear)} ${GEO.ear.cx} ${GEO.ear.cy})`);
    this.$ear.setAttribute('opacity', f1(clamp(1 - (c.yaw - .7) * 3, 0, 1)));
    this.$ear2.setAttribute('opacity', f1(clamp((c.yaw - .55) / .3, 0, 1)));
    this.eye(0, GEO.eyeL, 'L'); this.eye(1, GEO.eyeR, 'R'); this.mouth();
    this.fx(); this.hands(disc);
  }
  eye(i, Eg, s) {
    const c = this.cur, L = this.L, open = c['open' + s], brow = c['brow' + s], curve = c['curve' + s];
    let dx, op = 1;
    if (s === 'L') dx = c.yaw > 0 ? -c.yaw * 95 : -c.yaw * 150;
    else { dx = c.yaw > 0 ? -c.yaw * 95 : -c.yaw * 120; op = clamp((c.yaw + .85) / .3, 0, 1); }
    const ang = Eg.ang + c['tilt' + s] + (s === 'L' ? 1 : -1) * c.knit;
    const g = i ? this.$eR : this.$eL;
    g.setAttribute('transform', `translate(${f1(Eg.cx + dx)} ${f1(Eg.cy + c.pitch * 40)}) rotate(${f1(ang)})`); g.setAttribute('opacity', op.toFixed(2));
    const h = Eg.len / 2 * L.lidK, lidY = -brow * 28 - Math.max(0, open - 1) * 20;
    const hook = L.hook ? 18 * (1 - Math.min(1, Math.abs(curve))) * clamp(open * 2, 0, 1) : 0;
    this.$lids[i].setAttribute('d', `M${f1(-h)},${f1(lidY)}Q0,${f1(lidY - curve * 36)} ${f1(h)},${f1(lidY)}` + (hook > 1 ? `L${f1(h - 3)},${f1(lidY + hook)}` : ''));
    const pu = this.$pus[i], r = L.pr * c.pupil;
    if (open < .08) { pu.setAttribute('display', 'none'); return; }
    pu.setAttribute('display', '');
    const gx = clamp(c.gx, -1, 1) * L.gazeK + (1 - L.gazeK) * .55;
    const x = lerp(-h + r * .9, h - r * 1.05, (gx + 1) / 2);
    // half-disc hanging flush under the lid (Hadar's turnaround); wide-open eyes round out and drop a little
    const wide = Math.max(0, open - 1), y0 = lidY + 2 + wide * 22 + c.gy * 6 * L.gazeK, d = r * 1.85 * clamp(open, 0, 1), u = r * 1.85 * Math.min(1, wide * 1.6);
    pu.setAttribute('d', `M${f1(x - r)},${f1(y0)}C${f1(x - r)},${f1(y0 + d)} ${f1(x + r)},${f1(y0 + d)} ${f1(x + r)},${f1(y0)}` + (u > 1 ? `C${f1(x + r)},${f1(y0 - u)} ${f1(x - r)},${f1(y0 - u)} ${f1(x - r)},${f1(y0)}` : '') + 'Z');
  }
  mouth() {
    const c = this.cur, M = GEO.mouth, L = this.L;
    const dx = c.yaw > 0 ? -c.yaw * 150 : -c.yaw * 110;
    const w = M.w * c.mW * L.mK, h = w / 2, yl = c.mTilt * 8, yr = -c.mTilt * 24, cx = -8 + c.mTilt * 10;
    const mid = (yl + yr) / 2, low = mid + c.mSmile * 36 + c.mOpen * 58, up = lerp(mid + c.mSmile * 36, mid + c.mSmile * 9 - c.mOpen * 6, Math.min(1, c.mOpen * 5));
    this.$mo.setAttribute('transform', `translate(${f1(M.cx + dx + c.mX)} ${f1(M.cy + c.pitch * 45 + c.mY)}) rotate(${M.ang})`);
    this.$mo.setAttribute('d', `M${f1(-h)},${f1(yl)}Q${f1(cx)},${f1(low)} ${f1(h)},${f1(yr)}Q${f1(cx)},${f1(up)} ${f1(-h)},${f1(yl)}Z`);
    this.$mo.setAttribute('fill', c.mOpen > .02 ? '#000' : 'none');
  }
  fx() {
    if (!this.L.fx) { this.$fxh.innerHTML = ''; return; }
    let s = '';
    const t = Clock.t;
    if (this.fxOn.has('dots')) {
      const n = Clock.reduced ? 3 : Math.floor((t / 380) % 4);
      [[1236, 262, 13], [1276, 214, 17], [1318, 160, 22]].forEach((d, i) => { if (i < n) s += `<circle cx="${d[0]}" cy="${d[1]}" r="${d[2]}" fill="#000" stroke="none"/>`; });
    }
    if (this.fxOn.has('ticks')) {
      const k = Clock.reduced ? 1 : clamp((t - (this.fxT.ticks || 0)) / 220, 0, 1), e = E.back(k);
      [-68, -38, -8].forEach(a => { const r0 = 40 + 0 * e, r1 = 40 + 48 * e, ar = a * Math.PI / 180; s += `<path d="M${f1(1215 + r0 * Math.cos(ar))},${f1(300 + r0 * Math.sin(ar))}L${f1(1215 + r1 * Math.cos(ar))},${f1(300 + r1 * Math.sin(ar))}"/>`; });
    }
    if (this.fxOn.has('drop')) {
      const y = Clock.reduced ? 0 : ((t - (this.fxT.drop || 0)) % 2400) / 2400 * 26;
      s += `<path transform="translate(1190 ${f1(318 + y)})" fill="#fff" d="M0,-38C12,-18 24,-4 24,10A24,24 0 1 1 -24,10C-24,-4 -12,-18 0,-38Z"/>`;
    }
    if (s !== this._fxs) { this.$fxh.innerHTML = s; this._fxs = s; }
  }
  hands(disc) {
    const c = this.cur, show = this.o.hands && this.L.hands && G.JR.config.hands;
    this.$hands.setAttribute('display', show ? '' : 'none'); if (!show) return;
    [['L', this.$hl, -1], ['R', this.$hr, 1]].forEach(([s, g, m]) => {
      const vis = clamp(c['h' + s], 0, 1.2);
      if (vis < .01) { g.setAttribute('display', 'none'); return; }
      g.setAttribute('display', '');
      const pose = disc['h' + s + 'p'] || 'open', prop = s === 'R' ? (disc.prop || '') : '';
      if (this.handPose[s] !== pose + prop) { g.innerHTML = handSVG(pose, this.L.hw, prop); this.handPose[s] = pose + prop; }
      const sc = vis * 1.45;
      g.setAttribute('transform', `translate(${f1(c['h' + s + 'x'])} ${f1(c['h' + s + 'y'])}) rotate(${f1(c['h' + s + 'r'])}) scale(${(m * sc).toFixed(3)} ${sc.toFixed(3)})`);
      g.setAttribute('opacity', clamp(vis * 3, 0, 1).toFixed(2));
    });
  }
  toSVG() {
    const s = this.svg.cloneNode(true); s.removeAttribute('style'); s.setAttribute('xmlns', NS);
    s.querySelectorAll('[display="none"]').forEach(n => n.remove());
    return s.outerHTML;
  }
  destroy() { Clock.subs.delete(this._tick); if (IO) IO.unobserve(this.svg); this.svg.remove(); }
}

function handSVG(pose, hw, prop) {
  const P = POSES[pose] || POSES.open; let o = '', f = '';
  P.p.forEach(q => {
    if (q[0] === 'e') { o += `<ellipse cx="${q[1]}" cy="${q[2]}" rx="${q[3]}" ry="${q[4]}" fill="#000" stroke="#000" stroke-width="${f1(hw * 2)}"/>`; f += `<ellipse cx="${q[1]}" cy="${q[2]}" rx="${q[3]}" ry="${q[4]}" fill="#fff"/>`; }
    else { const d = `M${q[1]},${q[2]}L${q[3]},${q[4]}`; o += `<path d="${d}" stroke="#000" stroke-width="${f1(q[5] * 2 + hw * 2)}" stroke-linecap="round"/>`; f += `<path d="${d}" stroke="#fff" stroke-width="${q[5] * 2}" stroke-linecap="round"/>`; }
  });
  const d = P.d.map(x => `<path d="${x}" fill="none" stroke="#000" stroke-width="${f1(hw * .9)}" stroke-linecap="round"/>`).join('');
  let pr = '';
  if (prop === 'brief') pr = `<g transform="translate(-20 -40) rotate(-6)"><rect x="-80" y="-190" width="160" height="210" rx="10" fill="#fff" stroke="#000" stroke-width="${f1(hw)}"/><path d="M-50,-150H30M-50,-115H50M-50,-80H40M-50,-45H10" stroke="#000" stroke-width="${f1(hw * .8)}" stroke-linecap="round"/><rect x="-50" y="-178" width="56" height="14" fill="#000"/></g>`;
  return pr + o + f + d;
}

/* Back view: a separate drawing (the rig is a 3/4 performer). Brim faces us. */
function backView(size, theme) {
  const sw = Math.max(26, 1000 / size * 1.4);
  return `<svg viewBox="262 0 1000 1000" width="${size}" height="${size}" xmlns="${NS}" role="img" aria-label="Jr. back view">
<g stroke="#000" stroke-width="${f1(sw)}" stroke-linejoin="round" stroke-linecap="round">
<path d="M520,520C500,330 640,240 760,240C880,240 1020,330 1000,520C985,690 880,800 760,800C640,800 535,690 520,520Z" fill="#fff"/>
<path d="M545,600A60,60 0 1 1 545,700" fill="none" transform="translate(-28 0)"/><path d="M975,600A60,60 0 1 0 975,700" fill="none" transform="translate(28 0)"/>
<path d="M505,470C500,270 620,170 760,170C900,170 1020,270 1015,470C930,440 590,440 505,470Z" fill="#000"/>
<path d="M560,470C620,455 900,455 960,470C980,560 900,620 760,620C620,620 540,560 560,470Z" fill="#000"/></g>
<path d="M760,182L760,440" stroke="#fff" stroke-width="${f1(sw * .45)}" stroke-linecap="round" opacity=".0"/></svg>`;
}

/* ---------- 9. Agent: public component API ---------- */
class JuniorAgent {
  constructor(host, opts) {
    opts = Object.assign({ emotion: 'neutral', size: 160, intensity: 'normal', showHands: true, theme: 'light', idle: false, copy: true }, opts || {});
    this.o = opts; this.host = host;
    this.wrap = document.createElement('div'); this.wrap.className = 'jr-agent';
    this.wrap.style.cssText = 'position:relative;display:inline-block;line-height:0';
    this.rig = new Rig({ size: opts.size, frame: opts.frame || 'auto', theme: opts.theme, hands: opts.showHands, intensity: opts.intensity, emotion: opts.emotion });
    this.bubble = document.createElement('div'); this.bubble.className = 'jr-say'; this.bubble.setAttribute('aria-live', 'polite');
    this.wrap.append(this.rig.svg, this.bubble); host.appendChild(this.wrap);
    this.rig.onEvent = (type, arg, name) => { if (type === 'say') this.say(pick(arg)); if (this.onEvent) this.onEvent(type, arg, name); };
    this.brain = new Brain(this); if (opts.idle) this.brain.start();
    if (opts.action) this.play(opts.action, { loop: opts.loop });
  }
  setEmotion(e) { this.rig.setEmotion(e); return this; }
  play(a, o) { this.rig.play(a, o); this.last = a; return this; }
  replay(o) { if (this.last) this.play(this.last, o); }
  say(text, ms) {
    if (!text) return; this.lastSay = text; if (this.onSay) this.onSay(text);
    if (!G.JR.config.copy || this.o.copy === false) return;
    this.bubble.textContent = text; this.bubble.classList.add('on');
    clearTimeout(this._st); this._st = setTimeout(() => this.bubble.classList.remove('on'), ms || Math.max(1800, text.length * 90));
  }
  hush() { this.bubble.classList.remove('on'); }
  send(ev, data) { return this.brain.send(ev, data); }
  setSize(s) { this.rig.setSize(s); }
  setTheme(t) { this.rig.setTheme(t); }
  setHands(b) { this.rig.o.hands = b; this.rig.dirty = true; }
  lookAt(gx, gy, ms, hr) { this.rig.lookAt(gx, gy, ms, hr); }
  minimize(on) { this.rig.setOffset(on ? { sx: .5, sy: .5, hy: 220, hx: 260 } : null); }
  toSVG() { return this.rig.toSVG(); }
  destroy() { this.brain.stop(); this.rig.destroy(); this.wrap.remove(); }
}

/* ---------- 10. Brain: behaviour state machine + idle scheduler (no rendering here) ---------- */
const say = (a, l) => a.say(pick(l));
const MACHINE = {
  initial: 'resting',
  any: { MINIMIZE: 'minimized', MILESTONE: 'celebrating', ERROR: 'recovering', RESET: 'resting', PITCH: 'encouraging' },
  states: {
    resting: { label: 'Resting', idle: true, enter: a => a.setEmotion(a.home || 'neutral'),
      on: { HOVER: 'attentive', TYPE: 'focused', TASK_START: 'working', SUGGEST: 'suggesting', WIN: 'acknowledging', EMPTY: 'inviting', CONNECT: 'connecting', RETURN: 'greeting', PROUD: 'proud', CLICK: 'acknowledging', DISMISS: 'aside' } },
    greeting: { label: 'Greeting', enter: a => { a.setEmotion('friendly'); a.play('slowBlink'); say(a, ['Back at it.', 'Hey. Picking up where you left off?']); }, after: [2200, 'resting'] },
    attentive: { label: 'Attentive', enter: a => { a.setEmotion('interested'); a.play('nod'); }, on: { LEAVE: 'resting', CLICK: 'acknowledging', TYPE: 'focused', TASK_START: 'working', SUGGEST: 'suggesting' }, after: [6000, 'resting'] },
    focused: { label: 'Quiet (you’re working)', quiet: true, enter: a => { a.hush(); a.setEmotion('calm'); }, on: { TYPE: 'focused', TASK_START: 'working', SUGGEST: 'suggesting' }, after: [5000, 'resting'] },
    working: { label: 'Working', enter: a => { a.play('leaveItWithMe'); }, on: { TASK_DONE: 'acknowledging', TASK_FAIL: 'recovering' }, idleSet: 'working' },
    suggesting: { label: 'Suggesting', enter: a => a.play('idea'), on: { ACCEPT: 'acknowledging', DISMISS: 'aside' } },
    acknowledging: { label: 'Acknowledging', enter: a => a.play('smallWin'), after: [1800, 'resting'] },
    proud: { label: 'Quietly proud', enter: a => a.play('proud'), after: [3600, 'resting'] },
    encouraging: { label: 'Encouraging', enter: a => a.play('youGotThis'), on: { BREATHE: 'breathing', LEAVE: 'resting' }, after: [3200, 'resting'] },
    breathing: { label: 'Breathing', enter: a => a.play('breathe'), after: [8600, 'resting'] },
    celebrating: { label: 'Celebrating', enter: a => a.play(pick(['celebrate', 'celebrateDance', 'celebrateFlip'].filter(x => x !== a._lastCeleb)), {}), after: [3000, 'resting'] },
    recovering: { label: 'Recovering', enter: a => a.play('didntWork'), after: [2800, 'resting'] },
    inviting: { label: 'Inviting', enter: a => { a.setEmotion('waiting'); a.play('peek'); }, on: { TYPE: 'focused', LEAVE: 'resting' } },
    connecting: { label: 'Connecting', enter: a => a.play('connect'), after: [2900, 'resting'] },
    aside: { label: 'Stepped aside', idle: true, enter: a => { a.setEmotion('calm'); a.play('moveAside'); }, exit: a => { a.rig.stop(); }, on: { HOVER: 'attentive', CLICK: 'attentive', SUGGEST: 'suggesting', TASK_START: 'working' } },
    minimized: { label: 'Minimized', enter: a => { a.hush(); a.minimize(true); a.setEmotion('calm'); }, exit: a => a.minimize(false), on: { RESTORE: 'resting' } }
  }
};
const IDLE = [
  { w: 6, a: 'blink', gap: [2200, 6500] },
  { w: 1.2, a: 'doubleBlink', gap: [2500, 6000] },
  { w: 2, a: 'glance', gap: [5000, 11000] },
  { w: 1, a: 'glanceUp', gap: [5000, 11000] },
  { w: .5, a: 'capAdjust', gap: [9000, 16000] },
  { w: .35, a: 'chinRest', gap: [8000, 14000] },
  { w: .4, a: 'tilt', gap: [6000, 12000] },
  { w: 2.4, a: null, gap: [9000, 20000], label: 'Stillness' }
];
class Brain {
  constructor(agent) { this.a = agent; this.state = MACHINE.initial; this.enteredAt = 0; this.nextIdle = 0; this.running = false; this.onChange = null; this.lastIdle = ''; this._t = () => this.tick(); }
  start() { if (this.running) return; this.running = true; Clock.subs.add(this._t); this.nextIdle = Clock.t + 1500; }
  stop() { this.running = false; Clock.subs.delete(this._t); }
  send(ev, data) {
    const S = MACHINE.states[this.state]; const to = (S.on && S.on[ev]) || MACHINE.any[ev];
    if (!to) return false; this.go(to, ev, data); return true;
  }
  go(to, ev, data) {
    const from = this.state, same = to === from;
    if (!same) { const X = MACHINE.states[from]; if (X.exit) X.exit(this.a); }
    this.state = to; this.enteredAt = Clock.t;
    if (!same) { const S = MACHINE.states[to]; if (to === 'celebrating') { } if (S.enter) S.enter(this.a, data); if (to === 'celebrating') this.a._lastCeleb = this.a.last; }
    this.nextIdle = Clock.t + rnd(2500, 5000);
    if (this.onChange) this.onChange(to, ev, from);
  }
  tick() {
    const S = MACHINE.states[this.state];
    if (S.after && Clock.t - this.enteredAt > S.after[0] && !this.a.rig.busy) this.go(S.after[1], 'timeout');
    if (S.quiet && Clock.t > this.nextIdle) { this.a.play('blink'); this.nextIdle = Clock.t + rnd(6000, 10000); this.lastIdle = 'blink (quiet)'; if (this.onIdle) this.onIdle('Blink (quiet)'); }
    if (S.idle && !this.a.rig.busy && Clock.t > this.nextIdle && !Clock.reduced) this.idle();
  }
  idle() {
    const allowHands = G.JR.config.hands && this.a.rig.L.hands;
    const pool = IDLE.filter(x => !(x.a && /chinRest|capAdjust/.test(x.a) && !allowHands) && !(this.state === 'aside' && x.a && x.a !== 'blink'));
    const tot = pool.reduce((s, x) => s + x.w, 0); let r = Math.random() * tot, it = pool[0];
    for (const x of pool) { r -= x.w; if (r <= 0) { it = x; break; } }
    if (it.a) this.a.play(it.a);
    this.lastIdle = it.label || ACTIONS[it.a].label; if (this.onIdle) this.onIdle(this.lastIdle);
    this.nextIdle = Clock.t + rnd(it.gap[0], it.gap[1]);
  }
}

/* ---------- 11. Custom element: <junior-agent emotion="proud" action="nod" size="48" intensity="subtle" hands="false" loop> ---------- */
if (typeof customElements !== 'undefined' && !customElements.get('junior-agent')) {
  customElements.define('junior-agent', class extends HTMLElement {
    static get observedAttributes() { return ['emotion', 'action', 'size', 'intensity', 'hands', 'theme']; }
    connectedCallback() {
      if (this.agent) return;
      const g = n => this.getAttribute(n);
      this.agent = new JuniorAgent(this, { emotion: g('emotion') || 'neutral', size: +(g('size') || 64), intensity: g('intensity') || 'normal', showHands: g('hands') !== 'false', theme: g('theme') || 'light', idle: this.hasAttribute('idle'), action: g('action'), loop: this.hasAttribute('loop') });
    }
    attributeChangedCallback(n, o, v) {
      const a = this.agent; if (!a || o === v) return;
      if (n === 'emotion') a.setEmotion(v); if (n === 'action' && v) a.play(v, { loop: this.hasAttribute('loop') });
      if (n === 'size') a.setSize(+v); if (n === 'intensity') a.rig.setIntensity(v); if (n === 'hands') a.setHands(v !== 'false'); if (n === 'theme') a.setTheme(v);
    }
    disconnectedCallback() { }
  });
}

G.JR = { config: { hands: true, copy: true }, Clock, E, EASE_CSS, GEO, VIEWS, P0, D0, SPR, POSES, EXPRESSIONS, ACTIONS, MACHINE, IDLE, FRAMES, lodFor, Rig, JuniorAgent, Brain, backView, handSVG };
})(window);

/* ---- Prototype shim: <jr-head size state anim> on top of the current Jr. rig. Hands are always off. ---- */
(function(){
var MAP={idle:'neutral',listening:'listening',thinking:'thinking',responding:'friendly',discovering:'curious',success:'proud'};
var IDLE=['blink','blink','blink','doubleBlink','glance','glanceUp','tilt'];
function emo(st){return MAP[st]||(window.JR.EXPRESSIONS[st]?st:'neutral');}
class JrHead extends HTMLElement{
  static get observedAttributes(){return['state','size']}
  connectedCallback(){this.m();if(!this._mo){this._mo=new MutationObserver(()=>{if(this.a&&!this.contains(this.a.wrap)){this.kill();queueMicrotask(()=>this.m())}});this._mo.observe(this,{childList:true})}}
  disconnectedCallback(){clearTimeout(this._t)}
  attributeChangedCallback(n){if(!this.a)return;if(n==='state'){const e=emo(this.getAttribute('state'));this.a.setEmotion(e);this.setAttribute('aria-label','Jr., '+(this.getAttribute('state')||'idle'))}else{this.kill();this.m()}}
  kill(){clearTimeout(this._t);if(this.a){try{this.a.destroy()}catch(e){}this.a=null}}
  m(){if(this.a&&this.contains(this.a.wrap))return;const st=this.getAttribute('state')||'idle',sz=+this.getAttribute('size')||48;
    this.a=new window.JR.JuniorAgent(this,{emotion:emo(st),size:sz,showHands:false,copy:false,intensity:sz<40?'subtle':'normal'});
    this.style.display=this.style.display||'inline-block';this.style.lineHeight='0';if(!this.hasAttribute('plain')){const fab=sz>=38&&this.closest('button');Object.assign(this.a.wrap.style,{background:'#EDFE75',borderRadius:'50%'});const v=this.a.wrap.querySelector('svg');if(v&&!fab)v.style.scale='.84'}this.setAttribute('role','img');this.setAttribute('aria-label','Jr., '+st);
    if(this.hasAttribute('anim'))this.loop();}
  loop(){const go=()=>{if(!this.a||!this.isConnected)return;if(!window.JR.Clock.reduced)this.a.play(IDLE[Math.floor(Math.random()*IDLE.length)]);this._t=setTimeout(go,3500+Math.random()*5000)};this._t=setTimeout(go,1200+Math.random()*2500)}
}
class JrLean extends JrHead{connectedCallback(){if(!this.getAttribute('state'))this.setAttribute('state','thinking');super.connectedCallback()}}
if(!customElements.get('jr-head'))customElements.define('jr-head',JrHead);
if(!customElements.get('jr-lean'))customElements.define('jr-lean',JrLean);
window.JR2={states:Object.keys(MAP)};
})();
