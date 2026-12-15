/* Stage 1 · Unsupervised learning — customer spending clusters (K-means, step by step) */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;
  const ID = 'cluster';
  const SEGS = [
    { name: ['省錢族', 'Thrifty'], m: { dining: 3000, shopping: 2500, visits: 4 } },
    { name: ['美食族', 'Foodies'], m: { dining: 11000, shopping: 4000, visits: 20 } },
    { name: ['購物族', 'Shoppers'], m: { dining: 4500, shopping: 14000, visits: 9 } },
    { name: ['高消費族', 'Big spenders'], m: { dining: 12500, shopping: 16000, visits: 13 } }
  ];
  const FEATS = {
    dining: { name: ['每月餐飲支出（元）', 'Monthly dining (NT$)'], short: ['餐飲', 'dining'], sd: 1400, min: 0, max: 20000 },
    shopping: { name: ['每月購物支出（元）', 'Monthly shopping (NT$)'], short: ['購物', 'shopping'], sd: 1800, min: 0, max: 22000 },
    visits: { name: ['每月來店次數', 'Store visits per month'], short: ['來店次數', 'visits'], sd: 2.2, min: 0, max: 32 }
  };
  function S() {
    const s = MFA.store[ID] = MFA.store[ID] || {};
    if (!s.p) { s.p = { k: 3, n: 120, spread: 1, init: 'k-means++', std: 'off', fx: 'dining', fy: 'shopping', seed: 3 }; s.runs = []; s.showTruth = false; MFA.restore(ID, s); }
    return s;
  }
  function makeData(s) {
    const r = ML.rng(s.p.seed * 97 + s.p.n);
    s.data = [];
    for (let i = 0; i < s.p.n; i++) {
      const g = i % SEGS.length; const v = {};
      Object.keys(FEATS).forEach(f => v[f] = ML.clamp(SEGS[g].m[f] + ML.randn(r) * FEATS[f].sd * s.p.spread, FEATS[f].min, FEATS[f].max));
      s.data.push({ g, v });
    }
    resetModel(s);
  }
  MFA.shoppers = seed => {
    const s = {p:{seed,n:200,spread:1,fx:'dining',fy:'shopping'}};
    makeData(s);
    return s.data.map(({v})=>[Math.round(v.dining),Math.round(v.shopping),Math.round(v.visits)]);
  };
  function space(s) { // matrix the algorithm actually sees
    const raw = s.data.map(d => [d.v[s.p.fx], d.v[s.p.fy]]);
    if (s.p.std === 'off') { s.mu = [0, 0]; s.sd = [1, 1]; return raw; }
    const mu = [0, 1].map(j => ML.mean(raw.map(x => x[j])));
    const sd = [0, 1].map(j => Math.sqrt(ML.mean(raw.map(x => (x[j] - mu[j]) ** 2))) || 1);
    s.mu = mu; s.sd = sd; return raw.map(x => [(x[0] - mu[0]) / sd[0], (x[1] - mu[1]) / sd[1]]);
  }
  const toRaw = (s, c) => [c[0] * s.sd[0] + s.mu[0], c[1] * s.sd[1] + s.mu[1]];
  function resetModel(s) { s.X = space(s); s.C = null; s.A = null; s.iter = 0; s.phase = 'assign'; s.inHist = []; s.converged = false; }
  function initC(s) { s.X = space(s); s.C = ML.kmeansInit(s.X, s.p.k, s.p.init, ML.rng(s.p.seed * 7 + 1)); s.A = null; s.iter = 0; s.phase = 'assign'; s.inHist = []; s.converged = false; }
  function step(s) {
    if (!s.C) { initC(s); return; }
    if (s.converged) return;
    if (s.phase === 'assign') { s.A = ML.kmeansAssign(s.X, s.C); s.phase = 'update'; s.inHist.push(ML.inertia(s.X, s.A, s.C)); }
    else {
      const C2 = ML.kmeansUpdate(s.X, s.A, s.C); const moved = C2.some((c, j) => ML.dist2(c, s.C[j]) > 1e-10);
      s.C = C2; s.iter++; s.phase = 'assign';
      if (!moved) { s.converged = true; s.A = ML.kmeansAssign(s.X, s.C); finish(s); }
    }
  }
  function finish(s) {
    const inertia = ML.inertia(s.X, s.A, s.C);
    s.runs.push({ id: s.runs.length + 1, params: { ...s.p }, metrics: { inertia, purity: ML.purity(s.A, s.data.map(d => d.g)), iters: s.iter }, curve: s.inHist.slice(), curveName: ['群內誤差 inertia', 'inertia'] });
    s.flow.mark('train'); history(); s.inqObj.update(); hints();
  }

  function draw() {
    const s = S(); const cv = $('#cl-cv'); if (!cv) return;
    const { ctx, w, h } = MFA.fitCanvas(cv, 0.78);
    const pad = { l: 50, b: 34, t: 8, r: 10 }; const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const fx = FEATS[s.p.fx], fy = FEATS[s.p.fy];
    const P = (a, b) => [pad.l + (a - fx.min) / (fx.max - fx.min) * pw, pad.t + (1 - (b - fy.min) / (fy.max - fy.min)) * ph];
    ctx.strokeStyle = '#78716C'; ctx.strokeRect(pad.l, pad.t, pw, ph);
    ctx.fillStyle = '#57534E'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(L(fx.name) + ' →', pad.l + 4, h - 8);
    ctx.save(); ctx.translate(13, pad.t + ph - 4); ctx.rotate(-Math.PI / 2); ctx.fillText(L(fy.name) + ' →', 0, 0); ctx.restore();
    ctx.font = '10px sans-serif'; ctx.fillStyle = '#78716C';
    [0, 0.5, 1].forEach(t => { ctx.fillText(fmt(fx.min + t * (fx.max - fx.min), 0), pad.l + t * pw - (t ? 22 : 0), pad.t + ph + 12); ctx.fillText(fmt(fy.min + t * (fy.max - fy.min), 0), 16, pad.t + (1 - t) * ph + 4); });
    const shapes = ['●', '▲', '■', '◆'];
    s.data.forEach((d, i) => {
      const [x, y] = P(d.v[s.p.fx], d.v[s.p.fy]);
      const col = s.A ? MFA.COLORS[s.A[i] % MFA.COLORS.length] : '#B9A58F';
      if (s.A && s.C && $('#cl-lines') && $('#cl-lines').checked) { const c = toRaw(s, s.C[s.A[i]]); const [cx, cy] = P(c[0], c[1]); ctx.strokeStyle = MFA.hexA(col, 0.25); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx, cy); ctx.stroke(); }
      if (s.showTruth) { ctx.fillStyle = col; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(shapes[d.g], x, y); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic'; }
      else { ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fillStyle = col; ctx.fill(); }
    });
    if (s.C) s.C.forEach((c, j) => {
      const rc = toRaw(s, c); const [x, y] = P(rc[0], rc[1]);
      ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x - 9, y - 9); ctx.lineTo(x + 9, y + 9); ctx.moveTo(x + 9, y - 9); ctx.lineTo(x - 9, y + 9); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = MFA.COLORS[j % MFA.COLORS.length]; ctx.stroke();
      ctx.fillStyle = '#1C1917'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('C' + (j + 1), x + 10, y - 8);
    });
    MFA.lineChart($('#cl-in'), [{ data: s.inHist, color: '#38668C', label: tr('誤差 inertia', 'inertia') }], { xLabel: tr('分配次數', 'assignment step'), yMin: 0 });
  }
  function describe(s, rc) {
    const out = [];
    [s.p.fx, s.p.fy].forEach((f, i) => { const mid = (FEATS[f].min + FEATS[f].max) / 2.4; out.push(L(FEATS[f].short) + (rc[i] > mid ? tr('高', ' high') : tr('低', ' low'))); });
    return out.join(tr('、', ', '));
  }
  function internals() {
    const s = S(); const el = $('#cl-int'); if (!el) return;
    const status = !s.C ? tr('尚未放置群中心', 'No centroids yet') : s.converged ? tr(`✅ 已收斂（${s.iter} 輪）`, `✅ Converged (${s.iter} iterations)`) : (s.phase === 'assign' ? tr('下一步：把每位顧客分給最近的群中心', 'Next: assign every customer to the nearest centroid') : tr('下一步：把群中心移到該群的平均位置', 'Next: move each centroid to the mean of its group'));
    $('#cl-status').innerHTML = `<b>${status}</b>`;
    if (!s.C) { el.innerHTML = ''; return; }
    const sizes = s.C.map((_, j) => s.A ? s.A.filter(a => a === j).length : 0);
    el.innerHTML = `<div class="scroll-x"><table class="t"><tr><th>${tr('群', 'Cluster')}</th><th>${esc(L(FEATS[s.p.fx].short))}</th><th>${esc(L(FEATS[s.p.fy].short))}</th><th>${tr('人數', 'Size')}</th><th>${tr('解讀', 'Reading')}</th></tr>
      ${s.C.map((c, j) => { const rc = toRaw(s, c); return `<tr><td><span style="color:${MFA.COLORS[j % 8]};font-weight:900">C${j + 1}</span></td><td class="mono">${fmt(rc[0], 0)}</td><td class="mono">${fmt(rc[1], 0)}</td><td>${sizes[j]}</td><td style="text-align:left">${esc(describe(s, rc))}</td></tr>`; }).join('')}</table></div>
      <div class="stats"><div class="stat"><div class="k">${tr('群內誤差 inertia', 'Inertia')}</div><div class="n">${s.A ? fmt(ML.inertia(s.X, s.A, s.C), s.p.std === 'on' ? 1 : 0) : '–'}</div></div>
      <div class="stat"><div class="k">${tr('與隱藏客群一致度', 'Match with hidden groups')}</div><div class="n">${s.A && s.showTruth ? pct(ML.purity(s.A, s.data.map(d => d.g))) : (s.A ? '🙈' : '–')}</div></div></div>
      <div class="small">${tr('群中心＝該群所有顧客的平均值。「一致度」需要打開「顯示真實客群」才看得到——真實世界中通常沒有這個答案，這就是非監督式學習。', 'A centroid is the average of its customers. “Match” is only visible with “Show hidden groups” on — in the real world there is usually no such answer key; that is unsupervised learning.')}</div>`;
  }
  function code() {
    const s = S(), p = s.p;
    s.cp.set([
      MFA.py('from sklearn.cluster import KMeans', 'K-means：把資料分成 K 群，每群用一個中心點代表。', 'K-means splits data into K groups, each represented by a centre.'),
      MFA.py('from sklearn.preprocessing import StandardScaler'),
      MFA.py(''),
      MFA.py(`customers = make_customers(n=${p.n}, spread=${p.spread})`, `${p.n} 位顧客的消費資料；注意：沒有「答案」欄位。`, `${p.n} customers' spending — note there is no answer column.`),
      MFA.py(`X = customers[["${p.fx}", "${p.fy}"]]`, '只給特徵，不給標籤：這就是非監督式學習。', 'Features only, no labels: unsupervised learning.'),
      p.std === 'on' ? MFA.py('X = StandardScaler().fit_transform(X)   # 標準化', '標準化：把每個特徵換成「平均 0、標準差 1」，避免單位大的特徵主導距離。', 'Standardise each feature to mean 0, std 1 so large-unit features do not dominate distance.')
        : MFA.py('# X = StandardScaler().fit_transform(X)  # 未標準化', '目前沒有標準化：距離直接用原始單位計算。', 'Not standardised: distances use raw units.'),
      MFA.py(''),
      MFA.py(`model = KMeans(n_clusters=${p.k}, init="${p.init}", n_init=1, random_state=${p.seed})`, `分成 ${p.k} 群；初始化方式 ${p.init}（k-means++ 會讓初始中心彼此分散）。`, `${p.k} clusters; init ${p.init} (k-means++ spreads the starting centres apart).`),
      MFA.py('model.fit(X)', '反覆兩步驟：①每點分給最近的中心 ②中心移到該群平均，直到不再移動。', 'Repeat: ① assign each point to the nearest centre ② move centres to the group mean, until nothing moves.'),
      MFA.py(''),
      MFA.py('print(model.cluster_centers_)   # 群中心', '群中心就是右邊表格的數字。', 'The centroids — the table on the right.'),
      MFA.py('print(model.inertia_)           # 群內誤差平方和', 'inertia：每點到自己群中心距離平方的總和，越小代表群越緊密。', 'Inertia: sum of squared distances to each point\'s centre; smaller = tighter groups.'),
      MFA.py('labels = model.labels_          # 每位顧客的群編號', '模型幫每位顧客貼上的「群編號」，意義要由人來解讀。', 'The group number given to each customer — humans must interpret what it means.')
    ]);
  }
  function hints() {
    const s = S(); const h = [];
    if (!s.C) h.push(['按「① 放置群中心」開始，再用「單步」看演算法怎麼一步步移動。', 'Press “① Place centroids”, then use “Step” to watch each move.']);
    if (s.converged && s.p.k > 4) h.push(['K 很大時誤差一定比較小，但群太多就失去意義。試試「手肘法」找轉折點。', 'Large K always lowers inertia, but too many groups lose meaning. Try the elbow chart.']);
    if ((s.p.fx === 'visits' || s.p.fy === 'visits') && s.p.std === 'off') h.push(['「來店次數」只有 0–30，金額卻有上萬，沒標準化時距離幾乎只看金額。打開標準化比較看看！', 'Visits range 0–30 while money is in the thousands; without standardising, distance is almost all money. Turn on standardisation and compare!']);
    if (s.converged && s.C.some((_, j) => !s.A.includes(j))) h.push(['有群中心沒有分到任何顧客，換個初始化方式或隨機種子試試。', 'A centroid got no customers — try another initialisation or seed.']);
    if (s.p.spread > 1.6) h.push(['分散程度很高，客群彼此重疊，分群結果會不穩定。', 'High spread: groups overlap, so clusters become unstable.']);
    MFA.setHints(ID, h);
  }
  function history() {
    const el = $('#cl-hist'); if (!el) return;
    MFA.renderHistory(el, ID, S().runs, [{ k: 'k', label: ['K'] }, { k: 'fx', label: ['X'], f: v => esc(L(FEATS[v].short)) }, { k: 'fy', label: ['Y'], f: v => esc(L(FEATS[v].short)) }, { k: 'std', label: ['標準化', 'Std'] }, { k: 'init', label: ['初始化', 'Init'] }, { k: 'spread', label: ['分散', 'Spread'] },
      { k: 'inertia', m: 1, label: ['inertia'], f: v => fmt(v, v > 100 ? 0 : 2) }, { k: 'purity', m: 1, label: ['一致度', 'Match'], f: pct }, { k: 'iters', m: 1, label: ['輪數', 'Iters'] }]);
  }
  function elbow() {
    const s = S(); const X = space(s); const vals = [];
    for (let k = 1; k <= 8; k++) vals.push(ML.kmeans(X, k, 'k-means++', s.p.seed).inertia);
    $('#cl-elbow-box').classList.remove('hide');
    MFA.lineChart($('#cl-elbow'), [{ data: [NaN, ...vals], color: '#70538D', label: tr('inertia（K=1…8）', 'inertia (K=1…8)') }], { xLabel: 'K', yMin: 0 });
    s.flow.mark('compare');
  }
  let timer = null;
  function refresh() { draw(); internals(); hints(); }

  const lab = {
    id: ID, stage: 1, icon: '🛒', title: ['消費分群（非監督式學習）', 'Spending clusters (unsupervised)'], short: ['消費分群', 'Clusters'],
    intro: ['只有顧客的消費資料、沒有答案。K-means 會自己找出「哪些顧客很像」。你決定群數 K、特徵與是否標準化。', 'Only spending data, no answers. K-means finds which customers are alike on its own. You choose K, the features and whether to standardise.'],
    render(main) {
      const s = S(); s.flow = new MFA.Flow(ID); s.cp = s.cp || new MFA.CodePanel(ID);
      const qs = [
        { id: 'k', text: ['群數 K 變大時，群內誤差（inertia）會？', 'As K grows, what happens to inertia?'], var: 'k', varName: ['群數 K', 'K'], metric: 'inertia', metricName: ['inertia'], tol: 1e-9, fmtMetric: v => fmt(v, v > 100 ? 0 : 2),
          why: ['群越多，每個點離自己的中心越近，inertia 幾乎一定下降。但「誤差最小」不等於「最有意義」——K 等於顧客人數時誤差為 0，卻毫無用處。所以要用手肘法與實際解讀來決定 K。', 'More clusters means every point is closer to a centre, so inertia almost always drops. But lowest error ≠ most meaningful — with K = number of customers it is 0 and useless. Use the elbow method and human interpretation.'] },
        { id: 'std', kind: 'cat', text: ['用「餐飲支出 + 來店次數」分群時，標準化會讓結果更接近真實客群嗎？', 'Clustering on dining + visits: does standardising match the hidden groups better?'], var: 'std', varName: ['標準化', 'standardisation'], metric: 'purity', metricName: ['與隱藏客群一致度', 'match with hidden groups'], fmtMetric: pct, better: 'high',
          options: [{ v: 'on', label: ['有標準化比較好', 'Standardised is better'] }, { v: 'off', label: ['不標準化比較好', 'Raw units are better'] }],
          why: ['K-means 用「距離」判斷相似。金額以「元」計、動輒上萬，來店次數只有個位數到 30，不標準化時次數幾乎不影響距離。標準化讓每個特徵公平地發言。（記得兩次都用同樣的特徵，並開啟「顯示真實客群」）', 'K-means judges similarity by distance. Money is in the thousands while visits are at most ~30, so raw visits barely affect distance. Standardising lets every feature count fairly. (Use the same features both times.)'] },
        { id: 'init', kind: 'cat', text: ['哪種初始化方式通常收斂得比較快（輪數較少）？', 'Which initialisation usually converges in fewer iterations?'], var: 'init', varName: ['初始化方式', 'initialisation'], metric: 'iters', metricName: ['收斂輪數', 'iterations'], better: 'low', fmtMetric: v => v,
          options: [{ v: 'random', label: ['隨機挑點', 'Random points'] }, { v: 'k-means++', label: ['k-means++', 'k-means++'] }],
          why: ['k-means++ 會刻意挑彼此距離遠的點當初始中心，起點就比較接近答案，通常收斂更快、也較少卡在不好的結果。不過隨機性存在，偶爾隨機法也會贏，多試幾個種子更可靠。', 'k-means++ deliberately picks far-apart starting centres, so it usually starts closer to a good answer and converges faster. Randomness means random init sometimes wins — try several seeds.'] },
        { id: 'spread', text: ['顧客分散程度變大時，與真實客群的一致度會？', 'When customers are more spread out, what happens to the match with hidden groups?'], var: 'spread', varName: ['分散程度', 'spread'], metric: 'purity', metricName: ['一致度', 'match'], fmtMetric: pct,
          why: ['分散越大，不同客群互相重疊，K-means 只能依距離切開，會把一些人分錯群。', 'With more spread the groups overlap, and K-means can only cut by distance, so some customers land in the wrong group.'] }
      ];
      s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
      if (!s.data) makeData(s);
      main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
      <div class="grid lab-grid wide"><div>
        ${s.inqObj.html()}
        <div class="card"><span class="sec-label">${tr('控制變因', 'Settings')}</span>
          ${MFA.slider('cl-k', tr('群數 K', 'Number of clusters K'), 1, 8, 1, s.p.k)}
          <div class="ctl"><div class="lbl">${tr('特徵 X', 'Feature X')}</div><select id="cl-fx">${Object.keys(FEATS).map(k => `<option value="${k}" ${k === s.p.fx ? 'selected' : ''}>${esc(L(FEATS[k].name))}</option>`).join('')}</select></div>
          <div class="ctl"><div class="lbl">${tr('特徵 Y', 'Feature Y')}</div><select id="cl-fy">${Object.keys(FEATS).map(k => `<option value="${k}" ${k === s.p.fy ? 'selected' : ''}>${esc(L(FEATS[k].name))}</option>`).join('')}</select></div>
          <div class="ctl"><div class="lbl">${tr('標準化', 'Standardise')}</div>${MFA.seg('cl-std', [['off', ['關', 'Off']], ['on', ['開', 'On']]], s.p.std)}</div>
          <div class="ctl"><div class="lbl">${tr('初始化方式', 'Initialisation')}</div>${MFA.seg('cl-init', [['random', ['隨機', 'Random']], ['k-means++', ['k-means++', 'k-means++']]], s.p.init)}</div>
          ${MFA.slider('cl-n', tr('顧客人數', 'Customers'), 20, 300, 10, s.p.n)}
          ${MFA.slider('cl-sp', tr('分散程度', 'Spread'), 0.4, 2.4, 0.1, s.p.spread)}
          <div class="btns"><button class="btn" id="cl-init-b">① ${tr('放置群中心', 'Place centroids')}</button><button class="btn" id="cl-step">⏭ ${tr('單步', 'Step')}</button><button class="btn go" id="cl-run">▶ ${tr('自動訓練', 'Run')}</button></div>
          <div class="btns"><button class="btn sm" id="cl-seed">${tr('換隨機種子', 'New seed')}</button><button class="btn sm" id="cl-new">👥 ${tr('新的顧客資料', 'New customers')}</button><button class="btn sm" id="cl-elbow-b">📉 ${tr('手肘法', 'Elbow chart')}</button></div>
        </div></div>
        <div>
          <div class="card"><span class="sec-label">${tr('顧客分布與群中心', 'Customers & centroids')}</span>
            <div id="cl-status" class="small"></div>
            <div class="canvas-wrap"><canvas id="cl-cv"></canvas></div>
            <div class="legend small"><label><input type="checkbox" id="cl-truth" ${s.showTruth ? 'checked' : ''}> ${tr('顯示真實客群（形狀 ●▲■◆）', 'Show hidden groups (shapes ●▲■◆)')}</label>
              <label><input type="checkbox" id="cl-lines"> ${tr('顯示連線', 'Show links')}</label></div>
            ${s.showTruth ? `<div class="small">${SEGS.map((g, i) => ['●', '▲', '■', '◆'][i] + ' ' + esc(L(g.name))).join('　')}</div>` : ''}</div>
          <div class="card"><span class="sec-label">${tr('透明化：群中心與誤差', 'Transparent: centroids & error')}</span><div id="cl-int"></div><canvas id="cl-in"></canvas></div>
          <div class="card hide" id="cl-elbow-box"><span class="sec-label">${tr('手肘法：K 與誤差', 'Elbow: K vs inertia')}</span><canvas id="cl-elbow"></canvas>
            <div class="small">${tr('找「下降開始變平緩」的轉折點，通常就是合理的群數。', 'Look for the bend where the drop flattens — usually a sensible K.')}</div></div>
          <div class="card"><span class="sec-label">${tr('比較：歷次紀錄', 'Compare: run history')}</span><div id="cl-hist"></div></div>
        </div>
        <div>${s.cp.html()}${MFA.hintHtml(ID)}</div></div>`;
      s.inqObj.bind(main); s.flow.paint();
      const changed = (rebuild) => { stop(); s.flow.mark('control'); if (rebuild === 'data') makeData(s); else resetModel(s); refresh(); code(); };
      MFA.bindSlider(main, 'cl-k', null, (v, f) => { s.p.k = v; if (f) changed(); });
      MFA.bindSlider(main, 'cl-n', null, (v, f) => { s.p.n = v; if (f) changed('data'); });
      MFA.bindSlider(main, 'cl-sp', null, (v, f) => { s.p.spread = v; if (f) changed('data'); });
      $('#cl-fx').onchange = e => { s.p.fx = e.target.value; changed(); };
      $('#cl-fy').onchange = e => { s.p.fy = e.target.value; changed(); };
      MFA.bindSeg(main, 'cl-std', v => { s.p.std = v; changed(); });
      MFA.bindSeg(main, 'cl-init', v => { s.p.init = v; changed(); });
      $('#cl-init-b').onclick = () => { stop(); initC(s); refresh(); };
      $('#cl-step').onclick = () => { stop(); step(s); refresh(); };
      $('#cl-run').onclick = () => {
        if (timer) return stop();
        if (s.p.fx === s.p.fy) return MFA.toast(tr('X 和 Y 是同一個特徵，請換一個', 'X and Y are the same feature — pick another'));
        if (s.converged) initC(s);
        $('#cl-run').textContent = '⏸ ' + tr('暫停', 'Pause');
        timer = setInterval(() => { step(s); refresh(); if (s.converged) stop(); }, 380);
      };
      $('#cl-seed').onclick = () => { s.p.seed = Math.floor(Math.random() * 1e5); changed(); };
      $('#cl-new').onclick = () => { s.p.seed = Math.floor(Math.random() * 1e5); changed('data'); };
      $('#cl-elbow-b').onclick = elbow;
      $('#cl-truth').onchange = e => { s.showTruth = e.target.checked; MFA.render(); };
      $('#cl-lines').onchange = draw;
      function stop() { if (timer) clearInterval(timer); timer = null; const b = $('#cl-run'); if (b) b.textContent = '▶ ' + tr('自動訓練', 'Run'); }
      MFA.onCleanup(stop);
      refresh(); code(); history();
    },
    redraw: draw,
    context() { const s = S(); return `Lab: customer spending clustering (K-means). Settings: ${JSON.stringify(s.p)}. Converged: ${!!s.converged}. Last run: ${JSON.stringify(s.runs[s.runs.length - 1] || null)}.`; }
  };
  MFA.labs[ID] = lab;
})();
