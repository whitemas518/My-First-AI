/* AI Fruit Factory (V2): pick 3 of 7 clues, 2–8 fruit kinds, 10–100 test fruit.
   Flow: settings → train on labelled examples → mix in → scan three clues → AI stages each fruit → pack → check.
   Every fruit goes where the fixed model's real prediction sends it; the model never trains while a batch is sorted. */
(function () {
  const { tr: t, L, esc, pct, $, $$ } = MFA;

  // ---------- data ----------
  const FEATS = {
    hue:    { name: ['色調', 'Hue'], unit: '°', min: 0, max: 300, tip: ['0° 紅 → 60° 黃 → 120° 綠 → 280° 紫', '0° red → 60° yellow → 120° green → 280° purple'] },
    size:   { name: ['大小／長度', 'Size / length'], unit: 'cm', min: 0, max: 25, tip: ['最長的那一邊，公分', 'Longest side, in cm'] },
    elong:  { name: ['長寬比', 'Length ÷ width'], unit: '', min: 0.8, max: 4.8, tip: ['1 ＝圓，越大越細長', '1 = round, larger = longer and thinner'] },
    weight: { name: ['重量', 'Weight'], unit: 'g', min: 0, max: 320, tip: ['單顆重量，公克', 'One fruit, in grams'] },
    smooth: { name: ['表面光滑度', 'Smoothness'], unit: '', min: 0, max: 1, tip: ['0 粗糙／有細毛 → 1 很光滑（模擬指標）', '0 rough / fuzzy → 1 very smooth (simulated)'] },
    spots:  { name: ['斑點比例', 'Spots'], unit: '%', min: 0, max: 40, tip: ['表皮被斑點覆蓋的比例', 'Share of skin covered by spots'] },
    sweet:  { name: ['模擬糖度', 'Simulated sweetness'], unit: '', min: 0, max: 100, tip: ['教學用模擬指標，0 低 → 100 高；不是真實測量或分級', 'Teaching-only index, 0 low → 100 high; not a real measurement or grade'] }
  };
  const KEYS = Object.keys(FEATS);
  // one fruit = one sample (a grape is a single grape). Means overlap on purpose: no single clue is a class id.
  const FR = {
    apple:  { e: '🍎', n: ['蘋果', 'Apple'],      c: '#ef4444', m: { hue: 8,   size: 8,   elong: 1.0,  weight: 200, smooth: .88, spots: 4,  sweet: 56 } },
    orange: { e: '🍊', n: ['橘子', 'Orange'],     c: '#f97316', m: { hue: 30,  size: 7.4, elong: 1.0,  weight: 160, smooth: .35, spots: 6,  sweet: 52 } },
    banana: { e: '🍌', n: ['香蕉', 'Banana'],     c: '#eab308', m: { hue: 55,  size: 19,  elong: 3.7,  weight: 120, smooth: .8,  spots: 14, sweet: 70 } },
    guava:  { e: '🍈', n: ['芭樂', 'Guava'],      c: '#22c55e', m: { hue: 95,  size: 9,   elong: 1.2,  weight: 230, smooth: .45, spots: 10, sweet: 40 } },
    pear:   { e: '🍐', n: ['梨子', 'Pear'],       c: '#a3e635', m: { hue: 70,  size: 9.5, elong: 1.45, weight: 230, smooth: .75, spots: 9,  sweet: 54 } },
    grape:  { e: '🍇', n: ['葡萄', 'Grape'],      c: '#a855f7', m: { hue: 280, size: 2.2, elong: 1.15, weight: 6,   smooth: .95, spots: 1,  sweet: 72 } },
    kiwi:   { e: '🥝', n: ['奇異果', 'Kiwi'],     c: '#84cc16', m: { hue: 35,  size: 6.2, elong: 1.3,  weight: 85,  smooth: .12, spots: 5,  sweet: 46 } },
    peach:  { e: '🍑', n: ['桃子', 'Peach'],      c: '#fb7185', m: { hue: 16,  size: 7.6, elong: 1.05, weight: 150, smooth: .25, spots: 6,  sweet: 62 } }
  };
  const ALL = Object.keys(FR);
  const sdOf = (k, f) => ({ hue: f === 'grape' ? 16 : 11, size: .12 * FR[f].m.size, elong: .09 * FR[f].m.elong, weight: .15 * FR[f].m.weight + 1, smooth: .09, spots: 3 + .3 * FR[f].m.spots, sweet: 11 })[k];
  const TRAIN_PER = 30, ROUNDS = 20, LR = 0.2, HIDDEN = 12;
  const hash = (...a) => { let h = 2166136261; for (const v of a.join('|')) { h ^= v.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; };
  function sample(f, n, seed, stream) {
    const r = ML.rng(hash(seed, f, stream)), out = [];
    for (let i = 0; i < n; i++) {
      const v = {}; KEYS.forEach(k => { v[k] = ML.clamp(FR[f].m[k] + ML.randn(r) * sdOf(k, f), FEATS[k].min, FEATS[k].max); });
      out.push({ f, v, id: f + stream + i });
    }
    return out;
  }
  // training examples and test fruit come from separate streams, so changing the test count never changes what the AI learns from
  function batch(cfg) {
    const train = cfg.fruits.flatMap(f => sample(f, TRAIN_PER, cfg.seed, 'train'));
    const test = cfg.fruits.flatMap(f => sample(f, cfg.counts[f] || 0, cfg.seed, 'test'));
    ML.shuffle(test, ML.rng(hash(cfg.seed, 'mix', test.length)));
    // standardise with training data only
    const st = cfg.axes.map(k => { const xs = train.map(d => d.v[k]); const m = ML.mean(xs); const sd = Math.sqrt(ML.mean(xs.map(x => (x - m) ** 2))) || 1; return [m, sd]; });
    const X = d => cfg.axes.map((k, j) => (d.v[k] - st[j][0]) / st[j][1]);
    train.forEach(d => { d.x = X(d); d.c = cfg.fruits.indexOf(d.f); });
    test.forEach(d => { d.x = X(d); d.c = cfg.fruits.indexOf(d.f); });
    return { train, test };
  }
  const modelKey = c => [c.axes.join(','), c.fruits.join(','), c.seed].join('|');
  const CACHE = {};
  function getModel(cfg, rounds, data) {
    const key = modelKey(cfg); let e = CACHE[key];
    if (!e || e.rounds > rounds) { e = CACHE[key] = { model: new ML.MLP([3, HIDDEN, cfg.fruits.length], { act: 'tanh', out: 'softmax', optim: 'sgd', seed: hash(key) % 9973 + 1 }), rounds: 0, loss: null }; }
    // rebuild after a reload by replaying the same deterministic full-batch rounds
    const X = data.train.map(d => d.x), Y = data.train.map(d => cfg.fruits.map((_, i) => +(d.c === i)));
    while (e.rounds < rounds) { e.loss = e.model.trainBatch(X, Y, LR); e.rounds++; }
    return e;
  }

  // ---------- helpers ----------
  const even = (fruits, total) => { const o = {}; const b = Math.floor(total / fruits.length); fruits.forEach((f, i) => o[f] = b + (i < total % fruits.length ? 1 : 0)); return o; };
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const rnd = n => Math.floor(Math.random() * n);
  const pickN = (arr, n) => { const a = arr.slice(); ML.shuffle(a, Math.random); return a.slice(0, n); };
  const fmtV = (k, v) => (k === 'elong' || k === 'smooth' ? v.toFixed(2) : k === 'size' ? v.toFixed(1) : Math.round(v)) + FEATS[k].unit;
  const fname = f => FR[f].e + ' ' + L(FR[f].n);
  const SPEED = { slow: 2.4, normal: 1, fast: .25 };

  MFA.gameFactory = function (b, s, update, save) {
    // ---- persistent settings (validated) ----
    const ff = s.ff = s.ff || {};
    ff.axes = Array.isArray(ff.axes) && ff.axes.length === 3 && new Set(ff.axes).size === 3 && ff.axes.every(k => FEATS[k]) ? ff.axes : ['hue', 'size', 'smooth'];
    ff.fruits = Array.isArray(ff.fruits) && ff.fruits.length >= 2 && ff.fruits.every(f => FR[f]) ? ff.fruits : ['apple', 'orange', 'banana'];
    ff.total = ML.clamp(+ff.total || 20, 10, 100);
    if (!ff.counts || ff.fruits.some(f => !(ff.counts[f] >= 1))) ff.counts = even(ff.fruits, ff.total);
    ff.seed = ff.seed || (s.seed || 4) * 1009 + 17;
    ff.speed = SPEED[ff.speed] ? ff.speed : 'normal';
    ff.history = ff.history || [];
    ff.rounds = ff.rounds || {}; // model key → accumulated rounds
    const cfg = () => ({ axes: ff.axes.slice(), fruits: ff.fruits.slice(), counts: Object.assign({}, ff.counts), seed: ff.seed });
    let data = null, dataKey = '';
    const getData = () => { const c = cfg(); const k = JSON.stringify(c); if (k !== dataKey) { data = batch(c); dataKey = k; } return data; };

    // ---- run state (not persisted) ----
    let token = 0, paused = false, phase = 'setup', sel = null, last = ff.last && ff.last.key === modelKey(cfg()) && ff.last.ckey === JSON.stringify(ff.counts) ? ff.last : null;
    const need = n => Math.ceil(0.8 * n);

    b.innerHTML = `<div class="objective"><strong id="ff-goal"></strong><b id="g-count" role="status"></b></div>
      <div class="ff-setup" id="ff-setup"></div>
      <div class="ff-bar"><span class="ff-phase" id="ff-phase"></span>
        <div class="btns"><button class="btn go" id="ff-start"></button><button class="btn" id="ff-more">${t(`再訓練 ${ROUNDS} 輪`, `Train ${ROUNDS} more rounds`)}</button>
        <button class="btn" id="ff-pack">${t('裝籃驗收', 'Pack & check')}</button><button class="btn" id="ff-pause">${t('暫停', 'Pause')}</button>
        <span class="ff-speed" role="group" aria-label="speed">${Object.keys(SPEED).map(k => `<button class="btn sm" data-sp="${k}">${{ slow: t('慢速', 'Slow'), normal: t('正常', 'Normal'), fast: t('快速', 'Fast') }[k]}</button>`).join('')}</span>
        <label class="ff-auto"><input type="checkbox" id="ff-auto" ${ff.auto ? 'checked' : ''}> ${t('分完自動裝籃', 'Pack automatically')}</label></div></div>
      <div class="ff-main"><div class="ff-scene" id="ff-scene"><div class="ff-floor"></div>
          <div class="ff-hopper" id="ff-hopper"><div class="ff-lab">${t('混合投入區', 'Mixed intake')}</div><div class="ff-pile" id="ff-pile"></div><div class="ff-note" id="ff-hnote"></div></div>
          <div class="ff-gate" id="ff-gate"><div class="ff-lab">${t('掃描門', 'Scanner')}</div><div class="ff-lamps" id="ff-lamps"></div><div class="ff-slot" id="ff-slot"></div></div>
          <div class="ff-zones" id="ff-zones"></div><div id="ff-sprites"></div></div>
        <div class="ff-right"><div class="ff-3dbox"><div class="ff-h"><b>${t('三維特徵座標', '3D feature space')}</b><span class="ff-tag" id="ff-3dtag"></span></div>
          <svg id="ff-space" viewBox="0 0 360 300" aria-label="${t('三維特徵座標，可拖曳旋轉', '3D feature space, drag to rotate')}"></svg>
          <div class="btns"><button class="btn sm" id="ff-out">−</button><button class="btn sm" id="ff-in">＋</button><button class="btn sm" id="ff-view">${t('重置視角', 'Reset view')}</button><label class="ff-auto"><input type="checkbox" id="ff-truth"> ${t('老師答案', 'Teacher answers')}</label></div></div>
        <aside class="ff-side" id="ff-side"></aside></div></div>
      <div id="ff-result"></div>
      <details class="ff-why" id="ff-why"><summary>${t('看看 AI 怎麼判斷', 'See how AI decides')}</summary>
        <div class="small" id="ff-legend"></div></details>
      <div id="ff-hist"></div>
      <h3>🍌 ${t('進階 · 模擬香蕉出貨成熟度檢驗', 'Advanced · Simulated banana shipping inspection')}</h3>
      <p>${t('太生或過熟都要暫緩。直線能圈出中間的合格區嗎？', 'Hold both green and overripe fruit. Can a line enclose the ready region?')}</p>
      <button class="btn" id="g-ripe">${t('比較直線與多層網路', 'Compare a line and an MLP')}</button>
      ${s.ripe ? `<div class="g-result" role="status">${t('同一批測試資料 · ', 'Same test batch · ')}${t('直線 ', 'Line ')}${pct(s.ripe[0])} / MLP ${pct(s.ripe[1])}</div>` : ''}`;

    // ---------- settings panel ----------
    function setup() {
      const tot = sum(ff.counts), ok = tot >= 10 && tot <= 100 && ff.fruits.every(f => ff.counts[f] >= 1);
      const lock = phase !== 'setup' && phase !== 'done' ? 'disabled' : '';
      $('#ff-setup').innerHTML = `
        <div class="ff-row"><div class="ff-h"><b>${t('判斷條件', 'Clues')}</b><span class="ff-tag">${t('已選', 'Picked')} ${ff.axes.length}／3</span><button class="ff-dice" data-dice="axes" ${lock} title="${t('隨機三個條件', 'Random clues')}">🎲</button></div>
          <div class="ff-chips">${KEYS.map(k => { const i = ff.axes.indexOf(k); return `<button class="ff-chip ${i >= 0 ? 'on' : ''}" data-ax="${k}" ${lock} title="${esc(L(FEATS[k].tip))}">${i >= 0 ? `<i>${'XYZ'[i]}</i>` : ''}${esc(L(FEATS[k].name))}${FEATS[k].unit ? ` <small>${FEATS[k].unit}</small>` : ''}</button>`; }).join('')}</div>
          <div class="small">${ff.axes.map((k, i) => `${'XYZ'[i]}＝${esc(L(FEATS[k].name))}：${esc(L(FEATS[k].tip))}`).join('　')}</div></div>
        <div class="ff-row"><div class="ff-h"><b>${t('水果種類', 'Fruit kinds')}</b><span class="ff-tag">${t('本輪分成', 'This round:')} ${ff.fruits.length} ${t('種', 'kinds')}</span><button class="ff-dice" data-dice="fruits" ${lock} title="${t('隨機水果種類', 'Random kinds')}">🎲</button></div>
          <div class="ff-chips">${ALL.map(f => `<button class="ff-chip fruit ${ff.fruits.includes(f) ? 'on' : ''}" data-fr="${f}" ${lock} aria-pressed="${ff.fruits.includes(f)}"><span class="ff-ck">${ff.fruits.includes(f) ? '✓' : ''}</span>${fname(f)}</button>`).join('')}</div></div>
        <div class="ff-row"><div class="ff-h"><b>${t('投入分類數量', 'Fruit to sort')}</b><span class="ff-tag">${t('教學範例', 'Teaching examples')} ${TRAIN_PER * ff.fruits.length} ${t('顆', '')}／${t('待分類', 'to sort')} ${tot} ${t('顆', '')}</span><button class="ff-dice" data-dice="count" ${lock} title="${t('隨機數量與分配', 'Random amount and split')}">🎲</button></div>
          <div class="ff-count"><input type="number" id="ff-total" min="10" max="100" step="1" value="${tot}" ${lock}>${[20, 50, 100].map(n => `<button class="btn sm ${tot === n ? 'on' : ''}" data-tot="${n}" ${lock}>${n}</button>`).join('')}
            <span class="small">${ff.fruits.map(f => FR[f].e + ff.counts[f]).join(' ')}</span></div>
          <details class="ff-split"><summary>${t('調整各種水果數量', 'Adjust each kind')}</summary><div class="ff-split-g">${ff.fruits.map(f => `<label>${fname(f)}<input type="number" min="1" max="100" data-cnt="${f}" value="${ff.counts[f]}" ${lock}></label>`).join('')}</div></details>
          ${ok ? '' : `<div class="warn">${t('總數需在 10～100 顆之間，每種至少 1 顆。', 'Total must be 10–100, with at least 1 of each kind.')}</div>`}
          ${ff.note ? `<div class="small ff-notice">${esc(ff.note)}</div>` : ''}</div>
        <div class="btns ff-row-btns"><button class="btn" id="ff-deal" ${lock}>🎲 ${t('幫我配一局', 'Deal me a round')}</button><button class="btn" id="ff-regen" ${lock}>${t('重新生成資料', 'New data batch')}</button>
          <span class="small">${t('資料批次', 'Batch')} #${ff.seed % 10000} · ${t('同設定再訓練會用同一批水果', 'Same settings always reuse this batch')}</span></div>`;
      $('#ff-goal').textContent = t(`把 ${tot} 顆混合水果分進正確的籃子，至少判對 ${need(tot)} 顆（80%）。`, `Sort ${tot} mixed fruit; get at least ${need(tot)} right (80%).`);
      bindSetup(); buttons();
    }
    const changed = (patch, note = '') => { Object.assign(ff, patch); ff.note = note; last = null; sel = null; phase = 'setup'; save(); setup(); scene(); side(); result(); plot(); };
    function bindSetup() {
      $$('[data-ax]', b).forEach(el => el.onclick = () => {
        const k = el.dataset.ax, a = ff.axes.slice(); const i = a.indexOf(k);
        if (i >= 0) a.splice(i, 1); else if (a.length < 3) a.push(k); else return MFA.toast(t('最多選三個條件，先取消一個', 'Three clues max — unpick one first'));
        if (a.length < 3) { ff.axes = a; phase = 'setup'; setup(); buttons(); return; } // keep partial pick visible; start stays disabled
        changed({ axes: a });
      });
      $$('[data-fr]', b).forEach(el => el.onclick = () => {
        const f = el.dataset.fr, a = ff.fruits.includes(f) ? ff.fruits.filter(x => x !== f) : ALL.filter(x => x === f || ff.fruits.includes(x));
        if (a.length < 2) return MFA.toast(t('至少要分 2 種水果', 'Pick at least 2 kinds'));
        const tot = Math.max(sum(ff.counts), a.length) > 100 ? 100 : Math.max(10, Math.max(sum(ff.counts), a.length));
        changed({ fruits: a, total: tot, counts: even(a, tot) }, t(`種類改變，${tot} 顆已重新平均分配。`, `Kinds changed; ${tot} fruit re-split evenly.`));
      });
      const setTotal = n => { n = Math.round(+n); if (!(n >= 10 && n <= 100)) { MFA.toast(t('請輸入 10～100 的整數', 'Enter a whole number from 10 to 100')); setup(); return; } changed({ total: n, counts: even(ff.fruits, n) }, t(`已把 ${n} 顆重新平均分配。`, `${n} fruit re-split evenly.`)); };
      $('#ff-total').onchange = e => setTotal(e.target.value);
      $$('[data-tot]', b).forEach(el => el.onclick = () => setTotal(el.dataset.tot));
      $$('[data-cnt]', b).forEach(el => el.onchange = () => { const v = Math.round(+el.value); const c = Object.assign({}, ff.counts, { [el.dataset.cnt]: v >= 1 ? Math.min(100, v) : 1 }); changed({ counts: c, total: sum(c) }, t(`總數更新為 ${sum(c)} 顆。`, `Total is now ${sum(c)}.`)); });
      $$('[data-dice]', b).forEach(el => el.onclick = () => {
        const d = el.dataset.dice;
        if (d === 'axes') changed({ axes: pickN(KEYS, 3) });
        if (d === 'fruits') { const a = ALL.filter(f => pickN(ALL, 2 + rnd(7)).includes(f)); changed({ fruits: a, counts: even(a, Math.max(ff.total, a.length)) }, t('隨機選了水果種類，數量重新平均分配。', 'Random kinds; amounts re-split evenly.')); }
        if (d === 'count') changed(randomCounts(ff.fruits), t('隨機產生了數量與分配。', 'Random amount and split.'));
      });
      $('#ff-deal').onclick = () => { const a = ALL.filter(f => pickN(ALL, 2 + rnd(7)).includes(f)); changed({ axes: pickN(KEYS, 3), fruits: a, ...randomCounts(a), seed: 1 + rnd(1e6) }, t('已配好一局：看看設定，準備好再按開始。', 'Round dealt: check the settings, then press start.')); };
      $('#ff-regen').onclick = () => changed({ seed: 1 + rnd(1e6) }, t('換了一批新水果（不同批次，結果不能直接比較）。', 'New batch of fruit (a different batch; results are not directly comparable).'));
    }
    function randomCounts(fruits) {
      const total = Math.max(10, fruits.length) + rnd(101 - Math.max(10, fruits.length));
      const c = {}; fruits.forEach(f => c[f] = 1); for (let i = fruits.length; i < total; i++) c[fruits[rnd(fruits.length)]]++;
      return { total, counts: c };
    }

    // ---------- scene ----------
    const sprites = () => $('#ff-sprites');
    const box = el => { const r = el.getBoundingClientRect(), o = $('#ff-scene').getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
    function scene() {
      const c = cfg(), d = getData();
      $('#ff-zones').style.gridTemplateColumns = `repeat(${Math.min(4, c.fruits.length)},minmax(0,1fr))`;
      $('#ff-zones').innerHTML = c.fruits.map((f, i) => `<div class="ff-zone" data-z="${i}" style="--zc:${FR[f].c}"><div class="ff-zl">${fname(f)}</div><div class="ff-tray" data-tray="${i}"></div><div class="ff-basket" data-bk="${i}"><span>🧺</span><b data-zn="${i}">0</b></div></div>`).join('');
      $('#ff-lamps').innerHTML = c.axes.map((k, j) => `<span data-lamp="${j}">${'XYZ'[j]} ${esc(L(FEATS[k].name))}</span>`).join('');
      // make trays and baskets tall enough for a lopsided split, so fruit never spill out
      const tw = $('[data-tray="0"]', b).getBoundingClientRect().width, per = Math.max(4, Math.floor((tw - 8) / 15));
      const hgt = Math.max(84, Math.ceil(Math.min(d.test.length, 2 * d.test.length / c.fruits.length + 4) / per) * 15 + 12);
      $$('.ff-tray,.ff-basket', b).forEach(e => e.style.minHeight = hgt + 'px');
      sprites().innerHTML = ''; $('#ff-slot').innerHTML = '';
      const pend = phase === 'setup' || !last;
      $('#ff-pile').innerHTML = pend ? d.test.slice(0, 40).map(x => `<span>${FR[x.f].e}</span>`).join('') : '';
      $('#ff-hnote').textContent = pend ? t(`待投入 ${d.test.length} 顆（已混合，未排序）`, `${d.test.length} waiting (mixed, unsorted)`) : '';
      if (!pend && last) restore();
    }
    // show the last finished result again after a redraw
    function restore() {
      const d = getData();
      d.test.forEach((x, i) => { const z = last.pred[i]; const sp = place(x, i, z, last.packed ? 'bk' : 'tray'); if (last.packed) mark(sp, x, z); });
      counts();
    }
    const zoneCount = {};
    function place(x, i, z, where) {
      zoneCount[where + z] = (zoneCount[where + z] || 0) + 1; const n = zoneCount[where + z] - 1;
      const sp = document.createElement('button'); sp.className = 'ff-sp'; sp.textContent = FR[x.f].e; sp.dataset.i = i;
      sp.onclick = () => { sel = i; side(); plot(); $$('.ff-sp.sel', b).forEach(e => e.classList.remove('sel')); sp.classList.add('sel'); };
      const tgt = $(`[data-${where === 'bk' ? 'bk' : 'tray'}="${z}"]`, b), r = box(tgt);
      const per = Math.max(4, Math.floor((r.w - 8) / 15)), cap = per * Math.max(2, Math.floor((r.h - 8) / 15));
      const k = n % cap, dy = n >= cap ? 7 : 0;
      sp.style.left = (r.x + 4 + (k % per) * 15 + dy) + 'px'; sp.style.top = (r.y + 4 + Math.floor(k / per) * 15 + dy) + 'px';
      sprites().appendChild(sp); return sp;
    }
    function mark(sp, x, z) { const ok = x.c === z; sp.classList.add(ok ? 'ok' : 'bad'); sp.title = ok ? t('分對', 'Correct') : t('分錯：實際是 ', 'Wrong: actually ') + L(FR[x.f].n); }
    function counts() {
      if (!last) return; const c = cfg();
      c.fruits.forEach((f, z) => { const el = $(`[data-zn="${z}"]`, b); if (el) el.textContent = last.pred.filter(p => p === z).length; });
    }

    // ---------- timing with pause / speed / cancel ----------
    const wait = ms => new Promise((res, rej) => {
      const my = token; let left = ms * SPEED[ff.speed];
      const step = () => { if (my !== token) return rej('stop'); if (paused) return setTimeout(step, 60); if (left <= 0) return res(); const d = Math.min(40, left); left -= d; setTimeout(step, d); };
      step();
    });
    const go = (el, x, y, ms) => { el.style.transition = `left ${ms * SPEED[ff.speed]}ms ease, top ${ms * SPEED[ff.speed]}ms ease`; el.style.left = x + 'px'; el.style.top = y + 'px'; };

    // ---------- the run ----------
    async function run(extra) {
      const c = cfg(), d = getData(), key = modelKey(c), my = ++token; paused = false;
      const before = ff.rounds[key] || 0, fresh = !before;
      let target = before + (extra || fresh ? ROUNDS : 0);
      try {
        // 1) train on labelled teaching examples (or reuse the compatible model)
        phase = 'train'; buttons(); scene(); $('#ff-phase').scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (target > before) {
          for (let r = before + 1; r <= target; r++) {
            const e = getModel(c, r, d); ff.rounds[key] = r;
            $('#ff-phase').innerHTML = `<b>${t('正在訓練', 'Training')}</b> · ${t(`學習 ${d.train.length} 顆已標記的教學範例`, `learning ${d.train.length} labelled examples`)} · ${t('第', 'round')} ${r}／${target} ${t('輪', '')} · loss ${e.loss.toFixed(3)}<i class="ff-prog" style="--p:${(r - before) / (target - before)}"></i>`;
            await wait(55);
          }
        } else $('#ff-phase').innerHTML = `<b>${t('使用目前模型', 'Using the current model')}</b> · ${t('累積', 'trained')} ${before} ${t('輪', 'rounds')}`;
        const model = getModel(c, target, d).model; save();
        // 2) mix in, 3) scan three clues, 4) stage by the model's real prediction — the model is frozen now
        phase = 'sort'; buttons(); last = { key, ckey: JSON.stringify(c.counts), pred: [], probs: [], packed: false, rounds: target };
        Object.keys(zoneCount).forEach(k => delete zoneCount[k]);
        const BATCH = 10, nb = Math.ceil(d.test.length / BATCH);
        for (let bi = 0; bi < nb; bi++) {
          const group = d.test.slice(bi * BATCH, (bi + 1) * BATCH);
          $('#ff-pile').innerHTML = group.map((x, j) => `<span data-pile="${bi * BATCH + j}">${FR[x.f].e}</span>`).join('') + (d.test.length > (bi + 1) * BATCH ? `<em>＋${d.test.length - (bi + 1) * BATCH}</em>` : '');
          $('#ff-hnote').textContent = t(`第 ${bi + 1}／${nb} 批投入`, `Batch ${bi + 1}/${nb} in`);
          for (let j = 0; j < group.length; j++) {
            const i = bi * BATCH + j, x = group[j];
            $('#ff-phase').innerHTML = `<b>${t('正在分類', 'Sorting')}</b> · ${t('模型固定，不再學習', 'model frozen, not learning')} · ${i + 1}／${d.test.length}`;
            const src = $(`[data-pile="${i}"]`, b); const sb = box(src); src.style.visibility = 'hidden';
            const sp = document.createElement('button'); sp.className = 'ff-sp fly'; sp.textContent = FR[x.f].e; sp.style.left = sb.x + 'px'; sp.style.top = sb.y + 'px'; sprites().appendChild(sp);
            const g = box($('#ff-slot')); await wait(20); go(sp, g.x + g.w / 2 - 9, g.y + 4, 260); await wait(280);
            const p = model.predict(x.x), z = ML.argmax(p); last.pred[i] = z; last.probs[i] = p.map(v => +v.toFixed(3)); sel = i; side(true);
            plot(0); for (let k = 0; k < 3; k++) { $(`[data-lamp="${k}"]`, b).classList.add('lit'); side(true, k + 1); plot(k + 1); await wait(150); }
            side(); plot(); await wait(160);
            sp.remove(); const fin = place(x, i, z, 'tray'); const fb = { l: fin.style.left, t: fin.style.top }; fin.style.left = (g.x + g.w / 2 - 9) + 'px'; fin.style.top = (g.y + 4) + 'px';
            await wait(20); go(fin, parseFloat(fb.l), parseFloat(fb.t), 300); counts();
            $$('[data-lamp]', b).forEach(e => e.classList.remove('lit')); await wait(320);
          }
        }
        $('#ff-pile').innerHTML = ''; $('#ff-hnote').textContent = t('全部投入完畢', 'All fruit in');
        phase = 'staged'; buttons(); save(); plot();
        $('#ff-phase').innerHTML = `<b>${t('暫存分隊完成', 'Staged')}</b> · ${t('按「裝籃驗收」揭曉對錯', 'Press “Pack & check” to reveal')}`;
        if (ff.auto) await pack(my);
      } catch (e) { if (e !== 'stop') console.error(e); }
    }
    async function pack(myToken) {
      const my = myToken || ++token; const c = cfg(), d = getData(); phase = 'pack'; buttons();
      try {
        $('#ff-phase').innerHTML = `<b>${t('正在裝籃', 'Packing')}</b>`;
        Object.keys(zoneCount).filter(k => k.startsWith('bk')).forEach(k => delete zoneCount[k]);
        for (let z = 0; z < c.fruits.length; z++) {
          $$('.ff-sp', b).filter(sp => last.pred[+sp.dataset.i] === z).forEach(sp => {
            const i = +sp.dataset.i; const tmp = place(d.test[i], i, z, 'bk'); const L2 = tmp.style.left, T2 = tmp.style.top; tmp.remove(); go(sp, parseFloat(L2), parseFloat(T2), 380);
          });
          await wait(260);
        }
        await wait(300);
        $('#ff-phase').innerHTML = `<b>${t('驗收', 'Checking')}</b> · ${t('對照老師答案', 'comparing with the teacher’s answers')}`;
        $$('.ff-sp', b).forEach(sp => { const i = +sp.dataset.i; mark(sp, d.test[i], last.pred[i]); });
        last.packed = true; phase = 'done';
        record(); ff.last = last; save(); buttons(); result(); plot();
      } catch (e) { if (e !== 'stop') console.error(e); }
    }
    function record() {
      const c = cfg(), d = getData(), n = d.test.length, ok = d.test.filter((x, i) => last.pred[i] === x.c).length;
      const prev = ff.history[0];
      let note = t('第一輪', 'First round');
      if (prev) {
        if (prev.seed !== c.seed) note = t('不同資料批次', 'Different data batch');
        else if (prev.fruits.join() !== c.fruits.join()) note = t('不同種類挑戰', 'Different kinds challenge');
        else if (prev.axes.join() !== c.axes.join()) note = t('新條件組合（新模型）', 'New clue set (new model)');
        else if (prev.n !== n || prev.ckey !== last.ckey) note = t('測試數量已變更', 'Test amount changed');
        else if (prev.rounds < last.rounds) note = t('同任務續訓', 'Same task, trained more');
        else note = t('同任務重測', 'Same task, re-run');
      }
      ff.history.unshift({ axes: c.axes, fruits: c.fruits, n, ckey: last.ckey, rounds: last.rounds, seed: c.seed, ok, note });
      ff.history = ff.history.slice(0, 8);
      if (ok >= need(n)) s.done = true;
    }

    // ---------- side panel: three clues + probabilities of the selected fruit ----------
    function side(scanning, lit = 3) {
      const c = cfg(), d = getData(), x = sel != null ? d.test[sel] : null, el = $('#ff-side');
      if (!x) { el.innerHTML = `<b>${t('檢查台', 'Inspection')}</b><p class="small">${t('AI 只讀三個數值，不看圖片。開始分類後，這裡會顯示每顆水果的三個條件與預測機率；分完也可以點任一顆回看。', 'The AI reads three numbers, not pictures. While sorting, each fruit’s three clues and predicted probabilities show here; afterwards, tap any fruit to review it.')}</p>`; return; }
      const p = last && last.probs[sel];
      el.innerHTML = `<b>${t('檢查台', 'Inspection')} · #${sel + 1}</b>
        <div class="ff-clues">${c.axes.map((k, j) => { const v = x.v[k], u = (v - FEATS[k].min) / (FEATS[k].max - FEATS[k].min);
          const vis = k === 'hue' ? `<i class="sw" style="background:hsl(${v} 80% 55%)"></i>` : k === 'weight' ? '⚖️' : k === 'size' ? '📏' : '';
          return `<div class="ff-clue ${j < lit ? 'lit' : ''}"><span>${'XYZ'[j]} ${esc(L(FEATS[k].name))}</span><b>${j < lit ? fmtV(k, v) : '…'}</b>${vis}<meter min="0" max="1" value="${j < lit ? u : 0}"></meter></div>`; }).join('')}</div>
        ${p && (!scanning || lit >= 3) ? `<div class="ff-probs">${c.fruits.map((f, i) => `<div class="${i === ML.argmax(p) ? 'top' : ''}"><span>${FR[f].e}</span><i style="width:${Math.round(p[i] * 100)}%;background:${FR[f].c}"></i><em>${pct(p[i])}</em></div>`).join('')}</div>
          <div class="small">${t('送往', 'Sent to')} ${fname(c.fruits[ML.argmax(p)])} ${t('暫存區', 'staging')}${last.packed ? ` · ${t('老師答案', 'Teacher')}：${fname(x.f)} ${ML.argmax(p) === x.c ? '✓' : '✗'}` : ''}</div>` : `<div class="small">${t('掃描中…', 'Scanning…')}</div>`}`;
    }

    // ---------- results ----------
    function result() {
      const el = $('#ff-result'), c = cfg(), d = getData(), n = d.test.length;
      const head = () => { const ok = last && last.packed ? d.test.filter((x, i) => last.pred[i] === x.c).length : 0; $('#g-count').textContent = last && last.packed ? `${t('判對', 'Correct')} ${ok}／${n} · ${pct(ok / n)} · ${t('目標', 'target')} ${need(n)}${ok >= need(n) ? t(' ✓ 可出貨', ' ✓ Ready to ship') : t(' · 未達標', ' · below target')}` : `${t('目標', 'Target')} ${need(n)}／${n}`; };
      head(); hist();
      if (!last || !last.packed) { el.innerHTML = ''; return; }
      const ok = d.test.filter((x, i) => last.pred[i] === x.c).length;
      const per = c.fruits.map((f, z) => { const all = d.test.filter(x => x.c === z); const r = all.filter(x => last.pred[d.test.indexOf(x)] === z).length; return `<tr><td>${fname(f)}</td><td>${r}／${all.length}</td><td>${pct(r / all.length)}</td></tr>`; }).join('');
      const bins = c.fruits.map((f, z) => { const inb = d.test.filter((x, i) => last.pred[i] === z); const mix = c.fruits.map((g, k) => [g, inb.filter(x => x.c === k).length]).filter(([, m]) => m);
        return `<div class="ff-bin"><b>${FR[f].e} ${t('籃', 'basket')}</b> ${inb.length} ${t('顆', '')}：${mix.map(([g, m]) => `<span class="${g === f ? '' : 'mix'}">${FR[g].e}${m}</span>`).join(' ') || '—'}</div>`; }).join('');
      el.innerHTML = `<div class="g-result ff-res"><div class="ff-big"><b>${ok}／${n}</b><span>${t('總共判對', 'correct')}</span></div><div class="ff-big"><b>${pct(ok / n)}</b><span>${t('正確率', 'accuracy')}</span></div><div class="ff-big"><b>${need(n)}</b><span>${t('出貨門檻（80%）', 'ship target (80%)')}</span></div>
        <div class="ff-big ${ok >= need(n) ? 'pass' : 'fail'}"><b>${ok >= need(n) ? t('✓ 可出貨', '✓ Ship') : t('未達標', 'Not yet')}</b><span>${t('累積訓練', 'trained')} ${last.rounds} ${t('輪', 'rounds')}</span></div></div>
        <div class="ff-res2"><table class="t"><tr><th>${t('種類', 'Kind')}</th><th>${t('判對／總數', 'Right / total')}</th><th></th></tr>${per}</table><div>${bins}<div class="small">${t('紅色＝混進這個籃子的其他水果，看得出 AI 常把誰和誰搞混。點場景裡標 ✗ 的水果可看它被送錯的原因。', 'Red = other fruit mixed into the basket, showing which kinds the AI confuses. Tap a fruit marked ✗ in the scene to see why.')}</div></div></div>
        <div class="small">${t('這是本批測試水果的結果，不代表所有水果都能辨識。', 'This is the result on this test batch only, not proof the AI recognises every fruit.')}</div>`;
    }
    function hist() {
      const el = $('#ff-hist'); if (!ff.history.length) { el.innerHTML = ''; return; }
      el.innerHTML = `<details class="ff-histd" open><summary>${t('近期紀錄', 'Recent rounds')}</summary><div class="scroll-x"><table class="t"><tr><th>${t('條件', 'Clues')}</th><th>${t('種類', 'Kinds')}</th><th>${t('待分類', 'Sorted')}</th><th>${t('累積輪數', 'Rounds')}</th><th>${t('批次', 'Batch')}</th><th>${t('判對', 'Correct')}</th><th>${t('說明', 'Note')}</th></tr>
        ${ff.history.map(h => `<tr><td>${h.axes.map(k => esc(L(FEATS[k].name))).join('、')}</td><td>${h.fruits.map(f => FR[f].e).join('')}</td><td>${h.n}</td><td>${h.rounds}</td><td>#${h.seed % 10000}</td><td>${h.ok}／${h.n}（${pct(h.ok / h.n)}）</td><td>${esc(h.note)}</td></tr>`).join('')}</table></div>
        <div class="small">${t('只有「同任務續訓」那一列能直接和上一列比較；種類、條件、批次或數量不同時，分數高低不代表進步。', 'Only “same task, trained more” rows compare directly with the row below; with different kinds, clues, batch or amount, a higher score is not progress.')}</div></details>`;
    }

    // ---------- buttons ----------
    function buttons() {
      const c = cfg(), key = modelKey(c), has = (ff.rounds[key] || 0) > 0, tot = sum(ff.counts);
      const valid = ff.axes.length === 3 && tot >= 10 && tot <= 100 && ff.fruits.every(f => ff.counts[f] >= 1);
      const busy = phase === 'train' || phase === 'sort' || phase === 'pack';
      $('#ff-start').textContent = has ? t('用目前模型分類', 'Sort with current model') : t('開始訓練並分類', 'Train & sort');
      $('#ff-start').disabled = busy || !valid;
      $('#ff-more').disabled = busy || !valid || !has; $('#ff-more').hidden = !has;
      $('#ff-pack').disabled = phase !== 'staged';
      $('#ff-pause').disabled = !busy; $('#ff-pause').textContent = paused ? t('繼續', 'Resume') : t('暫停', 'Pause');
      $$('[data-sp]', b).forEach(el => el.classList.toggle('on', el.dataset.sp === ff.speed));
      if (phase === 'setup') $('#ff-phase').innerHTML = valid ? `<b>${t('設定中', 'Setting up')}</b> · ${has ? t(`這組條件已有模型（累積 ${ff.rounds[key]} 輪），可直接分類或再訓練`, `A model for these settings exists (${ff.rounds[key]} rounds): sort now or train more`) : t('按「開始訓練並分類」', 'Press “Train & sort”')}` : `<b>${t('設定中', 'Setting up')}</b> · ${ff.axes.length < 3 ? t(`還要再選 ${3 - ff.axes.length} 個條件`, `Pick ${3 - ff.axes.length} more clue(s)`) : t('數量不符合規則', 'Amounts are not valid')}`;
      $$('#ff-setup button, #ff-setup input', b).forEach(el => el.disabled = busy);
    }
    $('#ff-start').onclick = () => { last = null; run(false); };
    $('#ff-more').onclick = () => { last = null; run(true); };
    $('#ff-pack').onclick = () => pack();
    $('#ff-pause').onclick = () => { paused = !paused; buttons(); };
    $$('[data-sp]', b).forEach(el => el.onclick = () => { ff.speed = el.dataset.sp; save(); buttons(); });
    $('#ff-auto').onchange = e => { ff.auto = e.target.checked; save(); };

    // ---------- 3D feature space (same fruit, real feature values) ----------
    let yaw = .68, pitch = .42, zoom = 1, drag = null, pts = [];
    function project([x, y, z]) { const u = x * Math.cos(yaw) - z * Math.sin(yaw), v = x * Math.sin(yaw) + z * Math.cos(yaw); const depth = v * Math.cos(pitch) + y * Math.sin(pitch), sc = zoom * 70 / (1 - .07 * depth); return [180 + sc * u, 145 - sc * (y * Math.cos(pitch) - v * Math.sin(pitch)), depth]; }
    function plot(lit = 3) {
      const svg = $('#ff-space'); if (!svg) return;
      const c = cfg(), d = getData(), truth = $('#ff-truth').checked; let h = '';
      const line = (p, q, col) => { const [x, y] = project(p), [a, bb] = project(q); h += `<line x1="${x}" y1="${y}" x2="${a}" y2="${bb}" stroke="${col}"/>`; };
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const a = [-1, -1, -1]; a[(i + 1) % 3] = j & 1 ? 1 : -1; a[(i + 2) % 3] = j & 2 ? 1 : -1; const e = a.slice(); e[i] = 1; line(a, e, j ? '#334155' : '#7dd3fc'); }
      c.axes.forEach((k, i) => { const a = [-1, -1, -1]; a[i] = 1.12; const [x, y] = project(a); h += `<text x="${x}" y="${y}" class="axis">${'XYZ'[i]} ${esc(L(FEATS[k].name))}</text>`; });
      const P = x => x.x.map(v => ML.clamp(v / 2.2, -1, 1));
      const sorting = phase === 'sort' || phase === 'train';
      pts = d.test.map((x, i) => [...project(P(x)), i]).sort((a, bb) => a[2] - bb[2]);
      for (const [x, y, z, i] of pts) {
        if (i === sel) continue;
        const pr = last && last.pred[i] != null ? last.pred[i] : null, col = pr == null ? '#94a3b8' : FR[c.fruits[pr]].c;
        const op = pr == null && sorting ? .18 : .85; // not scanned yet: faint
        h += truth && (!sorting || pr != null) ? `<text x="${x}" y="${y + 5}" font-size="${12 + z}" text-anchor="middle" opacity="${op}">${FR[d.test[i].f].e}</text>` : `<circle cx="${x}" cy="${y}" r="${4.5 + z * .6}" fill="${col}" fill-opacity="${op}" stroke="#0b0c0f" stroke-width=".6"/>`;
      }
      // the fruit being scanned / inspected: dashed lines show each clue lighting up, then its predicted colour
      if (sel != null && d.test[sel]) {
        const q = P(d.test[sel]), [x, y] = project(q);
        for (let j = 0; j < Math.min(3, lit); j++) { const to = q.slice(); to[j] = -1; const [a, bb] = project(to); h += `<line x1="${x}" y1="${y}" x2="${a}" y2="${bb}" stroke="#5eead4" stroke-dasharray="4 3"/><circle cx="${a}" cy="${bb}" r="2.5" fill="#5eead4"/>`; }
        const pr = last && last.pred[sel] != null && lit >= 3 ? last.pred[sel] : null;
        h += `<circle cx="${x}" cy="${y}" r="15" fill="#083344" stroke="${pr == null ? '#5eead4' : FR[c.fruits[pr]].c}" stroke-width="2.5" class="${sorting ? 'ff-pulse' : ''}"/><text x="${x}" y="${y + 7}" font-size="19" text-anchor="middle">${FR[d.test[sel].f].e}</text>`;
      }
      svg.innerHTML = h;
      const done = last ? last.pred.filter(v => v != null).length : 0;
      $('#ff-3dtag').textContent = sorting ? t(`已掃描 ${done}／${d.test.length}`, `${done}/${d.test.length} scanned`) : last ? t('點的顏色＝AI 預測', 'dot colour = AI prediction') : t('灰點＝待分類水果', 'grey = fruit to sort');
      $('#ff-legend').innerHTML = `<b>${t('怎麼看', 'How to read')}</b><br>${t('每個點是一顆待分類水果，位置是它真實的三個數值（依教學範例標準化），訓練不會移動它們。', 'Each dot is one fruit to sort, placed by its real three values (standardised with the teaching examples). Training never moves them.')}<br>
        ${truth ? t('現在顯示：老師答案（水果圖示）。', 'Showing: teacher answers (fruit icons).') : t('現在顯示：AI 預測（點的顏色）', 'Showing: AI prediction (dot colour)') + (last ? '：' + c.fruits.map(f => `<span style="color:${FR[f].c}">●</span>${FR[f].e}`).join(' ') : t('：還沒分類，所以都是灰色。', ': not sorted yet, so all grey.'))}<br>${t('同一種水果的點越聚在一起、和別種分得越開，這三個條件就越好用。', 'The more each kind clusters apart from the others, the more useful these three clues are.')}`;
    }
    $('#ff-why').ontoggle = () => plot(); $('#ff-truth').onchange = () => plot();
    const svg = $('#ff-space');
    svg.onpointerdown = e => { drag = [e.clientX, e.clientY, yaw, pitch]; svg.setPointerCapture(e.pointerId); };
    svg.onpointermove = e => { if (drag) { yaw = drag[2] + (e.clientX - drag[0]) * .01; pitch = drag[3] + (e.clientY - drag[1]) * .01; plot(); } };
    svg.onpointerup = e => { if (!drag) return; const [x, y] = drag; drag = null; if (Math.hypot(x - e.clientX, y - e.clientY) > 6) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); const hit = pts.slice().sort((a, bb) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(bb[0] - p.x, bb[1] - p.y))[0];
      if (hit && Math.hypot(hit[0] - p.x, hit[1] - p.y) < 14) { sel = hit[3]; side(); plot(); $$('.ff-sp', b).forEach(e2 => e2.classList.toggle('sel', +e2.dataset.i === sel)); } };
    const zoomBy = v => { zoom = ML.clamp(zoom * v, .65, 2.2); plot(); };
    $('#ff-out').onclick = () => zoomBy(.85); $('#ff-in').onclick = () => zoomBy(1.16); $('#ff-view').onclick = () => { yaw = .68; pitch = .42; zoom = 1; plot(); };

    $('#g-ripe').onclick = () => {
      const dd = MFA.DATA.ripe(160, s.seed || 3), tr2 = dd.filter(x => !x.test), te = dd.filter(x => x.test);
      const X = tr2.map(x => [x.x, x.y]), Y = tr2.map(x => [x.c]);
      update({ ripe: [[2, 1], [2, 3, 1]].map(shape => { const m = new ML.MLP(shape, { act: 'tanh', out: 'sigmoid', seed: 5 }); for (let e = 0; e < 600; e++) m.trainBatch(X, Y, 0.05); return ML.mean(te.map(x => +((m.predict([x.x, x.y])[0] >= 0.5) === !!x.c))); }) });
    };

    if (last) phase = last.packed ? 'done' : 'setup';
    if (last && !last.packed) last = null;
    setup(); requestAnimationFrame(() => { scene(); side(); result(); plot(); });
    const onResize = () => { if (phase === 'done' || phase === 'setup') scene(); };
    addEventListener('resize', onResize);
    return () => { token++; removeEventListener('resize', onResize); };
  };
  MFA.FACTORY = { FEATS, FR, batch, modelKey, getModel, ROUNDS, TRAIN_PER };
})();
