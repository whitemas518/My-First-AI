/* ============================================================
   intro.js — full-screen, paged opening sequence.
   It follows the site's thread: each stage starts where the previous one fails.
   Every number is computed live from the same banana data and the same models
   as the limit experiments in js/thread.js (MFA.DATA.ripe, same seeds / epochs).
   0  the banana data: tasty ones sit in the middle
   1  stage 1: a straight line trained by gradient descent — stuck near the majority guess
   2  why: any straight line cuts only once; the tasty region is an island
   3  stage 2: that line is exactly one neuron
   4  3 hidden neurons: three lines combine, the boundary bends
   5  64 neurons: train ↑ test ↓ — memorising
   6  stage 3: deep learning, checked on unseen data
   7  the same upgrade on the other two paths (clustering, rewards)
   8  stage 4: next-token prediction = the same classification, vocabulary as classes
   9  preference feedback: rewards from stage 1 return
   10 tagline + Start
   Scenes advance continuously unless paused. Esc exits. Reduced motion shows each final frame.
   ============================================================ */
(function () {
  const { tr, $ } = MFA;
  const KEY = 'mfa.intro.seen';
  const ACC = '#2DD4BF', ACC_D = '#5EEAD4', INK = '#ECEAE6', MUTED = '#A3A3AC', LINE = 'rgba(255,255,255,.12)';
  const SURF = '#15171D', CHIP = 'rgba(255,255,255,.07)', CHIP_HI = 'rgba(94,234,212,.2)', GREY = '#6B6F78';
  const YES = '#2DD4BF', NO = '#F97316', HL = ['#A78BFA', '#60A5FA', '#F472B6'];

  // [seconds, caption zh, caption en, sub zh, sub en, tag zh, tag en]
  const SCENES = [
    [4.0, '問題：這根香蕉好不好吃？', 'The question: is this banana tasty?', '橫軸是顏色（綠→黃→褐），縱軸是軟硬度。好吃的在中間：不能太生，也不能太熟。', 'Across: colour (green → yellow → brown). Up: softness. Tasty ones sit in the middle — not too green, not too ripe.', '同一份資料，走完四個階段', 'One dataset, four stages'],
    [6.0, '第 1 階段：用一條直線來分', 'Stage 1: separate them with a straight line', '模型每猜錯一次就算出誤差（Loss），再用梯度下降把線往「錯更少」的方向挪一點。', 'Each wrong guess adds to the error (Loss); gradient descent nudges the line toward fewer mistakes.', '01 學習方式 · 監督式學習', '01 Learning · supervised'],
    [5.0, '卡住了：再怎麼訓練，直線只能切一刀', 'Stuck: however long it trains, a line cuts only once', '好吃區是一座被包圍的「島」，直線不管放哪都會切錯一大片，所以訓練把它推出了畫面：等於全部猜「不好吃」。問題不在訓練，而在模型本身。', 'The tasty region is an island: wherever a line goes it cuts off a big wrong slice, so training pushed it out of the picture — the same as always guessing “not tasty”. The problem is the model, not the training.', '01 學習方式 · 這一站的極限', '01 Learning · the limit'],
    [5.0, '第 2 階段：這條直線，其實就是一顆神經元', 'Stage 2: that line is exactly one neuron', '加權相加 w₁·顏色 + w₂·軟硬度 + b，再用 σ 轉成機率。一顆神經元的邊界，永遠是一條直線。', 'Weighted sum w₁·colour + w₂·softness + b, squashed by σ into a probability. One neuron’s boundary is always a straight line.', '02 神經網路', '02 Neural networks'],
    [7.5, '加 3 顆神經元：三條線組合起來，邊界就彎了', 'Add 3 neurons: three lines combine and the boundary bends', '每顆隱藏神經元各畫一條直線（虛線），輸出神經元把它們加權組合，圍出中間的「好吃區」。', 'Each hidden neuron draws one line (dashed); the output neuron weighs them together and encloses the tasty middle.', '02 神經網路 · 隱藏層', '02 Neural networks · hidden layer'],
    [6.5, '那神經元越多越好嗎？', 'So are more neurons always better?', '64 顆神經元、257 個參數，比 120 筆訓練資料還多：它把雜訊也背下來，訓練幾乎全對，沒看過的資料反而變差。', '64 neurons, 257 parameters — more than the 120 training points. It memorises the noise: near-perfect on training data, worse on data it has not seen.', '02 神經網路 · 新的問題', '02 Neural networks · a new problem'],
    [5.5, '第 3 階段：深度學習——更深，但要經得起檢驗', 'Stage 3: deep learning — deeper, but it must pass the test', '更多層能學更複雜的規律；判斷它是真的學會還是在背答案，靠的是沒看過的測試資料。', 'More layers can learn richer patterns; whether it learned or memorised is decided on test data it has never seen.', '03 深度學習', '03 Deep learning'],
    [5.5, '另外兩條路，也是同樣的升級', 'The other two paths make the same upgrade', '每一站都從上一站的極限開始：人挑欄位不夠，就讓網路自己學特徵；表格記不完，就讓網路舉一反三。', 'Each stage starts at the previous one’s limit: hand-picked columns are not enough, so a network learns features; a table cannot hold it all, so a network generalises.', '01 → 03 三條主線', '01 → 03 three paths'],
    [7.5, '第 4 階段：預測下一個字，也是同一種分類', 'Stage 4: predicting the next word is the same classification', '香蕉只有 2 個類別；語言模型的類別是整個詞彙表。Loss 一樣是 −log p(正確答案)，答案就是文字裡真正的下一個字。', 'The banana had 2 classes; a language model’s classes are the whole vocabulary. Same loss, −log p(right answer), and the answer is the real next word in the text.', '04 現代 AI · 自監督預訓練', '04 Modern AI · self-supervised pre-training'],
    [5.5, '最後，用人類的偏好當獎勵', 'Finally, use human preferences as the reward', '人比較兩個回答、選出比較好的；模型往高獎勵的方向調整。第 1 階段的強化學習，在這裡又回來了。', 'People compare two answers and pick the better one; the model shifts toward high reward. Stage-1 reinforcement learning returns here.', '04 現代 AI · 偏好回饋', '04 Modern AI · preference feedback'],
    [30, '', '', '', '', '', '']
  ];

  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---------- the models (same data, seeds and epochs as the limit experiments) ----------
  function prepare() {
    const data = MFA.DATA.ripe(); const trn = data.filter(d => !d.test), te = data.filter(d => d.test);
    const X = trn.map(d => [d.x, d.y]);
    const prob = m => (x, y) => { const p = m.predict([x, y]); return p.length === 1 ? p[0] : p[1]; };
    const accOf = (f, ds) => ds.filter(d => (f(d.x, d.y) > 0.5 ? 1 : 0) === d.c).length / ds.length;
    const snapRun = (sizes, epochs, lr, seed, every) => { const due = typeof every === 'function' ? every : e => e % every === 0;
      const m = new ML.MLP(sizes, { act: 'tanh', out: sizes[sizes.length - 1] === 1 ? 'sigmoid' : 'softmax', seed });
      const Y = trn.map(d => sizes[sizes.length - 1] === 1 ? [d.c] : [1 - d.c, d.c]); const snaps = [];
      const keep = () => { const c = m.clone(); snaps.push({ m: c, f: prob(c), te: 0, L: 0 }); };
      keep();
      for (let e = 1; e <= epochs; e++) { const L = m.trainBatch(X, Y, lr); if (due(e)) { keep(); snaps[snaps.length - 1].L = L; } }
      snaps.forEach(s => { s.te = accOf(s.f, te); s.tr = accOf(s.f, trn); });
      snaps[0].L = snaps[1] ? snaps[1].L : 0;
      return snaps;
    };
    const lin = snapRun([2, 2], 300, 0.03, 3, e => e <= 40 || e % 10 === 0); // early epochs densely: that is when the line moves
    const three = snapRun([2, 3, 1], 600, 0.05, 5, 15);
    const base = Math.max(te.filter(d => d.c).length, te.filter(d => !d.c).length) / te.length;
    return { data, trn, te, lin, three, base, many: null, accOf, prob };
  }
  // the 64-neuron model is trained in small chunks while the first scenes play
  function trainManyLater(D, ready) {
    const m = new ML.MLP([2, 64, 1], { act: 'tanh', out: 'sigmoid', seed: 5 });
    const X = D.trn.map(d => [d.x, d.y]), Y = D.trn.map(d => [d.c]); let e = 0; let stop = false;
    const chunk = () => { if (stop) return; for (let k = 0; k < 60 && e < 600; k++, e++) m.trainBatch(X, Y, 0.05);
      if (e < 600) setTimeout(chunk, 16); else { const f = D.prob(m); D.many = { m, f, te: D.accOf(f, D.te), tr: D.accOf(f, D.trn), params: m.paramCount() }; ready(); } };
    setTimeout(chunk, 300);
    return () => { stop = true; };
  }

  const TOKENS = {
    zh: { start: ['我們', '用'], steps: [
      [['資料', .58], ['手機', .24], ['眼睛', .18]],
      [['訓練', .66], ['的', .20], ['，', .14]],
      [['模型', .71], ['小狗', .16], ['AI', .13]]] },
    en: { start: ['We', 'use'], steps: [
      [['data', .61], ['phones', .22], ['music', .17]],
      [['to', .64], ['and', .21], ['for', .15]],
      [['train', .68], ['read', .19], ['cook', .13]]] }
  };
  const PREF = { zh: { ctx: '這個模型', c: [['很有幫助', .34, 1], ['不知道', .41, -1], ['有點難懂', .25, 0]] }, en: { ctx: 'This model is', c: [['really helpful', .34, 1], ['not sure', .41, -1], ['hard to follow', .25, 0]] } };

  MFA.intro = function (opts = {}) {
    if ($('#intro')) return;
    if (!MFA.DATA || !MFA.DATA.ripe) return;
    if (document.fonts && document.fonts.load) document.fonts.load('400 16px InterVar').catch(() => {});
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = document.createElement('dialog');
    el.id = 'intro';
    el.innerHTML = `
      <div class="intro-head">
        <button class="intro-control intro-play" type="button"></button>
        <div class="intro-tag"></div>
        <button class="intro-control intro-lang" type="button"></button>
      </div>
      <div class="intro-stage">
        <canvas></canvas>
        <div class="intro-end" hidden>
          <div class="intro-kicker">My First AI</div><h1></h1><p></p>
          <div class="btns">
            <button class="btn go intro-go" type="button"><span></span>${MFA.icon('arrow', 16)}</button>
            <button class="btn intro-replay" type="button"></button>
          </div>
        </div>
      </div>
      <div class="intro-cap" aria-live="polite"><div></div><small></small></div>
      <div class="intro-nav">
        <button class="intro-control intro-prev" type="button"></button>
        <span class="intro-page" aria-live="polite"></span>
        <button class="intro-control intro-next" type="button"></button>
        <div class="intro-dots">${SCENES.map(() => '<i></i>').join('')}</div>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('noscroll');
    const cv = $('canvas', el), ctx = cv.getContext('2d');
    const cap = $('.intro-cap', el), endBox = $('.intro-end', el);
    const prev = $('.intro-prev', el), next = $('.intro-next', el), lang = $('.intro-lang', el);
    const last = SCENES.length - 1;
    const D = prepare();
    const play = $('.intro-play', el);
    let W, H, raf, t0, sc = 0;
    let pausedAt = reduce ? performance.now() : null;
    let still = reduce; // Show static frames until playback is explicitly requested.
    const stopMany = trainManyLater(D, () => { if (sc === 5) select(sc); });

    function close() {
      cancelAnimationFrame(raf);
      stopMany();
      observer.disconnect();
      window.removeEventListener('hashchange', close);
      MFA.ls.set(KEY, '1');
      document.body.classList.remove('noscroll');
      el.close();
      el.remove();
    }
    el.oncancel = e => { e.preventDefault(); close(); };
    window.addEventListener('hashchange', close);
    $('.intro-go', el).onclick = () => { close(); if (opts.onStart) opts.onStart(); };
    $('.intro-replay', el).onclick = () => { pausedAt = null; still = false; select(0); next.focus(); };
    play.onclick = () => {
      const now = performance.now();
      if (pausedAt === null) {
        pausedAt = now;
      } else {
        t0 += now - pausedAt;
        pausedAt = null;
        still = false;
      }
      refresh();
    };
    prev.onclick = () => select(sc - 1);
    next.onclick = () => select(sc + 1);
    lang.onclick = () => { MFA.toggleLanguage(); refresh(); };

    function select(index) {
      if (index < 0 || index > last) return;
      sc = index;
      t0 = pausedAt ?? performance.now();
      play.disabled = false;
      prev.disabled = sc === 0;
      next.disabled = sc === last;
      endBox.hidden = sc !== last;
      cap.hidden = sc === last;
      $('.intro-page', el).textContent = String(sc + 1).padStart(2, '0') + ' / ' + SCENES.length;
      el.querySelectorAll('.intro-dots i').forEach((d, i) => d.classList.toggle('on', i <= sc));
      refresh();
    }

    function refresh() {
      const [, zh, en, subZh, subEn, tagZh, tagEn] = SCENES[sc];
      el.setAttribute('aria-label', tr('開場動畫', 'Intro animation'));
      play.textContent = pausedAt === null ? tr('暫停', 'Pause') : tr('繼續播放', 'Resume');
      lang.textContent = tr('EN', '繁中');
      prev.textContent = tr('← 上一頁', '← Previous');
      next.textContent = tr('下一頁 →', 'Next →');
      $('.intro-tag', el).textContent = tr(tagZh, tagEn);
      $('div', cap).textContent = tr(zh, en);
      $('small', cap).textContent = tr(subZh, subEn);
      $('h1', endBox).textContent = tr('透過訓練 AI，認識 AI。', 'Learning AI by Training AI.');
      $('p', endBox).textContent = tr('從一條直線到語言模型：每一站都從上一站的極限開始，每個模型都在你的瀏覽器裡真的訓練，不用寫程式。', 'From a straight line to a language model: every stage starts where the last one fails, and every model really trains in your browser — no coding needed.');
      $('.intro-go span', el).textContent = tr('開始探索', 'Start exploring');
      $('.intro-replay', el).textContent = tr('再看一次', 'Replay');
      resize();
    }

    function resize() {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      // Keep labels readable and the aspect ratio intact on short or narrow screens.
      const scale = Math.min(1, w / (sc === 6 ? 480 : sc >= 7 ? 420 : 320), h / 320);
      W = w / scale;
      H = h / scale;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = w * dpr;
      cv.height = h * dpr;
      ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      cancelAnimationFrame(raf);
      frame(performance.now());
    }

    // ----- geometry -----
    const mobile = () => W < 640;
    const stage = () => {
      const s = Math.min(W * 0.78, H - 90, 400);
      return { x: (W - s) / 2, y: (H - s) / 2 + 12, s };
    };
    const netPos = (layers, cx = W / 2, cy = H * 0.4, span = Math.min(W * 0.78, 640), hs = Math.min(H * 0.3, 240)) =>
      layers.map((n, li) => Array.from({ length: n }, (_, k) => ({ x: cx - span / 2 + span * li / (layers.length - 1), y: cy + (n === 1 ? 0 : -hs / 2 + hs * k / (n - 1)) })));
    const fsz = s => Math.max(12, Math.min(16, s * 0.04));

    // ----- painters -----
    function stat(x, y, label, value, s, color = INK) {
      const fs = fsz(s); ctx.font = `500 ${fs * 0.78}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.fillText(label, x, y - fs * 2.1);
      ctx.font = `600 ${fs * 1.45}px ui-monospace, Menlo, monospace`; ctx.fillStyle = color; ctx.fillText(value, x, y - fs * 0.6);
    }
    // the banana plot. o: {f: prob(x,y), fillA, ptsA (or fn(d)->alpha), lines:[[a,b,c,color]], island, test (hollow test pts + rings), wrong}
    function plot(box, o) {
      const { x: bx, y: by, s } = box; const U = (x, y) => [bx + (x + 1) / 2 * s, by + (1 - (y + 1) / 2) * s];
      ctx.save(); ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
      ctx.fillStyle = SURF; ctx.fillRect(bx, by, s, s); ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(bx, by, s, s);
      if (o.f && o.fillA > 0) {
        const n = 34, cs = s / n; const a0 = ctx.globalAlpha;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = o.f((i + .5) / n * 2 - 1, (j + .5) / n * 2 - 1); ctx.globalAlpha = a0 * o.fillA * (0.06 + 0.3 * Math.abs(q - 0.5) * 2) * (q > 0.5 ? 1 : 0.45); ctx.fillStyle = q > 0.5 ? YES : NO; const x0 = Math.round(bx + i * cs), x1 = Math.round(bx + (i + 1) * cs), y0 = Math.round(by + (n - 1 - j) * cs), y1 = Math.round(by + (n - j) * cs); ctx.fillRect(x0, y0, x1 - x0, y1 - y0); }
        ctx.globalAlpha = a0;
      }
      if (o.island > 0) { // the true "tasty" region: (0.9x)² + (1.1y)² < 0.38
        const [cx, cy] = U(0, 0); ctx.save(); ctx.globalAlpha *= o.island; ctx.setLineDash([7, 6]); ctx.strokeStyle = ACC_D; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(cx, cy, Math.sqrt(.38) / .9 / 2 * s, Math.sqrt(.38) / 1.1 / 2 * s, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        ctx.font = `600 ${fsz(s)}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = ACC_D; ctx.textAlign = 'center'; ctx.fillText(tr('好吃區', 'tasty zone'), cx, cy - Math.sqrt(.38) / 1.1 / 2 * s - 8); ctx.textAlign = 'start'; ctx.restore();
      }
      const pr = Math.max(3.2, s * 0.012);
      D.data.forEach((d, i) => {
        const a = typeof o.ptsA === 'function' ? o.ptsA(d, i) : (o.ptsA == null ? 1 : o.ptsA); if (a <= 0) return;
        const [px, py] = U(d.x, d.y); const col = d.c ? YES : NO; const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * a;
        const hollow = o.test && d.test; const faded = o.test && !d.test;
        if (faded) ctx.globalAlpha = a0 * a * 0.35;
        ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.fillStyle = hollow ? SURF : col; ctx.fill(); if (hollow) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); }
        if (o.wrong && o.f && (!o.test || d.test) && ((o.f(d.x, d.y) > 0.5 ? 1 : 0) !== d.c)) { ctx.globalAlpha = a0 * a; ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(px, py, pr + 4, 0, 7); ctx.stroke(); }
        ctx.globalAlpha = a0;
      });
      if (o.lines) {
        ctx.save(); ctx.beginPath(); ctx.rect(bx, by, s, s); ctx.clip();
        o.lines.forEach(([a, b, c, col, dash, la]) => {
          if (la != null && la <= 0) return; const pts = [];
          if (Math.abs(b) > 1e-6) [-1.2, 1.2].forEach(x => pts.push(U(x, -(a * x + c) / b))); else if (Math.abs(a) > 1e-6) [-1.2, 1.2].forEach(y => pts.push(U(-c / a, y)));
          if (pts.length < 2) return; const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * (la == null ? 1 : la);
          ctx.strokeStyle = col || ACC; ctx.lineWidth = dash ? 2 : 3; ctx.setLineDash(dash ? [7, 5] : []); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.stroke(); ctx.globalAlpha = a0;
        });
        ctx.setLineDash([]); ctx.restore();
      }
      // axes
      const fs = fsz(s); ctx.font = `600 ${fs * 0.75}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = MUTED;
      ctx.fillText(tr('顏色：綠 → 黃 → 褐', 'colour: green → yellow → brown'), bx, by + s + fs * 1.15);
      ctx.save(); ctx.translate(bx - fs * 0.55, by + s); ctx.rotate(-Math.PI / 2); ctx.fillText(tr('軟硬度：硬 → 軟', 'softness: firm → soft'), 0, 0); ctx.restore();
      ctx.restore();
      return by + s + fs * 1.6;
    }
    // when the boundary has left the square, point to where it went
    function offMark(box, [a, b, c]) {
      const n2 = a * a + b * b; if (n2 < 1e-9) return; const fx = -c * a / n2, fy = -c * b / n2; const d = Math.hypot(fx, fy); if (d < 1.05) return;
      const ux = fx / d, uy = fy / d; const k = 1 / Math.max(Math.abs(ux), Math.abs(uy)); const ex = ux * k, ey = uy * k;
      const px = box.x + (ex * 0.86 + 1) / 2 * box.s, py = box.y + (1 - (ey * 0.86 + 1) / 2) * box.s; const fs = fsz(box.s);
      ctx.save(); ctx.fillStyle = ACC_D; ctx.strokeStyle = ACC_D; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px - ux * 18, py + uy * 18); ctx.lineTo(px + ux * 12, py - uy * 12); ctx.stroke();
      ctx.beginPath(); ctx.arc(px + ux * 12, py - uy * 12, 4, 0, 7); ctx.fill();
      ctx.font = `600 ${fs * 0.85}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.textAlign = ux > 0.3 ? 'right' : ux < -0.3 ? 'left' : 'center';
      ctx.fillStyle = 'rgba(13,14,18,.85)'; const t = tr('直線被推到畫面外', 'line pushed off the chart'); const tw = ctx.measureText(t).width;
      const tx = px - ux * 26, ty = py + uy * 26 + (uy > 0 ? 14 : 0); const lx = ctx.textAlign === 'right' ? tx - tw : ctx.textAlign === 'left' ? tx : tx - tw / 2;
      ctx.fillRect(lx - 4, ty - fs, tw + 8, fs * 1.35); ctx.fillStyle = ACC_D; ctx.fillText(t, tx, ty); ctx.restore();
    }
    const linLine = m => { const W0 = m.W[0]; return [W0[1][0] - W0[0][0], W0[1][1] - W0[0][1], m.b[0][1] - m.b[0][0]]; };
    const legend = (box, a) => {
      const fs = fsz(box.s); ctx.save(); ctx.globalAlpha = a; ctx.font = `600 ${fs * 0.8}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`;
      let x = box.x + box.s - 4; [[NO, tr('不好吃', 'not tasty')], [YES, tr('好吃', 'tasty')]].forEach(([c, t]) => { const w = ctx.measureText(t).width; x -= w; ctx.fillStyle = INK; ctx.fillText(t, x, box.y - 8); x -= 14; ctx.beginPath(); ctx.arc(x + 5, box.y - 12, 5, 0, 7); ctx.fillStyle = c; ctx.fill(); x -= 14; });
      ctx.restore();
    };

    function drawNet(P, grow, alpha, pulseT, opt = {}) {
      ctx.save(); ctx.globalAlpha *= alpha;
      const Rr = opt.r || Math.max(8, Math.min(15, W * 0.019));
      for (let li = 0; li < P.length - 1; li++) P[li].forEach((a, i) => P[li + 1].forEach((b, j) => {
        const g = clamp01(grow * (P.length - 1) - li); if (g <= 0) return;
        const seed = Math.sin((li + 1) * 12.9 + i * 7.1 + j * 3.3);
        ctx.strokeStyle = opt.colors && li === 0 ? opt.colors[j] : seed > 0 ? 'rgba(45,212,191,.45)' : 'rgba(255,255,255,.14)'; ctx.lineWidth = 0.8 + Math.abs(seed) * 1.8;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(lerp(a.x, b.x, ease(g)), lerp(a.y, b.y, ease(g))); ctx.stroke();
        if (pulseT != null && g >= 1) { const ph = (pulseT * 1.1 - li * 0.4 + (i + j) * 0.07) % 1.8; if (ph > 0 && ph < 1) { ctx.fillStyle = ACC; ctx.beginPath(); ctx.arc(lerp(a.x, b.x, ph), lerp(a.y, b.y, ph), 2.4, 0, 7); ctx.fill(); } }
      }));
      P.forEach((L, li) => L.forEach((n, k) => { const g = clamp01(grow * (P.length - 1) - li + 1); if (g <= 0) return; ctx.beginPath(); ctx.arc(n.x, n.y, Rr * ease(g), 0, 7); ctx.fillStyle = SURF; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = opt.colors && li === 1 && P.length === 3 ? opt.colors[k] : li === P.length - 1 ? ACC_D : INK; ctx.stroke(); }));
      ctx.restore();
    }

    function chip(x, y, text, fs, fill, color = INK, bold) {
      ctx.font = `${bold ? 700 : 600} ${fs}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; const w = ctx.measureText(text).width + fs * 1.1, h = fs * 1.9;
      ctx.fillStyle = fill; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y - h / 2, w, h, 8); else ctx.rect(x, y - h / 2, w, h); ctx.fill();
      ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(text, x + fs * 0.55, y); ctx.textBaseline = 'alphabetic'; return w;
    }
    function bars(bx, by, bw, items, show, title, hi = 0) { // items: [label, p]
      const mob = mobile(); const rh = mob ? 26 : 30; ctx.font = `600 ${mob ? 12 : 13}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.fillText(title, bx, by, bw);
      items.forEach(([t, p], i) => {
        const y = by + 14 + i * (rh + 6); const lw = bw * 0.32;
        ctx.globalAlpha = show; ctx.font = `600 ${mob ? 14 : 16}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.fillText(t, bx, y + rh / 2, lw - 6);
        ctx.fillStyle = CHIP; ctx.fillRect(bx + lw, y + 4, bw - lw - 48, rh - 8);
        ctx.fillStyle = i === hi ? ACC : GREY; ctx.fillRect(bx + lw, y + 4, (bw - lw - 48) * p * show, rh - 8);
        ctx.fillStyle = MUTED; ctx.font = `600 ${mob ? 12 : 13}px ui-monospace, Menlo, monospace`; ctx.fillText(Math.round(p * 100) + '%', bx + bw - 40, y + rh / 2); ctx.textBaseline = 'alphabetic';
      });
      ctx.globalAlpha = 1; return by + 14 + items.length * (rh + 6);
    }
    function tokens(toks, cy, fs, newIdx, slot) {
      ctx.font = `600 ${fs}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; const gap = fs * 0.22; const widths = toks.map(t => ctx.measureText(t).width + fs * 0.5);
      const total = widths.reduce((a, b) => a + b + gap, 0) + (slot ? fs * 2.2 : 0); let x = Math.max(12, (W - total) / 2); ctx.textBaseline = 'middle';
      toks.forEach((t, i) => { const w = widths[i]; ctx.fillStyle = i === newIdx ? CHIP_HI : CHIP; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, cy - fs * 0.85, w, fs * 1.7, 8); else ctx.rect(x, cy - fs * 0.85, w, fs * 1.7); ctx.fill(); ctx.fillStyle = INK; ctx.fillText(t, x + fs * 0.25, cy); x += w + gap; });
      if (slot) { ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.strokeRect(x, cy - fs * 0.85, fs * 2.2, fs * 1.7); ctx.setLineDash([]); ctx.fillStyle = ACC; ctx.fillText('?', x + fs * 0.85, cy); }
      ctx.textBaseline = 'alphabetic';
    }

    // ----- scenes -----
    const snapAt = (snaps, p) => snaps[Math.round(clamp01(p) * (snaps.length - 1))];
    const linFinal = () => D.lin[D.lin.length - 1];
    const threeFinal = () => D.three[D.three.length - 1];

    function sceneData(box, lt) {
      legend(box, ease((lt - 1.4) / 0.5));
      return plot(box, { ptsA: (d, i) => ease((lt - (i % 40) * 0.025 - (i / 160) * 0.6) / 0.5), island: ease((lt - 2.2) / 0.8) * 0.9 });
    }
    function sceneLine(box, lt) {
      const p = clamp01((lt - 0.6) / (SCENES[1][0] - 1.6)); const n = D.lin.length - 1;
      const sn = D.lin[Math.round(p < 0.55 ? p / 0.55 * 14 : 14 + (p - 0.55) / 0.45 * (n - 14))]; // slow over the epochs where the line is still inside
      const bottom = plot(box, { f: sn.f, fillA: 1, wrong: true, lines: [[...linLine(sn.m), ACC]] });
      offMark(box, linLine(sn.m));
      stat(box.x, box.y, 'LOSS', sn.L.toFixed(3), box.s); stat(box.x + box.s * 0.36, box.y, tr('測試準確率', 'TEST ACCURACY'), Math.round(sn.te * 100) + '%', box.s, ACC_D);
      return bottom;
    }
    function sceneWhy(box, lt) {
      const fin = linFinal(); const ang = lt * 0.9; const ghost = [Math.cos(ang), Math.sin(ang), 0.12 * Math.sin(lt * 1.7)];
      const bottom = plot(box, { f: fin.f, fillA: 1, island: ease(lt / 0.6), lines: [[...linLine(fin.m), ACC], [...ghost, GREY, true, ease((lt - 1.2) / 0.5) * 0.9]] });
      offMark(box, linLine(fin.m));
      stat(box.x, box.y, tr('直線的測試準確率', 'LINE · TEST ACC.'), Math.round(fin.te * 100) + '%', box.s, NO);
      stat(box.x + box.s * 0.5, box.y, tr('全部猜「不好吃」', 'ALWAYS “NOT TASTY”'), Math.round(D.base * 100) + '%', box.s, MUTED);
      return bottom;
    }
    function sceneNeuron(box, lt) {
      const P = netPos([2, 1, 1], W / 2, H * 0.4, Math.min(W * 0.6, 420), Math.min(H * 0.22, 150)); const hub = P[1][0];
      const p = ease((lt - 0.4) / 1.4); const s = lerp(box.s, 28, p); const cx = lerp(box.x + box.s / 2, hub.x, p), cy = lerp(box.y + box.s / 2, hub.y, p);
      if (p < 1) plot({ x: cx - s / 2, y: cy - s / 2, s }, { f: linFinal().f, fillA: 1, lines: [[...linLine(linFinal().m), ACC]], alpha: 1 - p });
      const Rr = Math.max(10, Math.min(18, W * 0.022)); const fs = fsz(box.s);
      ctx.save(); ctx.globalAlpha = p;
      P[0].forEach(a => { ctx.strokeStyle = 'rgba(13,148,136,.6)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(hub.x, hub.y); ctx.stroke(); });
      ctx.strokeStyle = 'rgba(13,148,136,.6)'; ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(P[2][0].x, P[2][0].y); ctx.stroke();
      P[0].concat([P[2][0]]).forEach(a => { ctx.beginPath(); ctx.arc(a.x, a.y, Rr * 0.85, 0, 7); ctx.fillStyle = SURF; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); });
      ctx.beginPath(); ctx.arc(hub.x, hub.y, Rr * 1.3, 0, 7); ctx.fillStyle = SURF; ctx.fill(); ctx.strokeStyle = ACC; ctx.lineWidth = 3; ctx.stroke();
      ctx.textAlign = 'center'; ctx.font = `600 ${fs * 0.9}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = MUTED;
      ctx.fillText(tr('顏色', 'colour'), P[0][0].x, P[0][0].y - Rr * 1.6); ctx.fillText(tr('軟硬度', 'softness'), P[0][1].x, P[0][1].y + Rr * 2.2);
      ctx.fillText(tr('好吃的機率', 'P(tasty)'), P[2][0].x, P[2][0].y - Rr * 1.6);
      ctx.fillStyle = INK; ctx.font = `600 ${fs * 1.1}px ui-monospace, Menlo, monospace`; ctx.fillText('σ(w₁·x₁ + w₂·x₂ + b)', hub.x, hub.y - Rr * 2.4);
      ctx.font = `600 ${fs * 0.85}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = ACC_D; ctx.globalAlpha = p * ease((lt - 2.4) / 0.6);
      ctx.fillText(tr('w₁·x₁ + w₂·x₂ + b = 0 的地方：一條直線', 'w₁·x₁ + w₂·x₂ + b = 0 is a straight line'), hub.x, hub.y + Rr * 2.9);
      ctx.textAlign = 'start'; ctx.restore();
      return P[0][1].y + Rr * 3.4;
    }
    function sceneThree(box, lt) {
      const wide = W >= 900; const b2 = wide ? { x: W / 2 + 10, y: box.y, s: box.s } : box;
      const p = clamp01((lt - 1.8) / (SCENES[4][0] - 2.6)); const sn = snapAt(D.three, Math.pow(p, 1.3));
      const lines = sn.m.W[0].map((row, i) => [row[0], row[1], sn.m.b[0][i], HL[i], true, ease((lt - 0.3 - i * 0.45) / 0.4)]);
      const bottom = plot(b2, { f: sn.f, fillA: ease((lt - 1.6) / 0.5), lines, wrong: p > 0 });
      stat(b2.x, b2.y, tr('測試準確率', 'TEST ACCURACY'), Math.round(sn.te * 100) + '%', b2.s, ACC_D);
      stat(b2.x + b2.s * 0.5, b2.y, tr('參數', 'PARAMETERS'), String(sn.m.paramCount()), b2.s);
      if (wide) { const P = netPos([2, 3, 1], W / 2 - b2.s * 0.62, b2.y + b2.s / 2, b2.s * 0.8, b2.s * 0.62); drawNet(P, ease(lt / 1.2), 1, lt, { colors: HL, r: 14 });
        ctx.save(); ctx.font = `600 ${fsz(b2.s) * 0.8}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.textAlign = 'center';
        P[1].forEach((n, i) => { ctx.fillStyle = HL[i]; ctx.fillText('h' + (i + 1), n.x, n.y - 20); }); ctx.restore(); }
      return bottom;
    }
    function sceneMany(box, lt) {
      const M = D.many; const show = ease((lt - 0.2) / 0.6);
      const bottom = plot(box, { f: M.f, fillA: show, test: lt > 2.2, wrong: lt > 2.2 });
      stat(box.x, box.y, tr('64 顆 · 訓練', '64 · TRAIN'), Math.round(M.tr * 100) + '%', box.s, INK);
      if (lt > 2.2) { ctx.save(); ctx.globalAlpha = ease((lt - 2.2) / 0.5); stat(box.x + box.s * 0.36, box.y, tr('64 顆 · 測試', '64 · TEST'), Math.round(M.te * 100) + '%', box.s, NO); stat(box.x + box.s * 0.72, box.y, tr('3 顆 · 測試', '3 · TEST'), Math.round(threeFinal().te * 100) + '%', box.s, ACC_D); ctx.restore(); }
      return bottom;
    }
    function sceneDeep(box, lt) {
      const P1 = netPos([2, 3, 1]), P2 = netPos([2, 6, 6, 6, 1]); const f = ease((lt - 0.4) / 0.9);
      drawNet(P1, 1, 1 - f, null); drawNet(P2, Math.max(f, 0.01) * 1, f, lt);
      const fs = mobile() ? 13 : 15; const y = P2[1][5].y + 54; const items = [tr('訓練準確率 vs 測試準確率', 'train vs test accuracy'), tr('參數量', 'parameter count'), tr('更多資料', 'more data')];
      ctx.save(); ctx.font = `600 ${fs}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; const ws = items.map(t => ctx.measureText(t).width + fs * 1.1 + 10); const tot = ws.reduce((a, b) => a + b, 0);
      let x = (W - tot) / 2; if (tot > W - 24) x = 12;
      items.forEach((t, i) => { ctx.globalAlpha = ease((lt - 1.6 - i * 0.5) / 0.4); x += chip(x, y, t, fs, CHIP_HI, ACC_D) + 10; }); ctx.restore();
      return y + fs * 1.4;
    }
    function scenePaths(lt) {
      const mob = mobile(); const fs = mob ? 12 : 15; const rows = [
        [tr('分類', 'Classify'), [tr('一條直線', 'a line'), tr('神經元', 'neurons'), tr('深度網路', 'deep net')]],
        [tr('分群', 'Cluster'), [tr('人挑 2 欄', 'pick 2 columns'), tr('自編碼器自己學特徵', 'autoencoder learns features')]],
        [tr('找路', 'Find a route'), [tr('Q 表一格一格學', 'Q-table, cell by cell'), tr('DQN 舉一反三', 'DQN generalises')]]];
      const y0 = H * 0.24, dy = mob ? 64 : 76; ctx.save();
      rows.forEach(([name, steps], r) => {
        const a = ease((lt - r * 0.9) / 0.5); if (a <= 0) return; ctx.globalAlpha = a; const y = y0 + r * dy;
        ctx.font = `600 ${fs * 0.85}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = MUTED; ctx.textAlign = 'center'; ctx.fillText(name, W / 2, y - fs * 1.5); ctx.textAlign = 'start';
        ctx.font = `600 ${fs}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; const ws = steps.map(t => ctx.measureText(t).width + fs * 1.1); const tot = ws.reduce((a, b) => a + b, 0) + (steps.length - 1) * fs * 2.2;
        let x = Math.max(8, (W - tot) / 2);
        steps.forEach((t, i) => { const la = ease((lt - r * 0.9 - i * 0.35) / 0.4); ctx.globalAlpha = a * la; x += chip(x, y, t, fs, i === steps.length - 1 ? CHIP_HI : CHIP, INK, i === steps.length - 1);
          if (i < steps.length - 1) { ctx.fillStyle = GREY; ctx.font = `600 ${fs}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillText('→', x + fs * 0.6, y + fs * 0.35); x += fs * 2.2; } });
      });
      ctx.restore(); return y0 + 2 * dy + 24;
    }
    function sceneTokens(lt) {
      const TK = TOKENS[MFA.lang];
      const mob = mobile(); const bw = Math.min(W * 0.8, 420), bx = (W - bw) / 2;
      // part 1: the banana as a 2-class classifier
      if (lt < 2.6) {
        const a = ease(lt / 0.4) * (1 - ease((lt - 2.2) / 0.4)); ctx.save(); ctx.globalAlpha = a;
        const q = 0.88; const y = H * 0.26; ctx.font = `600 ${mob ? 16 : 20}px InterVar, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif`; ctx.fillStyle = INK; ctx.textAlign = 'center';
        ctx.fillText(tr('🍌 這根香蕉', '🍌 This banana'), W / 2, y); ctx.textAlign = 'start';
        const b = bars(bx, y + 30, bw, [[tr('好吃', 'tasty'), q], [tr('不好吃', 'not tasty'), 1 - q]], a, tr('分類：2 個類別', 'Classification: 2 classes'));
        ctx.font = `600 ${mob ? 13 : 15}px ui-monospace, Menlo, monospace`; ctx.fillStyle = ACC_D; ctx.textAlign = 'center'; ctx.fillText('L = −log p(' + tr('正確答案', 'right answer') + ')', W / 2, b + 24); ctx.textAlign = 'start';
        ctx.restore(); return b + 40;
      }
      // part 2: the same thing over the whole vocabulary
      const t2 = lt - 2.6; const per = (SCENES[8][0] - 2.9) / TK.steps.length; const k = Math.min(TK.steps.length - 1, Math.floor(t2 / per)); const sub = t2 - k * per;
      const toks = TK.start.concat(TK.steps.slice(0, k).map(c => c[0][0])); const fs = mob ? 20 : 28; const cy = H * 0.24;
      ctx.save(); ctx.globalAlpha = ease(t2 / 0.4); tokens(toks, cy, fs, sub < 0.6 && k > 0 ? toks.length - 1 : -1, true);
      const b = bars(bx, cy + fs * 2, bw, TK.steps[k], ease(sub / (per * 0.4)), tr(`下一個字：類別＝整個詞彙表（這裡列出前 3 名）`, 'Next word: classes = the whole vocabulary (top 3 shown)'));
      ctx.font = `600 ${mob ? 13 : 15}px ui-monospace, Menlo, monospace`; ctx.fillStyle = ACC_D; ctx.textAlign = 'center'; ctx.fillText('L = −log p(' + tr('真正的下一個字', 'actual next word') + ')', W / 2, b + 24); ctx.textAlign = 'start';
      ctx.restore(); return b + 40;
    }
    function scenePref(lt) {
      const PF = PREF[MFA.lang];
      const mob = mobile(); const bw = Math.min(W * 0.8, 420), bx = (W - bw) / 2; const fs = mob ? 20 : 28; const cy = H * 0.24;
      const beta = 1.4 * ease((lt - 1.6) / 1.4); const z = PF.c.map(([, p, r]) => p * Math.exp(beta * r)); const Z = z.reduce((a, b) => a + b, 0);
      const items = PF.c.map(([t], i) => [t, z[i] / Z]); const hi = items.reduce((m, it, i) => it[1] > items[m][1] ? i : m, 0);
      ctx.save(); ctx.globalAlpha = ease(lt / 0.4); tokens([PF.ctx], cy, fs, -1, true);
      const b = bars(bx, cy + fs * 2, bw, items, 1, tr('人類比較後：👍「很有幫助」、👎「不知道」', 'After people compare: 👍 “helpful”, 👎 “not sure”'), hi);
      ctx.font = `600 ${mob ? 13 : 15}px ui-monospace, Menlo, monospace`; ctx.fillStyle = ACC_D; ctx.textAlign = 'center'; ctx.globalAlpha = ease((lt - 1.2) / 0.5);
      ctx.fillText('p(w) ∝ p₀(w) · exp(β · ' + tr('獎勵', 'reward') + ')', W / 2, b + 24); ctx.textAlign = 'start'; ctx.restore();
      return b + 40;
    }

    function frame(now) {
      ctx.clearRect(0, 0, W, H);
      if (sc === 5 && !D.many) {
        ctx.save();
        ctx.fillStyle = INK;
        ctx.font = '16px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(tr('正在訓練 64 顆神經元…', 'Training 64 neurons…'), W / 2, H / 2);
        ctx.restore();
        return;
      }
      const duration = SCENES[sc][0];
      const elapsed = Math.max(0, (pausedAt ?? now) - t0) / 1000;
      if (pausedAt === null && sc < last && elapsed >= duration) {
        select(sc + 1);
        return;
      }
      const lt = still ? duration : Math.min(duration, elapsed);
      const box = stage();
      ctx.save();
      if (sc >= 4) ctx.globalAlpha = ease(lt / 0.45);
      if (sc === 0) sceneData(box, lt);
      else if (sc === 1) sceneLine(box, lt);
      else if (sc === 2) sceneWhy(box, lt);
      else if (sc === 3) sceneNeuron(box, lt);
      else if (sc === 4) sceneThree(box, lt);
      else if (sc === 5) sceneMany(box, lt);
      else if (sc === 6) sceneDeep(box, lt);
      else if (sc === 7) scenePaths(lt);
      else if (sc === 8) sceneTokens(lt);
      else if (sc === 9) scenePref(lt);
      else {
        // end frame: a large network behind the title that keeps pulsing
        const big = netPos([2, 6, 6, 6, 1], W / 2, H * 0.48, Math.min(W * 0.9, 1180), Math.min(H * 0.6, 520));
        drawNet(big, 1, lerp(0.32, 0.2, ease(lt / 0.8)), still ? lt : elapsed, { r: Math.max(9, Math.min(20, W * 0.015)) });
      }
      ctx.restore();
      if (pausedAt === null) {
        if (sc === last && !still) { if (lt >= duration) play.disabled = true; raf = requestAnimationFrame(frame); }
        else if (lt < duration) raf = requestAnimationFrame(frame);
        else play.disabled = true;
      }
    }

    const observer = new ResizeObserver(resize);
    el.showModal();
    select(0);
    observer.observe(cv);
  };

  const atHome = () => (location.hash.replace(/^#\/?/, '') || 'home') === 'home';
  MFA.maybeIntro = function () {
    if (!atHome() || /[?&]nointro/.test(location.search)) return; // plays on every arrival at the home page
    MFA.intro();
  };
  // arriving at the home page without a page load also counts: the logo / menu link, the Back button,
  // or opening …/#home in a tab that is already on this site (the browser only changes the hash then)
  // a page restored from the back/forward cache does not run its scripts again
  window.addEventListener('pageshow', e => { if (e.persisted) MFA.maybeIntro(); });
  window.addEventListener('hashchange', () => { if (atHome() && !/[?&]nointro/.test(location.search)) setTimeout(() => { if (atHome()) MFA.intro(); }, 60); });
})();
