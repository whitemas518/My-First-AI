/* ============================================================
   intro.js — full-screen opening sequence (about 26 s).
   A short tour of the whole site, every scene computed live:
   1-2  supervised: fruit points, a boundary line trained by gradient descent (loss drops)
   3    unsupervised: K-means centroids move and groups form
   4    reinforcement: value spreads back from the goal, then the car follows it
   5    the trained line collapses into one neuron
   6    neurons connect into a network, then the network gets deeper
   7    generative AI: predict the next token, one token at a time
   8    tagline + Start button
   Auto-plays on every home page load; replayable; Skip / Esc; reduced-motion → static end frame.
   ============================================================ */
(function () {
  const { tr, $ } = MFA;
  const KEY = 'mfa.intro.seen';
  const ACC = '#0D9488', ACC_D = '#0F766E', INK = '#1C1917', MUTED = '#78716C', LINE = '#E7E5E4';
  const APPLE = '#DC2626', ORANGE = '#F59E0B', GROUP = ['#0D9488', '#7C3AED', '#EA580C'];

  // scene list: [duration seconds, caption zh, caption en]
  const SCENES = [
    [2.6, '這是一些水果資料：蘋果和橘子', 'Some fruit data: apples and oranges'],
    [4.4, '監督式學習：AI 從「有答案」的資料裡，一步步修正出分界線', 'Supervised learning: from labelled data, the AI corrects itself into a boundary'],
    [4.4, '非監督式學習：沒有答案，AI 自己把相似的資料分成一群', 'Unsupervised learning: no answers — the AI groups similar data by itself'],
    [4.8, '強化學習：只靠獎勵，AI 學會一條通往終點的路', 'Reinforcement learning: guided only by rewards, the AI learns a route to the goal'],
    [2.8, '回到那條分界線：它其實就是一顆神經元', 'Back to that boundary line: it is really one neuron'],
    [3.8, '很多神經元連起來是神經網路；疊得更深，就是深度學習', 'Connect many neurons for a neural network; stack them deeper for deep learning'],
    [5.0, '生成式 AI：一次預測一個最可能的下一個字', 'Generative AI: predict the most likely next word, one at a time'],
    [99, '', '']
  ];
  const START = []; SCENES.reduce((a, s, i) => (START[i] = a, a + s[0]), 0);

  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---------- scene data (all computed, not drawn by hand) ----------
  function fruitRun() {
    const r = ML.rng(11); const pts = [];
    const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / 3; };
    for (let i = 0; i < 18; i++) pts.push({ x: 0.32 + g() * 0.5, y: 0.64 + g() * 0.45, c: 0 });
    for (let i = 0; i < 18; i++) pts.push({ x: 0.68 + g() * 0.5, y: 0.36 + g() * 0.45, c: 1 });
    pts.forEach(p => { p.x = Math.min(.95, Math.max(.05, p.x)); p.y = Math.min(.95, Math.max(.05, p.y)); p.d = r() * 1.2; });
    let w = [-0.6, 1.4], b = 0.9; const traj = [];
    const loss = () => { let L = 0; pts.forEach(p => { const z = w[0] * (p.x - .5) * 6 + w[1] * (p.y - .5) * 6 + b; const q = 1 / (1 + Math.exp(-z)); L -= p.c ? Math.log(q + 1e-9) : Math.log(1 - q + 1e-9); }); return L / pts.length; };
    for (let s = 0; s <= 220; s++) {
      traj.push({ w: w.slice(), b, L: loss() });
      let g0 = 0, g1 = 0, gb = 0;
      pts.forEach(p => { const X = (p.x - .5) * 6, Y = (p.y - .5) * 6; const q = 1 / (1 + Math.exp(-(w[0] * X + w[1] * Y + b))); const e = q - p.c; g0 += e * X; g1 += e * Y; gb += e; });
      const n = pts.length, lr = 0.05; w = [w[0] - lr * g0 / n, w[1] - lr * g1 / n]; b -= lr * gb / n;
    }
    return { pts, traj };
  }
  function kmeansRun() {
    const r = ML.rng(5); const pts = [];
    const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / 3; };
    [[.27, .7], [.72, .74], [.5, .26]].forEach(([cx, cy]) => { for (let i = 0; i < 16; i++) pts.push({ x: Math.min(.95, Math.max(.05, cx + g() * .32)), y: Math.min(.95, Math.max(.05, cy + g() * .3)), d: r() * .6 }); });
    let C = [[.3, .1], [.5, .1], [.7, .1]]; const steps = [C.map(c => c.slice())];
    for (let it = 0; it < 6; it++) {
      const A = pts.map(p => { let bi = 0, bd = 1e9; C.forEach((c, k) => { const d = (p.x - c[0]) ** 2 + (p.y - c[1]) ** 2; if (d < bd) { bd = d; bi = k; } }); return bi; });
      C = C.map((c, k) => { const m = pts.filter((_, i) => A[i] === k); return m.length ? [ML.mean(m.map(p => p.x)), ML.mean(m.map(p => p.y))] : c; });
      const prev = steps[steps.length - 1]; if (C.every((c, k) => Math.abs(c[0] - prev[k][0]) + Math.abs(c[1] - prev[k][1]) < 1e-4)) break;
      steps.push(C.map(c => c.slice()));
    }
    return { pts, steps };
  }
  function roadRun() {
    const Wd = 7, Hd = 5;
    const map = ['.......', '.#.#..#', '.#...#.', '...#.#.', '#.....G'];
    const cells = map.join('').split(''); const goal = cells.indexOf('G'); const start = 0;
    const nb = s => { const x = s % Wd, y = Math.floor(s / Wd); return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < Wd && b < Hd && cells[b * Wd + a] !== '#').map(([a, b]) => b * Wd + a); };
    // value iteration: reward 10 at the goal, -0.1 per step, gamma 0.9
    let V = cells.map(() => 0); const Vs = [V.slice()];
    for (let k = 0; k < 14; k++) { V = cells.map((c, s) => c === '#' ? 0 : s === goal ? 10 : Math.max(...nb(s).map(n => -0.1 + 0.9 * V[n]))); Vs.push(V.slice()); }
    const path = [start]; let s = start; for (let i = 0; i < 30 && s !== goal; i++) { s = nb(s).reduce((a, b) => (V[b] > V[a] ? b : a)); path.push(s); }
    return { Wd, Hd, cells, goal, start, Vs, path };
  }
  const TOKENS = {
    zh: { start: ['我們', '用'], steps: [
      [['訓練', .62], ['手機', .21], ['眼睛', .17]],
      [['AI', .71], ['小狗', .16], ['模型', .13]],
      [['來', .58], ['的', .27], ['，', .15]],
      [['認識', .66], ['討論', .19], ['畫', .15]],
      [['AI', .83], ['自己', .11], ['世界', .06]]] },
    en: { start: ['We', 'learn'], steps: [
      [['AI', .64], ['math', .21], ['music', .15]],
      [['by', .69], ['with', .19], ['and', .12]],
      [['training', .61], ['reading', .24], ['using', .15]],
      [['it', .74], ['models', .17], ['cats', .09]],
      [['ourselves', .52], ['today', .31], ['.', .17]]] }
  };

  function linePts(w, b) {
    const out = []; const toU = (X, Y) => [X / 6 + .5, Y / 6 + .5];
    if (Math.abs(w[1]) > 1e-6) [-3, 3].forEach(X => out.push(toU(X, -(w[0] * X + b) / w[1])));
    else [-3, 3].forEach(Y => out.push(toU(-b / w[0], Y)));
    return out;
  }

  MFA.intro = function (opts = {}) {
    if ($('#intro')) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = document.createElement('div'); el.id = 'intro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', tr('開場動畫', 'Intro animation'));
    el.innerHTML = `<canvas></canvas>
      <button class="intro-skip" type="button">${tr('跳過', 'Skip')}</button>
      <div class="intro-tag"></div>
      <div class="intro-cap" aria-live="polite"></div>
      <div class="intro-end"><div class="intro-kicker">My First AI</div><h1>Learning AI by Training AI.</h1><p>${tr('從分類、分群、強化學習，到神經網路與生成式 AI——每個模型都在你的瀏覽器裡真的訓練，不用寫程式。', 'From classification, clustering and reinforcement learning to neural networks and generative AI — every model really trains in your browser, no coding needed.')}</p>
        <div class="btns"><button class="btn go intro-go" type="button">${tr('開始探索', 'Start exploring')}${MFA.icon('arrow', 16)}</button><button class="btn intro-replay" type="button">${tr('再看一次', 'Replay')}</button></div></div>
      <div class="intro-dots">${SCENES.map(() => '<i></i>').join('')}</div>`;
    document.body.appendChild(el); document.body.classList.add('noscroll');
    requestAnimationFrame(() => el.classList.add('show'));
    const cv = $('canvas', el), ctx = cv.getContext('2d');
    const cap = $('.intro-cap', el), tagEl = $('.intro-tag', el), endBox = $('.intro-end', el), dots = [...el.querySelectorAll('.intro-dots i')];
    const F = fruitRun(), K = kmeansRun(), R = roadRun(), TK = TOKENS[MFA.lang === 'en' ? 'en' : 'zh'];
    let W = 0, H = 0, dpr = 1, raf = 0, t0 = 0, done = false, lastCap = null, lastTag = null;
    const size = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = el.clientWidth; H = el.clientHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); window.addEventListener('resize', size);

    const close = () => {
      if (done) return; done = true; cancelAnimationFrame(raf); MFA.ls.set(KEY, '1');
      el.classList.remove('show'); el.classList.add('hide'); document.body.classList.remove('noscroll');
      window.removeEventListener('resize', size); window.removeEventListener('keydown', onKey);
      setTimeout(() => el.remove(), 450);
    };
    const onKey = e => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', close, { once: true });
    $('.intro-skip', el).onclick = close;
    $('.intro-go', el).onclick = () => { close(); if (opts.onStart) opts.onStart(); };
    $('.intro-replay', el).onclick = () => { endBox.classList.remove('show'); t0 = performance.now(); if (!raf) raf = requestAnimationFrame(frame); };

    const setText = (node, txt, last) => { if (txt === last) return txt; node.classList.remove('on'); setTimeout(() => { node.textContent = txt; node.classList.toggle('on', !!txt); }, 200); return txt; };
    const caption = txt => { lastCap = setText(cap, txt, lastCap); };
    const tag = txt => { lastTag = setText(tagEl, txt, lastTag); };

    // ----- geometry -----
    const stage = () => { const s = Math.min(W * 0.8, H * 0.48, 440); return { x: (W - s) / 2, y: Math.max(90, (H - s) / 2 - 36), s }; };
    const netPos = layers => {
      const cx = W / 2, cy = H * 0.45; const span = Math.min(W * 0.78, 640), hs = Math.min(H * 0.32, 250);
      return layers.map((n, li) => Array.from({ length: n }, (_, k) => ({ x: cx - span / 2 + span * li / (layers.length - 1), y: cy + (n === 1 ? 0 : -hs / 2 + hs * k / (n - 1)) })));
    };
    const placeText = bottom => { const top = Math.min(H - 96, bottom + 30); cap.style.top = top + 'px'; tagEl.style.top = Math.max(56, stage().y - 82) + 'px'; };

    // ----- scene painters -----
    function fruitPlot(box, lt, mode, alpha) { // mode 0: wobble, 1: training, 2: final (frozen)
      const { x: bx, y: by, s } = box; const U = (u, v) => [bx + u * s, by + (1 - v) * s];
      ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(bx, by, s, s);
      let k = 0, st;
      if (mode === 0) { const wob = lt * 2.4; st = { w: [F.traj[0].w[0] + Math.sin(wob) * 0.9, F.traj[0].w[1] + Math.cos(wob * 0.8) * 0.6], b: F.traj[0].b + Math.sin(wob * 1.3) * 0.6, L: F.traj[0].L }; }
      else { k = mode === 2 ? F.traj.length - 1 : Math.round(Math.pow(clamp01(lt / (SCENES[1][0] - 0.6)), 1.7) * (F.traj.length - 1)); st = F.traj[k]; }
      if (mode > 0) {
        const n = 24, cs = s / n, a = 0.11 * (mode === 2 ? 1 : ease(lt / 1.2));
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = (i + .5) / n, v = (j + .5) / n; const z = st.w[0] * (u - .5) * 6 + st.w[1] * (v - .5) * 6 + st.b; ctx.fillStyle = z > 0 ? `rgba(245,158,11,${a})` : `rgba(220,38,38,${a})`; ctx.fillRect(bx + i * cs, by + (n - 1 - j) * cs, cs + .5, cs + .5); }
      }
      const pr = Math.max(4, s * 0.016);
      F.pts.forEach(p => {
        const a = mode === 0 ? ease((lt - p.d) / 0.6) : 1; if (a <= 0) return;
        const [px, py] = U(p.x, p.y); const z = st.w[0] * (p.x - .5) * 6 + st.w[1] * (p.y - .5) * 6 + st.b; const wrong = (z > 0 ? 1 : 0) !== p.c;
        ctx.globalAlpha = alpha * a; ctx.beginPath(); ctx.arc(px, py, pr * (0.6 + 0.4 * a), 0, 7); ctx.fillStyle = p.c ? ORANGE : APPLE; ctx.fill();
        if (wrong && mode === 1) { ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, pr + 4, 0, 7); ctx.stroke(); }
      });
      ctx.globalAlpha = alpha;
      const la = mode === 0 ? ease((lt - 1.0) / 0.6) : 1;
      if (la > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(bx, by, s, s); ctx.clip();
        const [a, b2] = linePts(st.w, st.b); const [x1, y1] = U(a[0], a[1]), [x2, y2] = U(b2[0], b2[1]);
        ctx.globalAlpha = alpha * la; ctx.strokeStyle = ACC; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
      }
      if (mode === 1) { // live loss + wrong count + sparkline
        const fs = Math.max(12, Math.min(16, s * 0.04)); const wrongN = F.pts.filter(p => ((st.w[0] * (p.x - .5) * 6 + st.w[1] * (p.y - .5) * 6 + st.b) > 0 ? 1 : 0) !== p.c).length;
        ctx.globalAlpha = alpha * ease(lt / 0.5);
        ctx.font = `600 ${fs * 0.78}px system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.fillText('LOSS', bx, by - fs * 2.1); ctx.fillText(tr('分錯', 'WRONG'), bx + s * 0.3, by - fs * 2.1);
        ctx.font = `700 ${fs * 1.45}px ui-monospace, Menlo, monospace`; ctx.fillStyle = INK; ctx.fillText(st.L.toFixed(3), bx, by - fs * 0.6); ctx.fillText(String(wrongN), bx + s * 0.3, by - fs * 0.6);
        const sw = s * 0.36, sh = fs * 1.8, sx = bx + s - sw, sy = by - fs * 0.4 - sh; const L0 = F.traj[0].L;
        ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i <= k; i++) { const xx = sx + sw * i / (F.traj.length - 1), yy = sy + sh * (1 - F.traj[i].L / L0); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
        ctx.stroke();
      }
      ctx.restore();
    }

    function kmeansPlot(box, lt) {
      const { x: bx, y: by, s } = box; const U = (u, v) => [bx + u * s, by + (1 - v) * s];
      ctx.save(); ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(bx, by, s, s);
      const appear = 1.0, per = 0.95; const f = Math.max(0, (lt - appear) / per); const i0 = Math.min(K.steps.length - 1, Math.floor(f)), i1 = Math.min(K.steps.length - 1, i0 + 1);
      const C = K.steps[i0].map((c, k) => [lerp(c[0], K.steps[i1][k][0], ease(f - i0)), lerp(c[1], K.steps[i1][k][1], ease(f - i0))]);
      const colorA = ease((lt - appear) / 0.6); const pr = Math.max(4, s * 0.016);
      K.pts.forEach(p => {
        const a = ease((lt - p.d) / 0.5); if (a <= 0) return;
        let bi = 0, bd = 1e9; C.forEach((c, k) => { const d = (p.x - c[0]) ** 2 + (p.y - c[1]) ** 2; if (d < bd) { bd = d; bi = k; } });
        const [px, py] = U(p.x, p.y);
        if (colorA > 0) { const [cx, cy] = U(C[bi][0], C[bi][1]); ctx.strokeStyle = GROUP[bi]; ctx.globalAlpha = a * colorA * 0.18; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(cx, cy); ctx.stroke(); }
        ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.fillStyle = '#A8A29E'; ctx.fill();
        if (colorA > 0) { ctx.globalAlpha = a * colorA; ctx.fillStyle = GROUP[bi]; ctx.fill(); }
      });
      if (lt > appear - 0.3) {
        ctx.globalAlpha = ease((lt - appear + 0.3) / 0.4);
        C.forEach((c, k) => { const [cx, cy] = U(c[0], c[1]); ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#fff'; ctx.strokeStyle = GROUP[k]; ctx.lineWidth = 3; ctx.fillRect(-8, -8, 16, 16); ctx.strokeRect(-8, -8, 16, 16); ctx.restore(); });
        const fs = Math.max(12, Math.min(16, s * 0.04));
        ctx.font = `600 ${fs * 0.78}px system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.fillText(tr('分群更新次數', 'ITERATION'), bx, by - fs * 2.1);
        ctx.font = `700 ${fs * 1.45}px ui-monospace, Menlo, monospace`; ctx.fillStyle = INK; ctx.fillText(String(Math.min(K.steps.length - 1, i0 + (f - i0 > .5 ? 1 : 0))), bx, by - fs * 0.6);
      }
      ctx.restore();
    }

    function roadPlot(box, lt) {
      const { x: bx, y: by, s } = box; const cw = s / R.Wd, gh = cw * R.Hd, oy = by + (s - gh) / 2;
      const ki = Math.min(R.Vs.length - 1, Math.floor(lt / 0.2)); const V = R.Vs[ki];
      const walkStart = 2.7; const steps = R.path.length - 1; const wp = clamp01((lt - walkStart) / 1.8) * steps;
      ctx.save();
      for (let i = 0; i < R.cells.length; i++) {
        const x = bx + (i % R.Wd) * cw, y = oy + Math.floor(i / R.Wd) * cw; const c = R.cells[i];
        ctx.fillStyle = c === '#' ? '#78716C' : i === R.goal ? '#99F6E4' : `rgba(13,148,136,${clamp01(V[i] / 10) * 0.55})`;
        ctx.fillRect(x + 2, y + 2, cw - 4, cw - 4);
        if (c !== '#') { ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(x + 2, y + 2, cw - 4, cw - 4); }
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${cw * 0.5}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.fillStyle = INK; ctx.fillText('🏁', bx + (R.goal % R.Wd + .5) * cw, oy + (Math.floor(R.goal / R.Wd) + .5) * cw);
      const at = i => [bx + (R.path[i] % R.Wd + .5) * cw, oy + (Math.floor(R.path[i] / R.Wd) + .5) * cw];
      if (wp > 0) {
        ctx.strokeStyle = ACC_D; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(...at(0));
        for (let i = 1; i <= Math.floor(wp); i++) ctx.lineTo(...at(i));
        const fi = Math.min(steps, Math.floor(wp) + 1), fr = wp - Math.floor(wp); if (fr > 0) { const a = at(Math.floor(wp)), b = at(fi); ctx.lineTo(lerp(a[0], b[0], fr), lerp(a[1], b[1], fr)); }
        ctx.stroke();
      }
      const i0 = Math.floor(wp), i1 = Math.min(steps, i0 + 1), fr = wp - i0; const a = at(i0), b = at(i1);
      ctx.fillText('🚗', lerp(a[0], b[0], fr), lerp(a[1], b[1], fr));
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
      const fs = Math.max(12, Math.min(16, s * 0.04));
      ctx.font = `600 ${fs * 0.78}px system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.fillText(tr('獎勵往回傳遞的次數', 'REWARD PROPAGATION'), bx, oy - fs * 2.1);
      ctx.font = `700 ${fs * 1.45}px ui-monospace, Menlo, monospace`; ctx.fillStyle = INK; ctx.fillText(String(ki), bx, oy - fs * 0.6);
      ctx.restore();
      return oy + gh;
    }

    function drawNet(P, grow, alpha, pulseT) {
      ctx.save(); ctx.globalAlpha *= alpha;
      const Rr = Math.max(8, Math.min(15, W * 0.019));
      for (let li = 0; li < P.length - 1; li++) P[li].forEach((a, i) => P[li + 1].forEach((b, j) => {
        const g = clamp01(grow * (P.length - 1) - li); if (g <= 0) return;
        const seed = Math.sin((li + 1) * 12.9 + i * 7.1 + j * 3.3);
        ctx.strokeStyle = seed > 0 ? 'rgba(13,148,136,.5)' : 'rgba(120,113,108,.3)'; ctx.lineWidth = 0.8 + Math.abs(seed) * 1.8;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(lerp(a.x, b.x, ease(g)), lerp(a.y, b.y, ease(g))); ctx.stroke();
        if (pulseT != null && g >= 1) { const ph = (pulseT * 1.1 - li * 0.4 + (i + j) * 0.07) % 1.8; if (ph > 0 && ph < 1) { ctx.fillStyle = ACC; ctx.beginPath(); ctx.arc(lerp(a.x, b.x, ph), lerp(a.y, b.y, ph), 2.4, 0, 7); ctx.fill(); } }
      }));
      P.forEach((L, li) => L.forEach(n => { const g = clamp01(grow * (P.length - 1) - li + 1); if (g <= 0) return; ctx.beginPath(); ctx.arc(n.x, n.y, Rr * ease(g), 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = li === P.length - 1 ? ACC_D : INK; ctx.stroke(); }));
      ctx.restore();
    }
    const netAt = deep => deep ? netPos([2, 5, 5, 5, 5, 1]) : netPos([2, 4, 4, 1]);

    function textGen(lt) {
      const mobile = W < 640; const fs = mobile ? 20 : 30; const per = (SCENES[6][0] - 0.6) / TK.steps.length; const k = Math.min(TK.steps.length, Math.floor(lt / per)); const sub = lt - k * per;
      const toks = TK.start.concat(TK.steps.slice(0, k).map(c => c[0][0]));
      const cy = H * 0.34; ctx.save(); ctx.textBaseline = 'middle';
      ctx.font = `700 ${fs}px system-ui, sans-serif`;
      const gap = fs * 0.22; const widths = toks.map(t => ctx.measureText(t).width + fs * 0.5);
      const total = widths.reduce((a, b) => a + b + gap, 0) + (k < TK.steps.length ? fs * 2.2 : 0); let x = Math.max(12, (W - total) / 2);
      toks.forEach((t, i) => {
        const w = widths[i]; const isNew = i >= TK.start.length && i === toks.length - 1 && sub < 0.7;
        ctx.fillStyle = isNew ? '#CCFBF1' : '#F5F5F4'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, cy - fs * 0.85, w, fs * 1.7, 8); else ctx.rect(x, cy - fs * 0.85, w, fs * 1.7); ctx.fill();
        ctx.fillStyle = INK; ctx.fillText(t, x + fs * 0.25, cy); x += w + gap;
      });
      let bottom = cy + fs * 1.5;
      if (k < TK.steps.length) {
        ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.strokeRect(x, cy - fs * 0.85, fs * 2.2, fs * 1.7); ctx.setLineDash([]);
        ctx.fillStyle = ACC; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(lt * 8); ctx.fillText('?', x + fs * 0.85, cy); ctx.globalAlpha = 1;
        const cands = TK.steps[k]; const show = ease(sub / (per * 0.4));
        const bw = Math.min(W * 0.78, 420), bx = (W - bw) / 2, by = cy + fs * 2; const rh = mobile ? 26 : 30;
        ctx.font = `600 ${mobile ? 12 : 13}px system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.fillText(tr('模型對下一個字的預測機率', 'Predicted probability of the next word'), bx, by);
        cands.forEach(([t, p], i) => {
          const y = by + 16 + i * (rh + 6); const lw = bw * 0.26;
          ctx.globalAlpha = show; ctx.font = `600 ${mobile ? 14 : 16}px system-ui, sans-serif`; ctx.fillStyle = INK; ctx.fillText(t, bx, y + rh / 2);
          ctx.fillStyle = '#F5F5F4'; ctx.fillRect(bx + lw, y + 4, bw - lw - 48, rh - 8);
          ctx.fillStyle = i === 0 ? ACC : '#A8A29E'; ctx.fillRect(bx + lw, y + 4, (bw - lw - 48) * p * show, rh - 8);
          ctx.fillStyle = MUTED; ctx.font = `600 ${mobile ? 12 : 13}px ui-monospace, Menlo, monospace`; ctx.fillText(Math.round(p * 100) + '%', bx + bw - 40, y + rh / 2);
        });
        ctx.globalAlpha = 1; bottom = by + 16 + 3 * (rh + 6);
      }
      ctx.restore(); return bottom;
    }

    const TAGS = [['01 學習方式 · 分類', '01 Learning styles · classification'], ['01 學習方式 · 分類', '01 Learning styles · classification'], ['01 學習方式 · 分群', '01 Learning styles · clustering'], ['01 學習方式 · 強化學習', '01 Learning styles · reinforcement'], ['02 神經網路', '02 Neural networks'], ['03 深度學習', '03 Deep learning'], ['04 現代 AI', '04 Modern AI'], ['', '']];

    function frame(now) {
      if (done) return;
      if (!t0) t0 = now; const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      let sc = SCENES.length - 1; for (let i = 0; i < SCENES.length; i++) if (t < START[i] + SCENES[i][0]) { sc = i; break; }
      const lt = t - START[sc]; const box = stage(); let bottom = box.y + box.s;
      dots.forEach((d, i) => d.classList.toggle('on', i <= sc));
      const fadeIn = ease(lt / 0.5);
      tag(tr(TAGS[sc][0], TAGS[sc][1]));
      if (sc === 0) fruitPlot(box, lt, 0, 1);
      else if (sc === 1) fruitPlot(box, lt, 1, 1);
      else if (sc === 2) { ctx.save(); ctx.globalAlpha = fadeIn; kmeansPlot(box, lt); ctx.restore(); }
      else if (sc === 3) { ctx.save(); ctx.globalAlpha = fadeIn; bottom = roadPlot(box, lt); ctx.restore(); }
      else if (sc === 4) {
        const P = netAt(false); const hub = P[1][1];
        const p = ease((lt - 0.5) / 1.4); const s = lerp(box.s, 30, p); const cx = lerp(box.x + box.s / 2, hub.x, p), cy = lerp(box.y + box.s / 2, hub.y, p);
        if (p < 1) fruitPlot({ x: cx - s / 2, y: cy - s / 2, s }, 0, 2, (1 - p) * ease(lt / 0.4));
        const Rr = Math.max(8, Math.min(15, W * 0.019)) * lerp(2.2, 1, p);
        ctx.save(); ctx.globalAlpha = p;
        P[0].forEach(a => { ctx.strokeStyle = 'rgba(13,148,136,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(cx, cy); ctx.stroke(); ctx.beginPath(); ctx.arc(a.x, a.y, Rr * 0.8, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); });
        ctx.beginPath(); ctx.arc(cx, cy, Rr, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = ACC; ctx.lineWidth = 3; ctx.stroke();
        ctx.font = `600 ${Math.max(11, Rr * 0.8)}px system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.textAlign = 'center';
        ctx.fillText(tr('顏色', 'colour'), P[0][0].x, P[0][0].y - Rr * 1.8); ctx.fillText(tr('重量', 'weight'), P[0][1].x, P[0][1].y + Rr * 2.4);
        ctx.fillStyle = INK; ctx.fillText('w₁·x₁ + w₂·x₂ + b', cx, cy - Rr * 2); ctx.textAlign = 'start'; ctx.restore();
        bottom = P[0][1].y + 40;
      } else if (sc === 5) {
        const d = SCENES[5][0]; const cut = d * 0.55; const deep = lt > cut;
        if (!deep) drawNet(netAt(false), Math.max(ease(lt / 1.6), 0.34), 1, lt);
        else { const f = ease((lt - cut) / 0.6); drawNet(netAt(false), 1, 1 - f, null); drawNet(netAt(true), 1, f, lt); }
        bottom = netAt(deep)[0][1].y + 40;
      } else if (sc === 6) {
        ctx.save(); ctx.globalAlpha = 0.08; drawNet(netAt(true), 1, 1, lt); ctx.restore();
        ctx.save(); ctx.globalAlpha = fadeIn; bottom = textGen(lt); ctx.restore();
      } else {
        drawNet(netAt(true), 1, lerp(0.25, 0.08, ease(lt / 0.8)), lt);
        if (lt > 0.3) endBox.classList.add('show');
      }
      caption(SCENES[sc][MFA.lang === 'en' ? 2 : 1]);
      placeText(bottom);
      if (t < START[SCENES.length - 1] + 30) raf = requestAnimationFrame(frame); else raf = 0;
    }

    if (reduce) { ctx.clearRect(0, 0, W, H); endBox.classList.add('show'); dots.forEach(d => d.classList.add('on')); $('.intro-replay', el).textContent = tr('播放動畫', 'Play animation'); return; }
    raf = requestAnimationFrame(frame);
  };

  MFA.maybeIntro = function () {
    const route = (location.hash.replace(/^#\/?/, '') || 'home');
    if (route !== 'home' || /[?&]nointro/.test(location.search)) return; // plays on every arrival at the home page
    MFA.intro();
  };
})();
