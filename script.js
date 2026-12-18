/* =========================================================
   Kitty Photobooth — script.js
   Camera, countdown, filters, strip rendering, stickers, download.
   Everything runs in the browser. Nothing is uploaded.
   ========================================================= */
(() => {
  'use strict';

  /* ---------- Helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const rand = (min, max) => Math.random() * (max - min) + min;

  /* ---------- Config ---------- */
  const PAD = 40;
  const GAP = 26;
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  const LAYOUTS = [
    { id: 'classic',  name: 'Classic strip', count: 4, cols: 1, cw: 520, ch: 390 },
    { id: 'mini',     name: 'Mini strip',    count: 3, cols: 1, cw: 520, ch: 390 },
    { id: 'grid',     name: 'Sweet 2×2',     count: 4, cols: 2, cw: 420, ch: 420 },
    { id: 'duo',      name: 'Besties duo',   count: 2, cols: 1, cw: 560, ch: 420 },
    { id: 'polaroid', name: 'Polaroid',      count: 1, cols: 1, cw: 640, ch: 640 }
  ];

  const FILTERS = [
    { id: 'normal',  label: 'Normal',     css: 'none' },
    { id: 'pink',    label: 'Kitty pink', css: 'saturate(1.1) brightness(1.08) sepia(.15) hue-rotate(-20deg)' },
    { id: 'dreamy',  label: 'Dreamy',     css: 'brightness(1.12) contrast(.92) saturate(1.15)' },
    { id: 'vintage', label: 'Vintage',    css: 'sepia(.6) contrast(.95) brightness(1.05)' },
    { id: 'bw',      label: 'B&W',        css: 'grayscale(1) contrast(1.1)' }
  ];

  const ACCESSORIES = [
    { id: 'none',    label: 'None' },
    { id: 'bow',     label: 'Red bow 🎀' },
    { id: 'kitty',   label: 'Kitty 🐱' },
    { id: 'blush',   label: 'Blush 💗' },
    { id: 'flowers', label: 'Flowers 🌸' }
  ];

  const FRAME_COLORS = [
    '#ffc2d9', '#ffb3cf', '#ff8fb8', '#ff6fa3', '#ef3b6a', '#e4002b',
    '#ffffff', '#fff7fa', '#ffe8f0', '#ffd9e8', '#fff3b0', '#ffe27a',
    '#ffd1a9', '#ffc4b3', '#d6ecff', '#a8d8ff', '#7cc4ff', '#c9f0e1',
    '#a8e6cf', '#e6d4ff', '#d0b3ff', '#ffd6f5', '#f4a6d7', '#b5179e',
    '#7a2a4d', '#3d1a2e', '#1a1a1a', '#fdf1d6', '#f6e1ff', '#b9e7ff'
  ];

  const PATTERNS = [
    { id: 'hearts',  label: 'Hearts 💗' },
    { id: 'bows',    label: 'Bows 🎀' },
    { id: 'dots',    label: 'Dots' },
    { id: 'gingham', label: 'Gingham' },
    { id: 'plain',   label: 'Plain' }
  ];

  const SHAPES = [
    { id: 'rounded', label: 'Rounded' },
    { id: 'square',  label: 'Square' }
  ];

  const STICKERS = [
    '🎀', '💖', '💗', '💕', '🌸', '🍓', '🍒', '🐱', '😻', '🐾', '✨', '⭐',
    '🌈', '🧁', '🍰', '🍭', '🎂', '🦋', '☁️', '🌷', '🧸', '💌', '🎄', '⛄'
  ];

  const RING_COLORS = ['#ffd1e3', '#ffffff', '#fff3b0', '#d6ecff', '#ffc2c2', '#e6d4ff'];
  const FLOATIES = ['🎀', '💖', '✨', '🌸', '🍓', '⭐'];

  /* Canvas paths (same shapes as the SVG bow in index.html) */
  const BOW_L = new Path2D('M32 20 C20 2 2 4 4 20 C2 36 20 38 32 20 Z');
  const BOW_R = new Path2D('M32 20 C44 2 62 4 60 20 C62 36 44 38 32 20 Z');
  const HEART = new Path2D('M0 8 C-14 -2 -12 -14 -5 -14 C-2 -14 0 -11 0 -9 C0 -11 2 -14 5 -14 C12 -14 14 -2 0 8 Z');

  /* ---------- State ---------- */
  const state = {
    screen: 'home',
    layout: null,
    photos: [],
    retake: null,
    busy: false,
    runId: 0,
    filter: 'normal',
    accessory: 'none',
    facing: 'user',
    stream: null,
    ring: false,
    ringColor: RING_COLORS[0],
    frame: '#ffc2d9',
    pattern: 'hearts',
    shape: 'rounded',
    caption: '',
    showDate: true,
    stickers: [],
    selected: null,
    uid: 0
  };

  /* ---------- DOM ---------- */
  const el = {
    video: $('#video'),
    videoWrap: $('#videoWrap'),
    countdown: $('#countdown'),
    camMsg: $('#camMsg'),
    camMsgText: $('#camMsgText'),
    faceCanvas: $('#faceCanvas'),
    slots: $('#slots'),
    startBtn: $('#startBtn'),
    doneBtn: $('#doneBtn'),
    ring: $('#ring'),
    ringBtn: $('#ringBtn'),
    ringColors: $('#ringColors'),
    flash: $('#flash'),
    toast: $('#toast'),
    canvas: $('#stripCanvas'),
    wrap: $('#stripWrap'),
    layer: $('#stickerLayer')
  };
  const ctx = el.canvas.getContext('2d');

  /* =========================================================
     Navigation
     ========================================================= */
  function show(name) {
    if (state.screen === 'booth' && name !== 'booth') cancelRun();
    state.screen = name;
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (name === 'booth') {
      startCamera();
      renderSlots();
      updateStartBtn();
    } else {
      stopCamera();
    }
    applyRing();
  }

  function cancelRun() {
    state.runId++;
    state.busy = false;
    state.retake = null;
    el.countdown.classList.remove('pop');
  }

  /* =========================================================
     Layout picker
     ========================================================= */
  function buildLayouts() {
    const grid = $('#layoutGrid');
    LAYOUTS.forEach(l => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card layout-card';
      const mini = document.createElement('div');
      mini.className = 'mini';
      mini.style.gridTemplateColumns = `repeat(${l.cols}, 1fr)`;
      mini.style.setProperty('--mw', l.cols === 1 ? '46%' : '78%');
      mini.style.setProperty('--r', (l.cw / l.ch).toFixed(3));
      for (let i = 0; i < l.count; i++) mini.appendChild(document.createElement('i'));
      const name = document.createElement('strong');
      name.textContent = l.name;
      const sub = document.createElement('span');
      sub.textContent = l.count === 1 ? '1 photo' : l.count + ' photos';
      btn.append(mini, name, sub);
      btn.addEventListener('click', () => chooseLayout(l));
      grid.appendChild(btn);
    });
  }

  function chooseLayout(l) {
    state.layout = l;
    state.photos = Array(l.count).fill(null);
    state.stickers = [];
    state.selected = null;
    state.retake = null;
    const ratio = (l.cw / l.ch).toFixed(3);
    el.videoWrap.style.setProperty('--ratio', ratio);
    el.slots.style.setProperty('--ratio', ratio);
    show('booth');
  }

  /* =========================================================
     Camera
     ========================================================= */
  async function startCamera() {
    stopCamera();
    el.camMsg.hidden = true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw Object.assign(new Error('unsupported'), { name: 'Unsupported' });
      }
      state.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: state.facing, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false
      });
      el.video.srcObject = state.stream;
      el.video.classList.toggle('mirror', state.facing === 'user');
      el.faceCanvas.classList.toggle('mirror', state.facing === 'user');
      applyFilterPreview();
      await el.video.play().catch(() => {});
      startFaceLoop();
    } catch (err) {
      showCamError(err);
    }
  }

  function stopCamera() {
    if (state.stream) state.stream.getTracks().forEach(t => t.stop());
    state.stream = null;
    el.video.srcObject = null;
    stopFaceLoop();
  }

  function showCamError(err) {
    let msg = 'We could not start your camera. You can try again or upload photos instead.';
    if (err && err.name === 'NotAllowedError') {
      msg = 'Camera access is blocked. Allow the camera in your browser settings, then tap Try again. Or upload photos instead.';
    } else if (err && err.name === 'NotFoundError') {
      msg = 'No camera was found on this device. Tap Upload to use photos from your gallery.';
    } else if (!window.isSecureContext) {
      msg = 'The camera only works on https:// sites or localhost. Open this page from a secure address.';
    }
    el.camMsgText.textContent = msg;
    el.camMsg.hidden = false;
  }

  /* =========================================================
     Filters
     ========================================================= */
  function buildFilters() {
    const wrap = $('#filters');
    FILTERS.forEach(f => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill' + (f.id === state.filter ? ' active' : '');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', f.id === state.filter);
      b.textContent = f.label;
      b.addEventListener('click', () => {
        state.filter = f.id;
        $$('.pill', wrap).forEach(p => {
          const on = p === b;
          p.classList.toggle('active', on);
          p.setAttribute('aria-checked', on);
        });
        applyFilterPreview();
      });
      wrap.appendChild(b);
    });
  }

  function applyFilterPreview() {
    const f = FILTERS.find(x => x.id === state.filter);
    el.video.style.filter = f ? f.css : 'none';
  }

  /* Pixel filters so the saved photo matches the preview on every browser */
  function applyPixelFilter(c, w, h, id) {
    if (id === 'normal') return;
    const img = c.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      if (id === 'pink') {
        r = r * 1.06 + 16; g = g * 0.96 + 6; b = b + 22;
      } else if (id === 'bw') {
        let y = 0.299 * r + 0.587 * g + 0.114 * b;
        y = (y - 128) * 1.1 + 132;
        r = g = b = y;
      } else if (id === 'vintage') {
        const nr = 0.393 * r + 0.769 * g + 0.189 * b;
        const ng = 0.349 * r + 0.686 * g + 0.168 * b;
        const nb = 0.272 * r + 0.534 * g + 0.131 * b;
        r = nr * 0.85 + r * 0.15 + 8; g = ng * 0.85 + g * 0.15 + 4; b = nb * 0.85 + b * 0.15;
      } else if (id === 'dreamy') {
        const y = 0.299 * r + 0.587 * g + 0.114 * b;
        r = (y + (r - y) * 1.15) * 1.06 + 14;
        g = (y + (g - y) * 1.15) * 1.06 + 12;
        b = (y + (b - y) * 1.15) * 1.06 + 16;
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    c.putImageData(img, 0, 0);
  }

  /* =========================================================
     Capturing photos
     ========================================================= */
  /* =========================================================
     Face accessories (live face tracking)
     Uses Google's MediaPipe Face Landmarker, loaded only when
     someone picks an accessory for the first time.
     ========================================================= */
  const face = {
    landmarker: null,
    loading: null,
    running: false,
    pose: null,
    miss: 0,
    lastTime: -1,
    since: 0,
    hinted: false,
    cleared: true
  };
  const faceCtx = el.faceCanvas.getContext('2d');

  function buildAccessories() {
    const wrap = $('#accessories');
    ACCESSORIES.forEach(a => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill' + (a.id === state.accessory ? ' active' : '');
      b.dataset.id = a.id;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', a.id === state.accessory);
      b.textContent = a.label;
      b.addEventListener('click', async () => {
        setAccessory(a.id);
        if (a.id === 'none') return;
        const ok = await loadFaceModel();
        if (!ok && state.accessory === a.id) setAccessory('none');
      });
      wrap.appendChild(b);
    });
  }

  function setAccessory(id) {
    state.accessory = id;
    face.hinted = false;
    face.since = performance.now();
    $$('#accessories .pill').forEach(p => {
      const on = p.dataset.id === id;
      p.classList.toggle('active', on);
      p.setAttribute('aria-checked', on);
    });
  }

  async function loadFaceModel() {
    if (face.landmarker) return true;
    if (!face.loading) {
      toast('Loading face tracking… ✨');
      face.loading = (async () => {
        const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
        const mod = await import(base + '/vision_bundle.mjs');
        const fileset = await mod.FilesetResolver.forVisionTasks(base + '/wasm');
        const make = delegate => mod.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate
          },
          runningMode: 'VIDEO',
          numFaces: 1
        });
        try { face.landmarker = await make('GPU'); }
        catch (e) { face.landmarker = await make('CPU'); }
        return true;
      })().catch(() => { face.loading = null; return false; });
    }
    const ok = await face.loading;
    toast(ok ? 'Face tracking ready 🎀' : 'Face tracking could not load. Check your internet connection and try again.');
    return ok;
  }

  function startFaceLoop() {
    if (face.running) return;
    face.running = true;
    face.lastTime = -1;
    requestAnimationFrame(faceLoop);
  }

  function stopFaceLoop() {
    face.running = false;
    face.pose = null;
    clearFaceCanvas();
  }

  function clearFaceCanvas() {
    if (face.cleared) return;
    faceCtx.setTransform(1, 0, 0, 1, 0, 0);
    faceCtx.clearRect(0, 0, el.faceCanvas.width, el.faceCanvas.height);
    face.cleared = true;
  }

  function faceLoop(now) {
    if (!face.running) return;
    requestAnimationFrame(faceLoop);
    const v = el.video;

    if (state.accessory === 'none' || !face.landmarker || v.readyState < 2 || !v.videoWidth) {
      face.pose = null;
      clearFaceCanvas();
      return;
    }

    if (v.currentTime !== face.lastTime) {
      face.lastTime = v.currentTime;
      let res = null;
      try { res = face.landmarker.detectForVideo(v, performance.now()); } catch (e) { /* skip frame */ }
      const lm = res && res.faceLandmarks && res.faceLandmarks[0];
      if (lm) {
        face.pose = smoothPose(face.pose, computePose(lm, v.videoWidth, v.videoHeight));
        face.miss = 0;
        face.since = now;
      } else if (++face.miss > 6) {
        face.pose = null;
      }
    }

    if (!face.pose && !face.hinted && now - face.since > 2500) {
      face.hinted = true;
      toast('Move your face into the frame 💕');
    }
    drawFaceOverlay(now);
  }

  /* Pull out the few landmarks we need, in video pixels */
  function computePose(lm, vw, vh) {
    const P = i => ({ x: lm[i].x * vw, y: lm[i].y * vh });
    const top = P(10), l = P(234), r = P(454), e1 = P(33), e2 = P(263);
    const angle = Math.atan2(e2.y - e1.y, e2.x - e1.x);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const toLocal = p => {
      const dx = p.x - top.x, dy = p.y - top.y;
      return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
    };
    return {
      x: top.x,
      y: top.y,
      angle,
      u: Math.hypot(r.x - l.x, r.y - l.y),
      nose: toLocal(P(1)),
      cl: toLocal(P(205)),
      cr: toLocal(P(425))
    };
  }

  function smoothPose(prev, next) {
    if (!prev) return next;
    const a = 0.55;
    const mix = (p, n) => p + (n - p) * a;
    const pt = (p, n) => ({ x: mix(p.x, n.x), y: mix(p.y, n.y) });
    return {
      x: mix(prev.x, next.x),
      y: mix(prev.y, next.y),
      angle: mix(prev.angle, next.angle),
      u: mix(prev.u, next.u),
      nose: pt(prev.nose, next.nose),
      cl: pt(prev.cl, next.cl),
      cr: pt(prev.cr, next.cr)
    };
  }

  function drawFaceOverlay(now) {
    const c = el.faceCanvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = el.videoWrap.clientWidth, H = el.videoWrap.clientHeight;
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }

    faceCtx.setTransform(1, 0, 0, 1, 0, 0);
    faceCtx.clearRect(0, 0, c.width, c.height);
    face.cleared = false;
    if (!face.pose) return;

    /* Map video pixels to the canvas the same way object-fit: cover does */
    const vw = el.video.videoWidth, vh = el.video.videoHeight;
    const k = Math.max(W / vw, H / vh);
    faceCtx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W - vw * k) / 2, dpr * (H - vh * k) / 2);
    drawAccessories(faceCtx, face.pose, now);
  }

  /* Draw accessories onto a captured photo cell */
  function drawFaceOnCell(g, l, sx, sy, cw, ch, mirror) {
    if (state.accessory === 'none' || !face.pose) return;
    g.save();
    if (mirror) { g.translate(l.cw, 0); g.scale(-1, 1); }
    g.scale(l.cw / cw, l.ch / ch);
    g.translate(-sx, -sy);
    drawAccessories(g, face.pose, performance.now());
    g.restore();
  }

  /* All accessories are drawn in a frame that starts at the top of the
     forehead, turns with the head, and is sized by the face width (u). */
  function drawAccessories(g, p, t) {
    const u = p.u;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.angle);
    g.lineCap = 'round';
    g.lineJoin = 'round';

    if (state.accessory === 'bow') {
      drawHeadBow(g, u, 0.5);
    } else if (state.accessory === 'kitty') {
      drawEars(g, u);
      drawWhiskers(g, p);
      drawHeadBow(g, u, 0.42);
    } else if (state.accessory === 'blush') {
      drawBlush(g, p);
      drawFloatHearts(g, u, t);
    } else if (state.accessory === 'flowers') {
      drawFlowerCrown(g, u);
    }
    g.restore();
  }

  function drawHeadBow(g, u, size) {
    g.save();
    g.translate(0.3 * u, -0.1 * u);
    g.rotate(-0.3);
    drawBow(g, 0, 0, size * u, '#ef3b6a', '#ff6b88', '#b8173a');
    g.restore();
  }

  function drawEars(g, u) {
    [-1, 1].forEach(side => {
      g.save();
      g.translate(side * 0.3 * u, -0.08 * u);
      g.rotate(side * 0.3);

      g.beginPath();
      g.moveTo(-0.15 * u, 0.06 * u);
      g.lineTo(0, -0.24 * u);
      g.lineTo(0.15 * u, 0.06 * u);
      g.closePath();
      g.fillStyle = '#ffffff';
      g.fill();
      g.lineWidth = 0.025 * u;
      g.strokeStyle = '#ffb3cf';
      g.stroke();

      g.beginPath();
      g.moveTo(-0.07 * u, 0.04 * u);
      g.lineTo(0, -0.13 * u);
      g.lineTo(0.07 * u, 0.04 * u);
      g.closePath();
      g.fillStyle = '#ffc2d9';
      g.fill();
      g.restore();
    });
  }

  function drawWhiskers(g, p) {
    const u = p.u, n = p.nose;
    g.strokeStyle = '#5a2a44';
    g.lineWidth = 0.014 * u;
    [-1, 1].forEach(side => {
      [-1, 0, 1].forEach(k => {
        g.beginPath();
        g.moveTo(n.x + side * 0.2 * u, n.y + 0.03 * u + k * 0.02 * u);
        g.lineTo(n.x + side * 0.62 * u, n.y + 0.03 * u + k * 0.09 * u);
        g.stroke();
      });
    });
    g.beginPath();
    g.ellipse(n.x, n.y - 0.02 * u, 0.055 * u, 0.04 * u, 0, 0, Math.PI * 2);
    g.fillStyle = '#ffd24a';
    g.fill();
    g.lineWidth = 0.01 * u;
    g.strokeStyle = '#d99a00';
    g.stroke();
  }

  function drawBlush(g, p) {
    const u = p.u;
    [p.cl, p.cr].forEach(c => {
      const grad = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, 0.16 * u);
      grad.addColorStop(0, 'rgba(255, 95, 150, .6)');
      grad.addColorStop(1, 'rgba(255, 95, 150, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(c.x, c.y, 0.16 * u, 0, Math.PI * 2);
      g.fill();
    });
  }

  function drawFloatHearts(g, u, t) {
    const items = [
      [-0.62, -0.15, 0.8, 0],
      [0.68, -0.28, 1.0, 1.5],
      [0.5, -0.55, 0.7, 3],
      [-0.45, -0.5, 0.6, 4.5]
    ];
    items.forEach(([x, y, size, phase]) => {
      g.save();
      g.translate(x * u, y * u + Math.sin(t / 450 + phase) * 0.025 * u);
      g.scale((0.14 * u * size) / 28, (0.14 * u * size) / 28);
      g.fillStyle = '#ff5c97';
      g.fill(HEART);
      g.restore();
    });
  }

  function drawFlowerCrown(g, u) {
    const colors = ['#ff8fb8', '#ffffff', '#ffe27a', '#ff6fa3'];
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = i / (n - 1);
      const x = (a - 0.5) * 0.95 * u;
      const y = -0.04 * u - 0.14 * u * (1 - Math.pow(2 * a - 1, 2));
      const R = 0.075 * u;
      const petal = colors[i % colors.length];
      g.fillStyle = petal;
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2 - Math.PI / 2;
        g.beginPath();
        g.arc(x + Math.cos(ang) * R * 0.55, y + Math.sin(ang) * R * 0.55, R * 0.48, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = petal === '#ffe27a' ? '#ff6fa3' : '#ffe27a';
      g.beginPath();
      g.arc(x, y, R * 0.38, 0, Math.PI * 2);
      g.fill();
    }
  }

  function coverCanvas(source, sw, sh, mirror, withFace) {
    const l = state.layout;
    const c = document.createElement('canvas');
    c.width = l.cw;
    c.height = l.ch;
    const g = c.getContext('2d');
    const target = l.cw / l.ch;
    let cw = sw, ch = sh;
    if (sw / sh > target) cw = sh * target; else ch = sw / target;
    const sx = (sw - cw) / 2, sy = (sh - ch) / 2;
    g.save();
    if (mirror) { g.translate(l.cw, 0); g.scale(-1, 1); }
    g.drawImage(source, sx, sy, cw, ch, 0, 0, l.cw, l.ch);
    g.restore();
    applyPixelFilter(g, l.cw, l.ch, state.filter);
    if (withFace) drawFaceOnCell(g, l, sx, sy, cw, ch, mirror);
    return c;
  }

  function grabFrame() {
    return coverCanvas(el.video, el.video.videoWidth, el.video.videoHeight, state.facing === 'user', true);
  }

  const wait = (ms, id) => new Promise(res => setTimeout(() => res(id === state.runId), ms));

  function showCount(n) {
    el.countdown.textContent = n;
    el.countdown.classList.remove('pop');
    void el.countdown.offsetWidth;
    el.countdown.classList.add('pop');
  }

  function doFlash() {
    el.flash.classList.remove('go');
    void el.flash.offsetWidth;
    el.flash.classList.add('go');
  }

  async function runSequence() {
    if (state.busy) return;
    if (!state.stream || !el.video.videoWidth) {
      toast('Camera is not ready yet. Allow access or tap Upload 💕');
      return;
    }

    const total = state.photos.length;
    let targets;
    if (state.retake !== null) {
      targets = [state.retake];
    } else {
      targets = state.photos.map((p, i) => (p ? null : i)).filter(i => i !== null);
      if (!targets.length) {
        state.photos = Array(total).fill(null);
        targets = state.photos.map((_, i) => i);
      }
    }

    const id = ++state.runId;
    state.busy = true;
    updateStartBtn();
    renderSlots();

    for (const idx of targets) {
      for (let n = 3; n >= 1; n--) {
        showCount(n);
        if (!(await wait(1000, id))) return;
      }
      doFlash();
      state.photos[idx] = grabFrame();
      renderSlots();
      if (!(await wait(650, id))) return;
    }

    state.busy = false;
    state.retake = null;
    renderSlots();
    updateStartBtn();
    if (state.photos.every(Boolean)) goEdit();
  }

  /* Upload fallback */
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }

  async function handleFiles(fileList) {
    const files = [...fileList].filter(f => f.type.startsWith('image/'));
    for (const f of files) {
      const idx = state.retake !== null ? state.retake : state.photos.findIndex(p => !p);
      if (idx < 0) { toast('Tap a photo first to replace it 💕'); break; }
      try {
        const img = await loadImage(f);
        state.photos[idx] = coverCanvas(img, img.naturalWidth, img.naturalHeight, false);
        state.retake = null;
      } catch (e) {
        toast('That file could not be opened');
      }
    }
    renderSlots();
    updateStartBtn();
    if (state.photos.length && state.photos.every(Boolean)) goEdit();
  }

  /* Photo slots row */
  function renderSlots() {
    el.slots.innerHTML = '';
    state.photos.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot' + (p ? ' filled' : '') + (state.retake === i ? ' selected' : '');
      if (p) {
        const img = document.createElement('img');
        img.alt = 'Photo ' + (i + 1) + '. Tap to retake.';
        img.src = p.toDataURL('image/jpeg', 0.6);
        const redo = document.createElement('span');
        redo.className = 'redo';
        redo.textContent = '↻';
        b.append(img, redo);
        b.addEventListener('click', () => {
          if (state.busy) return;
          state.retake = state.retake === i ? null : i;
          renderSlots();
          updateStartBtn();
        });
      } else {
        b.textContent = i + 1;
        b.disabled = true;
      }
      el.slots.appendChild(b);
    });
    el.doneBtn.hidden = !(state.photos.length && state.photos.every(Boolean)) || state.busy;
  }

  function updateStartBtn() {
    const filled = state.photos.filter(Boolean).length;
    const total = state.photos.length;
    let label;
    if (state.busy) label = 'Smile! ✨';
    else if (state.retake !== null) label = 'Retake photo ' + (state.retake + 1) + ' 📸';
    else if (filled === total && total > 0) label = 'Retake all 📸';
    else if (filled > 0) label = 'Take the rest 📸';
    else label = 'Start 📸';
    el.startBtn.textContent = label;
    el.startBtn.disabled = state.busy;
    el.doneBtn.hidden = !(total && filled === total) || state.busy;
  }

  /* Ring light */
  function buildRingColors() {
    RING_COLORS.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-label', 'Ring light color ' + c);
      b.className = c === state.ringColor ? 'active' : '';
      b.addEventListener('click', () => {
        state.ringColor = c;
        $$('button', el.ringColors).forEach(x => x.classList.toggle('active', x === b));
        applyRing();
      });
      el.ringColors.appendChild(b);
    });
  }

  function applyRing() {
    const on = state.ring && state.screen === 'booth';
    el.ring.style.setProperty('--ring', state.ringColor);
    el.ring.classList.toggle('on', on);
    el.ringBtn.setAttribute('aria-pressed', state.ring);
    el.ringColors.hidden = !state.ring;
  }

  /* =========================================================
     Edit screen: drawing the strip
     ========================================================= */
  function metrics() {
    const l = state.layout;
    const rows = Math.ceil(l.count / l.cols);
    const footer = l.id === 'polaroid' ? 210 : 160;
    const gridW = l.cols * l.cw + (l.cols - 1) * GAP;
    const gridH = rows * l.ch + (rows - 1) * GAP;
    return {
      w: PAD * 2 + gridW,
      h: PAD + gridH + footer,
      footerTop: PAD + gridH,
      footer
    };
  }

  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function isLight(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55;
  }

  function drawBow(g, cx, cy, width, fill, knot, stroke) {
    const s = width / 64;
    g.save();
    g.translate(cx - 32 * s, cy - 20 * s);
    g.scale(s, s);
    g.fillStyle = fill;
    g.fill(BOW_L);
    g.fill(BOW_R);
    g.beginPath();
    g.arc(32, 20, 6.5, 0, Math.PI * 2);
    g.fillStyle = knot || fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = 2.5;
      g.lineJoin = 'round';
      g.stroke(BOW_L);
      g.stroke(BOW_R);
      g.stroke();
    }
    g.restore();
  }

  function drawPattern(w, h) {
    const p = state.pattern;
    if (p === 'plain') return;
    ctx.save();
    if (p === 'dots') {
      ctx.fillStyle = 'rgba(255,255,255,.42)';
      for (let y = 24, row = 0; y < h + 30; y += 46, row++) {
        for (let x = row % 2 ? 70 : 24; x < w + 30; x += 92) {
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (p === 'gingham') {
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      for (let x = 0; x < w; x += 48) ctx.fillRect(x, 0, 24, h);
      for (let y = 0; y < h; y += 48) ctx.fillRect(0, y, w, 24);
    } else if (p === 'hearts') {
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      for (let y = 30, row = 0; y < h + 30; y += 54, row++) {
        for (let x = row % 2 ? 78 : 30; x < w + 30; x += 96) {
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(1.1, 1.1);
          ctx.fill(HEART);
          ctx.restore();
        }
      }
    } else if (p === 'bows') {
      for (let y = 34, row = 0; y < h + 40; y += 78, row++) {
        for (let x = row % 2 ? 90 : 36; x < w + 40; x += 108) {
          drawBow(ctx, x, y, 38, 'rgba(255,255,255,.55)');
        }
      }
    }
    ctx.restore();
  }

  function render() {
    if (!state.layout) return;
    const l = state.layout;
    const m = metrics();
    el.canvas.width = m.w;
    el.canvas.height = m.h;

    ctx.fillStyle = state.frame;
    ctx.fillRect(0, 0, m.w, m.h);
    drawPattern(m.w, m.h);

    const radius = state.shape === 'rounded' ? 30 : 0;
    state.photos.forEach((p, i) => {
      const col = i % l.cols;
      const row = Math.floor(i / l.cols);
      const x = PAD + col * (l.cw + GAP);
      const y = PAD + row * (l.ch + GAP);

      ctx.save();
      rrect(ctx, x, y, l.cw, l.ch, radius);
      ctx.clip();
      if (p) {
        ctx.drawImage(p, x, y, l.cw, l.ch);
      } else {
        ctx.fillStyle = '#ffe8f0';
        ctx.fillRect(x, y, l.cw, l.ch);
      }
      ctx.restore();

      rrect(ctx, x, y, l.cw, l.ch, radius);
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    });

    /* Footer: bow, caption, date */
    const ink = isLight(state.frame) ? '#c2185b' : '#ffffff';
    const k = m.footer / 160;
    const top = m.footerTop;
    drawBow(ctx, m.w / 2, top + 42 * k, 86, '#ef3b6a', '#ff6b88', '#b8173a');

    const text = state.caption.trim() || 'my kitty photobooth';
    let size = 46;
    ctx.font = size + 'px Pacifico, "Brush Script MT", cursive';
    while (ctx.measureText(text).width > m.w - 90 && size > 20) {
      size -= 2;
      ctx.font = size + 'px Pacifico, "Brush Script MT", cursive';
    }
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, m.w / 2, top + 100 * k);

    if (state.showDate) {
      ctx.font = '500 26px Fredoka, "Trebuchet MS", sans-serif';
      ctx.globalAlpha = 0.85;
      const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      ctx.fillText(date, m.w / 2, top + 142 * k);
      ctx.globalAlpha = 1;
    }
  }

  function fitPreview() {
    const col = $('.preview-col');
    if (!col || !col.clientWidth || !el.canvas.height) return;
    const ratio = el.canvas.width / el.canvas.height;
    const maxH = Math.max(340, window.innerHeight * 0.72);
    el.wrap.style.width = Math.min(col.clientWidth, maxH * ratio) + 'px';
  }

  function refreshEdit() {
    render();
    fitPreview();
    renderStickers();
  }

  function goEdit() {
    show('edit');
    refreshEdit();
  }

  /* =========================================================
     Edit controls
     ========================================================= */
  function buildSwatches() {
    const wrap = $('#swatches');
    FRAME_COLORS.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-label', 'Frame color ' + c);
      b.className = c === state.frame ? 'active' : '';
      b.addEventListener('click', () => setFrame(c));
      wrap.appendChild(b);
    });
  }

  function setFrame(c) {
    state.frame = c;
    $$('#swatches button').forEach(b => b.classList.toggle('active', b.style.backgroundColor && rgbToHex(b.style.backgroundColor) === c.toLowerCase()));
    $('#customColor').value = c;
    render();
  }

  function rgbToHex(rgb) {
    const m = rgb.match(/\d+/g);
    if (!m) return rgb;
    return '#' + m.slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('');
  }

  function buildPills(containerId, items, key) {
    const wrap = $(containerId);
    items.forEach(item => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill' + (state[key] === item.id ? ' active' : '');
      b.textContent = item.label;
      b.addEventListener('click', () => {
        state[key] = item.id;
        $$('.pill', wrap).forEach(p => p.classList.toggle('active', p === b));
        render();
      });
      wrap.appendChild(b);
    });
  }

  /* Stickers */
  function buildStickerTray() {
    const tray = $('#stickerTray');
    STICKERS.forEach(ch => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = ch;
      b.setAttribute('aria-label', 'Add sticker ' + ch);
      b.addEventListener('click', () => addSticker(ch));
      tray.appendChild(b);
    });
  }

  function addSticker(ch) {
    const s = {
      id: ++state.uid,
      char: ch,
      x: clamp(0.5 + rand(-0.18, 0.18), 0.1, 0.9),
      y: clamp(0.35 + rand(-0.15, 0.3), 0.1, 0.9),
      size: 0.15
    };
    state.stickers.push(s);
    state.selected = s.id;
    renderStickers();
  }

  function renderStickers() {
    el.layer.innerHTML = '';
    const w = el.wrap.clientWidth;
    state.stickers.forEach(s => {
      const node = document.createElement('div');
      node.className = 'sticker' + (s.id === state.selected ? ' selected' : '');
      node.textContent = s.char;
      node.style.left = s.x * 100 + '%';
      node.style.top = s.y * 100 + '%';
      node.style.fontSize = s.size * w + 'px';
      attachDrag(node, s);
      el.layer.appendChild(node);
    });
  }

  function attachDrag(node, s) {
    node.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      state.selected = s.id;
      $$('.sticker', el.layer).forEach(n => n.classList.toggle('selected', n === node));
      node.setPointerCapture(e.pointerId);

      const rect = el.wrap.getBoundingClientRect();
      const offX = (e.clientX - rect.left) / rect.width - s.x;
      const offY = (e.clientY - rect.top) / rect.height - s.y;

      const move = ev => {
        const r = el.wrap.getBoundingClientRect();
        s.x = clamp((ev.clientX - r.left) / r.width - offX, 0, 1);
        s.y = clamp((ev.clientY - r.top) / r.height - offY, 0, 1);
        node.style.left = s.x * 100 + '%';
        node.style.top = s.y * 100 + '%';
      };
      const up = () => {
        node.removeEventListener('pointermove', move);
        node.removeEventListener('pointerup', up);
        node.removeEventListener('pointercancel', up);
      };
      node.addEventListener('pointermove', move);
      node.addEventListener('pointerup', up);
      node.addEventListener('pointercancel', up);
    });
  }

  function selectedSticker() {
    return state.stickers.find(s => s.id === state.selected);
  }

  function resizeSelected(factor) {
    const s = selectedSticker();
    if (!s) { toast('Tap a sticker on your strip first 🎀'); return; }
    s.size = clamp(s.size * factor, 0.05, 0.6);
    renderStickers();
  }

  function deleteSelected() {
    const s = selectedSticker();
    if (!s) { toast('Tap a sticker on your strip first 🎀'); return; }
    state.stickers = state.stickers.filter(x => x !== s);
    state.selected = null;
    renderStickers();
  }

  /* Download */
  function download() {
    const out = document.createElement('canvas');
    out.width = el.canvas.width;
    out.height = el.canvas.height;
    const g = out.getContext('2d');
    g.drawImage(el.canvas, 0, 0);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    state.stickers.forEach(s => {
      g.font = Math.round(s.size * out.width) + 'px ' + EMOJI_FONT;
      g.fillText(s.char, s.x * out.width, s.y * out.height);
    });

    out.toBlob(blob => {
      if (!blob) { toast('Could not save the image. Please try again.'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kitty-photobooth-' + Date.now() + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      toast('Saved! 💖');
      burst();
    }, 'image/png');
  }

  /* =========================================================
     Fun bits
     ========================================================= */
  let toastTimer;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2600);
  }

  function burst() {
    for (let i = 0; i < 18; i++) {
      const s = document.createElement('span');
      s.className = 'burst-item';
      s.textContent = FLOATIES[i % FLOATIES.length];
      s.style.setProperty('--dx', rand(-160, 160) + 'px');
      s.style.setProperty('--dy', rand(-280, -60) + 'px');
      s.style.setProperty('--rot', rand(-180, 180) + 'deg');
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 1200);
    }
  }

  function buildFloaties() {
    const wrap = $('#floaties');
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('span');
      s.textContent = FLOATIES[i % FLOATIES.length];
      s.style.left = rand(0, 96) + '%';
      s.style.fontSize = rand(16, 32) + 'px';
      s.style.animationDuration = rand(12, 26) + 's';
      s.style.animationDelay = -rand(0, 20) + 's';
      wrap.appendChild(s);
    }
  }

  /* =========================================================
     Wire everything up
     ========================================================= */
  function init() {
    buildFloaties();
    buildLayouts();
    buildFilters();
    buildAccessories();
    buildRingColors();
    buildSwatches();
    buildPills('#patterns', PATTERNS, 'pattern');
    buildPills('#shapes', SHAPES, 'shape');
    buildStickerTray();
    applyRing();

    $$('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));
    $('#brandLink').addEventListener('click', e => { e.preventDefault(); show('home'); });
    $('#homeBtn').addEventListener('click', () => show('home'));

    $('#boothBack').addEventListener('click', () => show('layout'));
    el.startBtn.addEventListener('click', runSequence);
    el.doneBtn.addEventListener('click', goEdit);
    $('#retryCam').addEventListener('click', startCamera);
    $('#flipBtn').addEventListener('click', () => {
      state.facing = state.facing === 'user' ? 'environment' : 'user';
      startCamera();
    });
    el.ringBtn.addEventListener('click', () => { state.ring = !state.ring; applyRing(); });
    $('#fileInput').addEventListener('change', e => {
      handleFiles(e.target.files);
      e.target.value = '';
    });

    $('#editBack').addEventListener('click', () => show('booth'));
    $('#startOver').addEventListener('click', () => show('layout'));
    $('#customColor').addEventListener('input', e => setFrame(e.target.value));
    $('#captionInput').addEventListener('input', e => { state.caption = e.target.value; render(); });
    $('#dateToggle').addEventListener('change', e => { state.showDate = e.target.checked; render(); });
    $('#stBigger').addEventListener('click', () => resizeSelected(1.2));
    $('#stSmaller').addEventListener('click', () => resizeSelected(1 / 1.2));
    $('#stDelete').addEventListener('click', deleteSelected);
    $('#stClear').addEventListener('click', () => { state.stickers = []; state.selected = null; renderStickers(); });
    $('#downloadBtn').addEventListener('click', download);

    el.wrap.addEventListener('pointerdown', e => {
      if (e.target.closest('.sticker')) return;
      state.selected = null;
      $$('.sticker', el.layer).forEach(n => n.classList.remove('selected'));
    });

    document.addEventListener('keydown', e => {
      if (state.screen === 'edit' && (e.key === 'Delete' || e.key === 'Backspace') && e.target === document.body) {
        deleteSelected();
      }
    });

    window.addEventListener('resize', () => {
      if (state.screen === 'edit') { fitPreview(); renderStickers(); }
    });

    /* Re-draw once the cute fonts have loaded so the caption looks right */
    if (document.fonts && document.fonts.load) {
      Promise.all([document.fonts.load('40px Pacifico'), document.fonts.load('500 26px Fredoka')])
        .then(() => { if (state.screen === 'edit') render(); })
        .catch(() => {});
    }
  }

  init();
})();