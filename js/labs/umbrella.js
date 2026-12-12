/* Stage 2 · Neural networks — "should I take an umbrella?" A tiny network with every weight visible. */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;
  const ID = 'umbrella';
  const PEOPLE = {
    ming: { name: ['小明（只看下雨）', 'Ming (rain only)'], rule: (r, c) => 0.09 * (r - 55) + 0.025 * (c - 50) },
    mei: { name: ['小美（下雨或大太陽都帶傘）', 'Mei (rain OR strong sun)'], rule: (r, c) => Math.max(0.09 * (r - 60), 0.12 * (22 - c)) }
  };
  function S() {
    const s = MFA.store[ID] = MFA.store[ID] || {};
    if (!s.p) { s.p = { who: 'ming', hidden: 0, act: 'tanh', lr: 0.5, epochs: 300, n: 60, seed: 5 }; s.runs = []; s.today = [70, 60]; MFA.restore(ID, s); }
    return s;
  }
  const toX = (r, c) => [(r / 100 - 0.5) * 2, (c / 100 - 0.5) * 2];
  function makeData(s) {
    const rng = ML.rng(s.p.seed * 11 + s.p.n + (s.p.who === 'mei' ? 99 : 0)); s.data = [];
    for (let i = 0; i < s.p.n; i++) {
      const r = Math.round(rng() * 100), c = Math.round(rng() * 100);
      const z = PEOPLE[s.p.who].rule(r, c) + ML.randn(rng) * 0.6;
      s.data.push({ r, c, y: z > 0 ? 1 : 0 });
    }
    newModel(s);
  }
  function newModel(s) {
    const sizes = s.p.hidden ? [2, s.p.hidden, 1] : [2, 1];
    s.model = new ML.MLP(sizes, { act: s.p.act, out: 'sigmoid', optim: 'sgd', seed: s.p.seed, initScale: 0.5 });
    s.loss = []; s.snaps = [snap(s.model)]; s.view = null; s.epoch = 0; s.lastCalc = null;
  }
  const snap = (m, ep = 0) => ({ W: m.W.map(W => W.map(r => r.slice())), b: m.b.map(b => b.slice()), ep });
  function shown(s) { if (s.view == null) return s.model; const m = s.model.clone(); const sn = s.snaps[s.view]; m.W = sn.W; m.b = sn.b; return m; }
  function acc(s, m = s.model) { return s.data.filter(d => (m.predict(toX(d.r, d.c))[0] > 0.5 ? 1 : 0) === d.y).length / s.data.length; }

  // ---------- network diagram ----------
  function drawNet() {
    const s = S(); const el = $('#um-net'); if (!el) return;
    const m = shown(s); const f = m.forward(toX(...s.today));
    const layers = m.sizes; const Wd = 360, Hd = 220;
    const xs = layers.map((_, i) => 50 + i * (Wd - 100) / (layers.length - 1));
    const pos = layers.map((n, i) => Array.from({ length: n }, (_, j) => [xs[i], Hd / 2 + (j - (n - 1) / 2) * Math.min(60, (Hd - 50) / Math.max(1, n - 1 || 1))]));
    let svg = `<svg viewBox="0 0 ${Wd} ${Hd}" xmlns="http://www.w3.org/2000/svg" font-family="sans-serif">`;
    const maxW = Math.max(0.5, ...m.W.flat(2).map(Math.abs));
    m.W.forEach((Wl, l) => Wl.forEach((row, o) => row.forEach((w, i) => {
      const [x1, y1] = pos[l][i], [x2, y2] = pos[l + 1][o];
      svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${w >= 0 ? '#38668C' : '#C47757'}" stroke-width="${(0.6 + 5 * Math.abs(w) / maxW).toFixed(2)}" stroke-opacity="0.75"/>`;
      if (m.W.length === 1 || row.length <= 2) { const t = 0.32; svg += `<text x="${x1 + (x2 - x1) * t}" y="${y1 + (y2 - y1) * t - 4}" font-size="10" fill="#3B2A1E">${fmt(w, 2)}</text>`; }
    })));
    const inNames = [tr('降雨', 'rain'), tr('雲量', 'cloud')];
    pos.forEach((ly, l) => ly.forEach(([x, y], j) => {
      const a = f.as[l][j]; const isOut = l === pos.length - 1; const isIn = l === 0;
      const fill = isOut ? MFA.hexA('#C47757', 0.15 + 0.85 * a) : isIn ? '#FAEDDD' : MFA.hexA('#70538D', 0.15 + 0.7 * Math.min(1, Math.abs(a)));
      svg += `<circle cx="${x}" cy="${y}" r="${isOut ? 22 : 17}" fill="${fill}" stroke="#704F34" stroke-width="1.5"/>`;
      svg += `<text x="${x}" y="${y + 4}" font-size="11" text-anchor="middle" fill="#3B2A1E" font-weight="700">${isOut ? pct(a) : fmt(a, 2)}</text>`;
      if (isIn) svg += `<text x="${x}" y="${y - 22}" font-size="11" text-anchor="middle" fill="#704F34">${inNames[j]}</text>`;
      if (isOut) svg += `<text x="${x}" y="${y - 28}" font-size="11" text-anchor="middle" fill="#704F34">☂️ ${tr('帶傘機率', 'P(umbrella)')}</text>`;
      if (!isIn && !isOut) svg += `<text x="${x}" y="${y + 30}" font-size="9" text-anchor="middle" fill="#8A7462">b=${fmt(m.b[l - 1][j], 2)}</text>`;
    }));
    if (m.W.length === 1) svg += `<text x="${pos[1][0][0]}" y="${pos[1][0][1] + 38}" font-size="10" text-anchor="middle" fill="#8A7462">b=${fmt(m.b[0][0], 2)}</text>`;
    svg += '</svg>';
    el.innerHTML = svg;
    const p = f.as[f.as.length - 1][0];
    $('#um-today').innerHTML = `${tr('今天：降雨', 'Today: rain')} ${s.today[0]}%、${tr('雲量', 'cloud')} ${s.today[1]}% → <b>${p > 0.5 ? tr('☂️ 帶傘', '☂️ Take it') : tr('🌤️ 不帶', '🌤️ Leave it')}</b>（${pct(p)}）`;
  }
  function drawData() {
    const s = S(); const cv = $('#um-cv'); if (!cv) return;
    const { ctx, w, h } = MFA.fitCanvas(cv, 0.72); const m = shown(s);
    const pad = { l: 36, b: 30, t: 6, r: 6 }; const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    MFA.fillRegions(ctx, pad.l, pad.t, pw, ph, 50, 50, (u, v) => {
      const p = m.predict(toX(u * 100, v * 100))[0];
      return p > 0.5 ? MFA.hexA('#38668C', 0.08 + 0.3 * (p - 0.5) * 2) : MFA.hexA('#E39B3A', 0.08 + 0.3 * (0.5 - p) * 2);
    });
    ctx.strokeStyle = '#8A7462'; ctx.strokeRect(pad.l, pad.t, pw, ph);
    ctx.fillStyle = '#704F34'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(tr('降雨機率 % →', 'Chance of rain % →'), pad.l + 4, h - 8);
    ctx.save(); ctx.translate(12, pad.t + ph - 4); ctx.rotate(-Math.PI / 2); ctx.fillText(tr('雲量 % →', 'Cloud cover % →'), 0, 0); ctx.restore();
    s.data.forEach(d => {
      const x = pad.l + d.r / 100 * pw, y = pad.t + (1 - d.c / 100) * ph;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fillStyle = d.y ? '#38668C' : '#E39B3A'; ctx.fill();
      if ((m.predict(toX(d.r, d.c))[0] > 0.5 ? 1 : 0) !== d.y) { ctx.strokeStyle = '#B95535'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke(); }
    });
    const tx = pad.l + s.today[0] / 100 * pw, ty = pad.t + (1 - s.today[1] / 100) * ph;
    ctx.font = '18px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⭐', tx, ty); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    const lossSeries = [{ data: s.loss, color: '#70538D', label: 'Loss' }];
    MFA.lineChart($('#um-loss'), lossSeries, { xLabel: tr('回合', 'epoch'), yMin: 0 });
    $('#um-stats').innerHTML = `<div class="stat"><div class="k">${tr('回合', 'Epoch')}</div><div class="n">${s.view == null ? s.loss.length : s.snaps[s.view].ep}</div></div>
      <div class="stat"><div class="k">Loss</div><div class="n">${fmt(s.view == null ? s.loss[s.loss.length - 1] : s.loss[s.snaps[s.view].ep - 1], 3)}</div></div>
      <div class="stat"><div class="k">${tr('準確率', 'Accuracy')}</div><div class="n">${pct(acc(s, m))}</div></div>
      <div class="stat"><div class="k">${tr('參數數量', 'Parameters')}</div><div class="n">${s.model.paramCount()}</div></div>`;
  }
  function weightTable() {
    const s = S(); const el = $('#um-w'); if (!el) return; const m = shown(s);
    let rows = '';
    m.W.forEach((Wl, l) => Wl.forEach((row, o) => {
      const to = l === m.W.length - 1 ? tr('輸出', 'out') : `h${o + 1}`;
      const from = l === 0 ? [tr('降雨', 'rain'), tr('雲量', 'cloud')] : row.map((_, i) => `h${i + 1}`);
      rows += `<tr><td>→ ${to}</td><td style="text-align:left">${row.map((w, i) => `${from[i]}: <span class="mono ${w >= 0 ? 'pos' : 'neg'}">${fmt(w, 3)}</span>`).join('　')}</td><td class="mono">${fmt(m.b[l][o], 3)}</td></tr>`;
    }));
    el.innerHTML = `<div class="scroll-x"><table class="t"><tr><th>${tr('神經元', 'Neuron')}</th><th style="text-align:left">${tr('權重 w', 'weights w')}</th><th>b</th></tr>${rows}</table></div>`;
  }
  // one gradient step on one sample, explained with numbers
  function explainStep() {
    const s = S(); s.view = null;
    const r = ML.rng(Date.now() % 100000); const d = s.data[Math.floor(r() * s.data.length)];
    const x = toX(d.r, d.c); const m = s.model; const L_ = m.W.length - 1;
    const f = m.forward(x); const inp = f.as[L_]; const yhat = f.as[L_ + 1][0]; const z = f.zs[L_][0];
    const g = m.grad(x, [d.y]); const w = m.W[L_][0].slice(), b = m.b[L_][0];
    const names = L_ === 0 ? ['x₁(' + tr('降雨', 'rain') + ')', 'x₂(' + tr('雲量', 'cloud') + ')'] : inp.map((_, i) => 'h' + (i + 1));
    const lossV = m.lossOf([yhat], [d.y]);
    m.trainBatch([x], [[d.y]], s.p.lr);
    const w2 = m.W[L_][0], b2 = m.b[L_][0];
    s.lastCalc = `${tr('抽到的樣本', 'Sample')}：${tr('降雨', 'rain')} ${d.r}%、${tr('雲量', 'cloud')} ${d.c}% → ${tr('答案', 'answer')} y = ${d.y} (${d.y ? tr('帶傘', 'umbrella') : tr('不帶', 'no umbrella')})
${tr('（輸入先縮放到 −1～1）', '(inputs scaled to −1…1)')}

① ${tr('前向傳播', 'Forward pass')}${L_ ? tr('（輸出神經元，輸入是隱藏層的值）', ' (output neuron; its inputs are hidden values)') : ''}
   z = ${w.map((wi, i) => `${fmt(wi, 2)}×${fmt(inp[i], 2)}`).join(' + ')} + ${fmt(b, 2)} = ${fmt(z, 3)}
   ŷ = sigmoid(z) = ${fmt(yhat, 3)}
② ${tr('損失', 'Loss')}  L = −[y·log ŷ + (1−y)·log(1−ŷ)] = ${fmt(lossV, 3)}
③ ${tr('梯度', 'Gradient')}  ∂L/∂z = ŷ − y = ${fmt(yhat - d.y, 3)}
${w.map((wi, i) => `   ∂L/∂w_${names[i]} = (ŷ−y)×${fmt(inp[i], 2)} = ${fmt(g.gW[L_][0][i], 3)}`).join('\n')}
④ ${tr('更新', 'Update')}（lr = ${s.p.lr}）  w ← w − lr × ∂L/∂w
${w.map((wi, i) => `   w_${names[i]}: ${fmt(wi, 3)} → ${fmt(w2[i], 3)}`).join('\n')}
   b: ${fmt(b, 3)} → ${fmt(b2, 3)}${L_ ? '\n' + tr('（隱藏層的權重也用「反向傳播」同時更新了，數字見權重表）', '(hidden weights were updated too, via backpropagation — see the weight table)') : ''}`;
    s.loss.push(meanLoss(s)); s.snaps.push(snap(m, s.loss.length)); s.flow.mark('train');
    refresh();
  }
  function meanLoss(s) { return ML.mean(s.data.map(d => s.model.lossOf(s.model.predict(toX(d.r, d.c)), [d.y]))); }
  function calcBox() { const s = S(); const el = $('#um-calc'); if (el) el.textContent = s.lastCalc || tr('按「🔬 單一樣本更新一步」，看一次完整的「前向 → 損失 → 梯度 → 更新」計算。', 'Press “🔬 One-sample step” to see a full forward → loss → gradient → update calculation with real numbers.'); }
  function replayUI() {
    const s = S(); const el = $('#um-replay'); if (!el) return;
    const n = s.snaps.length - 1;
    el.max = n; el.value = s.view == null ? n : s.view; $('#um-replay-v').textContent = s.view == null ? tr('最新', 'latest') : `${tr('第', 'epoch ')}${s.snaps[s.view].ep}${tr(' 回合', '')}`;
  }
  function refresh() { drawNet(); drawData(); weightTable(); calcBox(); replayUI(); hints(); }
  function code() {
    const s = S(), p = s.p;
    const actPy = { tanh: 'nn.Tanh()', relu: 'nn.ReLU()', sigmoid: 'nn.Sigmoid()' }[p.act];
    s.cp.set([
      MFA.py('import torch, torch.nn as nn', 'PyTorch：常用的深度學習工具。', 'PyTorch: a common deep-learning library.'),
      MFA.py(`weather = load_days(person="${p.who}", n=${p.n})`, `${p.n} 天的天氣與「有沒有帶傘」紀錄。`, `${p.n} days of weather and whether the umbrella was taken.`),
      MFA.py('X = torch.tensor(weather[["rain", "cloud"]].values) / 100', '輸入：降雨機率與雲量（縮放到小範圍，訓練較穩定）。', 'Inputs: chance of rain and cloud cover (scaled for stable training).'),
      MFA.py('y = torch.tensor(weather["umbrella"].values)          # 1 = 帶傘', '答案：有帶傘 = 1，沒帶 = 0。', 'Answer: 1 = took umbrella, 0 = did not.'),
      p.hidden ? MFA.py(`model = nn.Sequential(nn.Linear(2, ${p.hidden}), ${actPy}, nn.Linear(${p.hidden}, 1), nn.Sigmoid())`, `兩個輸入 → ${p.hidden} 個隱藏神經元（激活函數 ${p.act}）→ 1 個輸出。隱藏層讓網路能學「彎曲」的規則。`, `2 inputs → ${p.hidden} hidden neurons (${p.act}) → 1 output. The hidden layer lets it learn curved rules.`)
        : MFA.py('model = nn.Sequential(nn.Linear(2, 1), nn.Sigmoid())   # 單一神經元', '只有一個神經元：z = w₁x₁ + w₂x₂ + b，再用 sigmoid 變成 0～1 的機率。', 'A single neuron: z = w₁x₁ + w₂x₂ + b, squashed by sigmoid into a 0–1 probability.'),
      MFA.py('loss_fn = nn.BCELoss()', '二元交叉熵：預測越不像答案，損失越大。', 'Binary cross-entropy: the less the prediction matches, the bigger the loss.'),
      MFA.py(`opt = torch.optim.SGD(model.parameters(), lr=${p.lr})`, `梯度下降，學習率 ${p.lr}。`, `Gradient descent with learning rate ${p.lr}.`),
      MFA.py(''),
      MFA.py(`for epoch in range(${p.epochs}):`, `重複 ${p.epochs} 回合。`, `Repeat ${p.epochs} epochs.`),
      MFA.py('    y_hat = model(X)              # ① 前向傳播', '① 用目前的權重算出預測。', '① Compute predictions with current weights.'),
      MFA.py('    loss = loss_fn(y_hat, y)      # ② 計算損失', '② 和答案比較，得到損失。', '② Compare with answers to get the loss.'),
      MFA.py('    opt.zero_grad(); loss.backward()  # ③ 反向傳播算梯度', '③ 反向傳播：算出每個權重該往哪個方向調。', '③ Backpropagation: work out which way to nudge every weight.'),
      MFA.py('    opt.step()                    # ④ 更新權重', '④ w ← w − lr × 梯度。右邊權重表的數字就是這樣變的。', '④ w ← w − lr × gradient — exactly how the weight table changes.')
    ]);
  }
  function hints() {
    const s = S(); const h = []; const a = acc(s); const l = s.loss;
    if (!l.length) h.push(['先試試「🔬 單一樣本更新一步」，看懂一次更新，再按「▶ 訓練」。', 'Try “🔬 One-sample step” to understand one update, then press ▶ Train.']);
    if (l.length > 20 && s.p.who === 'mei' && !s.p.hidden && a < 0.85) h.push(['單一神經元只能畫一條直線。小美的規則是「下雨或大太陽」，需要彎曲的邊界——加入隱藏層試試！', 'A single neuron can only draw a straight line. Mei’s rule (“rain OR strong sun”) needs a curved boundary — add a hidden layer!']);
    if (l.length > 10 && l[l.length - 1] > l[0] * 0.98 && s.p.lr < 0.05) h.push(['Loss 幾乎沒變：學習率太小了。', 'Loss barely moved: the learning rate is too small.']);
    if (l.length > 10 && s.p.lr > 3) h.push(['學習率很大，Loss 可能忽上忽下。', 'Large learning rate: Loss may jump around.']);
    if (s.p.act === 'relu' && s.p.hidden && l.length && a < 0.7) h.push(['ReLU 神經元有時會「死掉」（一直輸出 0），換個隨機種子或改用 tanh。', 'ReLU neurons can “die” (always output 0); try another seed or tanh.']);
    MFA.setHints(ID, h);
  }
  function history() {
    const el = $('#um-hist'); if (!el) return;
    MFA.renderHistory(el, ID, S().runs, [{ k: 'who', label: ['資料', 'Data'], f: v => v === 'mei' ? tr('小美', 'Mei') : tr('小明', 'Ming') }, { k: 'hidden', label: ['隱藏神經元', 'Hidden'] }, { k: 'act', label: ['激活', 'Act.'] }, { k: 'lr', label: ['學習率', 'LR'] }, { k: 'epochs', label: ['回合', 'Epochs'] },
      { k: 'loss', m: 1, label: ['Loss'], f: v => fmt(v, 3) }, { k: 'acc', m: 1, label: ['準確率', 'Acc.'], f: pct }]);
  }
  let anim = null;
  function train() {
    const s = S(); if (anim) return; newModel(s);
    const X = s.data.map(d => toX(d.r, d.c)), Y = s.data.map(d => [d.y]);
    const E = s.p.epochs, per = Math.max(1, Math.ceil(E / 80)), every = Math.max(1, Math.floor(E / 200));
    $('#um-train').disabled = true;
    const tick = () => {
      for (let k = 0; k < per && s.loss.length < E; k++) { s.loss.push(s.model.trainBatch(X, Y, s.p.lr)); if (s.loss.length % every === 0) s.snaps.push(snap(s.model, s.loss.length)); }
      refresh(); MFA.busy('#um-train', s.loss.length / E);
      if (s.loss.length < E) anim = requestAnimationFrame(tick);
      else {
        anim = null; MFA.busy('#um-train', null);
        s.runs.push({ id: s.runs.length + 1, params: { ...s.p }, metrics: { loss: meanLoss(s), acc: acc(s) }, curve: MFA.down(s.loss), curveName: 'Loss' });
        s.flow.mark('train'); history(); s.inqObj.update(); refresh();
      }
    };
    anim = requestAnimationFrame(tick);
  }

  const lab = {
    id: ID, stage: 2, icon: '☂️', title: ['帶傘判斷（神經網路）', 'Umbrella decision (neural network)'], short: ['帶傘判斷', 'Umbrella'],
    intro: ['一個神經元就是「加權相加再判斷」。看每個權重怎麼隨訓練改變，理解輸入、權重、輸出、損失與參數更新。', 'A neuron is “weighted sum, then decide”. Watch every weight change during training to understand inputs, weights, output, loss and updates.'],
    render(main) {
      const s = S(); s.flow = new MFA.Flow(ID); s.cp = s.cp || new MFA.CodePanel(ID);
      if (!s.data) makeData(s);
      const qs = [
        { id: 'hid', kind: 'cat', text: ['學「小美」的習慣：單一神經元 vs 3 個隱藏神經元，誰比較準？', 'Learning Mei’s habit: single neuron vs 3 hidden neurons — which is more accurate?'], var: 'hidden', varName: ['隱藏神經元數', 'hidden neurons'], metric: 'acc', metricName: ['準確率', 'accuracy'], better: 'high', fmtMetric: pct, fmtVar: v => +v ? tr(`${v} 個隱藏神經元`, `${v} hidden`) : tr('單一神經元', 'single neuron'),
          options: [{ v: 0, label: ['單一神經元', 'Single neuron'] }, { v: 3, label: ['3 個隱藏神經元', '3 hidden neurons'] }],
          why: ['單一神經元的判斷邊界一定是一條直線。小美「下雨」或「大太陽（雲很少）」都帶傘，帶傘的區域在兩側，一條直線切不出來。隱藏層的每個神經元各畫一條線，再組合起來，就能形成彎曲的邊界——這就是「深度」的力量。（記得先把資料切換成小美）', 'A single neuron’s boundary is always a straight line. Mei takes an umbrella for rain OR strong sun (few clouds), so the umbrella region sits on two sides — no single line can separate it. Each hidden neuron draws a line and the output combines them into a curved boundary. (Switch the data to Mei first.)'] },
        { id: 'lr', text: ['學習率變大時，訓練結束的 Loss 會？', 'With a larger learning rate, what happens to the final Loss?'], var: 'lr', varName: ['學習率', 'learning rate'], metric: 'loss', metricName: ['Loss'], tol: 0.01, fmtMetric: v => fmt(v, 3),
          why: ['學習率是每一步走多遠。太小：走很慢，回合結束時 Loss 還很高；適中：很快降低；太大：一步跨過谷底，Loss 反而震盪甚至變大。所以答案取決於你從多少調到多少！', 'The learning rate is the step size. Too small: slow, Loss still high at the end. Moderate: drops quickly. Too large: overshoots the valley and Loss oscillates or grows. So the answer depends on which values you compared!'] },
        { id: 'ep', text: ['訓練回合變多時，Loss 會？', 'With more epochs, what happens to the Loss?'], var: 'epochs', varName: ['訓練回合', 'epochs'], metric: 'loss', metricName: ['Loss'], tol: 0.005, fmtMetric: v => fmt(v, 3),
          why: ['每回合都沿著梯度把權重調整一點，Loss 會持續下降，但越來越慢；最後只剩下資料本身的雜訊無法消除。', 'Every epoch moves the weights a bit downhill, so Loss keeps falling, more and more slowly, until only the noise in the data remains.'] }
      ];
      s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
      main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
      <div class="grid lab-grid wide"><div>
        ${s.inqObj.html()}
        <div class="card"><span class="sec-label">${tr('控制變因', 'Settings')}</span>
          <div class="ctl"><div class="lbl">${tr('誰的帶傘習慣？', 'Whose habit?')}</div>${MFA.seg('um-who', Object.keys(PEOPLE).map(k => [k, PEOPLE[k].name]), s.p.who)}</div>
          <div class="ctl"><div class="lbl">${tr('隱藏神經元數（0＝單一神經元）', 'Hidden neurons (0 = single neuron)')}</div>${MFA.seg('um-hid', [[0, '0'], [2, '2'], [3, '3'], [4, '4'], [6, '6']], s.p.hidden)}</div>
          <div class="ctl"><div class="lbl">${tr('激活函數', 'Activation')}</div>${MFA.seg('um-act', [['tanh', 'tanh'], ['relu', 'ReLU'], ['sigmoid', 'sigmoid']], s.p.act)}</div>
          ${MFA.slider('um-lr', tr('學習率', 'Learning rate'), 0.01, 5, 0.01, s.p.lr)}
          ${MFA.slider('um-ep', tr('訓練回合', 'Epochs'), 10, 2000, 10, s.p.epochs)}
          <div class="btns"><button class="btn go" id="um-train">▶ ${tr('訓練', 'Train')}</button><button class="btn dark" id="um-one">🔬 ${tr('單一樣本更新一步', 'One-sample step')}</button><button class="btn sm" id="um-reset">↺ ${tr('重設權重', 'Reset weights')}</button></div>
        </div></div>
        <div>
          <div class="card net"><span class="sec-label">${tr('神經網路（即時權重）', 'The network (live weights)')}</span>
            <div id="um-net"></div>
            <div class="small">${tr('藍線＝正權重、橘線＝負權重，越粗影響越大。圓圈內是「今天」輸入時每個神經元的值。', 'Blue = positive weight, orange = negative; thicker = stronger. Circles show each neuron’s value for “today”.')}</div>
            ${MFA.slider('um-r', tr('今天降雨機率 %', 'Today: chance of rain %'), 0, 100, 1, s.today[0])}
            ${MFA.slider('um-c', tr('今天雲量 %', 'Today: cloud cover %'), 0, 100, 1, s.today[1])}
            <div id="um-today" class="hint" style="background:#fff;border-color:var(--line)"></div></div>
          <div class="card"><span class="sec-label">${tr('資料與判斷區域', 'Data & decision regions')}</span><div class="canvas-wrap"><canvas id="um-cv"></canvas></div>
            <div class="legend small"><span><i style="background:#38668C"></i>${tr('有帶傘', 'took umbrella')}</span><span><i style="background:#E39B3A"></i>${tr('沒帶傘', 'no umbrella')}</span><span>⭐ ${tr('今天', 'today')}</span><span>⭕ ${tr('判斷錯誤', 'wrong')}</span></div>
            <div class="stats" id="um-stats"></div>
            <canvas id="um-loss"></canvas>
            <div class="ctl" style="margin-top:8px"><label>${tr('⏪ 重播訓練紀錄', '⏪ Replay the training record')}<span class="v" id="um-replay-v"></span></label><input type="range" id="um-replay" min="0" max="1" step="1" value="1"></div></div>
          <div class="card"><span class="sec-label">${tr('一次參數更新的完整計算', 'One update, fully worked out')}</span><div class="calc" id="um-calc"></div></div>
          <div class="card"><span class="sec-label">${tr('權重表', 'Weight table')}</span><div id="um-w"></div></div>
          <div class="card"><span class="sec-label">${tr('比較：歷次紀錄', 'Compare: run history')}</span><div id="um-hist"></div></div>
        </div>
        <div>${s.cp.html()}${MFA.hintHtml(ID)}</div></div>`;
      s.inqObj.bind(main); s.flow.paint();
      const changed = (data) => { s.flow.mark('control'); if (data) makeData(s); else newModel(s); refresh(); code(); };
      MFA.bindSeg(main, 'um-who', v => { s.p.who = v; changed(true); });
      MFA.bindSeg(main, 'um-hid', v => { s.p.hidden = +v; changed(); });
      MFA.bindSeg(main, 'um-act', v => { s.p.act = v; changed(); });
      MFA.bindSlider(main, 'um-lr', null, (v, f) => { s.p.lr = v; if (f) { s.flow.mark('control'); code(); } });
      MFA.bindSlider(main, 'um-ep', null, (v, f) => { s.p.epochs = v; if (f) { s.flow.mark('control'); code(); } });
      MFA.bindSlider(main, 'um-r', null, v => { s.today[0] = v; drawNet(); drawData(); });
      MFA.bindSlider(main, 'um-c', null, v => { s.today[1] = v; drawNet(); drawData(); });
      $('#um-replay').oninput = e => { const v = +e.target.value; s.view = v >= s.snaps.length - 1 ? null : v; drawNet(); drawData(); weightTable(); replayUI(); };
      $('#um-train').onclick = train; $('#um-one').onclick = explainStep;
      $('#um-reset').onclick = () => { s.p.seed = Math.floor(Math.random() * 1e5); newModel(s); refresh(); };
      MFA.onCleanup(() => { if (anim) cancelAnimationFrame(anim); anim = null; });
      refresh(); code(); history();
    },
    redraw() { drawData(); },
    context() { const s = S(); return `Lab: umbrella decision neural network. Settings: ${JSON.stringify(s.p)}. Epochs trained: ${s.loss.length}, accuracy ${acc(s).toFixed(2)}. Last run: ${JSON.stringify(s.runs[s.runs.length - 1] || null)}.`; }
  };
  MFA.labs[ID] = lab;
})();
