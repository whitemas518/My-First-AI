/* Stage 1 · Supervised learning — fruit classification (multinomial logistic regression, trained by gradient descent) */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;
  const FRUITS = {
    apple: { emoji: '🍎', name: ['蘋果', 'Apple'], color: '#C4574A', f: { color: 0.12, size: 8, elong: 1.0, weight: 210, smooth: 0.9 } },
    orange: { emoji: '🍊', name: ['橘子', 'Orange'], color: '#E39B3A', f: { color: 0.5, size: 7.2, elong: 1.05, weight: 150, smooth: 0.3 } },
    banana: { emoji: '🍌', name: ['香蕉', 'Banana'], color: '#C9B23A', f: { color: 0.85, size: 18, elong: 3.6, weight: 120, smooth: 0.7 } },
    guava: { emoji: '🍐', name: ['芭樂', 'Guava'], color: '#6FA35A', f: { color: 0.7, size: 9, elong: 1.2, weight: 230, smooth: 0.45 } }
  };
  // feature definitions: range used to normalise to 0..1, units for display
  const FEATS = {
    color: { name: ['顏色（紅→黃綠）', 'Colour (red→yellow-green)'], short: ['顏色', 'colour'], py: 'color', min: 0, max: 1, unit: '' },
    size: { name: ['大小（公分）', 'Size (cm)'], short: ['大小', 'size'], py: 'size_cm', min: 3, max: 23, unit: 'cm' },
    elong: { name: ['長寬比', 'Length / width'], short: ['長寬比', 'elongation'], py: 'length_ratio', min: 0.5, max: 4.5, unit: '' },
    weight: { name: ['重量（公克）', 'Weight (g)'], short: ['重量', 'weight'], py: 'weight_g', min: 50, max: 330, unit: 'g' },
    smooth: { name: ['表皮光滑度', 'Skin smoothness'], short: ['光滑度', 'smoothness'], py: 'smoothness', min: 0, max: 1, unit: '' }
  };
  const SPREAD = { color: 0.06, size: 1.2, elong: 0.18, weight: 22, smooth: 0.07 };
  const ID = 'fruit';

  function S() {
    const s = MFA.store[ID] = MFA.store[ID] || {};
    if (!s.p) {
      s.p = { fx: 'color', fy: 'weight', fruits: 'apple,orange', n: 14, noise: 0.3, lr: 0.5, epochs: 200, seed: 7 };
      s.runs = []; s.view = 'fruit'; s.lossHist = []; s.model = null; s.query = null;
      MFA.restore(ID, s);
    }
    return s;
  }
  const norm = (k, v) => (v - FEATS[k].min) / (FEATS[k].max - FEATS[k].min);
  const denorm = (k, u) => FEATS[k].min + u * (FEATS[k].max - FEATS[k].min);
  const toX = (s, d) => [(norm(s.p.fx, d.f[s.p.fx]) - 0.5) * 2, (norm(s.p.fy, d.f[s.p.fy]) - 0.5) * 2];

  function makeData(s) {
    const r = ML.rng(s.p.seed * 131 + s.p.n);
    const list = s.p.fruits.split(',');
    const data = [];
    list.forEach((k, ci) => {
      for (let i = 0; i < s.p.n; i++) {
        const f = {};
        Object.keys(FEATS).forEach(ft => {
          const base = FRUITS[k].f[ft];
          const sd = SPREAD[ft] * (0.6 + s.p.noise * 3.2);
          f[ft] = ML.clamp(base + ML.randn(r) * sd, FEATS[ft].min, FEATS[ft].max);
        });
        data.push({ k, c: ci, f });
      }
    });
    ML.shuffle(data, r);
    const nTest = Math.max(list.length, Math.round(data.length * 0.3));
    data.forEach((d, i) => d.test = i < nTest);
    s.data = data; s.model = null; s.lossHist = [];
  }
  MFA.fruitFeatures = FEATS;
  MFA.fruitBatch = (axes, seed) => {
    const s = { p: { seed, n: 32, noise: 0.5, fruits: 'apple,orange,banana' } };
    makeData(s);
    return s.data.map((d,i) => ({ ...d, test:i<20, x:axes.map(k=>norm(k,d.f[k])*2-1), name: FRUITS[d.k].name, emoji: FRUITS[d.k].emoji }));
  };
  function accuracy(s, test) {
    const ds = s.data.filter(d => d.test === test); if (!ds.length || !s.model) return null;
    return ds.filter(d => ML.argmax(s.model.predict(toX(s, d))) === d.c).length / ds.length;
  }

  // ---------------- drawing ----------------
  function draw() {
    const s = S(); const cv = $('#fr-cv'); if (!cv) return;
    const { ctx, w, h } = MFA.fitCanvas(cv, 0.78);
    const pad = { l: 44, b: 34, t: 8, r: 8 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const list = s.p.fruits.split(',');
    // decision regions
    if (s.model) {
      MFA.fillRegions(ctx, pad.l, pad.t, pw, ph, 64, 50, (u, v) => {
        const p = s.model.predict([(u - 0.5) * 2, (v - 0.5) * 2]); const c = ML.argmax(p);
        return MFA.hexA(FRUITS[list[c]].color, 0.08 + 0.3 * (p[c] - 1 / list.length) / (1 - 1 / list.length));
      });
    }
    // axes
    ctx.strokeStyle = '#78716C'; ctx.lineWidth = 1; ctx.strokeRect(pad.l, pad.t, pw, ph);
    ctx.fillStyle = '#57534E'; ctx.font = 'bold 12px sans-serif';
    ctx.fillText(L(FEATS[s.p.fx].name) + ' →', pad.l + 4, h - 8);
    ctx.save(); ctx.translate(13, pad.t + ph - 4); ctx.rotate(-Math.PI / 2); ctx.fillText(L(FEATS[s.p.fy].name) + ' →', 0, 0); ctx.restore();
    ctx.font = '10px sans-serif'; ctx.fillStyle = '#78716C';
    [0, 0.5, 1].forEach(t => {
      ctx.fillText(fmt(denorm(s.p.fx, t), FEATS[s.p.fx].max > 10 ? 0 : 1), pad.l + t * pw - (t ? 14 : 0), pad.t + ph + 12);
      ctx.fillText(fmt(denorm(s.p.fy, t), FEATS[s.p.fy].max > 10 ? 0 : 1), 18, pad.t + (1 - t) * ph + 4);
    });
    // points
    const P = d => [pad.l + norm(s.p.fx, d.f[s.p.fx]) * pw, pad.t + (1 - norm(s.p.fy, d.f[s.p.fy])) * ph];
    s.data.forEach(d => {
      const [x, y] = P(d);
      const wrong = s.model && ML.argmax(s.model.predict(toX(s, d))) !== d.c;
      if (s.view === 'fruit') {
        ctx.font = `${Math.max(14, Math.min(22, w / 26))}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = d.test ? 0.55 : 1; ctx.fillText(FRUITS[d.k].emoji, x, y); ctx.globalAlpha = 1;
        ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
      } else {
        ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fillStyle = d.test ? '#fff' : FRUITS[d.k].color; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = FRUITS[d.k].color; ctx.stroke();
      }
      if (wrong) { ctx.strokeStyle = '#B91C1C'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); }
    });
    if (s.query) {
      const x = pad.l + s.query[0] * pw, y = pad.t + (1 - s.query[1]) * ph;
      ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1C1917'; ctx.fillText('❓', x, y); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    }
    cv._geom = { pad, pw, ph };
    MFA.lineChart($('#fr-loss'), [{ data: s.lossHist, color: '#C2410C', label: 'Loss' }], { xLabel: tr('訓練回合', 'epoch'), yMin: 0 });
    const ah = s.accHist || [];
    MFA.lineChart($('#fr-acc'), [{ data: ah.map(a => a[0]), color: '#38668C', label: tr('訓練準確率', 'train acc.') }, { data: ah.map(a => a[1]), color: '#287A6A', label: tr('測試準確率', 'test acc.'), dash: true }], { xLabel: tr('訓練進度', 'progress'), yMin: 0, yMax: 1 });
    const wh = s.wHist || []; const flist = s.p.fruits.split(",");
    MFA.lineChart($('#fr-wt'), flist.flatMap((k, c) => [0, 1].map(j => ({ data: wh.map(w => w[c * 2 + j]), color: FRUITS[k].color, dash: j === 1, label: FRUITS[k].emoji + (j ? L(FEATS[s.p.fy].short) : L(FEATS[s.p.fx].short)) }))), { xLabel: tr('訓練進度', 'progress') });
  }

  function internals() {
    const s = S(); const el = $('#fr-int'); if (!el) return;
    const list = s.p.fruits.split(',');
    const tA = accuracy(s, false), sA = accuracy(s, true);
    $('#fr-stats').innerHTML = `
      <div class="stat"><div class="k">${tr('訓練準確率', 'Train accuracy')}</div><div class="n">${pct(tA)}</div></div>
      <div class="stat"><div class="k">${tr('測試準確率', 'Test accuracy')}</div><div class="n">${pct(sA)}</div></div>
      <div class="stat"><div class="k">Loss</div><div class="n">${fmt(s.lossHist[s.lossHist.length - 1], 3)}</div></div>
      <div class="stat"><div class="k">${tr('樣本（訓練/測試）', 'Samples (train/test)')}</div><div class="n">${s.data.filter(d => !d.test).length}/${s.data.filter(d => d.test).length}</div></div>`;
    if (!s.model) { el.innerHTML = `<div class="small">${tr('按「訓練」後，這裡會即時顯示模型的係數（權重）如何變化。', 'Press Train to watch the model coefficients (weights) change live.')}</div>`; return; }
    const W = s.model.W[0], b = s.model.b[0];
    el.innerHTML = `<div class="scroll-x"><table class="t"><tr><th>${tr('類別', 'Class')}</th><th>w · ${esc(L(FEATS[s.p.fx].short))}</th><th>w · ${esc(L(FEATS[s.p.fy].short))}</th><th>${tr('偏差 b', 'bias b')}</th></tr>
      ${list.map((k, c) => `<tr><td>${FRUITS[k].emoji} ${esc(L(FRUITS[k].name))}</td>${[W[c][0], W[c][1], b[c]].map(v => `<td class="mono ${v >= 0 ? 'pos' : 'neg'}">${fmt(v, 3)}</td>`).join('')}</tr>`).join('')}</table></div>
      <div class="small">${tr('每種水果有一組權重：分數 = w₁·特徵1 + w₂·特徵2 + b，分數最高的類別就是預測（再用 softmax 轉成機率）。權重越大代表該特徵越支持這個水果。', 'Each fruit has its own weights: score = w₁·feature1 + w₂·feature2 + b. The highest score wins (softmax turns scores into probabilities). A larger weight means that feature supports that fruit more.')}</div>`;
  }

  function queryBox() {
    const s = S(); const el = $('#fr-q'); if (!el) return;
    if (!s.query) { el.innerHTML = `<div class="small">${tr('點圖上任何位置，放入一顆「新水果」，看模型怎麼預測。', 'Tap anywhere on the chart to drop in a “new fruit” and see the prediction.')}</div>`; return; }
    const list = s.p.fruits.split(',');
    const vx = denorm(s.p.fx, s.query[0]), vy = denorm(s.p.fy, s.query[1]);
    if (!s.model) { el.innerHTML = `${tr('新樣本', 'New sample')}: ${esc(L(FEATS[s.p.fx].short))}=${fmt(vx, 1)}, ${esc(L(FEATS[s.p.fy].short))}=${fmt(vy, 1)} — ${tr('先訓練模型才能預測。', 'train the model first.')}`; return; }
    const p = s.model.predict([(s.query[0] - 0.5) * 2, (s.query[1] - 0.5) * 2]);
    const c = ML.argmax(p);
    el.innerHTML = `<b>${tr('新樣本預測', 'Prediction for new sample')}：${FRUITS[list[c]].emoji} ${esc(L(FRUITS[list[c]].name))}</b>
      <div class="small">${esc(L(FEATS[s.p.fx].short))} = ${fmt(vx, 1)}, ${esc(L(FEATS[s.p.fy].short))} = ${fmt(vy, 1)}</div>
      <div class="bars">${list.map((k, i) => `<div class="row ${i === c ? 'pick' : ''}"><span>${FRUITS[k].emoji}</span><div class="bar" style="width:${(p[i] * 100).toFixed(1)}%"></div><span class="mono">${pct(p[i])}</span></div>`).join('')}</div>`;
  }

  function code() {
    const s = S(); const p = s.p; const list = p.fruits.split(',');
    const fx = FEATS[p.fx].py, fy = FEATS[p.fy].py;
    MFA.store[ID].cp.set([
      MFA.py('import pandas as pd', '載入處理表格資料的工具。', 'Load a tool for table data.'),
      MFA.py('from sklearn.model_selection import train_test_split'),
      MFA.py('from sklearn.linear_model import LogisticRegression', '邏輯斯迴歸：最基本的分類模型，每個類別學一組權重。', 'Logistic regression: a basic classifier that learns one set of weights per class.'),
      MFA.py(''),
      MFA.py(`fruits = make_fruits(n_per_class=${p.n}, noise=${p.noise})`, `產生每種水果 ${p.n} 筆樣本，干擾程度 ${p.noise}（越大，資料越混雜）。`, `Generate ${p.n} samples per fruit with noise ${p.noise} (higher = more overlap).`),
      MFA.py(`fruits = fruits[fruits.label.isin(${JSON.stringify(list)})]`, '選擇要分類的水果（標籤）。', 'Choose which fruits (labels) to classify.'),
      MFA.py(`X = fruits[["${fx}", "${fy}"]]   # 特徵 features`, `X 是模型「看得到」的特徵：${L(FEATS[p.fx].short)} 與 ${L(FEATS[p.fy].short)}。`, `X is what the model can “see”: ${L(FEATS[p.fx].short)} and ${L(FEATS[p.fy].short)}.`),
      MFA.py('y = fruits["label"]                # 標籤 labels', 'y 是正確答案（標籤）。監督式學習＝有答案可以對照。', 'y holds the correct answers (labels). Supervised = learning with answers.'),
      MFA.py('X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.3)', '保留 30% 資料當作考試（測試集），模型訓練時看不到。', 'Keep 30% as an exam (test set) the model never sees while training.'),
      MFA.py(''),
      MFA.py(`model = LogisticRegression(solver="sgd-like", lr=${p.lr}, max_iter=${p.epochs})`, `學習率 ${p.lr}：每一步調整權重的幅度；max_iter ${p.epochs}：訓練回合數。（網頁版以梯度下降實作，參數名稱為示意）`, `Learning rate ${p.lr}: how big each weight update is; max_iter ${p.epochs}: number of training rounds. (Implemented with gradient descent in the browser; argument names are illustrative.)`),
      MFA.py('model.fit(X_train, y_train)', '訓練：反覆調整權重，讓預測越來越接近答案（Loss 變小）。', 'Training: repeatedly adjust weights so predictions match the answers (Loss goes down).'),
      MFA.py(''),
      MFA.py('print(model.coef_, model.intercept_)  # 權重與偏差', '印出學到的權重，就是右邊表格裡的數字。', 'Print the learned weights — the numbers in the table.'),
      MFA.py('print(model.score(X_test, y_test))     # 測試準確率', '用沒看過的資料評分，才知道模型是否真的學會。', 'Score on unseen data to know whether it really learned.'),
      MFA.py(`model.predict([[${s.query ? fmt(denorm(p.fx, s.query[0]), 1) : '0.5'}, ${s.query ? fmt(denorm(p.fy, s.query[1]), 1) : '150'}]])`, '推論：給新樣本，請模型預測是哪種水果。', 'Inference: ask the model about a new sample.')
    ]);
  }

  function hints() {
    const s = S(); const h = []; const sA = accuracy(s, true), tA = accuracy(s, false);
    const lh = s.lossHist;
    if (!s.model) h.push(['先選一個預測，再按「▶ 訓練」。', 'Make a prediction, then press ▶ Train.']);
    if (s.p.fx === s.p.fy) h.push(['<b>兩個特徵選成一樣了</b>，圖會變成一條斜線，請換成兩個不同的特徵。', '<b>Both features are the same</b>, so the chart collapses to a line — pick two different features.']);
    if (s.p.n < 6) h.push(['每類樣本少於 6 筆，測試集只有幾筆，準確率很容易忽高忽低。', 'Fewer than 6 samples per class: the test set is tiny and accuracy will jump around.']);
    if (s.model && sA != null && sA < 0.75) h.push(['測試準確率偏低：試著換成更能區分這些水果的特徵（例如香蕉的「長寬比」、蘋果與橘子的「顏色」）。', 'Low test accuracy: try features that separate these fruits better (e.g. length/width for bananas, colour for apples vs oranges).']);
    if (s.p.noise > 0.6) h.push(['干擾程度很高，水果特徵重疊，任何模型都會比較難分。', 'Noise is high, so fruits overlap — any model will struggle.']);
    if (s.model && tA - sA > 0.15) h.push(['訓練準確率遠高於測試準確率：資料太少時，模型容易「背答案」。試試增加樣本數。', 'Train accuracy is much higher than test: with little data the model memorises. Try more samples.']);
    if (lh.length > 10 && lh[lh.length - 1] < lh[lh.length - 10] - 0.01) h.push(['Loss 在最後還在下降，增加訓練回合可能更好。', 'Loss was still falling at the end — more epochs may help.']);
    if (lh.length > 5 && s.p.lr >= 2) h.push(['學習率很大，Loss 可能震盪。試著調小看看。', 'Large learning rate — Loss may bounce around. Try a smaller one.']);
    if (s.model && s.p.lr <= 0.02 && lh[lh.length - 1] > 0.5) h.push(['學習率太小，模型學得很慢，Loss 還很高。', 'Learning rate is tiny, so learning is slow and Loss is still high.']);
    MFA.setHints(ID, h);
  }

  let anim = null;
  function train() {
    const s = S(); if (anim) return;
    if (s.p.fx === s.p.fy) { MFA.toast(tr('兩個特徵一樣，請換一個不同的特徵', 'Both features are the same — pick two different ones')); return; }
    const list = s.p.fruits.split(',');
    s.model = new ML.MLP([2, list.length], { out: 'softmax', optim: 'sgd', seed: s.p.seed, initScale: 0.1 });
    s.lossHist = []; s.accHist = []; s.wHist = [];
    const tr_ = s.data.filter(d => !d.test); const X = tr_.map(d => toX(s, d)); const Y = tr_.map(d => list.map((_, i) => (i === d.c ? 1 : 0)));
    const E = s.p.epochs; let e = 0; const per = Math.max(1, Math.ceil(E / 60));
    $('#fr-train').disabled = true;
    const tick = () => {
      for (let k = 0; k < per && e < E; k++, e++) s.lossHist.push(s.model.trainBatch(X, Y, s.p.lr));
      s.accHist.push([accuracy(s, false), accuracy(s, true)]); s.wHist.push(s.model.W[0].flatMap((row, c) => [row[0], row[1]]));
      draw(); internals(); queryBox(); MFA.busy('#fr-train', e / E);
      if (e < E) anim = requestAnimationFrame(tick);
      else {
        anim = null; MFA.busy('#fr-train', null);
        s.runs.push({ id: s.runs.length + 1, params: { ...s.p, feat: s.p.fx + '+' + s.p.fy }, metrics: { trainAcc: accuracy(s, false), testAcc: accuracy(s, true), loss: s.lossHist[s.lossHist.length - 1] }, curve: MFA.down(s.lossHist), curveName: 'Loss' });
        S().flow.mark('train'); history(); hints(); S().inqObj.update();
      }
    };
    anim = requestAnimationFrame(tick);
  }
  function history() {
    const el = $('#fr-hist'); if (!el) return;
    MFA.renderHistory(el, ID, S().runs, [
      { k: 'feat', label: ['特徵', 'Features'], f: v => esc(v.split('+').map(k => L(FEATS[k].short)).join('+')) },
      { k: 'n', label: ['每類樣本', 'n/class'] }, { k: 'noise', label: ['干擾', 'Noise'] }, { k: 'lr', label: ['學習率', 'LR'] }, { k: 'epochs', label: ['回合', 'Epochs'] },
      { k: 'trainAcc', m: 1, label: ['訓練準確', 'Train acc'], f: pct }, { k: 'testAcc', m: 1, label: ['測試準確', 'Test acc'], f: pct }, { k: 'loss', m: 1, label: ['Loss'], f: v => fmt(v, 3) }]);
  }

  const lab = {
    id: ID, stage: 1, icon: '🍎', title: ['水果分類（監督式學習）', 'Fruit classification (supervised)'], short: ['水果分類', 'Fruits'],
    intro: ['給模型看「有答案」的水果資料，讓它學會用特徵分辨水果。你決定特徵、標籤、樣本數與干擾程度。', 'Show the model fruit data <i>with answers</i> so it learns to tell fruits apart. You choose features, labels, sample size and noise.'],
    render(main) {
      const s = S();
      s.flow = new MFA.Flow(ID);
      const qs = [
        { id: 'noise', text: ['干擾程度（資料混雜）提高時，測試準確率會怎樣？', 'When noise (overlap) increases, what happens to test accuracy?'], var: 'noise', varName: ['干擾程度', 'noise'], metric: 'testAcc', metricName: ['測試準確率', 'test accuracy'], fmtMetric: pct,
          why: ['干擾越大，不同水果的特徵越重疊，再好的分界線也會分錯一些樣本。這說明<b>資料品質</b>決定了模型的上限。', 'More noise means the fruits overlap more, so even the best boundary misclassifies some samples. <b>Data quality</b> sets the ceiling for any model.'] },
        { id: 'n', text: ['每類樣本數變多時，測試準確率會怎樣？', 'With more samples per class, what happens to test accuracy?'], var: 'n', varName: ['每類樣本數', 'samples per class'], metric: 'testAcc', metricName: ['測試準確率', 'test accuracy'], fmtMetric: pct,
          why: ['樣本少時，測試集也很小，準確率容易忽高忽低；樣本多時，模型看過更多變化，結果通常更穩定、更可信。若資料本身很好分，準確率可能早已接近 100% 而「不變」。', 'With few samples the test set is tiny and accuracy jumps around; more samples show the model more variety, so results are usually steadier and more trustworthy. If the data is easy, accuracy may already be near 100% and “stay the same”.'] },
        { id: 'feat', kind: 'cat', text: ['區分蘋果和橘子，哪組特徵比較好？', 'To separate apples from oranges, which features work better?'], var: 'feat', varName: ['特徵組合', 'feature pair'], metric: 'testAcc', metricName: ['測試準確率', 'test accuracy'], fmtMetric: pct, better: 'high',
          fmtVar: v => String(v).split('+').map(k => L(FEATS[k].short)).join(' + '),
          options: [{ v: 'color+weight', label: ['顏色 + 重量', 'colour + weight'] }, { v: 'size+elong', label: ['大小 + 長寬比', 'size + length/width'] }],
          why: ['蘋果和橘子大小、形狀很接近，所以「大小 + 長寬比」幾乎分不開；但顏色和重量差異明顯。<b>選對特徵</b>往往比換更複雜的模型更重要。', 'Apples and oranges have similar size and shape, so size + length/width barely separates them, while colour and weight differ clearly. <b>Choosing good features</b> often matters more than a fancier model.'] },
        { id: 'epochs', text: ['訓練回合變多時，最後的 Loss 會怎樣？', 'With more epochs, what happens to the final Loss?'], var: 'epochs', varName: ['訓練回合', 'epochs'], metric: 'loss', metricName: ['Loss（誤差）', 'Loss'], tol: 0.01, fmtMetric: v => fmt(v, 3),
          why: ['每一回合都依梯度把權重往「誤差變小」的方向調一點，所以回合越多 Loss 通常越低，但會越降越慢，最後趨於平緩。', 'Each epoch nudges the weights downhill on the error, so more epochs usually means lower Loss — but improvements slow down and level off.'] }
      ];
      s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
      s.cp = s.cp || new MFA.CodePanel(ID);
      if (!s.data) makeData(s);
      const fruitsAll = Object.keys(FRUITS);
      const selFruits = s.p.fruits.split(',');
      main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
      <div class="grid lab-grid wide">
        <div>
          ${s.inqObj.html()}
          <div class="card"><span class="sec-label">${tr('控制變因', 'Settings')}</span>
            <div class="ctl"><div class="lbl">${tr('標籤：要分哪些水果？（2–4 種）', 'Labels: which fruits? (2–4)')}</div>
              <div class="seg" id="fr-fruits">${fruitsAll.map(k => `<button type="button" data-v="${k}" class="${selFruits.includes(k) ? 'on' : ''}">${FRUITS[k].emoji} ${esc(L(FRUITS[k].name))}</button>`).join('')}</div></div>
            <div class="ctl"><div class="lbl">${tr('特徵 1（橫軸）', 'Feature 1 (x-axis)')}</div><select id="fr-fx">${Object.keys(FEATS).map(k => `<option value="${k}" ${k === s.p.fx ? 'selected' : ''}>${esc(L(FEATS[k].name))}</option>`).join('')}</select></div>
            <div class="ctl"><div class="lbl">${tr('特徵 2（縱軸）', 'Feature 2 (y-axis)')}</div><select id="fr-fy">${Object.keys(FEATS).map(k => `<option value="${k}" ${k === s.p.fy ? 'selected' : ''}>${esc(L(FEATS[k].name))}</option>`).join('')}</select></div>
            ${MFA.slider('fr-n', tr('每類樣本數', 'Samples per class'), 4, 60, 1, s.p.n)}
            ${MFA.slider('fr-noise', tr('干擾程度', 'Noise'), 0, 1, 0.05, s.p.noise)}
            ${MFA.slider('fr-lr', tr('學習率', 'Learning rate'), 0.01, 3, 0.01, s.p.lr)}
            ${MFA.slider('fr-ep', tr('訓練回合', 'Epochs'), 10, 1000, 10, s.p.epochs)}
            <div class="btns"><button class="btn go" id="fr-train">▶ ${tr('訓練', 'Train')}</button><button class="btn" id="fr-resample">${tr('重新抽樣資料', 'New random data')}</button></div>
            <div class="small">${tr('小技巧：一次只改一個條件，比較才有意義。', 'Tip: change one thing at a time so comparisons mean something.')}</div>
          </div>
        </div>
        <div>
          <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><span class="sec-label" style="margin:0">${tr('資料與分類邊界', 'Data & decision boundary')}</span>
            ${MFA.seg('fr-view', [['fruit', ['🍎 蔬果視角', '🍎 Fruit view']], ['xy', ['• 座標視角', '• Coordinate view']]], s.view)}</div>
            <div class="canvas-wrap" style="margin-top:8px"><canvas id="fr-cv"></canvas></div>
            <div class="legend small">${tr('實心＝訓練資料；半透明／空心＝測試資料；紅圈＝預測錯誤；底色＝模型的判斷區域', 'Solid = training data; faded/hollow = test data; red ring = wrong prediction; background = model decision regions')}</div>
            <div id="fr-q" class="hint" style="background:#fff;border-color:var(--line)"></div>
            <div class="stats" id="fr-stats"></div></div>
          <div class="card"><span class="sec-label">${tr('透明化訓練：Loss 變化', 'Transparent training: Loss')}</span><canvas id="fr-loss"></canvas>
            <div class="small">${tr('Loss（交叉熵）衡量預測和答案差多遠，越低越好。', 'Loss (cross-entropy) measures how far predictions are from the answers; lower is better.')}</div>
            <canvas id="fr-acc" style="margin-top:8px"></canvas><div class="small">${tr('準確率隨訓練變化：實線＝訓練資料、虛線＝測試資料。', 'Accuracy during training: solid = training data, dashed = test data.')}</div></div>
          <div class="card"><span class="sec-label">${tr('模型係數', 'Model coefficients')}</span><div id="fr-int"></div><canvas id="fr-wt" style="margin-top:8px"></canvas><div class="small">${tr('每條線是一個權重在訓練中的變化（實線＝特徵 1、虛線＝特徵 2）。', 'Each line is one weight changing during training (solid = feature 1, dashed = feature 2).')}</div></div>
          <div class="card"><span class="sec-label">${tr('比較：歷次紀錄', 'Compare: run history')}</span><div id="fr-hist"></div></div>
        </div>
        <div>${s.cp.html()}${MFA.hintHtml(ID)}</div>
      </div>`;
      s.inqObj.bind(main); s.flow.paint();
      const changed = () => { s.flow.mark('control'); code(); hints(); };
      const regen = () => { makeData(s); s.query = s.query; draw(); internals(); queryBox(); };
      $$('#fr-fruits button').forEach(b => b.onclick = () => {
        let sel = s.p.fruits.split(','); const k = b.dataset.v;
        if (sel.includes(k)) { if (sel.length <= 2) return MFA.toast(tr('至少要 2 種水果', 'Need at least 2 fruits')); sel = sel.filter(x => x !== k); } else sel.push(k);
        s.p.fruits = fruitsAll.filter(x => sel.includes(x)).join(',');
        $$('#fr-fruits button').forEach(x => x.classList.toggle('on', s.p.fruits.split(',').includes(x.dataset.v)));
        regen(); changed();
      });
      $('#fr-fx').onchange = e => { s.p.fx = e.target.value; s.model = null; s.lossHist = []; s.query = null; draw(); internals(); queryBox(); changed(); };
      $('#fr-fy').onchange = e => { s.p.fy = e.target.value; s.model = null; s.lossHist = []; s.query = null; draw(); internals(); queryBox(); changed(); };
      MFA.bindSlider(main, 'fr-n', null, (v, fin) => { s.p.n = v; if (fin) { regen(); changed(); } });
      MFA.bindSlider(main, 'fr-noise', null, (v, fin) => { s.p.noise = v; if (fin) { regen(); changed(); } });
      MFA.bindSlider(main, 'fr-lr', null, (v, fin) => { s.p.lr = v; if (fin) changed(); });
      MFA.bindSlider(main, 'fr-ep', null, (v, fin) => { s.p.epochs = v; if (fin) changed(); });
      MFA.bindSeg(main, 'fr-view', v => { s.view = v; draw(); });
      $('#fr-train').onclick = train;
      $('#fr-resample').onclick = () => { s.p.seed = Math.floor(Math.random() * 1e6); regen(); changed(); };
      $('#fr-cv').onclick = e => {
        const cv = e.currentTarget, g = cv._geom; if (!g) return; const rc = cv.getBoundingClientRect();
        const u = (e.clientX - rc.left - g.pad.l) / g.pw, v = 1 - (e.clientY - rc.top - g.pad.t) / g.ph;
        if (u < 0 || u > 1 || v < 0 || v > 1) return; s.query = [u, v]; draw(); queryBox(); code();
      };
      MFA.onCleanup(() => { if (anim) cancelAnimationFrame(anim); anim = null; });
      draw(); internals(); queryBox(); code(); history(); hints();
    },
    redraw: draw,
    context() { const s = S(); return `Lab: fruit classification (logistic regression). Settings: ${JSON.stringify(s.p)}. Last run: ${JSON.stringify(s.runs[s.runs.length - 1] || null)}.`; }
  };
  MFA.labs[ID] = lab;
})();
