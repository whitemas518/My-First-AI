/* AI Driving School (V2): watch every practice trip live (trip 1 → 2 → 3 …), Q-values carried over;
   practice vs frozen test; the map changes only when the learner asks for a new one. */
(function () {
  const { tr: t, L, esc, pct, $, $$ } = MFA;
  const W = 6, H = 6, START = 0, GOAL = 35, PRACTICE_MAX = 100, TEST_MAX = 40;
  const P = { alpha: 0.5, gamma: 0.9, eps: 0.25 };
  const DELAY = { slow: 420, normal: 140, fast: 35, skim: 0 };
  const passable = (cells, i) => cells[i] === 0 || cells[i] === 3;
  function reachable(cells) {
    const seen = new Set([START]), q = [START];
    while (q.length) { const s = q.shift(); if (s === GOAL) return true; const x = s % W, y = Math.floor(s / W);
      for (const [dx, dy] of ML.ACTIONS) { const nx = x + dx, ny = y + dy, n = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(n) || !passable(cells, n)) continue; seen.add(n); q.push(n); } }
    return false;
  }
  // same size, same start and finish; new walls and traps; always at least one safe route; clearly different from the old map
  function newMap(old, seed) {
    const r = ML.rng(seed);
    for (let k = 0; k < 500; k++) {
      const c = Array(W * H).fill(0); c[GOAL] = 3;
      const free = [...Array(W * H).keys()].filter(i => i !== START && i !== GOAL && i !== 1 && i !== W);
      ML.shuffle(free, r); free.slice(0, 7 + Math.floor(r() * 3)).forEach(i => c[i] = 1); free.slice(10, 13 + Math.floor(r() * 2)).forEach(i => c[i] = 2);
      const diff = c.filter((v, i) => v !== old[i]).length;
      if (reachable(c) && diff >= 6) return c;
    }
    return old.slice();
  }
  const argmaxRand = (q, r) => { const m = Math.max(...q); const idx = q.map((v, i) => v === m ? i : -1).filter(i => i >= 0); return idx[Math.floor(r() * idx.length)]; };

  MFA.gameDriving = function (b, s, update, save) {
    s.cells ??= MFA.ROAD_DEFAULT.cells.slice(); s.goal ??= 10; s.trap ??= -10; s.step ??= -0.1;
    s.mapId ??= 'A'; s.trips ??= []; s.tests ??= []; s.oldMaps ??= []; s.batch ??= 10; s.pace = DELAY[s.pace] != null ? s.pace : 'normal';
    if (!Array.isArray(s.Q) || s.Q.length !== W * H) s.Q = Array.from({ length: W * H }, () => [0, 0, 0, 0]);
    s.rseed ??= 1;
    const rw = { goal: s.goal, trap: s.trap, step: s.step };
    const env = () => new ML.Grid(W, H, s.cells, [0, 0], rw);
    let token = 0, paused = false, mode = 'idle', view = null, car = START, path = [START], showQ = false, exploring = false;

    const sum = r => r.kind === 'goal' ? t('抵達終點', 'Reached the finish') : r.kind === 'trap' ? t('掉進坑洞', 'Fell into a trap') : t('步數用完', 'Ran out of steps');
    b.innerHTML = `<div class="objective"><strong>${t('先在同一張地圖上反覆練習，再用「看看目前學會的路線」測驗：40 步內避開陷阱到達終點就過關。', 'Practise on the same map, then use “Show the learned route” as the test: reach the finish in 40 steps without a trap to pass.')}</strong><b id="g-count" role="status"></b></div>
      <div class="drive-layout dv"><div><div class="dv-head"><span id="dv-mode" class="ff-phase"></span><span id="dv-explore" class="dv-explore" hidden>${t('🔀 正在嘗試新走法', '🔀 Trying a new move')}</span></div>
        <div class="road-game" id="dv-grid"></div><div id="g-q" class="small"></div></div>
      <div><div id="dv-info" class="dv-info"></div>
        <div class="btns"><button class="btn go" id="dv-practice"></button><button class="btn" id="dv-pause">${t('暫停', 'Pause')}</button><button class="btn" id="dv-test">${t('看看目前學會的路線', 'Show the learned route')}</button></div>
        <div class="g-fields"><label>${t('這次練幾趟', 'Trips this time')}<select id="dv-batch">${[5, 10, 30, 100].map(n => `<option ${n === s.batch ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label>${t('速度', 'Speed')}<select id="dv-pace">${Object.keys(DELAY).map(k => `<option value="${k}" ${k === s.pace ? 'selected' : ''}>${{ slow: t('慢速（看清每一步）', 'Slow (every step)'), normal: t('正常', 'Normal'), fast: t('快速', 'Fast'), skim: t('略看（只畫每趟結果）', 'Skim (results only)') }[k]}</option>`).join('')}</select></label></div>
        <div class="small">${t('加速只改變播放節奏，學習率和探索設定都不變。', 'Speed changes only the pace; learning rate and exploration stay the same.')}</div>
        <div id="dv-trips"></div>
        <div class="btns dv-map"><button class="btn" id="dv-newmap">🗺️ ${t('重新生成地圖', 'New map')}</button><span class="small" id="dv-mapid"></span></div>
        <div id="dv-old"></div>
        <p class="small">${t('點小車看四個方向的估值。點其他格可切換道路、路障與坑洞；改地圖或獎懲會開始新的訓練。', 'Tap the car for its four direction values. Tap other tiles to cycle road, wall and trap; editing the map or rewards starts new training.')}</p>
        <div class="g-fields three">${[['goal', t('終點', 'Finish'), [2, 10, 20]], ['trap', t('陷阱', 'Trap'), [-1, -5, -10]], ['step', t('每步', 'Step'), [0, -0.1, -1]]].map(([k, l, v]) => `<label>${l}<select data-rw="${k}">${v.map(x => `<option ${x === s[k] ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`).join('')}</div>
      </div></div>
      <details><summary>${t('看看 AI 怎麼判斷', 'See how AI decides')}</summary><p>${t('練習時，小車大部分時間選估值最高的方向，但有 25% 的機會隨機轉向（探索），所以偶爾會退步。每走一步就用「獎勵＋下一格的最好估值」更新這一格的估值（Q-learning）。測驗時凍結估值、關閉探索，每步都選最高的方向。', 'In practice the car usually takes the highest-valued move but turns randomly 25% of the time (exploration), so it sometimes gets worse. After every step it updates that cell’s value with reward + best value of the next cell (Q-learning). The test freezes the values, turns exploration off, and always takes the best move.')}</p></details>
      <button class="btn" id="g-compare">${t('進階 · 同場比較 Q-learning 與 DQN', 'Advanced · Race Q-learning vs DQN')}</button>
      <p id="drive-status" role="status">${s.comparison ? s.comparison.map((r, i) => ['Q-learning', 'DQN'][i] + ' · ' + sum(r) + ' · ' + (r.path.length - 1) + t(' 步', ' steps')).join('<br>') : ''}</p>`;

    function grid() {
      const vis = new Set(path);
      $('#dv-grid').innerHTML = s.cells.map((v, i) => `<button type="button" data-cell="${i}" class="tile-${v} ${vis.has(i) && i !== car ? 'visited' : ''} ${i === car ? 'car' : ''}" aria-label="${i + 1}">${!i ? 'S' : ['·', '▦', '⚠', '🏁'][v]}</button>`).join('');
      $$('[data-cell]', b).forEach(el => el.onclick = () => cell(+el.dataset.cell));
      $('#g-q').textContent = showQ ? t('這一格的估值（越高越值得走）：', 'Values here (higher is better): ') + s.Q[car].map((v, i) => '↑→↓←'[i] + v.toFixed(2)).join('  ') : '';
    }
    function info() {
      const n = s.trips.length, lt = s.tests.at(-1);
      const label = { idle: t('待命', 'Ready'), practice: t('練習中', 'Practising'), test: t('測驗中 · 凍結模型、不探索', 'Test · frozen model, no exploration'), replay: t('回放', 'Replay') }[mode];
      $('#dv-mode').innerHTML = `<b>${label}</b>${mode === 'practice' && s.pace === 'skim' ? ' · ' + t('略看模式：未逐步展示', 'Skim mode: steps not shown') : ''}`;
      $('#dv-info').innerHTML = `<div><b>${t('已訓練到第', 'Trained up to trip')} ${n} ${t('趟', '')}</b></div>
        <div>${view ? `${t('目前觀看', 'Viewing')}：${view.isTest ? t('測驗', 'test') + `（${t('練了', 'after')} ${view.after} ${t('趟後', 'trips')}）` : t('第', 'trip ') + view.n + t(' 趟', '')}${mode === 'replay' ? t('（回放）', ' (replay)') : ''} · ${t('步數', 'steps')} ${Math.max(0, path.length - 1)}${view.done ? ' · ' + sum(view) + ' · ' + t('總獎勵', 'return') + ' ' + view.ret.toFixed(1) : ''}` : t('按「開始練習」，小車會一趟一趟練，每趟結束自動回到起點。', 'Press “Start practice”: the car practises trip after trip and returns to the start after each one.')}</div>`;
      $('#g-count').textContent = lt ? (lt.reached ? t('✓ 測驗過關', '✓ Test passed') : t('測驗未過關', 'Test not passed')) + ` · ${t('練了', 'after')} ${lt.after} ${t('趟', 'trips')}` : t('尚未測驗', 'Not tested yet');
      $('#dv-mapid').textContent = t('地圖', 'Map') + ' ' + s.mapId;
      trips();
    }
    function trips() {
      if (!s.trips.length) { $('#dv-trips').innerHTML = ''; return; }
      const last = s.trips.slice(-60), off = s.trips.length - last.length;
      $('#dv-trips').innerHTML = `<div class="dv-tl"><span class="small">${t('每趟紀錄（點一下回放）', 'Every trip (tap to replay)')}${off ? ` · ${t('顯示最近 60 趟', 'last 60 shown')}` : ''}</span>
        <div class="dv-chips">${last.map((r, i) => `<button class="dv-c ${r.kind}" data-trip="${off + i}" title="${t('第', 'Trip ')}${r.n}${t(' 趟', '')} · ${sum(r)} · ${r.path.length - 1}${t(' 步', ' steps')}${r.skim ? ' · ' + t('略看', 'skimmed') : ''}">${r.n}</button>`).join('')}</div>
        ${s.tests.length ? `<div class="small">${t('測驗', 'Tests')}：${s.tests.map((r, i) => `<button class="dv-c t ${r.reached ? 'goal' : r.kind}" data-test="${i}">${t('練', '@')}${r.after}</button>`).join('')}</div>` : ''}</div>`;
      $$('[data-trip]', b).forEach(el => el.onclick = () => replay(s.trips[+el.dataset.trip]));
      $$('[data-test]', b).forEach(el => el.onclick = () => replay(s.tests[+el.dataset.test]));
      $$('#dv-trips button', b).forEach(el => el.disabled = mode === 'practice' || mode === 'test');
    }
    function old() {
      $('#dv-old').innerHTML = s.oldMaps.length ? `<details class="small"><summary>${t('舊地圖紀錄（地圖不同，不能直接比較）', 'Earlier maps (different maps, not directly comparable)')}</summary>${s.oldMaps.map(m => `<div>${t('地圖', 'Map')} ${esc(m.id)}：${t('練了', 'practised')} ${m.trips} ${t('趟', 'trips')} · ${m.test == null ? t('未測驗', 'not tested') : m.test ? t('測驗過關', 'test passed') : t('測驗未過', 'test not passed')}</div>`).join('')}</details>` : '';
    }
    function buttons() {
      const busy = mode === 'practice' || mode === 'test';
      $('#dv-practice').textContent = s.trips.length ? t(`同地圖繼續練 ${s.batch} 趟`, `Keep practising ${s.batch} trips`) : t(`開始練習 ${s.batch} 趟`, `Start practice · ${s.batch} trips`);
      $('#dv-practice').disabled = busy; $('#dv-test').disabled = busy; $('#dv-newmap').disabled = busy; $('#g-compare').disabled = busy;
      $('#dv-pause').disabled = !busy && mode !== 'replay'; $('#dv-pause').textContent = paused ? t('繼續', 'Resume') : t('暫停', 'Pause');
      $$('[data-rw]', b).forEach(el => el.disabled = busy);
    }
    const wait = ms => new Promise((res, rej) => { const my = token; let left = ms; const st = () => { if (my !== token) return rej('stop'); if (paused) return setTimeout(st, 60); if (left <= 0) return res(); const d = Math.min(40, left); left -= d; setTimeout(st, d); }; st(); });
    const draw = () => { grid(); info(); buttons(); };

    // live practice: every step is a real Q-learning update; the drawing follows it
    async function practice() {
      const my = ++token; paused = false; mode = 'practice'; showQ = false;
      const e = env(), r = ML.rng(s.rseed++ * 7919 + s.trips.length);
      try {
        for (let k = 0; k < s.batch; k++) {
          const rec = { n: s.trips.length + 1, path: [START], ret: 0, kind: 'timeout', explore: 0, skim: s.pace === 'skim' };
          view = rec; car = START; path = rec.path; draw(); if (s.pace !== 'skim') await wait(DELAY[s.pace] * 1.5);
          let st = START;
          for (let step = 0; step < PRACTICE_MAX; step++) {
            const ex = r() < P.eps; const a = ex ? Math.floor(r() * 4) : argmaxRand(s.Q[st], r);
            const o = e.step(st, a);
            const target = o.r + (o.done ? 0 : P.gamma * Math.max(...s.Q[o.s]));
            s.Q[st][a] += P.alpha * (target - s.Q[st][a]);
            rec.ret += o.r; rec.path.push(o.s); st = o.s; car = st; if (ex) rec.explore++;
            if (s.pace !== 'skim') { exploring = ex; $('#dv-explore').hidden = !ex; grid(); info(); await wait(DELAY[s.pace]); }
            if (o.done) { rec.kind = o.kind; break; }
          }
          rec.done = true; s.trips.push(rec); if (s.trips.length > 300) s.trips.splice(0, s.trips.length - 300); $('#dv-explore').hidden = true; draw(); save();
          await wait(s.pace === 'skim' ? 90 : DELAY[s.pace] * 4);
        }
      } catch (err) { if (err !== 'stop') console.error(err); }
      if (my === token) { mode = 'idle'; draw(); save(); }
    }
    // test: frozen values, no exploration, same 40-step rule as before
    async function test() {
      const my = ++token; paused = false; mode = 'test'; showQ = false;
      const ro = ML.greedyRollout(env(), x => s.Q[x], TEST_MAX);
      const rec = { isTest: true, kind: ro.kind, reached: ro.reached, path: [START], full: ro.path, ret: ro.ret, after: s.trips.length, done: false };
      view = rec; car = START; path = rec.path; draw();
      try { for (let i = 1; i < ro.path.length; i++) { await wait(s.pace === 'skim' ? 60 : Math.max(60, DELAY[s.pace])); rec.path.push(ro.path[i]); car = ro.path[i]; grid(); info(); } } catch (err) { if (err !== 'stop') console.error(err); return; }
      rec.path = ro.path; rec.done = true; s.tests.push(rec); if (ro.reached) s.done = true; mode = 'idle'; draw(); save();
    }
    async function replay(rec) {
      const my = ++token; paused = false; mode = 'replay'; view = rec; const full = rec.full || rec.path; path = [full[0]]; car = full[0]; draw();
      try { for (let i = 1; i < full.length; i++) { await wait(Math.max(60, DELAY[s.pace] || 60)); path.push(full[i]); car = full[i]; grid(); info(); } } catch (err) { return; }
      if (my === token) { mode = 'idle'; draw(); }
    }
    function freshRun(note) {
      if (s.trips.length || s.tests.length) s.oldMaps.unshift({ id: s.mapId, trips: s.trips.length, test: s.tests.length ? s.tests.at(-1).reached : null });
      s.oldMaps = s.oldMaps.slice(0, 5);
      s.trips = []; s.tests = []; s.Q = Array.from({ length: W * H }, () => [0, 0, 0, 0]); s.done = false; s.comparison = null;
      token++; mode = 'idle'; view = null; car = START; path = [START]; paused = false;
      MFA.toast(note); save(); draw(); old();
    }
    function cell(i) {
      if (i === car) { showQ = !showQ; grid(); return; }
      if (mode === 'practice' || mode === 'test' || !i || s.cells[i] === 3) return;
      const c = s.cells.slice(); c[i] = (c[i] + 1) % 3; s.cells = c; s.mapId = s.mapId.replace(/✎$/, '') + '✎';
      freshRun(t('地圖改了，開始新的訓練。', 'Map edited: new training starts.'));
    }
    $('#dv-practice').onclick = practice;
    $('#dv-test').onclick = test;
    $('#dv-pause').onclick = () => { paused = !paused; buttons(); };
    $('#dv-batch').onchange = e => { s.batch = +e.target.value; save(); buttons(); };
    $('#dv-pace').onchange = e => { s.pace = e.target.value; save(); info(); };
    $('#dv-newmap').onclick = () => {
      const seed = 1 + Math.floor(Math.random() * 1e6); s.cells = newMap(s.cells, seed); s.mapId = '#' + (seed % 10000);
      freshRun(t('換新地圖，開始新的訓練。', 'New map: new training starts.'));
    };
    $$('[data-rw]', b).forEach(el => el.onchange = () => { s[el.dataset.rw] = +el.value; freshRun(t('獎懲改了，開始新的訓練。', 'Rewards changed: new training starts.')); update({}); });
    $('#g-compare').onclick = () => {
      $$('button,select', b).forEach(el => el.disabled = true); $('#drive-status').textContent = t('訓練中…', 'Training…');
      const cancel = MFA.compareDrive(s.cells, rw, 200, f => $('#drive-status').textContent = t('訓練中 ', 'Training ') + pct(f), (a, c) => update({ comparison: [a, c] }));
      MFA.onCleanup(() => cancel && cancel());
    };
    if (s.trips.length) { view = s.trips.at(-1); path = view.path; car = path.at(-1); }
    draw(); old();
    return () => { token++; };
  };
  MFA.DRIVE = { newMap, reachable };
})();
