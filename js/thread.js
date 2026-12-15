/* The cross-stage thread: every lab is the same learning loop (data → model → loss → update → evaluation),
   and each stage starts from a limit of the previous one that the learner measures with a real experiment.
   - LOOP: what each of the five parts is in each lab (with the actual formula used in this site's code)
   - BRIDGES: a live "limit experiment" at the end of a lab, using the data the next lab starts from
   - the next lab shows the numbers the learner measured, so the reason for the new tool is their own result */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;

  // ---------- the five parts of the loop, per lab ----------
  // each part: [zh, en, formula]; `fresh` = parts that differ from the lab it continues from (`from`)
  const P = (zh, en, f = '') => [zh, en, f];
  const LOOP = {
    fruit: { from: null,
      data: P('有標籤：(特徵 x, 答案 y)', 'Labelled: (features x, answer y)', ['x = (顏色, 重量)', 'x = (colour, weight)']),
      model: P('每類一組權重，分數最高者勝', 'One weight set per class; highest score wins', 'p = softmax(Wx + b)'),
      loss: P('交叉熵：正確答案的機率越低，罰越重', 'Cross-entropy: punish low probability on the right answer', 'L = −log p_y'),
      update: P('梯度下降：沿著讓 L 變小的方向走一步', 'Gradient descent: step downhill on L', 'W ← W − η·(p − y)·xᵀ'),
      eval: P('沒看過的測試集準確率', 'Accuracy on an unseen test set', 'acc_test'), fresh: [] },
    cluster: { from: null,
      data: P('沒有標籤：只有 x', 'No labels: only x', ['x = (餐飲, 購物)', 'x = (dining, shopping)']),
      model: P('K 個中心點 μ₁…μ_K', 'K centres μ₁…μ_K', 'c(x) = argmin_k ‖x − μ_k‖'),
      loss: P('每個點到自己中心的距離平方和', 'Sum of squared distances to own centre', 'inertia = Σ‖x − μ_c(x)‖²'),
      update: P('指派最近中心 → 中心移到平均；每步都不會讓 inertia 變大', 'Assign to nearest → move centre to mean; inertia never rises', 'μ_k ← mean{x : c(x)=k}'),
      eval: P('沒有標準答案：inertia 與人的解讀', 'No answer key: inertia + human interpretation', 'inertia'), fresh: [] },
    road: { from: null,
      data: P('沒有答案，只有自己試出來的經驗與獎勵', 'No answers — experience and rewards it collects itself', '(s, a, r, s′)'),
      model: P('Q 表：每個格子×每個方向一個數字', 'Q-table: one number per cell × direction', 'Q(s, a)'),
      loss: P('TD 誤差：預估和「獎勵＋下一步最好預估」差多少', 'TD error: estimate vs reward + best next estimate', 'δ = r + γ·max Q(s′,·) − Q(s,a)'),
      update: P('把 Q 往目標推一點', 'Nudge Q toward the target', 'Q(s,a) ← Q(s,a) + α·δ'),
      eval: P('照表走（貪婪策略）的總獎勵', 'Return of the greedy policy', 'Σ r'), fresh: [] },
    umbrella: { from: 'fruit',
      data: P('有標籤：(降雨, 雲量) → 有沒有帶傘', 'Labelled: (rain, cloud) → umbrella?', 'y ∈ {0, 1}'),
      model: P('神經元＝加權相加再過激活函數；可再疊一層', 'Neuron = weighted sum + activation; can add a hidden layer', 'ŷ = σ(w₂·tanh(W₁x + b₁) + b₂)'),
      loss: P('二元交叉熵（和水果的交叉熵同一家族）', 'Binary cross-entropy (same family as fruit)', 'L = −[y·log ŷ + (1−y)·log(1−ŷ)]'),
      update: P('反向傳播：用連鎖律把誤差分給每一個權重', 'Back-propagation: chain rule spreads the error to every weight', '∂L/∂W₁ = ∂L/∂ŷ · ∂ŷ/∂h · ∂h/∂W₁'),
      eval: P('準確率', 'Accuracy', 'acc'), fresh: ['model', 'update'] },
    mlp: { from: 'umbrella',
      data: P('第 1 階段的香蕉資料（同一份）', 'The stage-1 banana data (the same set)', ['x = (顏色, 軟硬度)', 'x = (colour, softness)']),
      model: P('多層感知器：好幾層神經元', 'Multi-layer perceptron: several layers', 'p = softmax(W_L·…·relu(W₁x + b₁)…)'),
      loss: P('交叉熵（和水果分類一模一樣）', 'Cross-entropy (exactly as in fruit)', 'L = −log p_y'),
      update: P('反向傳播＋Adam（自動調整每個參數的步伐）', 'Back-propagation + Adam (per-parameter step sizes)', 'θ ← θ − η·m̂/(√v̂ + ε)'),
      eval: P('訓練 vs 測試準確率、參數量（看是否過度擬合）', 'Train vs test accuracy, parameter count (overfitting?)', 'acc_train − acc_test'), fresh: ['data', 'model', 'update', 'eval'] },
    ae: { from: 'cluster',
      data: P('6 欄消費資料，仍然沒有標籤', '6 spending columns, still no labels', 'x ∈ ℝ⁶'),
      model: P('編碼器把 6 欄壓成 2 個數字，解碼器再還原', 'Encoder squeezes 6 columns into 2 numbers; decoder rebuilds', 'z = enc(x), x̂ = dec(z)'),
      loss: P('重建誤差：答案就是輸入自己（自監督）', 'Reconstruction error: the answer is the input itself (self-supervised)', 'L = ‖x − x̂‖²'),
      update: P('反向傳播（第 2 階段學的）', 'Back-propagation (from stage 2)', '∂L/∂θ'),
      eval: P('在 z 上跑第 1 階段的 K-means，看與真實客群一致度', 'Run the stage-1 K-means on z; match with true groups', 'purity(K-means(z))'), fresh: ['data', 'model', 'loss', 'update'] },
    dqn: { from: 'road',
      data: P('同一張地圖、同樣的 (s, a, r, s′) 經驗，放進回放緩衝區', 'Same map and (s, a, r, s′) experience, in a replay buffer', 'buffer'),
      model: P('用神經網路估計 Q：所有狀態共用同一組參數', 'A network estimates Q: all states share the same parameters', 'Q_θ(s, ·)'),
      loss: P('同一個 TD 目標，改成平方誤差', 'The same TD target, as a squared error', 'L = (r + γ·max Q_θ⁻(s′,·) − Q_θ(s,a))²'),
      update: P('反向傳播；目標網路 θ⁻ 每隔一段時間才同步', 'Back-propagation; target network θ⁻ synced occasionally', 'θ ← θ − η·∂L/∂θ'),
      eval: P('策略總獎勵（和 Q 表比）', 'Policy return (vs the Q-table)', 'Σ r'), fresh: ['model', 'loss', 'update'] },
    nexttoken: { from: 'dqn',
      data: P('一般文字；「下一個字」就是答案（自監督）', 'Plain text; the next token is the answer (self-supervised)', ['(前文, 下一個字)', '(context, next token)']),
      model: P('這裡：n-gram 計數表；真正的 LLM：Transformer 神經網路', 'Here: n-gram count table; real LLMs: a Transformer network', ['P(w | 前 n 個字)', 'P(w | previous n tokens)']),
      loss: P('交叉熵——和水果分類同一個式子，只是類別＝整個詞彙表', 'Cross-entropy — the fruit formula, with the whole vocabulary as classes', ['L = −log P(下一個字)', 'L = −log P(next token)']),
      update: P('計數表：直接數次數（這就是讓 L 最小的解）；LLM：梯度下降', 'Count table: just count (that minimises L); LLM: gradient descent', ['P = count(前文, w) / count(前文)', 'P = count(context, w) / count(context)']),
      eval: P('生成內容；照抄原文的比例', 'Generated text; share copied verbatim', 'copy rate'), fresh: ['data', 'model', 'update'] },
    pref: { from: 'nexttoken',
      data: P('人類比較兩個回答：A 比 B 好', 'People compare two answers: A beats B', 'A ≻ B'),
      model: P('原本的語言模型＋一個「獎勵分數」', 'The same language model + a reward score', 'p(w) ∝ p₀(w)·exp(β·r(w))'),
      loss: P('讓被選中的回答分數較高（第 1 階段的獎勵想法回來了）', 'Make the chosen answer score higher (rewards from stage 1 return)', 'r(A) ↑, r(B) ↓'),
      update: P('調整獎勵分數；β 控制離原模型多遠', 'Adjust rewards; β sets how far to move from the original', 'max E[r] − (1/β)·KL(p‖p₀)'),
      eval: P('生成內容含關鍵字的比例（相對原模型）', 'Keyword share in outputs (vs. original)', 'rate − rate₀'), fresh: ['data', 'loss', 'update'] }
  };
  const SLOTS = [['data', ['資料', 'Data']], ['model', ['模型', 'Model']], ['loss', ['目標（Loss）', 'Objective']], ['update', ['更新規則', 'Update']], ['eval', ['評估', 'Evaluate']]];
  MFA.LOOP = LOOP;

  // ---------- recorded bridge results ----------
  const KEY = 'mfa.bridge.v1';
  const store = () => { try { return JSON.parse(MFA.ls.get(KEY) || '{}'); } catch (e) { return {}; } };
  const save = (id, res) => { const all = store(); all[id] = res; try { MFA.ls.set(KEY, JSON.stringify(all)); } catch (e) { } };
  MFA.bridgeResults = store;

  // ---------- small drawing helpers ----------
  function scatter(cv, data, model, opt = {}) {
    const { ctx, w, h } = MFA.fitCanvas(cv, 1);
    if (model) MFA.fillRegions(ctx, 0, 0, w, h, 44, 44, (u, v) => {
      const p = model.predict([u * 2 - 1, v * 2 - 1]); const q = p.length === 1 ? p[0] : p[1];
      return MFA.hexA(q > 0.5 ? '#0F766E' : '#C2410C', 0.07 + 0.38 * Math.abs(q - 0.5));
    });
    data.forEach(d => {
      const x = (d.x + 1) / 2 * w, y = (1 - (d.y + 1) / 2) * h; const col = d.c ? '#0F766E' : '#C2410C';
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fillStyle = d.test ? '#fff' : col; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.stroke();
    });
    if (opt.lines) { // hidden-neuron lines w·x + b = 0
      ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6; ctx.strokeStyle = '#1C1917';
      opt.lines.forEach(([a, b, c]) => {
        const pts = []; const X = u => (u + 1) / 2 * w, Y = v => (1 - (v + 1) / 2) * h;
        if (Math.abs(b) > 1e-6) { [-1, 1].forEach(u => pts.push([X(u), Y(-(a * u + c) / b)])); } else if (Math.abs(a) > 1e-6) { [-1, 1].forEach(v => pts.push([X(-c / a), Y(v)])); }
        if (pts.length === 2) { ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.stroke(); }
      });
      ctx.restore();
    }
    if (opt.title) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(0, 0, w, 22); ctx.fillStyle = '#1C1917'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(opt.title, 6, 15); }
  }
  const acc = (m, ds) => ds.filter(d => { const p = m.predict([d.x, d.y]); return ((p.length === 1 ? p[0] : p[1]) > 0.5 ? 1 : 0) === d.c; }).length / ds.length;
  const majority = ds => { const k = ds.filter(d => d.c).length / ds.length; return Math.max(k, 1 - k); };
  const fitNet = (sizes, data, opt) => {
    const m = new ML.MLP(sizes, { act: opt.act || 'tanh', out: sizes[sizes.length - 1] === 1 ? 'sigmoid' : 'softmax', seed: opt.seed || 3 });
    const trn = data.filter(d => !d.test); const X = trn.map(d => [d.x, d.y]); const Y = trn.map(d => sizes[sizes.length - 1] === 1 ? [d.c] : [1 - d.c, d.c]);
    for (let e = 0; e < opt.epochs; e++) m.trainBatch(X, Y, opt.lr); return m;
  };
  const roadMap = () => { const r = MFA.store.road; return r && r.cells ? { cells: r.cells.slice(), start: r.start.slice() } : { cells: MFA.ROAD_DEFAULT.cells.slice(), start: [0, 0] }; };

  // ---------- the limit experiments ----------
  const BRIDGES = {
    fruit: {
      to: 'umbrella', also: 'mlp',
      q: ['如果「適合出貨的香蕉」在中間——不能太生、也不能太熟——這個模型還分得出來嗎？', 'What if ship-ready bananas sit in the middle — not too green, not too ripe? Can this model still separate them?'],
      setup: ['同一個模型（softmax(Wx+b)），換成第 3 階段也會用到的香蕉資料：橫軸顏色（綠→黃→褐）、縱軸軟硬度。', 'The same model (softmax(Wx+b)) on the banana data that stage 3 also uses: x = colour (green→yellow→brown), y = softness.'],
      run(box) {
        const data = MFA.DATA.ripe(); const te = data.filter(d => d.test);
        const m = fitNet([2, 2], data, { epochs: 300, lr: 0.03 });
        const res = { lin: acc(m, te), base: majority(te), linTrain: acc(m, data.filter(d => !d.test)) };
        box.innerHTML = `<div class="br-figs"><div><canvas></canvas></div></div>${stats([[tr('測試準確率', 'Test accuracy'), pct(res.lin)], [tr('全部猜「暫緩出貨」', 'Always guess “not ready”'), pct(res.base)], [tr('訓練準確率', 'Train accuracy'), pct(res.linTrain)]])}`;
        scatter($('canvas', box), data, m, { title: tr('邏輯斯迴歸（直線邊界）', 'Logistic regression (straight boundary)') });
        return res;
      },
      why: r => tr(`這個模型的判斷規則是 w₁·x₁ + w₂·x₂ + b > 0，等於 0 的地方<b>一定是一條直線</b>。適合出貨的香蕉是被暫緩出貨包圍的一座「島」，任何直線只能切掉一側，所以測試準確率 ${pct(r.lin)}，和「全部猜暫緩出貨」的 ${pct(r.base)} 差不多。<b>這不是訓練不夠</b>：回合再多、學習率再調，直線還是直線。要突破，模型本身必須能畫出彎曲的邊界。`,
        `This model decides by w₁·x₁ + w₂·x₂ + b > 0, so its boundary is <b>always a straight line</b>. Ship-ready bananas form an island surrounded by unready ones; any line cuts off only one side, so test accuracy is ${pct(r.lin)} — about the same as always guessing “not ready” (${pct(r.base)}). <b>More training will not fix it</b>: a line stays a line. The model itself has to be able to bend.`),
      carry: r => tr(`第 1 階段，直線模型在香蕉資料上只有 <b>${pct(r.lin)}</b>（全猜多數類是 ${pct(r.base)}）。`, `In stage 1 the straight-line model reached only <b>${pct(r.lin)}</b> on the banana data (majority guess: ${pct(r.base)}).`),
      next: ['下一站：神經元是什麼？為什麼「疊起來」就能彎？', 'Next: what is a neuron, and why does stacking them let the boundary bend?']
    },
    umbrella: {
      to: 'mlp',
      q: ['把神經元用在第 1 階段失敗的香蕉資料上：單一神經元行不行？加 3 個隱藏神經元呢？', 'Use neurons on the banana data that defeated stage 1: does one neuron work? What about 3 hidden neurons?'],
      setup: ['同一份香蕉資料、同樣的訓練回合，只改變網路形狀。虛線是每個隱藏神經元自己畫出的那一條線（w·x + b = 0）。', 'Same banana data and epochs; only the network shape changes. Dashed lines are the line each hidden neuron draws (w·x + b = 0).'],
      run(box) {
        const data = MFA.DATA.ripe(); const te = data.filter(d => d.test), trn = data.filter(d => !d.test);
        const a = fitNet([2, 1], data, { epochs: 600, lr: 0.05 });
        const b = fitNet([2, 3, 1], data, { epochs: 600, lr: 0.05, seed: 5 });
        const c = fitNet([2, 64, 1], data, { epochs: 600, lr: 0.05, seed: 5 });
        const res = { one: acc(a, te), three: acc(b, te), many: acc(c, te), manyTrain: acc(c, trn), pa: a.paramCount(), pb: b.paramCount(), pc: c.paramCount() };
        box.innerHTML = `<div class="br-figs three"><div><canvas></canvas></div><div><canvas></canvas></div><div><canvas></canvas></div></div>
          ${stats([[tr('單一神經元', '1 neuron'), pct(res.one) + ` · ${res.pa} ${tr('參數', 'params')}`], [tr('3 個隱藏神經元', '3 hidden'), pct(res.three) + ` · ${res.pb} ${tr('參數', 'params')}`], [tr('64 個隱藏神經元', '64 hidden'), pct(res.many) + ` · ${res.pc} ${tr('參數', 'params')}`]])}`;
        const cvs = $$('canvas', box);
        scatter(cvs[0], data, a, { title: tr('單一神經元', 'One neuron') });
        scatter(cvs[1], data, b, { title: tr('3 個隱藏神經元', '3 hidden neurons'), lines: b.W[0].map((row, i) => [row[0], row[1], b.b[0][i]]) });
        scatter(cvs[2], data, c, { title: tr('64 個隱藏神經元', '64 hidden neurons') });
        return res;
      },
      why: r => tr(`單一神經元 σ(w·x + b) 和第 1 階段的邏輯斯迴歸是<b>同一個數學式</b>，所以它一樣卡在 ${pct(r.one)}。加入 3 個隱藏神經元後，每個隱藏神經元各畫一條直線（虛線），輸出神經元再把三條線的結果加權組合，就能圍出一塊區域：${pct(r.three)}。
        但新的問題來了：64 個神經元有 ${r.pc} 個參數，比訓練資料（120 筆）還多：訓練準確率 ${pct(r.manyTrain)}，測試卻是 ${pct(r.many)}${r.many < r.three ? '，比 3 個神經元還低' : ''}——邊界開始為了少數雜訊點扭曲。<b>要多少神經元、要幾層、怎麼知道它不是在背答案？</b>`,
        `A single neuron σ(w·x + b) is <b>the same formula</b> as stage-1 logistic regression, so it gets stuck at ${pct(r.one)} too. With 3 hidden neurons, each draws one straight line (dashed) and the output neuron combines them into an enclosed region: ${pct(r.three)}.
        But a new question appears: 64 neurons have ${r.pc} parameters — more than the 120 training points: train accuracy ${pct(r.manyTrain)} but test ${pct(r.many)}${r.many < r.three ? ', lower than with 3 neurons' : ''} — the boundary starts bending around a few noisy points. <b>How many neurons, how many layers, and how do we know it is not memorising?</b>`),
      carry: r => tr(`第 2 階段，同一份資料：單一神經元 <b>${pct(r.one)}</b>（等於直線模型）、3 個隱藏神經元 <b>${pct(r.three)}</b>、64 個隱藏神經元 ${pct(r.many)}（${r.pc} 個參數）。`, `In stage 2, same data: 1 neuron <b>${pct(r.one)}</b> (= the straight-line model), 3 hidden <b>${pct(r.three)}</b>, 64 hidden ${pct(r.many)} (${r.pc} parameters).`),
      next: ['下一站：在同一份香蕉資料上，正式比較傳統模型與多層網路，用測試集判斷「深」是否真的比較好。', 'Next: compare the classic model and a multi-layer network on the same banana data, using a test set to judge whether “deep” really helps.']
    },
    cluster: {
      to: 'ae',
      q: ['真實的消費資料有 6 欄（餐飲、交通、購物、娛樂、教育、3C）。K-means 只能用距離，你該挑哪 2 欄來分群？', 'Real spending data has 6 columns (dining, transport, shopping, fun, learning, gadgets). K-means only uses distance — which 2 columns should you pick?'],
      setup: ['用第 3 階段自編碼器的同一份 200 位顧客資料，把 15 種「挑 2 欄」的組合全部跑一次 K-means（K=4），再和全部 6 欄比較。', 'On the same 200 customers that the stage-3 autoencoder uses, run K-means (K=4) on all 15 ways to pick 2 columns, and on all 6 columns.'],
      run(box) {
        const d = MFA.DATA.spend6(); const rows = [];
        for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) rows.push({ name: L(d.cats[i]) + ' + ' + L(d.cats[j]), v: ML.purity(ML.kmeans(d.X.map(x => [x[i], x[j]]), 4, 'k-means++', 1).A, d.g) });
        rows.sort((a, b) => b.v - a.v);
        const all6 = ML.purity(ML.kmeans(d.X, 4, 'k-means++', 1).A, d.g);
        const res = { best: rows[0].v, bestName: rows[0].name, worst: rows[rows.length - 1].v, worstName: rows[rows.length - 1].name, all6 };
        box.innerHTML = `<div class="br-bars">${[{ name: tr('全部 6 欄', 'All 6 columns'), v: all6, hi: 1 }].concat(rows).map(r => `<div class="br-bar ${r.hi ? 'hi' : ''}"><span>${esc(r.name)}</span><i style="width:${(r.v * 100).toFixed(1)}%"></i><b>${pct(r.v)}</b></div>`).join('')}</div>
          <div class="small">${tr('數字＝分群結果與真實客群的一致度（隨機亂分約 25%）。', 'Number = match between clusters and the true groups (random ≈ 25%).')}</div>`;
        return res;
      },
      why: r => tr(`K-means 只看距離 ‖x − μ‖²，所以<b>挑哪幾欄，就決定了「誰和誰算接近」</b>。最好的一對（${esc(r.bestName)}）${pct(r.best)}，最差的一對（${esc(r.worstName)}）只有 ${pct(r.worst)}。全部 6 欄 ${pct(r.all6)}，但 6 維空間畫不出來，人也很難解讀每一群。
        而且你之所以知道哪一對最好，是因為這裡偷看了真實客群——現實中沒有這份答案。<b>能不能讓 AI 自己把 6 欄壓縮成 2 個數字，又保留分群需要的資訊？</b>`,
        `K-means only looks at distance ‖x − μ‖², so <b>which columns you pick decides who counts as “close”</b>. The best pair (${esc(r.bestName)}) gets ${pct(r.best)}, the worst (${esc(r.worstName)}) only ${pct(r.worst)}. All 6 columns give ${pct(r.all6)}, but 6-D cannot be plotted and the groups are hard to interpret.
        And you only know which pair is best because we peeked at the true groups — real data has no answer key. <b>Can the AI compress 6 columns into 2 numbers by itself and keep what matters for grouping?</b>`),
      carry: r => tr(`第 1 階段，人工挑 2 欄：一致度從 ${pct(r.worst)} 到 <b>${pct(r.best)}</b>；6 欄全用 ${pct(r.all6)}，但畫不出來。`, `In stage 1, hand-picking 2 columns gave ${pct(r.worst)} to <b>${pct(r.best)}</b>; all 6 columns ${pct(r.all6)}, but unplottable.`),
      next: ['下一站：自編碼器——用「重建自己」當答案，學出 2 個新特徵，再交給 K-means。', 'Next: an autoencoder — use “rebuild yourself” as the answer, learn 2 new features, then hand them to K-means.']
    },
    road: {
      to: 'dqn',
      q: ['地圖變大時，Q 表要多努力才學得會？', 'As the map grows, how much harder does the Q-table have to work?'],
      setup: ['同樣的 Q-learning（α=0.5、γ=0.9、ε=0.2、每步 −0.1），在 6×6、12×12、18×18、24×24 的空地圖上訓練，終點在對角。每 5 回合檢查一次：照 Q 表走能不能從起點到終點，第一次成功就停。', 'The same Q-learning (α=0.5, γ=0.9, ε=0.2, −0.1 per step) on empty 6×6, 12×12, 18×18 and 24×24 maps with the goal in the far corner. Every 5 episodes we check whether the greedy policy reaches the goal, and stop at the first success.'],
      run(box) {
        const rw = { goal: 10, trap: -10, step: -0.1 }; const rows = [];
        [6, 12, 18, 24].forEach(N => {
          const cells = new Array(N * N).fill(0); cells[N * N - 1] = 3; const env = new ML.Grid(N, N, cells, [0, 0], rw);
          const Q = Array.from({ length: N * N }, () => [0, 0, 0, 0]); const r = ML.rng(11);
          const am = q => { const m = Math.max(...q); const idx = q.map((v, i) => v === m ? i : -1).filter(i => i >= 0); return idx[Math.floor(r() * idx.length)]; };
          let E = 0, steps = 0, ok = false; const cap = N * N * 4;
          while (E < 3000 && !ok) {
            for (let k = 0; k < 5; k++, E++) { let st = env.reset(); for (let t = 0; t < cap; t++) { const a = r() < 0.2 ? Math.floor(r() * 4) : am(Q[st]); const o = env.step(st, a); steps++; const tg = o.r + (o.done ? 0 : 0.9 * Math.max(...Q[o.s])); Q[st][a] += 0.5 * (tg - Q[st][a]); st = o.s; if (o.done) break; } }
            ok = ML.greedyRollout(env, x => Q[x], N * 4).reached;
          }
          let good = 0; cells.forEach((c, i) => { if (!c && ML.greedyRollout(new ML.Grid(N, N, cells, [i % N, Math.floor(i / N)], rw), x => Q[x], N * 4).reached) good++; });
          rows.push({ N, table: N * N * 4, E, steps, from: good / (N * N - 1) });
        });
        const res = { rows: rows.map(r => [r.N, r.steps, r.E, r.from]) }; const mx = Math.max(...rows.map(r => r.steps));
        box.innerHTML = `<div class="scroll-x"><table class="t"><tr><th>${tr('地圖', 'Map')}</th><th>${tr('Q 表大小', 'Table entries')}</th><th>${tr('學會前的回合', 'Episodes')}</th><th>${tr('學會前走了幾步', 'Steps taken')}</th><th>${tr('從任一格出發能到終點', 'Reaches goal from any cell')}</th></tr>
          ${rows.map(r => `<tr><td>${r.N}×${r.N}</td><td class="mono">${r.table.toLocaleString()}</td><td class="mono">${r.E}</td><td><div class="br-bar inline wide"><i style="width:${(r.steps / mx * 100).toFixed(1)}%"></i><b>${r.steps.toLocaleString()}</b></div></td><td>${pct(r.from)}</td></tr>`).join('')}</table></div>`;
        return res;
      },
      why: r => { const a = r.rows[0], z = r.rows[r.rows.length - 1]; const k = Math.round(z[1] / a[1]);
        return tr(`邊長從 ${a[0]} 變成 ${z[0]}（${z[0] / a[0]} 倍），學會的步數卻從 ${a[1].toLocaleString()} 變成 ${z[1].toLocaleString()}（約 <b>${k} 倍</b>）。原因是 Q 表裡每一格都是<b>獨立的數字</b>：每個格子都得親自去過、試過很多次，在一格學到的經驗不會「傳」到旁邊長得差不多的格子。而且「從起點走得到」不等於學會整張地圖：從任一格出發，最大的地圖只有 ${pct(z[3])} 能到終點。
          真實問題更大：如果狀態是一張 84×84 的遊戲畫面，可能的狀態數比宇宙的原子還多，表格根本存不下，也不可能每個都去過。<b>需要一個能舉一反三的函數來估計 Q。</b>`,
          `The side grew from ${a[0]} to ${z[0]} (${z[0] / a[0]}×), but the steps needed went from ${a[1].toLocaleString()} to ${z[1].toLocaleString()} (about <b>${k}×</b>). Every Q-table entry is <b>an independent number</b>: each cell must be visited and tried many times, and nothing learned in one cell carries over to similar neighbours. And reaching the goal from the start is not the same as knowing the map: from an arbitrary cell, only ${pct(z[3])} reach the goal on the largest map.
          Real problems are worse: if the state is an 84×84 game screen there are more possible states than atoms in the universe — no table can hold them, and no agent can visit them all. <b>We need a function that generalises to estimate Q.</b>`); },
      carry: r => { const a = r.rows[0], z = r.rows[r.rows.length - 1]; return tr(`第 1 階段，Q 表在 ${a[0]}×${a[0]} 地圖 ${a[1].toLocaleString()} 步學會，${z[0]}×${z[0]} 要 <b>${z[1].toLocaleString()}</b> 步——每一格都得親自學。`, `In stage 1 the Q-table needed ${a[1].toLocaleString()} steps on ${a[0]}×${a[0]} but <b>${z[1].toLocaleString()}</b> on ${z[0]}×${z[0]} — every cell has to be learned on its own.`); },
      next: ['下一站：把 Q 表換成神經網路（DQN），所有格子共用同一組參數。它在小地圖上一定比較好嗎？去驗證。', 'Next: replace the table with a neural network (DQN) whose parameters are shared by all cells. Is it always better on a small map? Go and check.']
    },
    dqn: {
      to: 'nexttoken',
      q: ['如果「狀態」是一段文字的前文，要預測下一個字，用計數表（像 Q 表一樣）可以嗎？', 'If the “state” is the preceding text and we predict the next token, can a count table (like a Q-table) do it?'],
      setup: ['把第 4 階段的範例文字切成前 80%（訓練）與後 20%（測試）。對前文長度 n＝1～5，數一數測試文字裡有多少前文在訓練時「從沒出現過」。', 'Split the stage-4 sample text into the first 80% (train) and last 20% (test). For context length n = 1–5, count how many test contexts never appeared in training.'],
      run(box) {
        const lang = MFA.lang === 'en' ? 'en' : 'zh'; const nt = MFA.store.nexttoken;
        const text = nt && nt.corpus && nt.lang === lang ? nt.corpus : MFA.LM_CORPUS[lang];
        const toks = MFA.LM.tokenize(text, lang); const cut = Math.floor(toks.length * 0.8); const trn = toks.slice(0, cut), te = toks.slice(cut);
        const V = new Set(toks).size; const rows = [];
        for (let n = 1; n <= 5; n++) {
          const seen = new Set(); for (let i = n; i < trn.length; i++) seen.add(trn.slice(i - n, i).join('\u0001'));
          let tot = 0, miss = 0; const all = toks; for (let i = Math.max(n, cut); i < all.length; i++) { tot++; if (!seen.has(all.slice(i - n, i).join('\u0001'))) miss++; }
          rows.push({ n, possible: Math.pow(V, n), miss: tot ? miss / tot : 0 });
        }
        const res = { V, tokens: toks.length, rows: rows.map(r => r.miss) };
        const big = x => x >= 1e6 ? x.toExponential(1).replace('e+', '×10^') : Math.round(x).toLocaleString();
        box.innerHTML = `<div class="scroll-x"><table class="t"><tr><th>${tr('前文長度 n', 'Context n')}</th><th>${tr('可能的前文數 Vⁿ', 'Possible contexts Vⁿ')}</th><th>${tr('測試前文從沒見過', 'Unseen test contexts')}</th></tr>
          ${rows.map(r => `<tr><td>${r.n}</td><td class="mono">${big(r.possible)}</td><td><div class="br-bar inline"><i style="width:${(r.miss * 100).toFixed(1)}%"></i><b>${pct(r.miss)}</b></div></td></tr>`).join('')}</table></div>
          <div class="small">${tr(`詞彙量 V＝${V}，全文 ${toks.length} 個詞元。範例文字很短，所以比例偏高；但規律相同：n 每加 1，可能的前文就乘上 V 倍。`, `Vocabulary V = ${V}, ${toks.length} tokens in all. The sample text is short, so the shares are high, but the pattern holds: each extra token of context multiplies the possible contexts by V.`)}</div>`;
        return res;
      },
      why: r => tr(`前文一長，測試時遇到的幾乎都是<b>沒見過的前文</b>（n=3 時 ${pct(r.rows[2])}）——和 Q 表裡沒去過的格子一模一樣：計數表對它一無所知，只能退回更短的前文。這就是為什麼現代語言模型不用表格，而用神經網路把前文變成一串數字（向量），讓意思相近的前文得到相近的預測，和 DQN 取代 Q 表是同一個想法。
        訓練它的目標，則是第 1 階段水果分類的交叉熵 −log p(答案)，只是「類別」變成整個詞彙表，答案來自文字本身（和自編碼器一樣是自監督）。`,
        `With longer contexts, almost every test context is <b>one never seen before</b> (${pct(r.rows[2])} at n = 3) — exactly like unvisited cells in a Q-table: the count table knows nothing and must back off to shorter contexts. That is why modern language models replace the table with a neural network that turns the context into a vector, so similar contexts get similar predictions — the same move as DQN replacing the Q-table.
        The training objective is the stage-1 fruit cross-entropy −log p(answer), with the whole vocabulary as the classes and the answer taken from the text itself (self-supervised, like the autoencoder).`),
      carry: r => tr(`第 3 階段，用表格數前文：n=2 時 ${pct(r.rows[1])}、n=3 時 <b>${pct(r.rows[2])}</b> 的測試前文從沒見過。`, `In stage 3, counting contexts in a table: ${pct(r.rows[1])} of test contexts unseen at n = 2, <b>${pct(r.rows[2])}</b> at n = 3.`),
      next: ['下一站：親手做一個「預測下一個字」的模型，觀察 n 與溫度如何影響生成。', 'Next: build a next-token model yourself and see how n and temperature shape the output.']
    },
    nexttoken: {
      to: 'pref',
      q: ['預訓練只學「文字通常怎麼接」。如果我們希望它多說某種內容（例如更有幫助），Loss 裡有這個資訊嗎？', 'Pre-training only learns “how text usually continues”. If we want it to say more of something (e.g. be more helpful), is that anywhere in the loss?'],
      setup: ['不用跑實驗，看式子就知道：交叉熵 −log P(下一個字) 只在乎「原文接什麼」，完全沒有「人喜不喜歡」這一項。', 'No experiment needed: the cross-entropy −log P(next token) only cares what the text actually says next; there is no “do people like it” term.'],
      run: null,
      why: () => tr(`要改變模型的行為，必須加入新的訊號：<b>獎勵</b>。這正是第 1 階段強化學習的想法——道路探索最大化「總獎勵」，偏好回饋則讓人類比較兩個回答，學出一個獎勵分數 r，再把模型往高分的方向推：p(w) ∝ p₀(w)·exp(β·r(w))。這個式子剛好是「最大化 E[r] − (1/β)·KL(p‖p₀)」的解：β 越大越聽獎勵的話，越小越接近原本的模型。`,
        `To change behaviour we need a new signal: <b>reward</b>. That is the stage-1 reinforcement-learning idea returning — the road agent maximised total reward; preference feedback has people compare two answers, learns a reward score r, and pushes the model toward high reward: p(w) ∝ p₀(w)·exp(β·r(w)). That formula is exactly the solution of “maximise E[r] − (1/β)·KL(p‖p₀)”: larger β follows the reward more, smaller β stays closer to the original model.`),
      carry: () => tr('第 4 階段，預訓練的 Loss 只看「原文接什麼」，沒有「人喜不喜歡」——需要獎勵訊號。', 'In stage 4, the pre-training loss only sees what the text says next, not what people prefer — a reward signal is needed.'),
      next: ['下一站：偏好回饋（RLHF 的概念），把強化學習的獎勵接回語言模型。', 'Next: preference feedback (the RLHF idea), plugging rewards back into the language model.']
    }
  };
  // which bridges feed each lab (shown at the top of that lab)
  const FEEDS = { umbrella: ['fruit'], mlp: ['fruit', 'umbrella'], ae: ['cluster'], dqn: ['road'], nexttoken: ['dqn', 'fruit'], pref: ['nexttoken', 'road'] };
  MFA.BRIDGES = BRIDGES;

  function stats(items) { return `<div class="stats">${items.map(([k, n]) => `<div class="stat"><div class="k">${k}</div><div class="n">${n}</div></div>`).join('')}</div>`; }
  const labName = id => MFA.labs[id] ? L(MFA.labs[id].title) : id;

  function loopHtml(id) {
    const lp = LOOP[id]; if (!lp) return '';
    return `<div class="loop">${SLOTS.map(([k, nm], i) => { const v = lp[k]; const fr = lp.fresh.includes(k);
      return `<div class="lp-s ${fr ? 'fresh' : ''}"><span class="lp-k">${i + 1}. ${esc(L(nm))}${fr ? `<em>${tr('新', 'new')}</em>` : ''}</span><span class="lp-v">${esc(L([v[0], v[1]]))}</span>${v[2] ? `<code>${esc(L(v[2]))}</code>` : ''}</div>`; }).join('')}</div>`;
  }
  function feedHtml(id) {
    const feeds = FEEDS[id]; if (!feeds) return '';
    const R = store();
    return `<div class="thr-from"><b>${tr('為什麼需要這一站？', 'Why this lab?')}</b><ul>${feeds.map(f => {
      const b = BRIDGES[f]; const r = R[f];
      if (b.run === null) return `<li>${b.carry()}</li>`;
      return r ? `<li>${b.carry(r)} <a href="#${f}" class="small">${tr('回去看', 'see')} ›</a></li>`
        : `<li class="todo">${esc(L(b.q))} <a href="#${f}">${tr(`先到「${labName(f)}」跑極限實驗`, `Run the limit experiment in “${labName(f)}” first`)} ›</a></li>`;
    }).join('')}</ul></div>`;
  }
  function bridgeHtml(id) {
    const b = BRIDGES[id]; if (!b) return '';
    const R = store()[id];
    return `<div class="thr-limit"><b>${tr('這一站的極限', 'Where this lab hits a wall')}</b>
      <div class="thr-q">${esc(L(b.q))}</div><div class="small">${esc(L(b.setup))}</div>
      ${b.run ? `<div class="btns"><button class="btn dark" id="thr-run">${MFA.icon('play', 16)}${R ? tr('再跑一次', 'Run again') : tr('實際跑跑看', 'Run it')}</button></div><div id="thr-out"></div>` : ''}
      <div id="thr-why" class="explain-box" ${b.run && !R ? 'hidden' : ''}>${b.run ? (R ? b.why(R) : '') : b.why()}</div>
      <a class="next-card st${MFA.labs[b.to] ? MFA.labs[b.to].stage : ''}" href="#${b.to}" id="thr-next" ${b.run && !R ? 'hidden' : ''}><span class="nc-t">${esc(labName(b.to))}</span><span class="nc-w">${esc(L(b.next))}</span><span class="nc-s"><span></span><b>${MFA.icon('arrow', 16)}</b></span></a></div>`;
  }
  function card(id) {
    if (!LOOP[id] && !BRIDGES[id]) return '';
    const lp = LOOP[id];
    return `<div class="card thread" id="thread-card"><span class="sec-label">${tr('主線：每個實驗都是同一個學習迴圈', 'The thread: every lab is the same learning loop')}</span>
      ${feedHtml(id)}
      ${lp ? loopHtml(id) + `<div class="small">${lp.from ? tr(`標「新」的是和「${labName(lp.from)}」不同的部分，其他沒有變。`, `“new” marks what differs from “${labName(lp.from)}”; the rest is unchanged.`) : tr('之後每一站都是這五個部分，只換掉其中幾個。', 'Every later lab has these same five parts, with only some swapped out.')} <a href="#thread">${tr('看完整主線', 'See the whole thread')} ›</a></div>` : ''}
      ${bridgeHtml(id)}</div>`;
  }

  // insert after each lab render: above the lab grid (the loop) — the limit experiment goes at the end
  const _enh = MFA.enhance;
  MFA.enhance = function (main, lab) {
    _enh.apply(this, arguments);
    if (!lab || (!LOOP[lab.id] && !BRIDGES[lab.id])) return;
    const html = card(lab.id); const wrap = document.createElement('div'); wrap.innerHTML = html; const el = wrap.firstElementChild;
    const grid = $('.lab-grid', main); if (grid) grid.parentNode.insertBefore(el, grid); else main.appendChild(el);
    bind(lab.id);
  };
  function bind(id) {
    const b = BRIDGES[id]; const btn = $('#thr-run'); if (!b || !btn) return;
    const R = store()[id]; if (R && b.run) { try { b.run($('#thr-out')); } catch (e) { console.error(e); } }
    btn.onclick = () => {
      btn.disabled = true; const out = $('#thr-out'); out.innerHTML = `<div class="small">${tr('計算中…', 'Running…')}</div>`;
      const timer = setTimeout(() => {
        try {
          const res = b.run(out); save(id, res);
          const w = $('#thr-why'); w.innerHTML = b.why(res); w.hidden = false; $('#thr-next').hidden = false;
          btn.innerHTML = MFA.icon('play', 16) + tr('再跑一次', 'Run again'); MFA.logEvent && MFA.logEvent(id, 'bridge');
        } catch (e) { console.error(e); out.innerHTML = `<div class="small">${tr('執行失敗，請重新整理後再試。', 'Something went wrong — reload and try again.')}</div>`; }
        btn.disabled = false;
      }, 30);
      MFA.onCleanup(() => clearTimeout(timer));
    };
  }

  // ---------- the whole-thread page ----------
  const PATHS = [
    { name: ['有答案的學習 → 深度學習 → 語言模型', 'Learning with answers → deep learning → language models'], ids: ['fruit', 'umbrella', 'mlp', 'nexttoken'],
      idea: ['同一個交叉熵 −log p(答案)，模型從一條直線，變成神經元、多層網路，最後類別變成整個詞彙表。', 'The same cross-entropy −log p(answer); the model grows from a line to a neuron, to many layers, and finally the classes become the whole vocabulary.'] },
    { name: ['沒有答案 → 自己學特徵 → 自監督', 'No answers → learn your own features → self-supervision'], ids: ['cluster', 'ae', 'nexttoken'],
      idea: ['沒有標籤時，K-means 依賴人挑的欄位；自編碼器用「重建自己」當答案學特徵；語言模型用「下一個字」當答案——都是讓資料自己提供答案。', 'Without labels, K-means depends on hand-picked columns; the autoencoder uses “rebuild yourself” as the answer; language models use “the next token” — the data supplies its own answers.'] },
    { name: ['獎勵 → 用網路估計價值 → 人類偏好', 'Rewards → networks estimate value → human preferences'], ids: ['road', 'dqn', 'pref'],
      idea: ['Q 表記不住沒見過的狀態，DQN 用共用參數的網路取代它；最後，人類的偏好成為語言模型的獎勵。', 'The Q-table cannot handle unseen states, so DQN replaces it with a shared-parameter network; finally, human preferences become the language model’s reward.'] }
  ];
  MFA.pages.thread = function (main) {
    const R = store(); const ids = Object.keys(LOOP);
    main.innerHTML = `<div class="labhead"><div class="kicker">${tr('知識主線', 'The thread')}</div><h1>${tr('四個階段，是同一件事的四次升級', 'Four stages, four upgrades of one idea')}</h1>
      <div>${tr('每個實驗都有相同的五個部分：資料、模型、目標、更新規則、評估。每一站之所以存在，是因為上一站在某個地方失敗了——而那個失敗，你可以在網站上親手量出來。', 'Every lab has the same five parts: data, model, objective, update rule, evaluation. Each lab exists because the previous one fails somewhere — and you can measure that failure yourself on this site.')}</div></div>
      ${PATHS.map(p => `<div class="card"><span class="sec-label">${esc(L(p.name))}</span><div class="thr-path">${p.ids.map((id, i) => {
        const b = BRIDGES[id]; const r = R[id];
        return `<a href="#${id}" class="tp-node st${MFA.labs[id].stage}"><span class="k">STAGE 0${MFA.labs[id].stage}</span><b>${esc(L(MFA.labs[id].short || MFA.labs[id].title))}</b>${b && i < p.ids.length - 1 && b.to === p.ids[i + 1] ? `<span class="small">${r && b.run ? b.carry(r) : b.run === null ? b.carry() : tr('極限實驗：尚未執行', 'Limit experiment: not run yet')}</span>` : ''}</a>${i < p.ids.length - 1 ? `<span class="tp-arr">${MFA.icon('arrow', 18)}</span>` : ''}`; }).join('')}</div>
        <div class="small" style="margin-top:8px">${esc(L(p.idea))}</div></div>`).join('')}
      <div class="card"><span class="sec-label">${tr('同一個迴圈，逐站比較', 'One loop, lab by lab')}</span>
        <div class="scroll-x"><table class="t thr-tab"><tr><th></th>${SLOTS.map(([, nm]) => `<th>${esc(L(nm))}</th>`).join('')}</tr>
        ${ids.map(id => `<tr><td><a href="#${id}"><b>${esc(L(MFA.labs[id].short || MFA.labs[id].title))}</b></a><div class="small">STAGE 0${MFA.labs[id].stage}</div></td>${SLOTS.map(([k]) => { const v = LOOP[id][k]; return `<td class="${LOOP[id].fresh.includes(k) ? 'fresh' : ''}">${esc(L([v[0], v[1]]))}${v[2] ? `<code>${esc(L(v[2]))}</code>` : ''}</td>`; }).join('')}</tr>`).join('')}</table></div>
        <div class="small">${tr('有底色的格子＝和它接續的上一站不同的部分。', 'Shaded cells = parts that differ from the lab each one continues from.')}</div></div>`;
  };
})();
