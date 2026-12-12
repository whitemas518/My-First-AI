/* ============================================================
   intro.js — full-screen opening animation (about 10 s).
   The animation is a real, tiny training run:
   fruit points → a boundary line learns by gradient descent (loss drops)
   → the line becomes one neuron → it grows into a network
   → the network "outputs" the tagline and a Start button.
   Plays automatically on the first visit to the home page only;
   can be replayed from the home page; honours prefers-reduced-motion.
   ============================================================ */
(function () {
  const { tr, $ } = MFA;
  const KEY = 'mfa.intro.seen';
  const ACC = '#0D9488', ACC_D = '#0F766E', INK = '#1C1917', MUTED = '#78716C', LINE = '#E7E5E4';
  const APPLE = '#DC2626', ORANGE = '#F59E0B';
  const T = { s1: 1.4, s2: 4.6, s3: 6.2, s4: 8.4, end: 10.2 }; // scene boundaries (seconds)

  // ---------- data + a real training trajectory (logistic regression) ----------
  function makeRun() {
    const r = ML.rng(11); const pts = [];
    const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / 3; };
    for (let i = 0; i < 18; i++) pts.push({ x: 0.32 + g() * 0.5, y: 0.64 + g() * 0.45, c: 0 });
    for (let i = 0; i < 18; i++) pts.push({ x: 0.68 + g() * 0.5, y: 0.36 + g() * 0.45, c: 1 });
    pts.forEach(p => { p.x = Math.min(.95, Math.max(.05, p.x)); p.y = Math.min(.95, Math.max(.05, p.y)); p.d = r() * 0.8; });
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

  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const lerp = (a, b, t) => a + (b - a) * t;

  // line w0*X + w1*Y + b = 0 (X,Y in model space) → two points in unit box
  function linePts(w, b) {
    const out = [];
    const toU = (X, Y) => [X / 6 + .5, Y / 6 + .5];
    if (Math.abs(w[1]) > 1e-6) { [-3, 3].forEach(X => out.push(toU(X, -(w[0] * X + b) / w[1]))); }
    else { [-3, 3].forEach(Y => out.push(toU(-b / w[0], Y))); }
    return out;
  }

  MFA.intro = function (opts = {}) {
    if ($('#intro')) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = document.createElement('div'); el.id = 'intro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', tr('開場動畫', 'Intro animation'));
    el.innerHTML = `<canvas></canvas>
      <button class="intro-skip" type="button">${tr('跳過', 'Skip')}</button>
      <div class="intro-cap" aria-live="polite"></div>
      <div class="intro-end"><div class="intro-kicker">My First AI</div><h1>Learning AI by Training AI.</h1><p>${tr('透過訓練 AI，認識 AI。不用寫程式，每個模型都在你的瀏覽器裡真的訓練。', 'Understand AI by training it yourself — no coding, every model really trains in your browser.')}</p>
        <div class="btns"><button class="btn go intro-go" type="button">${tr('開始探索', 'Start exploring')}${MFA.icon('arrow', 16)}</button><button class="btn intro-replay" type="button">${tr('再看一次', 'Replay')}</button></div></div>
      <div class="intro-dots">${[0, 1, 2, 3, 4].map(() => '<i></i>').join('')}</div>`;
    document.body.appendChild(el); document.body.classList.add('noscroll');
    requestAnimationFrame(() => el.classList.add('show'));
    const cv = $('canvas', el), ctx = cv.getContext('2d');
    const cap = $('.intro-cap', el), endBox = $('.intro-end', el), dots = [...el.querySelectorAll('.intro-dots i')];
    const run = makeRun();
    let W = 0, H = 0, dpr = 1, raf = 0, t0 = 0, done = false, lastCap = '';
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

    // network layout (relative to the screen)
    const layers = [2, 4, 4, 1];
    const netPos = () => {
      const cx = W / 2, cy = H * 0.46; const span = Math.min(W * 0.72, 620), hs = Math.min(H * 0.34, 260);
      return layers.map((n, li) => Array.from({ length: n }, (_, k) => ({ x: cx - span / 2 + span * li / (layers.length - 1), y: cy + (n === 1 ? 0 : -hs / 2 + hs * k / (n - 1)) })));
    };

    function caption(txt) { if (txt === lastCap) return; lastCap = txt; cap.classList.remove('on'); setTimeout(() => { cap.textContent = txt; cap.classList.toggle('on', !!txt); }, 180); }

    function drawPlot(box, t, alpha, noLoss) {
      // box = {x,y,s}; t = global time
      const { x: bx, y: by, s } = box; const U = (u, v) => [bx + u * s, by + (1 - v) * s];
      ctx.save(); ctx.globalAlpha = alpha;
      // frame
      ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(bx, by, s, s);
      // training step from time
      const k = Math.round(clamp01((t - T.s1) / (T.s2 - T.s1 - 0.4)) * (run.traj.length - 1));
      let st = run.traj[k];
      if (t < T.s1) { const wob = t * 3.1; st = { w: [run.traj[0].w[0] + Math.sin(wob) * 0.9, run.traj[0].w[1] + Math.cos(wob * 0.8) * 0.6], b: run.traj[0].b + Math.sin(wob * 1.3) * 0.6, L: run.traj[0].L }; }
      // region tint
      if (t > T.s1) {
        const n = 24, cs = s / n; const a = 0.10 * ease((t - T.s1) / 1.2);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const u = (i + .5) / n, v = (j + .5) / n; const z = st.w[0] * (u - .5) * 6 + st.w[1] * (v - .5) * 6 + st.b;
          ctx.fillStyle = z > 0 ? `rgba(245,158,11,${a})` : `rgba(220,38,38,${a})`; ctx.fillRect(bx + i * cs, by + (n - 1 - j) * cs, cs + .5, cs + .5);
        }
      }
      // points
      run.pts.forEach(p => {
        const a = ease((t - p.d) / 0.5); if (a <= 0) return;
        const [px, py] = U(p.x, p.y); const z = st.w[0] * (p.x - .5) * 6 + st.w[1] * (p.y - .5) * 6 + st.b; const wrong = (z > 0 ? 1 : 0) !== p.c;
        ctx.globalAlpha = alpha * a; ctx.beginPath(); ctx.arc(px, py, Math.max(4, s * 0.016) * (0.6 + 0.4 * a), 0, 7); ctx.fillStyle = p.c ? ORANGE : APPLE; ctx.fill();
        if (wrong && t > T.s1) { ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, Math.max(4, s * 0.016) + 4, 0, 7); ctx.stroke(); }
      });
      ctx.globalAlpha = alpha;
      // boundary line (clipped)
      const la = ease((t - 0.5) / 0.6);
      if (la > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(bx, by, s, s); ctx.clip();
        const [a, b2] = linePts(st.w, st.b); const [x1, y1] = U(a[0], a[1]), [x2, y2] = U(b2[0], b2[1]);
        ctx.globalAlpha = alpha * la; ctx.strokeStyle = ACC; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
      }
      // loss read-out + sparkline
      if (t > T.s1 - 0.2 && !noLoss) {
        const la2 = ease((t - T.s1 + 0.2) / 0.5); ctx.globalAlpha = alpha * la2;
        const fs = Math.max(12, Math.min(16, s * 0.04));
        ctx.font = `600 ${fs * 0.8}px system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.textBaseline = 'alphabetic';
        ctx.fillText('LOSS', bx, by - fs * 2.1);
        ctx.font = `700 ${fs * 1.5}px ui-monospace, Menlo, monospace`; ctx.fillStyle = INK; ctx.fillText(st.L.toFixed(3), bx, by - fs * 0.6);
        const sw = s * 0.42, sh = fs * 1.8, sx = bx + s - sw, sy = by - fs * 0.4 - sh; const L0 = run.traj[0].L;
        ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i <= k; i++) { const xx = sx + sw * i / (run.traj.length - 1), yy = sy + sh * (1 - run.traj[i].L / L0); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawNet(t, P, grow, alpha, pulseT) {
      ctx.save(); ctx.globalAlpha = alpha;
      const R = Math.max(9, Math.min(16, W * 0.02));
      // edges
      for (let li = 0; li < P.length - 1; li++) P[li].forEach((a, i) => P[li + 1].forEach((b, j) => {
        const g = clamp01(grow * (P.length - 1) - li); if (g <= 0) return;
        const seed = Math.sin((li + 1) * 12.9 + i * 7.1 + j * 3.3); const pos = seed > 0;
        ctx.strokeStyle = pos ? 'rgba(13,148,136,.55)' : 'rgba(120,113,108,.35)'; ctx.lineWidth = 1 + Math.abs(seed) * 2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(lerp(a.x, b.x, ease(g)), lerp(a.y, b.y, ease(g))); ctx.stroke();
        if (pulseT != null) { // signals travelling forward
          const ph = (pulseT * 1.4 - li * 0.45 + (i + j) * 0.07) % 1.6; if (ph > 0 && ph < 1) { ctx.fillStyle = ACC; ctx.beginPath(); ctx.arc(lerp(a.x, b.x, ph), lerp(a.y, b.y, ph), 2.6, 0, 7); ctx.fill(); }
        }
      }));
      // nodes
      P.forEach((L, li) => L.forEach(n => {
        const g = clamp01(grow * (P.length - 1) - li + 1); if (g <= 0) return;
        ctx.beginPath(); ctx.arc(n.x, n.y, R * ease(g), 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = li === P.length - 1 ? ACC_D : INK; ctx.stroke();
      }));
      ctx.restore();
    }

    function frame(now) {
      if (done) return;
      if (!t0) t0 = now; const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      const mobile = W < 640;
      const s0 = Math.min(W * 0.78, H * 0.5, 460); const box0 = { x: (W - s0) / 2, y: Math.max(80, (H - s0) / 2 - 30), s: s0 };
      const P = netPos(); const hub = P[2][1]; // the neuron the plot collapses into
      const bottom = Math.max(box0.y + s0, P[0][P[0].length - 1].y + 30); cap.style.top = Math.min(H - 90, bottom + 34) + 'px'; cap.style.bottom = 'auto';
      const scene = t < T.s1 ? 0 : t < T.s2 ? 1 : t < T.s3 ? 2 : t < T.s4 ? 3 : 4;
      dots.forEach((d, i) => d.classList.toggle('on', i <= scene));
      if (scene <= 1) {
        drawPlot(box0, t, 1);
        caption(scene === 0 ? tr('這是一些水果資料：蘋果和橘子', 'Some fruit data: apples and oranges') : tr('AI 一邊犯錯、一邊調整，自己找出分界線', 'The AI learns from its mistakes and finds the boundary'));
      } else if (scene === 2) {
        const p = ease((t - T.s2) / (T.s3 - T.s2 - 0.3));
        const s = lerp(s0, 30, p); const cx = lerp(box0.x + s0 / 2, hub.x, p), cy = lerp(box0.y + s0 / 2, hub.y, p);
        drawPlot({ x: cx - s / 2, y: cy - s / 2, s }, T.s2 - 0.01, 1 - p, true);
        // the single neuron with its two inputs
        const R = Math.max(9, Math.min(16, W * 0.02)) * lerp(2.2, 1, p);
        ctx.save(); ctx.globalAlpha = p;
        [P[0][0], P[0][1]].forEach(a => { ctx.strokeStyle = 'rgba(13,148,136,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lerp(cx, a.x, p), lerp(cy, a.y, p)); ctx.lineTo(cx, cy); ctx.stroke(); ctx.beginPath(); ctx.arc(lerp(cx, a.x, p), lerp(cy, a.y, p), R * 0.8, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); });
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = ACC; ctx.lineWidth = 3; ctx.stroke();
        ctx.font = `600 ${Math.max(11, R * 0.75)}px system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.textAlign = 'center';
        ctx.fillText(tr('顏色', 'colour'), P[0][0].x, P[0][0].y - R * 1.6); ctx.fillText(tr('重量', 'weight'), P[0][1].x, P[0][1].y + R * 2.4); ctx.textAlign = 'start';
        ctx.restore();
        caption(tr('剛剛那條線，其實就是一顆神經元', 'That line is really a single neuron'));
      } else {
        const grow = scene === 3 ? ease((t - T.s3) / (T.s4 - T.s3 - 0.4)) : 1;
        const fade = scene === 4 ? lerp(1, 0.1, ease((t - T.s4 - 0.4) / 0.8)) : 1;
        drawNet(t, P, Math.max(grow, 0.34), fade, t - T.s3);
        if (scene === 3) caption(tr('很多神經元連在一起，就是神經網路', 'Connect many neurons and you get a neural network'));
        else { caption(''); if (t > T.s4 + 0.5) endBox.classList.add('show'); }
      }
      if (t < T.end + 30) raf = requestAnimationFrame(frame); else raf = 0;
    }

    if (reduce) { // static final frame, no motion
      ctx.clearRect(0, 0, W, H); endBox.classList.add('show'); dots.forEach(d => d.classList.add('on'));
      $('.intro-replay', el).classList.add('hide');
      return;
    }
    raf = requestAnimationFrame(frame);
  };

  // auto-play once, only when the visitor arrives on the home page
  MFA.maybeIntro = function () {
    const route = (location.hash.replace(/^#\/?/, '') || 'home');
    if (route !== 'home' || MFA.ls.get(KEY) || /[?&]nointro/.test(location.search)) return;
    MFA.intro();
  };
})();
