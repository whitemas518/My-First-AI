/* Stage 3 · Deep learning, compared on the same everyday problems:
   (a) fruit: logistic regression vs multi-layer perceptron
   (b) spending: K-means on raw data vs on an autoencoder's learned features
   (c) road: tabular Q-learning vs deep Q-network (DQN)                         */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;

  /* =================== (a) MLP vs logistic =================== */
  (function () {
    const ID = 'mlp';
    const SETS = {
      ripe: { name: ['香蕉出貨成熟度（模擬）', 'Banana shipping readiness (simulation)'], fx: ['顏色（綠→黃→褐）', 'Colour (green→yellow→brown)'], fy: ['軟硬度', 'Softness'],
        lab: [['⏸ 暫緩出貨', '⏸ Hold'], ['✓ 合格', '✓ Ship-ready']], gen: (r) => { const x = r() * 2 - 1, y = r() * 2 - 1; const d = (x * 0.9) ** 2 + (y * 1.1) ** 2; return { x, y, c: d < 0.38 ? 1 : 0 }; } },
      ao: { name: ['蘋果 vs 橘子（顏色、重量）', 'Apple vs orange (colour, weight)'], fx: ['顏色', 'Colour'], fy: ['重量', 'Weight'],
        lab: [['🍊 橘子', '🍊 Orange'], ['🍎 蘋果', '🍎 Apple']], gen: (r) => { const c = r() < 0.5 ? 1 : 0; return { x: (c ? -0.5 : 0.25) + ML.randn(r) * 0.28, y: (c ? 0.35 : -0.25) + ML.randn(r) * 0.28, c }; } }
    };
    // shared with the cross-stage thread (js/thread.js): exactly this lab's default data
    MFA.DATA = MFA.DATA || {};
    MFA.DATA.ripe = function (n = 160, seed = 3, noise = 0.05) {
      const r = ML.rng(seed * 17 + n), out = [];
      for (let i = 0; i < n; i++) { const d = SETS.ripe.gen(r); if (r() < noise) d.c = 1 - d.c; d.test = i % 4 === 0; out.push(d); }
      return out;
    };
    function S() {
      const s = MFA.store[ID] = MFA.store[ID] || {};
      if (!s.p) { s.p = { set: 'ripe', layers: 1, neurons: 8, act: 'relu', epochs: 300, lr: 0.03, noise: 0.05, n: 160, seed: 3 }; s.runs = []; MFA.restore(ID, s); }
      return s;
    }
    function makeData(s) {
      const r = ML.rng(s.p.seed * 17 + s.p.n); s.data = [];
      for (let i = 0; i < s.p.n; i++) { const d = SETS[s.p.set].gen(r); if (r() < s.p.noise) d.c = 1 - d.c; d.test = i % 4 === 0; s.data.push(d); }
      s.models = null; s.lossA = []; s.lossB = [];
    }
    const acc = (m, ds) => ds.length ? ds.filter(d => ML.argmax(m.predict([d.x, d.y])) === d.c).length / ds.length : null;
    function drawOne(cv, m, title) {
      if (!cv) return; const s = S(); const { ctx, w, h } = MFA.fitCanvas(cv, 0.9);
      if (m) MFA.fillRegions(ctx, 0, 0, w, h, 48, 48, (u, v) => { const p = m.predict([u * 2 - 1, v * 2 - 1]); return MFA.hexA(p[1] > 0.5 ? '#287A6A' : '#C2410C', 0.08 + 0.4 * Math.abs(p[1] - 0.5)); });
      s.data.forEach(d => { const x = (d.x + 1) / 2 * w, y = (1 - (d.y + 1) / 2) * h; ctx.beginPath(); ctx.arc(x, y, d.test ? 3.5 : 4, 0, 7); ctx.fillStyle = d.test ? '#fff' : (d.c ? '#287A6A' : '#C2410C'); ctx.fill(); ctx.strokeStyle = d.c ? '#287A6A' : '#C2410C'; ctx.lineWidth = 1.5; ctx.stroke(); });
      ctx.fillStyle = '#1C1917'; ctx.font = 'bold 13px sans-serif'; ctx.fillText(title, 8, 18);
      ctx.font = '11px sans-serif'; ctx.fillStyle = '#57534E'; ctx.fillText(L(SETS[s.p.set].fx) + ' →', 8, h - 6);
    }
    function draw() {
      const s = S();
      drawOne($('#mp-a'), s.models && s.models.a, tr('邏輯斯迴歸（無隱藏層）', 'Logistic regression (no hidden layer)'));
      drawOne($('#mp-b'), s.models && s.models.b, tr(`多層感知器（${s.p.layers} 層 × ${s.p.neurons}）`, `MLP (${s.p.layers} × ${s.p.neurons})`));
      MFA.lineChart($('#mp-loss'), [{ data: s.lossA, color: '#C2410C', label: tr('邏輯斯迴歸', 'Logistic') }, { data: s.lossB, color: '#287A6A', label: 'MLP' }], { xLabel: tr('回合', 'epoch'), yMin: 0 });
      const ms = s.models; const te = s.data.filter(d => d.test), trn = s.data.filter(d => !d.test);
      $('#mp-tab').innerHTML = `<div class="scroll-x"><table class="t"><tr><th></th><th>${tr('邏輯斯迴歸', 'Logistic')}</th><th>MLP</th></tr>
        <tr><td>${tr('參數數量', 'Parameters')}</td><td>${ms ? ms.a.paramCount() : '–'}</td><td>${ms ? ms.b.paramCount() : '–'}</td></tr>
        <tr><td>${tr('訓練準確率', 'Train acc.')}</td><td>${ms ? pct(acc(ms.a, trn)) : '–'}</td><td>${ms ? pct(acc(ms.b, trn)) : '–'}</td></tr>
        <tr><td>${tr('測試準確率', 'Test acc.')}</td><td>${ms ? pct(acc(ms.a, te)) : '–'}</td><td>${ms ? pct(acc(ms.b, te)) : '–'}</td></tr>
        <tr><td>${tr('最後 Loss', 'Final loss')}</td><td>${fmt(s.lossA[s.lossA.length - 1], 3)}</td><td>${fmt(s.lossB[s.lossB.length - 1], 3)}</td></tr>
        <tr><td>${tr('訓練時間', 'Training time')}</td><td>${ms ? ms.ta + ' ms' : '–'}</td><td>${ms ? ms.tb + ' ms' : '–'}</td></tr></table></div>`;
    }
    function code() {
      const s = S(), p = s.p; const hid = Array(p.layers).fill(p.neurons).join(', ');
      s.cp.set([
        MFA.py('from sklearn.linear_model import LogisticRegression'),
        MFA.py('from sklearn.neural_network import MLPClassifier', '多層感知器：在輸入與輸出之間加入「隱藏層」的神經網路。', 'Multi-layer perceptron: a neural network with hidden layers between input and output.'),
        MFA.py(''),
        MFA.py(`X, y = load_dataset("${p.set}", n=${p.n}, label_noise=${p.noise})`, '兩個模型用「完全相同」的資料——這就是控制變因。', 'Both models get exactly the same data — a controlled comparison.'),
        MFA.py(''),
        MFA.py(`linear = LogisticRegression(max_iter=${p.epochs})`, '傳統模型：只能畫直線邊界。', 'Classic model: straight-line boundaries only.'),
        MFA.py(`mlp = MLPClassifier(hidden_layer_sizes=(${hid},), activation="${p.act}",`, `${p.layers} 層隱藏層、每層 ${p.neurons} 個神經元，激活函數 ${p.act}。`, `${p.layers} hidden layer(s) of ${p.neurons} neurons, activation ${p.act}.`),
        MFA.py(`                    learning_rate_init=${p.lr}, max_iter=${p.epochs}, solver="adam")`, `Adam 優化器，學習率 ${p.lr}。`, `Adam optimiser, learning rate ${p.lr}.`),
        MFA.py(''),
        MFA.py('for model in [linear, mlp]:'),
        MFA.py('    model.fit(X_train, y_train)'),
        MFA.py('    print(type(model).__name__, model.score(X_test, y_test))', '用同一份測試資料比較兩個模型。', 'Compare both models on the same test set.')
      ]);
    }
    function hints() {
      const s = S(); const h = [];
      if (!s.models) h.push(['按「▶ 同時訓練兩個模型」，兩個模型會用同一份資料、同樣回合數訓練。', 'Press ▶ Train both — same data, same number of epochs.']);
      else {
        const te = s.data.filter(d => d.test), trn = s.data.filter(d => !d.test);
        const a = acc(s.models.b, trn), b = acc(s.models.b, te);
        if (s.p.set === 'ripe' && acc(s.models.a, te) < 0.75) h.push(['看邏輯斯迴歸的底色：它只能畫一條直線，所以永遠圍不住中間「合格」的區域。', 'Look at the logistic background: it can only draw one straight line, so it can never enclose the ship-ready middle region.']);
        if (a - b > 0.12) h.push(['MLP 訓練準確率遠高於測試準確率：可能「過度擬合」，試著減少神經元或增加資料。', 'MLP train accuracy is far above test: likely overfitting. Try fewer neurons or more data.']);
        if (s.p.set === 'ao') h.push(['這份資料用直線就能分得很好，簡單模型已經夠用——深度學習不一定總是比較好。', 'This data is separable by a line, so the simple model suffices — deep learning is not always better.']);
      }
      MFA.setHints(ID, h);
    }
    let anim = null;
    function train() {
      const s = S(); if (anim) return;
      const trn = s.data.filter(d => !d.test); const X = trn.map(d => [d.x, d.y]); const Y = trn.map(d => [1 - d.c, d.c]);
      const A = new ML.MLP([2, 2], { out: 'softmax', seed: s.p.seed });
      const B = new ML.MLP([2, ...Array(s.p.layers).fill(s.p.neurons), 2], { act: s.p.act, out: 'softmax', seed: s.p.seed });
      s.models = { a: A, b: B, ta: 0, tb: 0 }; s.lossA = []; s.lossB = [];
      const E = s.p.epochs, per = Math.max(1, Math.ceil(E / 60)); $('#mp-train').disabled = true;
      const tick = () => {
        for (let k = 0; k < per && s.lossA.length < E; k++) {
          let t0 = performance.now(); s.lossA.push(A.trainBatch(X, Y, s.p.lr)); s.models.ta += performance.now() - t0;
          t0 = performance.now(); s.lossB.push(B.trainBatch(X, Y, s.p.lr)); s.models.tb += performance.now() - t0;
        }
        s.models.ta = Math.round(s.models.ta); s.models.tb = Math.round(s.models.tb); draw(); MFA.busy('#mp-train', s.lossA.length / E);
        if (s.lossA.length < E) anim = requestAnimationFrame(tick);
        else {
          anim = null; MFA.busy('#mp-train', null);
          const te = s.data.filter(d => d.test);
          s.runs.push({ id: s.runs.length + 1, params: { ...s.p, model: 'logistic' }, metrics: { trainAcc: acc(A, trn), testAcc: acc(A, te), params: A.paramCount() }, curve: MFA.down(s.lossA), curveName: 'Loss' });
          s.runs.push({ id: s.runs.length + 1, params: { ...s.p, model: 'mlp' }, metrics: { trainAcc: acc(B, trn), testAcc: acc(B, te), params: B.paramCount() }, curve: MFA.down(s.lossB), curveName: 'Loss' });
          s.flow.mark('train'); history(); s.inqObj.update(); hints();
        }
      };
      anim = requestAnimationFrame(tick);
    }
    function history() {
      const el = $('#mp-hist'); if (!el) return;
      MFA.renderHistory(el, ID, S().runs, [{ k: 'set', label: ['資料', 'Data'], f: v => v === 'ripe' ? tr('香蕉', 'banana') : tr('蘋果橘子', 'apple/orange') }, { k: 'model', label: ['模型', 'Model'], f: v => v === 'mlp' ? 'MLP' : tr('邏輯斯', 'logistic') }, { k: 'layers', label: ['層', 'Layers'] }, { k: 'neurons', label: ['神經元', 'Neurons'] }, { k: 'act', label: ['激活', 'Act.'] }, { k: 'epochs', label: ['回合', 'Epochs'] },
        { k: 'params', m: 1, label: ['參數', 'Params'] }, { k: 'trainAcc', m: 1, label: ['訓練準確', 'Train'], f: pct }, { k: 'testAcc', m: 1, label: ['測試準確', 'Test'], f: pct }]);
    }
    const lab = {
      id: ID, stage: 3, icon: '🧠', title: ['水果判斷：傳統模型 vs 多層感知器', 'Fruit: classic model vs MLP'], short: ['監督式＋深度', 'Supervised + deep'],
      intro: ['回到水果問題，同一份資料同時訓練「邏輯斯迴歸」與「多層感知器（MLP）」，比較兩者的判斷邊界、參數量與準確率。', 'Back to fruit: train logistic regression and a multi-layer perceptron on the same data and compare their boundaries, size and accuracy.'],
      render(main) {
        const s = S(); s.flow = new MFA.Flow(ID); s.cp = s.cp || new MFA.CodePanel(ID); if (!s.data) makeData(s);
        const qs = [
          { id: 'model', kind: 'cat', text: ['判斷「香蕉成熟度是否符合出貨條件」，哪個模型的測試準確率比較高？', 'For “is the banana ready to ship?”, which model has higher test accuracy?'], var: 'model', varName: ['模型', 'model'], metric: 'testAcc', metricName: ['測試準確率', 'test accuracy'], better: 'high', fmtMetric: pct,
            fmtVar: v => v === 'mlp' ? 'MLP' : tr('邏輯斯迴歸', 'logistic regression'), filter: r => r.params.set === 'ripe',
            options: [{ v: 'logistic', label: ['邏輯斯迴歸', 'Logistic regression'] }, { v: 'mlp', label: ['多層感知器 MLP', 'MLP'] }],
            why: ['香蕉太生（綠、硬）或太熟（褐、軟）都暫緩出貨，只有中間剛好——「合格」的區域是被包圍的一塊。邏輯斯迴歸只能畫直線；MLP 的隱藏神經元能組合出彎曲、封閉的邊界。但若換成「蘋果 vs 橘子」，兩者差不多，簡單模型就夠用。', 'Bananas are not ready when too green/hard or too brown/soft — the ship-ready region is an enclosed patch. Logistic regression draws straight lines; an MLP’s hidden neurons combine into curved, closed boundaries. On apple vs orange both do similarly, so the simple model is enough.'] },
          { id: 'neurons', text: ['MLP 每層神經元變多時，訓練準確率會？', 'With more neurons per layer, what happens to MLP train accuracy?'], var: 'neurons', varName: ['每層神經元', 'neurons per layer'], metric: 'trainAcc', metricName: ['訓練準確率', 'train accuracy'], fmtMetric: pct, filter: r => r.params.model === 'mlp',
            why: ['神經元越多，模型越有彈性，能貼合更複雜的形狀，訓練準確率通常提高；但太多時可能連資料中的雜訊都背下來，測試準確率反而不升——這叫過度擬合。比較時也看看測試準確率！', 'More neurons give more flexibility, so train accuracy usually rises; but too many can memorise noise and test accuracy may not improve — overfitting. Check test accuracy too!'] }
        ];
        s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
        main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
        <div class="grid lab-grid wide"><div>${s.inqObj.html()}
          <div class="card"><span class="sec-label">${tr('控制變因', 'Settings')}</span>
            <div class="ctl"><div class="lbl">${tr('資料', 'Dataset')}</div>${MFA.seg('mp-set', Object.keys(SETS).map(k => [k, SETS[k].name]), s.p.set)}</div>
            <div class="ctl"><div class="lbl">${tr('隱藏層數', 'Hidden layers')}</div>${MFA.seg('mp-layers', [[1, '1'], [2, '2'], [3, '3']], s.p.layers)}</div>
            ${MFA.slider('mp-neu', tr('每層神經元', 'Neurons per layer'), 2, 32, 1, s.p.neurons)}
            <div class="ctl"><div class="lbl">${tr('激活函數', 'Activation')}</div>${MFA.seg('mp-act', [['relu', 'ReLU'], ['tanh', 'tanh'], ['sigmoid', 'sigmoid']], s.p.act)}</div>
            ${MFA.slider('mp-ep', tr('訓練回合', 'Epochs'), 20, 1500, 10, s.p.epochs)}
            ${MFA.slider('mp-noise', tr('標籤雜訊（貼錯答案比例）', 'Label noise (wrong answers)'), 0, 0.3, 0.01, s.p.noise)}
            <div class="btns"><button class="btn go" id="mp-train">▶ ${tr('同時訓練兩個模型', 'Train both')}</button><button class="btn sm" id="mp-new">${tr('新資料', 'New data')}</button></div></div></div>
          <div><div class="card"><span class="sec-label">${tr('判斷邊界並排比較', 'Boundaries side by side')}</span>
              <div class="grid g2"><div class="canvas-wrap"><canvas id="mp-a"></canvas></div><div class="canvas-wrap"><canvas id="mp-b"></canvas></div></div>
              <div class="legend small"><span><i style="background:#287A6A"></i>${esc(L(SETS[s.p.set].lab[1]))}</span><span><i style="background:#C2410C"></i>${esc(L(SETS[s.p.set].lab[0]))}</span><span>○ ${tr('測試資料', 'test data')}</span><span>${tr('縱軸', 'y-axis')}: ${esc(L(SETS[s.p.set].fy))}</span></div></div>
            <div class="card"><span class="sec-label">${tr('透明化：Loss 與數據', 'Transparent: loss & numbers')}</span><canvas id="mp-loss"></canvas><div id="mp-tab"></div></div>
            <div class="card"><span class="sec-label">${tr('比較：歷次紀錄', 'Compare: run history')}</span><div id="mp-hist"></div></div></div>
          <div>${s.cp.html()}${MFA.hintHtml(ID)}</div></div>`;
        s.inqObj.bind(main); s.flow.paint();
        const ch = (k, data) => (v, f) => { s.p[k] = typeof s.p[k] === 'number' ? +v : v; if (f === false) return; s.flow.mark('control'); if (data) { makeData(s); if (k === 'set') return MFA.render(); } code(); hints(); };
        MFA.bindSeg(main, 'mp-set', ch('set', true)); MFA.bindSeg(main, 'mp-layers', ch('layers')); MFA.bindSeg(main, 'mp-act', ch('act'));
        MFA.bindSlider(main, 'mp-neu', null, ch('neurons')); MFA.bindSlider(main, 'mp-ep', null, ch('epochs'));
        MFA.bindSlider(main, 'mp-noise', null, (v, f) => { s.p.noise = v; if (f) { s.flow.mark('control'); makeData(s); draw(); code(); } });
        $('#mp-train').onclick = train; $('#mp-new').onclick = () => { s.p.seed = Math.floor(Math.random() * 1e5); makeData(s); draw(); };
        MFA.onCleanup(() => { if (anim) cancelAnimationFrame(anim); anim = null; });
        draw(); code(); history(); hints();
      },
      redraw() { draw(); },
      context() { const s = S(); return `Lab: logistic regression vs MLP. Settings: ${JSON.stringify(s.p)}. Recent runs: ${JSON.stringify(s.runs.slice(-2))}.`; }
    };
    MFA.labs[ID] = lab;
  })();

  /* =================== (b) autoencoder =================== */
  (function () {
    const ID = 'ae';
    const CATS = [['餐飲', 'Dining'], ['交通', 'Transport'], ['購物', 'Shopping'], ['娛樂', 'Fun'], ['教育', 'Learning'], ['3C', 'Gadgets']];
    const SEGS = [
      { name: ['通勤上班族', 'Commuters'], m: [5, 7, 3, 2, 1, 2] },
      { name: ['學生', 'Students'], m: [3, 3, 2, 4, 6, 4] },
      { name: ['科技迷', 'Tech fans'], m: [4, 2, 3, 4, 2, 8] },
      { name: ['時尚購物族', 'Fashion shoppers'], m: [6, 3, 8, 5, 1, 2] }
    ];
    function S() {
      const s = MFA.store[ID] = MFA.store[ID] || {};
      if (!s.p) { s.p = { bottleneck: 2, hidden: 8, epochs: 300, lr: 0.01, spread: 1, seed: 4 }; s.runs = []; s.pick = 0; s.colorBy = 'kmeans'; MFA.restore(ID, s); }
      return s;
    }
    MFA.DATA = MFA.DATA || {};
    MFA.DATA.spend6 = function (seed = 4, spread = 1) {
      const t = { p: { seed, spread } }; makeData(t); return { X: t.X, raw: t.data.map(d => d.v), g: t.data.map(d => d.g), cats: CATS };
    };
    function makeData(s) {
      const r = ML.rng(s.p.seed * 13); s.data = [];
      for (let i = 0; i < 200; i++) { const g = i % 4; s.data.push({ g, v: SEGS[g].m.map(m => Math.max(0, m + ML.randn(r) * 0.9 * s.p.spread)) }); }
      const mu = CATS.map((_, j) => ML.mean(s.data.map(d => d.v[j]))), sd = CATS.map((_, j) => Math.sqrt(ML.mean(s.data.map(d => (d.v[j] - mu[j]) ** 2))) || 1);
      s.mu = mu; s.sd = sd; s.X = s.data.map(d => d.v.map((v, j) => (v - mu[j]) / sd[j]));
      s.model = null; s.loss = []; s.Z = null; s.res = null;
    }
    function encode(m, x, k) { const f = m.forward(x); return f.as[k]; } // activations of bottleneck layer
    function evaluate(s) {
      const k = 2; const truth = s.data.map(d => d.g);
      s.Z = s.X.map(x => encode(s.model, x, k));
      const kz = ML.kmeans(s.Z, 4, 'k-means++', 1), k6 = ML.kmeans(s.X, 4, 'k-means++', 1), k2 = ML.kmeans(s.X.map(x => [x[0], x[2]]), 4, 'k-means++', 1);
      s.res = { latent: ML.purity(kz.A, truth), raw6: ML.purity(k6.A, truth), raw2: ML.purity(k2.A, truth), A: kz.A };
    }
    function draw() {
      const s = S(); const cv = $('#ae-cv'); if (!cv) return;
      const { ctx, w, h } = MFA.fitCanvas(cv, 0.8);
      if (!s.Z) { ctx.fillStyle = '#78716C'; ctx.font = '14px sans-serif'; ctx.fillText(tr('訓練後，這裡會顯示 AI 自己學到的 2 維特徵', 'After training, the 2-D features the AI learned appear here'), 12, h / 2); }
      else {
        const xs = s.Z.map(z => z[0]), ys = s.Z.map(z => z[1] != null ? z[1] : 0);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const P = (a, b) => [16 + (a - x0) / ((x1 - x0) || 1) * (w - 32), 16 + (1 - (b - y0) / ((y1 - y0) || 1)) * (h - 32)];
        s.Z.forEach((z, i) => {
          const [x, y] = P(z[0], z[1] != null ? z[1] : 0); const col = s.colorBy === 'truth' ? MFA.COLORS[s.data[i].g] : MFA.COLORS[s.res.A[i]];
          ctx.beginPath(); ctx.arc(x, y, i === s.pick ? 8 : 4.5, 0, 7); ctx.fillStyle = col; ctx.fill(); if (i === s.pick) { ctx.strokeStyle = '#1C1917'; ctx.lineWidth = 2; ctx.stroke(); }
        });
        cv._pts = s.Z.map((z, i) => P(z[0], z[1] != null ? z[1] : 0));
      }
      MFA.lineChart($('#ae-loss'), [{ data: s.loss, color: '#287A6A', label: tr('重建誤差', 'Reconstruction error') }], { xLabel: tr('回合', 'epoch'), yMin: 0 });
      const r = s.res;
      $('#ae-res').innerHTML = `<div class="scroll-x"><table class="t"><tr><th>${tr('用什麼資料做 K-means（K=4）', 'K-means (K=4) on…')}</th><th>${tr('維度', 'Dims')}</th><th>${tr('與真實客群一致度', 'Match with true groups')}</th></tr>
        <tr><td>${tr('只挑兩個原始欄位（餐飲、購物）', 'Two raw columns (dining, shopping)')}</td><td>2</td><td>${r ? pct(r.raw2) : '–'}</td></tr>
        <tr><td>${tr('自編碼器學到的特徵', 'Autoencoder features')}</td><td>${s.p.bottleneck}</td><td><b>${r ? pct(r.latent) : '–'}</b></td></tr>
        <tr><td>${tr('全部 6 個原始欄位', 'All 6 raw columns')}</td><td>6</td><td>${r ? pct(r.raw6) : '–'}</td></tr></table></div>`;
      bars();
    }
    function bars() {
      const s = S(); const el = $('#ae-bars'); if (!el) return; const d = s.data[s.pick];
      const rec = s.model ? s.model.predict(s.X[s.pick]).map((v, j) => v * s.sd[j] + s.mu[j]) : null;
      const mx = Math.max(...d.v, ...(rec || [0]), 1);
      el.innerHTML = `<div class="small">${tr('顧客', 'Customer')} #${s.pick + 1}（${tr('真實', 'true')}: ${esc(L(SEGS[d.g].name))}）— ${tr('深色＝原始、淺色＝重建', 'dark = original, light = reconstructed')}</div>` + CATS.map((c, j) => `<div class="bars"><div class="row"><span>${esc(L(c))}</span><div><div class="bar" style="width:${d.v[j] / mx * 100}%;background:var(--brown)"></div>${rec ? `<div class="bar" style="width:${Math.max(0, rec[j]) / mx * 100}%;margin-top:2px"></div>` : ''}</div><span class="mono">${fmt(d.v[j], 1)}${rec ? '/' + fmt(rec[j], 1) : ''}</span></div></div>`).join('');
    }
    function code() {
      const s = S(), p = s.p;
      s.cp.set([
        MFA.py('import torch.nn as nn'),
        MFA.py('X = standardize(spending[["dining","transport","shopping","fun","learning","gadgets"]])', '每位顧客 6 種消費金額（已標準化）。仍然沒有答案欄位。', 'Six spending categories per customer (standardised). Still no answer column.'),
        MFA.py(''),
        MFA.py(`encoder = nn.Sequential(nn.Linear(6, ${p.hidden}), nn.Tanh(), nn.Linear(${p.hidden}, ${p.bottleneck}))`, `編碼器：把 6 個數字壓縮成 ${p.bottleneck} 個（瓶頸）。`, `Encoder: squeeze 6 numbers into ${p.bottleneck} (the bottleneck).`),
        MFA.py(`decoder = nn.Sequential(nn.Linear(${p.bottleneck}, ${p.hidden}), nn.Tanh(), nn.Linear(${p.hidden}, 6))`, '解碼器：再從壓縮後的特徵還原 6 個數字。', 'Decoder: rebuild the 6 numbers from the compressed features.'),
        MFA.py('autoencoder = nn.Sequential(encoder, decoder)'),
        MFA.py(`opt = torch.optim.Adam(autoencoder.parameters(), lr=${p.lr})`),
        MFA.py(`for epoch in range(${p.epochs}):`),
        MFA.py('    loss = ((autoencoder(X) - X) ** 2).mean()   # 重建誤差', '目標是「還原自己」：輸入就是答案，所以不需要人工標籤（自監督）。', 'The target is the input itself, so no human labels are needed (self-supervised).'),
        MFA.py('    opt.zero_grad(); loss.backward(); opt.step()'),
        MFA.py(''),
        MFA.py('Z = encoder(X).detach()                 # 學到的特徵', '瓶頸裡的數字就是 AI 自己找出的「精華特徵」。', 'The bottleneck numbers are the compact features the AI discovered.'),
        MFA.py('KMeans(n_clusters=4).fit(Z)             # 在新特徵上分群', '把階段一的 K-means 用在新特徵上，比較效果。', 'Apply the Stage 1 K-means on the new features and compare.')
      ]);
    }
    function hints() {
      const s = S(); const h = [];
      if (!s.model) h.push(['按「▶ 訓練自編碼器」。它要學會把 6 個數字壓成 2 個，再還原回來。', 'Press ▶ Train. It must squeeze 6 numbers into 2 and rebuild them.']);
      else {
        if (s.p.bottleneck === 1) h.push(['瓶頸只有 1 維，資訊損失大，重建誤差會比較高。', 'A 1-D bottleneck loses a lot of information, so reconstruction error is higher.']);
        if (s.res && s.res.latent < s.res.raw2) h.push(['學到的特徵還不如直接挑兩欄？試著增加訓練回合或隱藏神經元。', 'Learned features worse than two raw columns? Try more epochs or hidden neurons.']);
        h.push(['點左邊散布圖上的任一點，看那位顧客的原始消費與重建結果。', 'Tap a dot in the scatter plot to compare that customer’s original and reconstructed spending.']);
      }
      MFA.setHints(ID, h);
    }
    let anim = null;
    function train() {
      const s = S(); if (anim) return;
      s.model = new ML.MLP([6, s.p.hidden, s.p.bottleneck, s.p.hidden, 6], { act: 'tanh', out: 'linear', seed: s.p.seed });
      // bottleneck should be linear-ish; tanh hidden everywhere keeps it simple and bounded
      s.loss = []; s.Z = null; s.res = null; const r = ML.rng(s.p.seed);
      const E = s.p.epochs, per = Math.max(1, Math.ceil(E / 60)); $('#ae-train').disabled = true;
      const tick = () => {
        for (let k = 0; k < per && s.loss.length < E; k++) {
          const idx = ML.shuffle(s.X.map((_, i) => i), r); let tot = 0;
          for (let b = 0; b < idx.length; b += 32) { const B = idx.slice(b, b + 32).map(i => s.X[i]); tot += s.model.trainBatch(B, B, s.p.lr) * B.length; }
          s.loss.push(tot / idx.length);
        }
        evaluate(s); draw(); MFA.busy('#ae-train', s.loss.length / E);
        if (s.loss.length < E) anim = requestAnimationFrame(tick);
        else {
          anim = null; MFA.busy('#ae-train', null);
          s.runs.push({ id: s.runs.length + 1, params: { ...s.p }, metrics: { recon: s.loss[s.loss.length - 1], latent: s.res.latent, raw2: s.res.raw2, raw6: s.res.raw6 }, curve: MFA.down(s.loss), curveName: ['重建誤差', 'Reconstruction error'] });
          s.flow.mark('train'); history(); s.inqObj.update(); hints();
        }
      };
      anim = requestAnimationFrame(tick);
    }
    function history() {
      const el = $('#ae-hist'); if (!el) return;
      MFA.renderHistory(el, ID, S().runs, [{ k: 'bottleneck', label: ['瓶頸', 'Bottleneck'] }, { k: 'hidden', label: ['隱藏', 'Hidden'] }, { k: 'epochs', label: ['回合', 'Epochs'] }, { k: 'spread', label: ['分散', 'Spread'] },
        { k: 'recon', m: 1, label: ['重建誤差', 'Recon.'], f: v => fmt(v, 3) }, { k: 'latent', m: 1, label: ['AE 一致度', 'AE match'], f: pct }, { k: 'raw2', m: 1, label: ['2 欄一致度', '2-col match'], f: pct }]);
    }
    const lab = {
      id: ID, stage: 3, icon: '🗜️', title: ['消費分群：自編碼器學特徵', 'Spending: autoencoder features'], short: ['非監督式＋深度', 'Unsupervised + deep'],
      intro: ['顧客有 6 種消費欄位，畫不出來也很難挑。自編碼器會自己把 6 個數字壓縮成 2 個「精華特徵」，再拿去做 K-means，和階段一的做法比較。', 'Customers now have 6 spending columns — hard to plot or choose from. An autoencoder compresses them into 2 learned features; then we run K-means on them and compare with Stage 1.'],
      render(main) {
        const s = S(); s.flow = new MFA.Flow(ID); s.cp = s.cp || new MFA.CodePanel(ID); if (!s.data) makeData(s);
        const qs = [
          { id: 'bn', text: ['瓶頸維度變大時，重建誤差會？', 'With a wider bottleneck, what happens to reconstruction error?'], var: 'bottleneck', varName: ['瓶頸維度', 'bottleneck size'], metric: 'recon', metricName: ['重建誤差', 'reconstruction error'], tol: 0.01, fmtMetric: v => fmt(v, 3),
            why: ['瓶頸越寬，能保留的資訊越多，還原得越像，重建誤差下降。但壓得越小，越逼 AI 只保留「最重要的規律」——這正是學特徵的意義。', 'A wider bottleneck keeps more information, so reconstructions improve and error drops. Squeezing harder forces the AI to keep only the most important patterns — the point of feature learning.'] },
          { id: 'ep', text: ['訓練回合變多時，用學到的特徵分群的一致度會？', 'With more epochs, how does clustering on learned features match the true groups?'], var: 'epochs', varName: ['訓練回合', 'epochs'], metric: 'latent', metricName: ['AE 特徵分群一致度', 'match using AE features'], fmtMetric: pct,
            why: ['訓練初期，編碼器的輸出幾乎是隨機投影；訓練越久，它越能把相似的顧客放在一起，分群也就越接近真實客群。不過到某個程度後就不再進步。', 'Early on, the encoder output is almost a random projection; with training it places similar customers together, so clusters match the true groups better — until it plateaus.'] }
        ];
        s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
        main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
        <div class="grid lab-grid wide"><div>${s.inqObj.html()}
          <div class="card"><span class="sec-label">${tr('控制變因', 'Settings')}</span>
            <div class="ctl"><div class="lbl">${tr('瓶頸維度（壓縮成幾個數字）', 'Bottleneck (numbers kept)')}</div>${MFA.seg('ae-bn', [[1, '1'], [2, '2'], [3, '3']], s.p.bottleneck)}</div>
            ${MFA.slider('ae-hid', tr('隱藏神經元', 'Hidden neurons'), 2, 24, 1, s.p.hidden)}
            ${MFA.slider('ae-ep', tr('訓練回合', 'Epochs'), 10, 800, 10, s.p.epochs)}
            ${MFA.slider('ae-sp', tr('顧客分散程度', 'Customer spread'), 0.4, 2, 0.1, s.p.spread)}
            <div class="btns"><button class="btn go" id="ae-train">▶ ${tr('訓練自編碼器', 'Train autoencoder')}</button></div>
            <div class="small">${tr('網路形狀', 'Shape')}: <span id="ae-shape">6 → ${s.p.hidden} → <b>${s.p.bottleneck}</b> → ${s.p.hidden} → 6</span></div></div></div>
          <div><div class="card"><span class="sec-label">${tr('AI 學到的特徵空間', 'Learned feature space')}</span>
              ${MFA.seg('ae-color', [['kmeans', ['依 K-means 分群上色', 'Colour by K-means']], ['truth', ['依真實客群上色', 'Colour by true group']]], s.colorBy)}
              <div class="canvas-wrap" style="margin-top:6px"><canvas id="ae-cv"></canvas></div>
              ${s.colorBy === 'truth' ? `<div class="legend small">${SEGS.map((g, i) => `<span><i style="background:${MFA.COLORS[i]}"></i>${esc(L(g.name))}</span>`).join('')}</div>` : ''}</div>
            <div class="card"><span class="sec-label">${tr('比較：在哪種特徵上分群最好？', 'Compare: which features cluster best?')}</span><div id="ae-res"></div>
              <div class="small">${tr('自編碼器用 2 個數字就保留了大部分分群資訊，比人工只挑 2 欄好；6 欄全用通常最好，但無法畫出來、也較難解讀。', 'With just 2 numbers the autoencoder keeps most of the grouping information — better than hand-picking 2 columns. Using all 6 is often best but cannot be plotted and is harder to interpret.')}</div></div>
            <div class="card"><span class="sec-label">${tr('透明化：重建誤差與重建結果', 'Transparent: reconstruction')}</span><canvas id="ae-loss"></canvas><div id="ae-bars"></div></div>
            <div class="card"><span class="sec-label">${tr('比較：歷次紀錄', 'Compare: run history')}</span><div id="ae-hist"></div></div></div>
          <div>${s.cp.html()}${MFA.hintHtml(ID)}</div></div>`;
        s.inqObj.bind(main); s.flow.paint();
        const ch = (k, data) => (v, f) => { s.p[k] = +v; if (f === false) return; s.flow.mark('control'); if (data) makeData(s); code(); hints(); const sh = MFA.$('#ae-shape'); if (sh) sh.innerHTML = `6 → ${s.p.hidden} → <b>${s.p.bottleneck}</b> → ${s.p.hidden} → 6`; };
        MFA.bindSeg(main, 'ae-bn', ch('bottleneck')); MFA.bindSlider(main, 'ae-hid', null, ch('hidden')); MFA.bindSlider(main, 'ae-ep', null, ch('epochs')); MFA.bindSlider(main, 'ae-sp', null, ch('spread', true));
        MFA.bindSeg(main, 'ae-color', v => { s.colorBy = v; MFA.render(); });
        $('#ae-train').onclick = train;
        $('#ae-cv').onclick = e => { const cv = e.currentTarget; if (!cv._pts) return; const rc = cv.getBoundingClientRect(); const x = e.clientX - rc.left, y = e.clientY - rc.top; let b = 0, bd = Infinity; cv._pts.forEach((p, i) => { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; b = i; } }); s.pick = b; draw(); };
        MFA.onCleanup(() => { if (anim) cancelAnimationFrame(anim); anim = null; });
        draw(); code(); history(); hints();
      },
      redraw() { draw(); },
      context() { const s = S(); return `Lab: autoencoder on 6-column spending data. Settings: ${JSON.stringify(s.p)}. Results: ${JSON.stringify(s.res ? { latent: s.res.latent, raw2: s.res.raw2, raw6: s.res.raw6 } : null)}.`; }
    };
    MFA.labs[ID] = lab;
  })();

  /* =================== (c) DQN vs tabular Q =================== */
  (function () {
    const ID = 'dqn';
    function S() {
      const s = MFA.store[ID] = MFA.store[ID] || {};
      if (!s.p) { s.p = { enc: 'onehot', hidden: 32, episodes: 200, lr: 0.01, gamma: 0.9, sync: 100, seed: 2 }; s.runs = []; reset(s); MFA.restore(ID, s); }
      return s;
    }
    function mapInfo() { const r = MFA.store.road; return r ? { cells: r.cells.slice(), start: r.start.slice() } : { cells: MFA.ROAD_DEFAULT.cells.slice(), start: [0, 0] }; }
    function reset(s) { s.net = null; s.Q = null; s.retD = []; s.retT = []; s.lossD = []; }
    const W = 6, H = 6;
    function enc(s, st) { if (s.p.enc === 'onehot') { const v = new Array(W * H).fill(0); v[st] = 1; return v; } return [(st % W) / (W - 1) * 2 - 1, Math.floor(st / W) / (H - 1) * 2 - 1]; }
    function drawGrids() {
      const s = S(); const mi = s.map || mapInfo();
      [['#dq-gt', st => s.Q ? s.Q[st] : null], ['#dq-gd', st => s.net ? s.net.predict(enc(s, st)) : null]].forEach(([sel, qf]) => {
        const el = $(sel); if (!el) return; el.style.gridTemplateColumns = `repeat(${W},1fr)`;
        el.innerHTML = mi.cells.map((c, i) => {
          const q = qf(i); let inner = c === 1 ? '🧱' : c === 2 ? '🕳️' : c === 3 ? '🏁' : '';
          if (c === 0 && q && q.some(v => v !== 0)) inner = `<span class="arr">${ML.ARROWS[ML.argmax(q)]}</span><span class="qv">${fmt(Math.max(...q), 1)}</span>`;
          if (i === mi.start[1] * W + mi.start[0]) inner += '<span class="ag" style="opacity:.5">🚗</span>';
          return `<div class="c ${c === 1 ? 'wall' : c === 2 ? 'trap' : c === 3 ? 'goal' : ''}" style="cursor:default">${inner}</div>`;
        }).join('');
      });
      const k = 15; const sm = a => a.map((_, i) => ML.mean(a.slice(Math.max(0, i - k + 1), i + 1)));
      MFA.lineChart($('#dq-ret'), [{ data: sm(s.retT), color: '#38668C', label: tr('Q 表', 'Q-table') }, { data: sm(s.retD), color: '#287A6A', label: 'DQN' }], { xLabel: tr('回合', 'episode') });
      MFA.lineChart($('#dq-loss'), [{ data: s.lossD, color: '#70538D', label: tr('DQN 損失', 'DQN loss') }], { xLabel: tr('回合', 'episode'), yMin: 0 });
      const env = s.envObj; const gT = s.Q && env ? ML.greedyRollout(env, st => s.Q[st], 40) : null, gD = s.net && env ? ML.greedyRollout(env, st => s.net.predict(enc(s, st)), 40) : null;
      $('#dq-tab').innerHTML = `<div class="scroll-x"><table class="t"><tr><th></th><th>${tr('Q 表', 'Q-table')}</th><th>DQN</th></tr>
        <tr><td>${tr('要學的數字', 'Numbers learned')}</td><td>${W * H} × 4 = ${W * H * 4}</td><td>${s.net ? s.net.paramCount() : '–'}</td></tr>
        <tr><td>${tr('策略能抵達終點？', 'Policy reaches goal?')}</td><td>${gT ? (gT.reached ? '✅' : '❌') : '–'}</td><td>${gD ? (gD.reached ? '✅' : '❌') : '–'}</td></tr>
        <tr><td>${tr('策略總獎勵', 'Policy return')}</td><td>${gT ? fmt(gT.ret, 1) : '–'}</td><td>${gD ? fmt(gD.ret, 1) : '–'}</td></tr></table></div>`;
    }
    function code() {
      const s = S(), p = s.p; const nIn = p.enc === 'onehot' ? 36 : 2;
      s.cp.set([
        MFA.py('import torch, torch.nn as nn, random'),
        MFA.py(`q_net = nn.Sequential(nn.Linear(${nIn}, ${p.hidden}), nn.ReLU(), nn.Linear(${p.hidden}, 4))`, `用神經網路取代 Q 表：輸入「位置」（${p.enc === 'onehot' ? '36 格 one-hot' : 'x, y 座標'}），輸出 4 個方向的 Q 值。`, `A network replaces the Q-table: input the position (${p.enc === 'onehot' ? '36-cell one-hot' : 'x, y coordinates'}), output 4 Q-values.`),
        MFA.py('target_net = copy.deepcopy(q_net)', '目標網路：一份「暫時凍結」的副本，讓學習目標比較穩定。', 'Target network: a temporarily frozen copy that keeps learning targets stable.'),
        MFA.py(`opt = torch.optim.Adam(q_net.parameters(), lr=${p.lr})`),
        MFA.py('memory = ReplayBuffer(2000)', '經驗回放：把走過的經驗存起來，隨機抽出來學，避免只記得最近的事。', 'Experience replay: store past steps and learn from random samples, not just recent ones.'),
        MFA.py(''),
        MFA.py(`for episode in range(${p.episodes}):`),
        MFA.py('    epsilon = max(0.05, 1 - episode / (0.6 * n_episodes))', '探索率由 1 慢慢降到 0.05：先多探索，再多利用。', 'Exploration decays from 1 to 0.05: explore first, exploit later.'),
        MFA.py('    ...  # 與環境互動，存入 memory', '和 Q-learning 一樣走一步、拿獎勵，只是把經驗存起來。', 'Act and collect rewards as in Q-learning, but store the experience.'),
        MFA.py('    s, a, r, s2, done = memory.sample(32)'),
        MFA.py(`    target = r + ${p.gamma} * target_net(s2).max(1).values * (1 - done)`, '目標值公式和 Q-learning 完全相同，只是「下一格的價值」改由網路估計。', 'Same target formula as Q-learning; the next-state value now comes from a network.'),
        MFA.py('    loss = ((q_net(s).gather(1, a) - target) ** 2).mean()', '損失：網路的 Q 值和目標值差多少。', 'Loss: how far the network’s Q-value is from the target.'),
        MFA.py('    opt.zero_grad(); loss.backward(); opt.step()'),
        MFA.py(`    if step % ${p.sync} == 0: target_net.load_state_dict(q_net.state_dict())`, `每 ${p.sync} 步同步一次目標網路。`, `Sync the target network every ${p.sync} steps.`),
        MFA.py('    if episode % 10 == 9 and evaluate(q_net) > best_score: best = copy.deepcopy(q_net)', 'DQN 訓練容易忽好忽壞，所以每 10 回合測一次，保留表現最好的網路（checkpoint）。', 'DQN training is unstable, so every 10 episodes we test the policy and keep the best network (checkpoint).')
      ]);
    }
    function hints() {
      const s = S(); const h = [];
      if (!s.net) h.push(['DQN 比 Q 表慢，訓練需要幾秒鐘。按「▶ 同時訓練」觀察兩條學習曲線。', 'DQN is slower than a Q-table; training takes a few seconds. Press ▶ Train both and watch the curves.']);
      else {
        h.push(['在 6×6 小地圖上，Q 表其實又快又準；DQN 的優勢在於狀態太多、表格存不下時（例如用影像當輸入的遊戲）。', 'On a tiny 6×6 map the Q-table is fast and accurate; DQN shines when there are too many states for a table (e.g. games with images as input).']);
        if (s.p.enc === 'xy') h.push(['座標輸入讓網路必須「推理」相鄰格子的關係，有牆和坑洞時較難學；但它能把經驗類推到相似的位置。', 'Coordinate input forces the network to generalise across neighbouring cells — harder with walls and traps, but it can transfer experience to similar positions.']);
      }
      h.push(['DQN 使用的地圖來自「道路探索」實驗室，你可以先回去改地圖再來比較。', 'DQN uses the map from the Road lab — edit it there and come back to compare.']);
      MFA.setHints(ID, h);
    }
    let anim = null;
    function train() {
      const s = S(); if (anim) return;
      $('#dq-train').disabled = true;
      const mi = mapInfo();
      const advance = comparison(s, mi, { goal: 10, trap: -10, step: -0.1 }, frac => {
        drawGrids(); MFA.busy('#dq-train', frac);
      }, (gT, gD) => {
        anim = null; MFA.busy('#dq-train', null);
        s.runs.push({ id: s.runs.length + 1, params: { ...s.p, map: mi.cells.join('') }, metrics: { dqnRet: gD.ret, dqnReach: gD.reached ? 1 : 0, tabRet: gT.ret, params: s.net.paramCount() }, curve: MFA.down(MFA.smooth(s.retD, 15)), curveName: ['DQN 每回合總獎勵', 'DQN return per episode'] });
        s.flow.mark('train'); history(); s.inqObj.update(); hints();
      });
      const tick = () => { if (advance()) anim = requestAnimationFrame(tick); };
      anim = requestAnimationFrame(tick);
    }
    // The lab and driving challenge share the same training loop and checkpoint rule.
    function comparison(s, mi, rewards, progress, finish) {
      s.map = mi;
      const env = new ML.Grid(W, H, mi.cells, mi.start, rewards); s.envObj = env;
      const r = ML.rng(s.p.seed * 7 + 3);
      const nIn = s.p.enc === 'onehot' ? 36 : 2;
      s.net = new ML.MLP([nIn, s.p.hidden, 4], { act: 'relu', out: 'linear', seed: s.p.seed });
      const target = s.net.clone(); s.Q = Array.from({ length: 36 }, () => [0, 0, 0, 0]);
      s.retD = []; s.retT = []; s.lossD = []; const mem = []; let steps = 0; let best = null;
      const E = s.p.episodes;
      const epsAt = e => Math.max(0.05, 1 - e / (0.6 * E));
      const pick = (q, eps) => r() < eps ? Math.floor(r() * 4) : ML.argmax(q);
      const tick = () => {
        const t0 = performance.now();
        while (s.retD.length < E && performance.now() - t0 < 30) {
          const e = s.retD.length, eps = epsAt(e);
          // tabular Q-learning episode
          let st = env.reset(), ret = 0;
          for (let t = 0; t < 60; t++) { const a = pick(s.Q[st], eps); const o = env.step(st, a); s.Q[st][a] += 0.5 * (o.r + (o.done ? 0 : s.p.gamma * Math.max(...s.Q[o.s])) - s.Q[st][a]); ret += o.r; st = o.s; if (o.done) break; }
          s.retT.push(ret);
          // DQN episode
          st = env.reset(); ret = 0; let ls = 0, lc = 0;
          for (let t = 0; t < 60; t++) {
            const a = pick(s.net.predict(enc(s, st)), eps); const o = env.step(st, a);
            mem.push([st, a, o.r, o.s, o.done]); if (mem.length > 2000) mem.shift();
            ret += o.r; st = o.s; steps++;
            if (mem.length >= 64) {
              const X = [], Y = [];
              for (let b = 0; b < 16; b++) {
                const [s0, a0, r0, s1, d0] = mem[Math.floor(r() * mem.length)];
                const tq = r0 + (d0 ? 0 : s.p.gamma * Math.max(...target.predict(enc(s, s1))));
                const y = [NaN, NaN, NaN, NaN]; y[a0] = tq; X.push(enc(s, s0)); Y.push(y);
              }
              ls += s.net.trainBatch(X, Y, s.p.lr); lc++;
            }
            if (steps % s.p.sync === 0) target.copyFrom(s.net);
            if (o.done) break;
          }
          s.retD.push(ret); s.lossD.push(lc ? ls / lc : NaN);
          if ((e + 1) % 10 === 0) { const g = ML.greedyRollout(env, st2 => s.net.predict(enc(s, st2)), 40); if (!best || g.ret > best.ret) best = { ret: g.ret, net: s.net.clone() }; }
        }
        progress(s.retD.length / E);
        if (s.retD.length < E) return true;
        else {
          // checkpoint: keep the network snapshot whose greedy policy scored best (standard practice for unstable DQN training)
          if (best) { const gNow = ML.greedyRollout(env, st2 => s.net.predict(enc(s, st2)), 40); if (best.ret > gNow.ret) s.net = best.net; }
          const gD = ML.greedyRollout(env, st2 => s.net.predict(enc(s, st2)), 40), gT = ML.greedyRollout(env, st2 => s.Q[st2], 40);
          finish(gT, gD);
        }
      };
      return tick;
    }
    MFA.compareDrive = (cells, rewards, episodes, progress, finish) => {
      const p = { enc: 'onehot', hidden: 32, episodes, lr: 0.01, gamma: 0.9, sync: 100, seed: 2 };
      const tick = comparison({ p }, { cells, start: [0, 0] }, rewards, progress, finish);
      let frame;
      const loop = () => { if (tick()) frame = requestAnimationFrame(loop); };
      frame = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(frame);
    };
    function history() {
      const el = $('#dq-hist'); if (!el) return;
      MFA.renderHistory(el, ID, S().runs, [{ k: 'enc', label: ['輸入', 'Input'], f: v => v === 'onehot' ? 'one-hot' : 'x,y' }, { k: 'hidden', label: ['隱藏', 'Hidden'] }, { k: 'episodes', label: ['回合', 'Episodes'] },
        { k: 'params', m: 1, label: ['參數', 'Params'] }, { k: 'dqnReach', m: 1, label: ['DQN 抵達', 'DQN reach'], f: v => v ? '✅' : '❌' }, { k: 'dqnRet', m: 1, label: ['DQN 總獎勵', 'DQN return'], f: v => fmt(v, 1) }, { k: 'tabRet', m: 1, label: ['Q 表總獎勵', 'Table return'], f: v => fmt(v, 1) }]);
    }
    const lab = {
      id: ID, stage: 3, icon: '🕹️', title: ['道路探索：Q 表 vs 深度 Q 網路', 'Road: Q-table vs deep Q-network'], short: ['強化學習＋深度', 'RL + deep'],
      intro: ['同一張地圖，同時訓練「Q 表」和「深度 Q 網路（DQN）」。DQN 用神經網路估計 Q 值，這正是 AI 能玩電子遊戲的關鍵技術。', 'Same map, two learners: a Q-table and a deep Q-network (DQN), which estimates Q-values with a neural network — the key idea behind AIs that play video games.'],
      render(main) {
        const s = S(); s.flow = new MFA.Flow(ID); s.cp = s.cp || new MFA.CodePanel(ID);
        const qs = [
          { id: 'ep', text: ['DQN 訓練回合變多時，策略總獎勵會？', 'With more episodes, what happens to the DQN policy return?'], var: 'episodes', varName: ['訓練回合', 'episodes'], metric: 'dqnRet', metricName: ['DQN 策略總獎勵', 'DQN policy return'], tol: 0.05, fmtMetric: v => fmt(v, 1),
            why: ['神經網路要從大量經驗中慢慢調整權重，通常比 Q 表需要更多回合；經驗不足時，它的 Q 值估計還很粗糙，策略容易撞牆或掉坑。', 'A network adjusts its weights slowly from lots of experience and usually needs more episodes than a table; with too little experience its Q estimates are rough and the policy bumps into walls or traps.'] },
          { id: 'enc', kind: 'cat', text: ['DQN 的輸入用哪種表示法，在這張地圖上表現比較好？', 'Which input representation works better for DQN on this map?'], var: 'enc', varName: ['輸入表示法', 'input representation'], metric: 'dqnRet', metricName: ['DQN 策略總獎勵', 'DQN policy return'], better: 'high', fmtMetric: v => fmt(v, 1), fmtVar: v => v === 'onehot' ? 'one-hot' : tr('x,y 座標', 'x,y coordinates'),
            options: [{ v: 'onehot', label: ['one-hot（每格一個開關）', 'one-hot (a switch per cell)'] }, { v: 'xy', label: ['x, y 座標（兩個數字）', 'x, y coordinates (two numbers)'] }],
            why: ['one-hot 讓每一格完全獨立，等於讓網路「背」一張表，小地圖上通常比較準；座標輸入只有兩個數字，網路必須自己推論「哪裡有牆、哪裡有坑」，較難，但能類推到沒去過的位置。<b>資料怎麼表示</b>，會大大影響深度學習的效果。', 'One-hot makes every cell independent — the network effectively memorises a table, usually more accurate on a small map. Coordinates are just two numbers, so the network must infer where walls and traps are: harder, but it can generalise to unvisited positions. <b>How you represent data</b> strongly affects deep learning.'] }
        ];
        s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
        main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
        <div class="grid lab-grid wide"><div>${s.inqObj.html()}
          <div class="card"><span class="sec-label">${tr('控制變因', 'Settings')}</span>
            <div class="ctl"><div class="lbl">${tr('輸入表示法', 'Input representation')}</div>${MFA.seg('dq-enc', [['onehot', ['one-hot（36 維）', 'one-hot (36-D)']], ['xy', ['x, y 座標（2 維）', 'x, y (2-D)']]], s.p.enc)}</div>
            ${MFA.slider('dq-hid', tr('隱藏神經元', 'Hidden neurons'), 4, 64, 4, s.p.hidden)}
            ${MFA.slider('dq-ep', tr('訓練回合', 'Episodes'), 30, 500, 10, s.p.episodes)}
            ${MFA.slider('dq-g', tr('折扣因子 γ', 'Discount γ'), 0.5, 0.99, 0.01, s.p.gamma)}
            ${MFA.slider('dq-sync', tr('目標網路同步間隔（步）', 'Target sync interval (steps)'), 10, 500, 10, s.p.sync)}
            <div class="btns"><button class="btn go" id="dq-train">▶ ${tr('同時訓練', 'Train both')}</button><a class="btn sm" href="#road" style="text-decoration:none">🗺️ ${tr('去改地圖', 'Edit the map')}</a></div></div></div>
          <div><div class="card"><span class="sec-label">${tr('兩種方法學到的策略', 'Learned policies')}</span>
              <div class="grid g2"><div><b>${tr('Q 表', 'Q-table')}</b><div class="gw small-q" id="dq-gt"></div></div><div><b>DQN</b><div class="gw small-q" id="dq-gd"></div></div></div>
              <div id="dq-tab" style="margin-top:8px"></div></div>
            <div class="card"><span class="sec-label">${tr('透明化：學習曲線與損失', 'Transparent: learning & loss')}</span><canvas id="dq-ret"></canvas><canvas id="dq-loss" style="margin-top:6px"></canvas></div>
            <div class="card"><span class="sec-label">${tr('比較：歷次紀錄', 'Compare: run history')}</span><div id="dq-hist"></div></div></div>
          <div>${s.cp.html()}${MFA.hintHtml(ID)}</div></div>`;
        s.inqObj.bind(main); s.flow.paint();
        const ch = k => (v, f) => { s.p[k] = typeof s.p[k] === 'number' ? +v : v; if (f === false) return; s.flow.mark('control'); code(); hints(); };
        MFA.bindSeg(main, 'dq-enc', ch('enc')); MFA.bindSlider(main, 'dq-hid', null, ch('hidden')); MFA.bindSlider(main, 'dq-ep', null, ch('episodes')); MFA.bindSlider(main, 'dq-g', null, ch('gamma')); MFA.bindSlider(main, 'dq-sync', null, ch('sync'));
        $('#dq-train').onclick = train;
        MFA.onCleanup(() => { if (anim) cancelAnimationFrame(anim); anim = null; });
        drawGrids(); code(); history(); hints();
      },
      redraw() { drawGrids(); },
      context() { const s = S(); return `Lab: tabular Q-learning vs DQN on a 6x6 grid. Settings: ${JSON.stringify(s.p)}. Last run: ${JSON.stringify(s.runs[s.runs.length - 1] || null)}.`; }
    };
    MFA.labs[ID] = lab;
  })();
})();
