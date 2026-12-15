/* Stage 1 · Reinforcement learning — road exploration (tabular Q-learning on an editable grid) */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;
  const ID = 'road';
  const W = 6, H = 6;
  // 0 road, 1 wall, 2 trap, 3 goal
  const DEFAULT = [
    0, 0, 0, 0, 0, 0,
    0, 1, 1, 0, 2, 0,
    0, 0, 0, 0, 1, 0,
    2, 1, 0, 1, 0, 0,
    0, 0, 0, 2, 0, 1,
    0, 1, 0, 0, 0, 3];
  MFA.ROAD_DEFAULT = { w: W, h: H, cells: DEFAULT, start: [0, 0] };
  function S() {
    const s = MFA.store[ID] = MFA.store[ID] || {};
    if (!s.p) {
      s.p = { alpha: 0.5, gamma: 0.9, eps: 0.2, episodes: 200, goal: 10, trap: -10, step: -0.1, seed: 1 };
      s.cells = DEFAULT.slice(); s.start = [0, 0]; s.runs = []; s.tool = 'inspect'; s.sel = null; resetQ(s);
      MFA.restore(ID, s, ['cells', 'start']);
    }
    return s;
  }
  function resetQ(s) { s.Q = Array.from({ length: W * H }, () => [0, 0, 0, 0]); s.epRet = []; s.epLen = []; s.epGoal = []; s.path = null; s.agent = null; s.trained = 0; }
  const env = s => new ML.Grid(W, H, s.cells, s.start, { goal: s.p.goal, trap: s.p.trap, step: s.p.step });
  function argmaxRand(q, r) { const m = Math.max(...q); const idx = q.map((v, i) => v === m ? i : -1).filter(i => i >= 0); return idx[Math.floor(r() * idx.length)]; }
  function episode(s, e, r, trace) {
    let st = e.reset(), ret = 0, len = 0, kind = 'timeout';
    for (let t = 0; t < 100; t++) {
      const a = r() < s.p.eps ? Math.floor(r() * 4) : argmaxRand(s.Q[st], r);
      const o = e.step(st, a);
      const target = o.r + (o.done ? 0 : s.p.gamma * Math.max(...s.Q[o.s]));
      s.Q[st][a] += s.p.alpha * (target - s.Q[st][a]);
      ret += o.r; len++; st = o.s; if (trace) trace.push(st); if (o.done) { kind = o.kind; break; }
    }
    s.epRet.push(ret); s.epLen.push(len); s.epGoal.push(kind === 'goal' ? 1 : 0);
  }

  MFA.driveTrial = (cells, p, n, seed, Q) => {
    const s = { cells, p: { alpha: 0.5, gamma: 0.9, eps: 0.25, ...p }, start: [0, 0] };
    resetQ(s);
    if (Q) s.Q = Q.map(row=>row.slice());
    const world = env(s), rand = ML.rng(seed);
    const trace = [world.reset()];
    for (let i = 0; i < n; i++) episode(s, world, rand, i === n-1 ? trace : null);
    return { Q:s.Q, trace:{path:trace,ret:s.epRet.at(-1),kind:cells[trace.at(-1)]===2?'trap':s.epGoal.at(-1)?'goal':'timeout',reached:!!s.epGoal.at(-1)}, route: ML.greedyRollout(world, x => s.Q[x], 40) };
  };
  function drawGrid() {
    const s = S(); const el = $('#rd-grid'); if (!el) return;
    const maxAbs = Math.max(1e-6, ...s.Q.map(q => Math.abs(Math.max(...q))));
    const pathSet = new Set(s.path || []);
    el.style.gridTemplateColumns = `repeat(${W},1fr)`;
    el.innerHTML = s.cells.map((c, i) => {
      const x = i % W, y = Math.floor(i / W); const q = s.Q[i]; const m = Math.max(...q); const touched = q.some(v => v !== 0);
      const cls = ['c', c === 1 ? 'wall' : c === 2 ? 'trap' : c === 3 ? 'goal' : '', (x === s.start[0] && y === s.start[1]) ? 'start' : '', pathSet.has(i) ? 'path' : '', s.sel === i ? 'sel' : ''].join(' ');
      const bg = c === 0 && touched ? `background:${m >= 0 ? MFA.hexA('#287A6A', 0.12 + 0.5 * m / maxAbs) : MFA.hexA('#B91C1C', 0.08 + 0.35 * Math.min(1, -m / maxAbs))}` : '';
      let inner = c === 1 ? '🧱' : c === 2 ? '🕳️' : c === 3 ? '🏁' : '';
      if (c === 0 && touched) inner = `<span class="arr">${ML.ARROWS[ML.argmax(q)]}</span><span class="qv">${fmt(m, 1)}</span>`;
      if (x === s.start[0] && y === s.start[1] && !s.agent) inner += '<span class="ag" style="opacity:.5">🚗</span>';
      if (s.agent === i) inner += '<span class="ag">🚗</span>';
      return `<div class="${cls}" style="${bg}" data-i="${i}">${inner}</div>`;
    }).join('');
    $$('.c', el).forEach(d => d.onclick = () => cellClick(+d.dataset.i));
  }
  function cellClick(i) {
    const s = S(); const x = i % W, y = Math.floor(i / W);
    if (s.tool === 'inspect') { s.sel = i; drawGrid(); inspect(); return; }
    if (s.tool === 'start') { if (s.cells[i] !== 0) return; s.start = [x, y]; }
    else { if (x === s.start[0] && y === s.start[1]) return MFA.toast(tr('起點不能改', 'Cannot change the start')); s.cells[i] = { road: 0, wall: 1, trap: 2, goal: 3 }[s.tool]; }
    resetQ(s); s.flow.mark('control'); refresh();
  }
  function inspect() {
    const s = S(); const el = $('#rd-insp'); if (!el) return;
    if (s.sel == null) { el.innerHTML = `<div class="small">${tr('選「🔍 查看」工具後點任一格，看這一格四個方向的 Q 值（行動價值）。', 'With the 🔍 Inspect tool, tap a cell to see the Q-values (action values) of its four moves.')}</div>`; return; }
    const q = s.Q[s.sel]; const b = ML.argmax(q);
    el.innerHTML = `<b>${tr('格子', 'Cell')} (${s.sel % W}, ${Math.floor(s.sel / W)})</b>
      <table class="t"><tr><th>${tr('行動', 'Action')}</th><th>Q</th></tr>${q.map((v, a) => `<tr style="${a === b && q.some(z => z) ? 'font-weight:800' : ''}"><td>${ML.ARROWS[a]} ${[tr('上', 'up'), tr('右', 'right'), tr('下', 'down'), tr('左', 'left')][a]}</td><td class="mono ${v >= 0 ? 'pos' : 'neg'}">${fmt(v, 3)}</td></tr>`).join('')}</table>
      <div class="small">${tr('Q 值＝「在這格做這個動作，之後預期能拿到的總獎勵」。車子會選 Q 值最大的方向。', 'Q = expected total future reward for taking that action here. The car picks the largest.')}</div>`;
  }
  function charts() {
    const s = S(); const n = s.epRet.length; const k = 20;
    const smooth = s.epRet.map((_, i) => ML.mean(s.epRet.slice(Math.max(0, i - k + 1), i + 1)));
    const succ = s.epGoal.map((_, i) => ML.mean(s.epGoal.slice(Math.max(0, i - k + 1), i + 1)));
    MFA.lineChart($('#rd-ret'), [{ data: s.epRet, color: '#E7E5E4' }, { data: smooth, color: '#C2410C', label: tr('每回合總獎勵（平滑）', 'Return per episode (smoothed)') }], { xLabel: tr('回合', 'episode') });
    $('#rd-stats').innerHTML = `
      <div class="stat"><div class="k">${tr('已訓練回合', 'Episodes')}</div><div class="n">${n}</div></div>
      <div class="stat"><div class="k">${tr('近 20 回合抵達率', 'Reach rate (last 20)')}</div><div class="n">${n ? pct(succ[n - 1]) : '–'}</div></div>
      <div class="stat"><div class="k">${tr('近 20 回合平均步數', 'Avg steps (last 20)')}</div><div class="n">${n ? fmt(ML.mean(s.epLen.slice(-20)), 1) : '–'}</div></div>`;
  }
  function greedy(s) { return ML.greedyRollout(env(s), st => s.Q[st], 40); }
  function code() {
    const s = S(), p = s.p;
    s.cp.set([
      MFA.py('import numpy as np'),
      MFA.py(`env = GridRoad(map=my_map, goal=${p.goal}, trap=${p.trap}, step=${p.step})`, `環境與獎勵：到終點 ${p.goal}、掉進坑洞 ${p.trap}、每走一步 ${p.step}。獎勵設計決定 AI 想做什麼。`, `Environment & rewards: goal ${p.goal}, trap ${p.trap}, each step ${p.step}. Rewards define what the AI wants.`),
      MFA.py('Q = np.zeros((env.n_states, 4))   # 每格 × 上右下左', 'Q 表：每一格、每個方向一個數字，一開始全是 0（什麼都不懂）。', 'Q-table: one number per cell and direction, all 0 at first (knows nothing).'),
      MFA.py(`alpha, gamma, epsilon = ${p.alpha}, ${p.gamma}, ${p.eps}`, `alpha 學習率：新經驗佔多少；gamma 折扣：多重視未來；epsilon：隨機探索的機率。`, 'alpha: how much new experience counts; gamma: how much the future matters; epsilon: chance of exploring randomly.'),
      MFA.py(''),
      MFA.py(`for episode in range(${p.episodes}):`, `重複 ${p.episodes} 回合，每回合從起點出發。`, `Repeat ${p.episodes} episodes, each starting from the start cell.`),
      MFA.py('    s = env.reset()'),
      MFA.py('    for t in range(100):'),
      MFA.py('        if np.random.rand() < epsilon:  a = np.random.randint(4)  # 探索', '探索：偶爾亂走，才可能發現更好的路。', 'Explore: sometimes move randomly to discover better routes.'),
      MFA.py('        else:                           a = np.argmax(Q[s])       # 利用', '利用：走目前認為最好的方向。', 'Exploit: take the currently best-looking move.'),
      MFA.py('        s2, r, done = env.step(a)'),
      MFA.py('        target = r + (0 if done else gamma * Q[s2].max())', '目標值＝這步拿到的獎勵 + 折扣後的「下一格最好的未來」。', 'Target = reward now + discounted best future from the next cell.'),
      MFA.py('        Q[s, a] += alpha * (target - Q[s, a])', 'Q-learning 核心：把舊的估計往目標值拉近一點。', 'Core of Q-learning: pull the old estimate toward the target.'),
      MFA.py('        s = s2'),
      MFA.py('        if done: break'),
      MFA.py(''),
      MFA.py('policy = Q.argmax(axis=1)   # 每格最好的方向（圖上的箭頭）', '訓練完的「策略」：每格選 Q 最大的方向，也就是格子裡的箭頭。', 'The learned policy: the best direction in each cell — the arrows on the grid.')
    ]);
  }
  function hints() {
    const s = S(); const h = []; const n = s.epRet.length;
    if (!n) h.push(['按「▶ 訓練」讓車子自己嘗試。剛開始它會亂走，慢慢學會避開坑洞。', 'Press ▶ Train. The car wanders at first, then learns to avoid traps.']);
    if (n) {
      const g = greedy(s);
      if (!g.reached) h.push(['目前的策略還到不了終點：試著增加訓練回合，或提高探索率 epsilon。', 'The current policy does not reach the goal yet: train more episodes or raise epsilon.']);
      if (s.p.eps === 0) h.push(['epsilon = 0 時完全不探索，可能永遠找不到更好的路。', 'With epsilon = 0 there is no exploration; it may never find a better route.']);
      if (s.p.gamma < 0.5) h.push(['gamma 很小時，AI 幾乎只在乎眼前，遠方終點的獎勵傳不回來。', 'Small gamma makes the AI short-sighted; the distant goal reward barely propagates.']);
      if (s.p.step >= 0 && g.reached) h.push(['每步沒有懲罰時，繞遠路也不吃虧，路徑可能變長。', 'With no step penalty, detours cost nothing and paths may get longer.']);
    }
    if (!s.cells.includes(3)) h.push(['地圖上沒有終點 🏁，AI 沒有目標可以學！', 'There is no goal 🏁 on the map — nothing to learn toward!']);
    MFA.setHints(ID, h);
  }
  function history() {
    const el = $('#rd-hist'); if (!el) return;
    MFA.renderHistory(el, ID, S().runs, [{ k: 'episodes', label: ['回合', 'Episodes'] }, { k: 'alpha', label: ['α'] }, { k: 'gamma', label: ['γ'] }, { k: 'eps', label: ['ε'] }, { k: 'step', label: ['每步', 'Step r'] }, { k: 'trap', label: ['坑洞', 'Trap r'] },
      { k: 'reached', m: 1, label: ['抵達', 'Reached'], f: v => v ? '✅' : '❌' }, { k: 'greedyRet', m: 1, label: ['策略總獎勵', 'Policy return'], f: v => fmt(v, 1) }, { k: 'pathLen', m: 1, label: ['步數', 'Steps'] }]);
  }
  function refresh() { drawGrid(); charts(); inspect(); hints(); }
  let anim = null, walker = null;
  function train() {
    const s = S(); if (anim) return; stopWalk();
    resetQ(s); const e = env(s); const r = ML.rng(s.p.seed * 31 + Date.now() % 1000);
    const E = s.p.episodes; const per = Math.max(1, Math.ceil(E / 50));
    $('#rd-train').disabled = true;
    const tick = () => {
      for (let k = 0; k < per && s.epRet.length < E; k++) episode(s, e, r);
      drawGrid(); charts(); MFA.busy('#rd-train', s.epRet.length / E);
      if (s.epRet.length < E) anim = requestAnimationFrame(tick);
      else {
        anim = null; MFA.busy('#rd-train', null);
        const g = greedy(s); s.path = g.path;
        s.runs.push({ id: s.runs.length + 1, params: { ...s.p, map: s.cells.join('') }, metrics: { reached: g.reached ? 1 : 0, greedyRet: g.ret, pathLen: g.reached ? g.path.length - 1 : '–' }, curve: MFA.down(MFA.smooth(s.epRet, 20)), curveName: ['每回合總獎勵', 'Return per episode'] });
        s.flow.mark('train'); history(); s.inqObj.update(); refresh();
      }
    };
    anim = requestAnimationFrame(tick);
  }
  function walk() {
    const s = S(); stopWalk(); const g = greedy(s); let i = 0; s.path = [];
    walker = setInterval(() => { s.agent = g.path[i]; s.path.push(g.path[i]); drawGrid(); i++; if (i >= g.path.length) { stopWalk(false); MFA.toast(g.reached ? tr('🏁 抵達終點！', '🏁 Reached the goal!') : g.kind === 'trap' ? tr('🕳️ 掉進坑洞了', '🕳️ Fell into a trap') : tr('⌛ 迷路了', '⌛ Got lost')); } }, 260);
  }
  function stopWalk(clear = true) { if (walker) clearInterval(walker); walker = null; if (clear) { S().agent = null; } }

  const lab = {
    id: ID, stage: 1, icon: '🚗', title: ['道路探索（強化學習）', 'Road exploration (reinforcement)'], short: ['道路探索', 'Road'],
    intro: ['沒有答案，只有「獎勵」。小車透過一次次嘗試，學會從起點走到終點 🏁 並避開坑洞 🕳️。你可以改地圖、獎勵和學習參數。', 'No answers — only rewards. Through trial and error the car learns to reach 🏁 and avoid 🕳️. Edit the map, rewards and learning settings.'],
    render(main) {
      const s = S(); s.flow = new MFA.Flow(ID); s.cp = s.cp || new MFA.CodePanel(ID);
      const qs = [
        { id: 'ep', text: ['訓練回合變多時，學到的策略總獎勵會？', 'With more training episodes, what happens to the learned policy\'s return?'], var: 'episodes', varName: ['訓練回合', 'episodes'], metric: 'greedyRet', metricName: ['策略總獎勵', 'policy return'], tol: 0.05, fmtMetric: v => fmt(v, 1),
          why: ['每一回合都讓獎勵資訊從終點往回傳一點（更新 Q 值），回合太少時遠處的格子還「不知道」終點在哪。經驗足夠後，策略會穩定找到短又安全的路。若回合原本就夠，結果可能不變。', 'Each episode propagates reward information back from the goal a bit further. With few episodes, distant cells do not yet “know” where the goal is. Once there is enough experience the policy reliably finds a short, safe path; if you already had enough, it may stay the same.'] },
        { id: 'gamma', text: ['折扣因子 γ 變大（更重視未來）時，策略總獎勵會？', 'With a larger discount γ (valuing the future more), what happens to the policy return?'], var: 'gamma', varName: ['折扣因子 γ', 'discount γ'], metric: 'greedyRet', metricName: ['策略總獎勵', 'policy return'], tol: 0.05, fmtMetric: v => fmt(v, 1),
          why: ['γ 決定「未來的獎勵值多少」。γ 很小時，10 步外的終點獎勵被打折到幾乎看不見，車子缺乏方向；γ 接近 1 時，遠方的目標也能影響現在的選擇。', 'γ sets how much future rewards are worth. With small γ, a goal 10 steps away is discounted to almost nothing and the car lacks direction; with γ near 1, distant goals shape current choices.'] },
        { id: 'eps', text: ['探索率 ε 從 0 調高到 0.2 時，策略總獎勵會？', 'Raising exploration ε from 0 to 0.2: what happens to the policy return?'], var: 'eps', varName: ['探索率 ε', 'exploration ε'], metric: 'greedyRet', metricName: ['策略總獎勵', 'policy return'], tol: 0.05, fmtMetric: v => fmt(v, 1),
          why: ['完全不探索（ε = 0）時，AI 只會重複目前覺得最好的路，可能一直卡在次佳路線甚至找不到終點；適度探索才能發現更好的路。但探索太多也會浪費時間。這就是「探索與利用」的取捨。', 'With no exploration (ε = 0) the AI repeats what currently looks best and may get stuck on a worse route or never find the goal; some exploration discovers better paths. Too much wastes time — the exploration–exploitation trade-off.'] }
      ];
      s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
      const tools = [['inspect', ['🔍 查看', '🔍 Inspect']], ['road', ['⬜ 道路', '⬜ Road']], ['wall', ['🧱 牆', '🧱 Wall']], ['trap', ['🕳️ 坑洞', '🕳️ Trap']], ['goal', ['🏁 終點', '🏁 Goal']], ['start', ['🚗 起點', '🚗 Start']]];
      main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
      <div class="grid lab-grid wide"><div>
        ${s.inqObj.html()}
        <div class="card"><span class="sec-label">${tr('控制變因：獎勵', 'Settings: rewards')}</span>
          ${MFA.slider('rd-goal', tr('抵達終點獎勵', 'Goal reward'), 1, 20, 1, s.p.goal)}
          ${MFA.slider('rd-trap', tr('掉進坑洞', 'Trap reward'), -20, 0, 1, s.p.trap)}
          ${MFA.slider('rd-step', tr('每走一步', 'Per-step reward'), -1, 0, 0.05, s.p.step)}
          <span class="sec-label">${tr('學習參數', 'Learning')}</span>
          ${MFA.slider('rd-ep', tr('訓練回合', 'Episodes'), 10, 1000, 10, s.p.episodes)}
          ${MFA.slider('rd-a', tr('學習率 α', 'Learning rate α'), 0.05, 1, 0.05, s.p.alpha)}
          ${MFA.slider('rd-g', tr('折扣因子 γ', 'Discount γ'), 0, 0.99, 0.01, s.p.gamma)}
          ${MFA.slider('rd-e', tr('探索率 ε', 'Exploration ε'), 0, 1, 0.05, s.p.eps)}
          <div class="btns"><button class="btn go" id="rd-train">▶ ${tr('訓練', 'Train')}</button><button class="btn dark" id="rd-walk">🚗 ${tr('照策略走一次', 'Drive the policy')}</button><button class="btn sm" id="rd-reset">↺ ${tr('清空 Q 表', 'Reset Q')}</button></div>
        </div></div>
        <div>
          <div class="card"><span class="sec-label">${tr('環境與策略', 'Environment & policy')}</span>
            <div class="ctl"><div class="lbl">${tr('點選工具後點格子編輯地圖', 'Pick a tool, then tap cells to edit')}</div>${MFA.seg('rd-tool', tools, s.tool)}</div>
            <div class="gw" id="rd-grid" style="max-width:460px;margin:0 auto"></div>
            <div class="small" style="margin-top:6px">${tr('箭頭＝該格最好的方向；數字＝最大 Q 值；綠色越深＝越接近好結果。', 'Arrow = best direction; number = max Q; deeper green = closer to a good outcome.')}</div>
            <div class="stats" id="rd-stats"></div></div>
          <div class="card"><span class="sec-label">${tr('透明化：Q 值', 'Transparent: Q-values')}</span><div id="rd-insp"></div></div>
          <div class="card"><span class="sec-label">${tr('學習曲線', 'Learning curve')}</span><canvas id="rd-ret"></canvas></div>
          <div class="card"><span class="sec-label">${tr('比較：歷次紀錄', 'Compare: run history')}</span><div id="rd-hist"></div></div>
        </div>
        <div>${s.cp.html()}${MFA.hintHtml(ID)}</div></div>`;
      s.inqObj.bind(main); s.flow.paint();
      const ch = (k) => (v, f) => { s.p[k] = v; if (f) { s.flow.mark('control'); code(); hints(); } };
      MFA.bindSlider(main, 'rd-goal', null, ch('goal')); MFA.bindSlider(main, 'rd-trap', null, ch('trap')); MFA.bindSlider(main, 'rd-step', null, ch('step'));
      MFA.bindSlider(main, 'rd-ep', null, ch('episodes')); MFA.bindSlider(main, 'rd-a', null, ch('alpha')); MFA.bindSlider(main, 'rd-g', null, ch('gamma')); MFA.bindSlider(main, 'rd-e', null, ch('eps'));
      MFA.bindSeg(main, 'rd-tool', v => { s.tool = v; });
      $('#rd-train').onclick = train; $('#rd-walk').onclick = walk;
      $('#rd-reset').onclick = () => { resetQ(s); refresh(); };
      MFA.onCleanup(() => { if (anim) cancelAnimationFrame(anim); anim = null; stopWalk(); });
      refresh(); code(); history();
    },
    redraw() { },
    context() { const s = S(); const g = s.epRet.length ? greedy(s) : null; return `Lab: road exploration (tabular Q-learning, 6x6 grid). Settings: ${JSON.stringify(s.p)}. Episodes trained: ${s.epRet.length}. Greedy policy reaches goal: ${g ? g.reached : 'not trained'}.`; }
  };
  MFA.labs[ID] = lab;
})();
