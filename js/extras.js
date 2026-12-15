/* ============================================================
   extras.js — interactive tutorial, run comparison,
   learning map, saved progress, mobile helpers, sharing,
   proactive tutor nudges and the teacher guide.
   ============================================================ */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;

  // ---------- small helpers used by the labs ----------
  MFA.down = (arr, n = 150) => { if (!arr || arr.length <= n) return (arr || []).slice(); const out = []; for (let i = 0; i < n; i++) out.push(arr[Math.round(i * (arr.length - 1) / (n - 1))]); return out; };
  MFA.smooth = (a, k) => a.map((_, i) => ML.mean(a.slice(Math.max(0, i - k + 1), i + 1)));
  MFA.busy = function (sel, frac) {
    const b = typeof sel === 'string' ? $(sel) : sel; if (!b) return;
    if (!b.dataset.label) b.dataset.label = b.innerHTML;
    if (frac == null) { b.innerHTML = b.dataset.label; b.disabled = false; b.style.background = ''; delete b.dataset.label; return; }
    const p = Math.round(Math.min(1, frac) * 100);
    b.disabled = true; b.innerHTML = `⏳ ${tr('訓練中', 'Training')} ${p}%`;
    b.style.background = `linear-gradient(90deg, var(--terra-d) ${p}%, var(--terra) ${p}%)`;
  };

  // ---------- saved progress (localStorage) ----------
  const SKEY = 'mfa.state.v1';
  let saved = {}; try { saved = JSON.parse(MFA.ls.get(SKEY) || '{}') || {}; } catch (e) { saved = {}; }
  MFA.restore = function (id, s, extra = []) {
    const v = saved[id]; if (!v) return;
    try {
      if (v.p) Object.assign(s.p, v.p);
      if (Array.isArray(v.runs)) s.runs = v.runs;
      if (v.flow) s.flow = v.flow;
      if (v.inq) s.inq = v.inq;
      extra.forEach(k => { if (v[k] !== undefined) s[k] = v[k]; });
    } catch (e) { console.warn('restore failed', id, e); }
  };
  const EXTRA = { road: ['cells', 'start'], nexttoken: ['corpus', 'lang', 'prompt'], pref: ['bias', 'kw'] };
  MFA.persist = function () {
    const out = {};
    Object.keys(MFA.labs).forEach(id => {
      const s = MFA.store[id]; if (!s || !s.p) return;
      const flow = s.flow && s.flow.done ? s.flow.done : s.flow;
      out[id] = { p: s.p, runs: (s.runs || []).slice(-30), flow, inq: s.inq };
      (EXTRA[id] || []).forEach(k => { out[id][k] = s[k]; });
    });
    saved = Object.assign(saved, out);
    MFA.ls.set(SKEY, JSON.stringify(saved));
  };
  MFA.clearSaved = () => { saved = {}; MFA.ls.del(SKEY); };
  window.addEventListener('pagehide', () => MFA.persist());
  document.addEventListener('visibilitychange', () => { if (document.hidden) MFA.persist(); });

  // ---------- run history with auto explanation + side-by-side comparison ----------
  const lbl = c => Array.isArray(c.label) ? (c.label.length > 1 ? L(c.label) : c.label[0]) : c.label;
  const valOf = (r, c) => (c.m ? r.metrics : r.params)[c.k];
  const show = (r, c) => { const v = valOf(r, c); return c.f ? String(c.f(v)).replace(/<[^>]+>/g, '') : String(v); };
  function sentence(a, b, cols) { // a = older, b = newer
    const ps = cols.filter(c => !c.m && show(a, c) !== show(b, c));
    const ms = cols.filter(c => c.m && typeof valOf(b, c) === 'number' && typeof valOf(a, c) === 'number');
    const changed = ps.map(c => `${lbl(c)} ${show(a, c)} → <b>${show(b, c)}</b>`).join(tr('、', ', '));
    const res = ms.map(c => { const d = valOf(b, c) - valOf(a, c); const arrow = Math.abs(d) < 1e-9 ? '＝' : d > 0 ? '↑' : '↓'; return `${lbl(c)} ${show(a, c)} → <b>${show(b, c)}</b> ${arrow}`; }).join(tr('；', '; '));
    let txt = ps.length ? tr(`你把 ${changed}。`, `You changed ${changed}. `) : tr('兩次設定完全相同（重複實驗可以看出隨機性的影響）。', 'Both runs used identical settings (repeating shows the effect of randomness). ');
    txt += tr(`結果：${res}。`, `Result: ${res}.`);
    if (ps.length > 1) txt += `<br><span class="warn">${tr('同時改了不只一個條件，無法確定是哪一個造成差異。', 'More than one setting changed, so you cannot tell which caused the difference.')}</span>`;
    return txt;
  }
  MFA.renderHistory = function (el, id, runs, cols) {
    const st = MFA.store['_hist_' + id] = MFA.store['_hist_' + id] || { sel: null, seen: runs.length };
    if (!runs.length) { el.innerHTML = MFA.historyHtml(runs, cols); return; }
    if (!st.sel || st.sel.some(x => !runs.find(r => r.id === x)) || runs.length !== st.seen) st.sel = runs.slice(-2).map(r => r.id);
    const isNew = runs.length > st.seen; st.seen = runs.length;
    const last = runs[runs.length - 1], prev = runs[runs.length - 2];
    const auto = prev ? `<div class="verdict ok" style="margin:0 0 8px"><b>${tr(`第 ${last.id} 次 vs 第 ${prev.id} 次`, `Run ${last.id} vs run ${prev.id}`)}</b>：${sentence(prev, last, cols)}</div>`
      : `<div class="verdict wait" style="margin:0 0 8px">${tr('這是第一次訓練。改變一個設定再訓練一次，這裡會自動用文字比較兩次結果。', 'This is your first run. Change one setting and train again; a written comparison will appear here.')}</div>`;
    const table = `<div class="scroll-x"><table class="t"><tr><th>${tr('比較', 'Pick')}</th><th>#</th>${cols.map(c => `<th>${esc(lbl(c))}</th>`).join('')}</tr>
      ${runs.slice().reverse().map(r => `<tr><td><input type="checkbox" data-run="${r.id}" ${st.sel.includes(r.id) ? 'checked' : ''}></td><td>${r.id}</td>${cols.map(c => { const v = valOf(r, c); return `<td>${c.f ? c.f(v) : esc(v)}</td>`; }).join('')}</tr>`).join('')}</table></div>`;
    const pair = st.sel.map(x => runs.find(r => r.id === x)).filter(Boolean).sort((a, b) => a.id - b.id);
    let cmp = '';
    if (pair.length === 2) {
      const [a, b] = pair;
      cmp = `<div class="card" style="margin:10px 0 0;background:var(--bg)"><b>${tr(`並排比較：第 ${a.id} 次 vs 第 ${b.id} 次`, `Side by side: run ${a.id} vs run ${b.id}`)}</b>
        <div class="scroll-x"><table class="t"><tr><th></th><th>#${a.id}</th><th>#${b.id}</th></tr>
        ${cols.map(c => { const d = show(a, c) !== show(b, c); const va = valOf(a, c), vb = valOf(b, c);
          const bar = c.m && typeof va === 'number' && typeof vb === 'number' && va >= 0 && vb >= 0 ? (() => { const mx = Math.max(va, vb, 1e-9); return v => `<div style="height:6px;border-radius:3px;background:var(--terra);width:${(v / mx * 100).toFixed(0)}%;margin-top:2px"></div>`; })() : null;
          return `<tr style="${d ? 'background:#F0FDFA;font-weight:600' : ''}"><td>${esc(lbl(c))}${c.m ? ' ' : ''}</td><td>${c.f ? c.f(va) : esc(va)}${bar ? bar(va) : ''}</td><td>${c.f ? c.f(vb) : esc(vb)}${bar ? bar(vb) : ''}</td></tr>`; }).join('')}</table></div>
        ${a.curve && b.curve ? `<canvas class="cmp-curve" style="margin-top:8px"></canvas><div class="small">${tr('兩次訓練過程的曲線疊在一起比較', 'Training curves of both runs overlaid')}（${esc(L(b.curveName || 'Loss'))}）</div>` : ''}
        <div class="small">${tr('淡橘色底＝兩次不同的地方；＝結果指標。', 'Orange rows differ between the two runs; = result metric.')}</div></div>`;
    } else cmp = `<div class="small" style="margin-top:6px">${tr('勾選任兩次紀錄，就能並排比較。', 'Tick any two runs to compare them side by side.')}</div>`;
    el.innerHTML = auto + table + cmp + `<div class="btns"><button type="button" class="btn sm share-btn">${MFA.icon('share', 16)}${tr('分享這次實驗結果', 'Share this result')}</button></div>`;
    if (pair.length === 2 && pair[0].curve && pair[1].curve) MFA.lineChart($('.cmp-curve', el), [{ data: pair[0].curve, color: '#A8A29E', label: '#' + pair[0].id }, { data: pair[1].curve, color: '#0F766E', label: '#' + pair[1].id }], { xLabel: tr('訓練進度', 'progress') });
    $$('input[data-run]', el).forEach(cb => cb.onchange = () => {
      const x = +cb.dataset.run; st.sel = st.sel.filter(y => y !== x); if (cb.checked) { st.sel.push(x); if (st.sel.length > 2) st.sel.shift(); }
      st.seen = runs.length; MFA.renderHistory(el, id, runs, cols);
    });
    $('.share-btn', el).onclick = () => MFA.share(id, runs, cols);
    if (isNew) { MFA.persist(); checkHandoff(id, runs); MFA.checkStuck(id, runs); }
  };

  // ---------- share a readable summary ----------
  MFA.share = async function (id, runs, cols) {
    const lab = MFA.labs[id]; const s = MFA.store[id] || {}; const q = s.inqObj ? s.inqObj.q : null;
    const last = runs[runs.length - 1], prev = runs[runs.length - 2];
    const strip = h => String(h).replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{2,}/g, '\n').trim();
    const verdict = $(`#inq-${id} .verdict`);
    const lines = [`My First AI · ${L(lab.title)}`];
    if (q) lines.push(`${tr('探究問題：', 'Question: ')}${L(q.text)}`);
    if (q && s.inq && s.inq.pred[q.id]) lines.push(`${tr('我的預測：', 'My prediction: ')}${(s.inqObj.options().find(o => o.v === s.inq.pred[q.id]) || {}).label || ''}`);
    if (prev) lines.push(strip(sentence(prev, last, cols)));
    else if (last) lines.push(cols.map(c => `${lbl(c)} ${show(last, c)}`).join(tr('，', ', ')));
    if (verdict) lines.push(strip(verdict.innerHTML.split('<details')[0]));
    lines.push(`${tr('自己試試看：', 'Try it: ')}${location.href.split('#')[0]}#${id}`);
    const text = lines.join('\n');
    try { await navigator.clipboard.writeText(text); MFA.toast(tr('已複製實驗摘要，可以貼到 LINE 或報告裡', 'Summary copied — paste it anywhere')); }
    catch (e) { MFA.modal(`<b>${tr('實驗摘要', 'Summary')}</b><textarea style="min-height:180px" readonly>${esc(text)}</textarea><div class="small">${tr('自動複製失敗，請手動全選複製。', 'Copy failed — select and copy manually.')}</div>`); }
  };
  MFA.modal = function (html) {
    let m = $('#mfa-modal'); if (!m) { m = document.createElement('div'); m.id = 'mfa-modal'; m.className = 'modal'; document.body.appendChild(m); }
    m.innerHTML = `<div class="shade"></div><div class="box">${html}<div class="btns"><button class="btn dark" id="modal-x">${tr('關閉', 'Close')}</button></div></div>`;
    m.classList.add('open'); $('#modal-x').onclick = () => m.classList.remove('open'); $('.shade', m).onclick = () => m.classList.remove('open');
  };

  // ---------- proactive tutor nudges ----------
  MFA.checkStuck = function (id, runs) {
    const s = MFA.store[id] || {}; const n = runs.length; let msg = null;
    const same = (a, b) => JSON.stringify(Object.entries(a.params).filter(([k]) => k[0] !== '_' && k !== 'seed')) === JSON.stringify(Object.entries(b.params).filter(([k]) => k[0] !== '_' && k !== 'seed'));
    const q = s.inqObj && s.inqObj.q;
    if (n >= 3 && same(runs[n - 1], runs[n - 2]) && same(runs[n - 2], runs[n - 3])) msg = tr(`你已經用一模一樣的設定訓練了 3 次。試著只改變「${q ? L(q.varName) : '一個設定'}」再訓練，才看得出它的影響。`, `You trained 3 times with identical settings. Change only “${q ? L(q.varName) : 'one setting'}” and train again to see its effect.`);
    else if (n >= 2 && q && !(s.inq && s.inq.pred[q.id])) msg = tr('你已經訓練了好幾次，但還沒選預測。先在「探究問題」選一個預測，系統才會幫你比較和解釋。', 'You have trained a few times but have not made a prediction. Pick one in the inquiry card so the comparison and explanation can appear.');
    else if (n >= 2 && q && runs[n - 1].params[q.var] === runs[n - 2].params[q.var] && !same(runs[n - 1], runs[n - 2])) msg = tr(`最近兩次你改的不是「${L(q.varName)}」。要回答目前的探究問題，請改變「${L(q.varName)}」。`, `Your last change was not to “${L(q.varName)}”. To answer the current question, change “${L(q.varName)}”.`);
    if (msg && MFA.Tutor) MFA.Tutor.nudge(msg);
  };

  // ---------- onboarding tour ----------
  const TOUR = [
    ['① 每個實驗都從一個「探究問題」開始。可以用下拉選單換問題。', '① Every lab starts with an inquiry question. Use the drop-down to switch questions.'],
    ['② 動手前先猜猜看：選一個你預測的結果。', '② Before experimenting, guess: pick your predicted outcome.'],
    ['③ 控制變因：一次只改一個設定，其他保持不變。', '③ Controlled variables: change one setting at a time and keep the rest the same.'],
    ['④ 按這裡讓模型真的訓練。改變設定後再訓練一次，就能比較。', '④ Press here to really train the model. Change a setting and train again to compare.'],
    ['⑤ 每次訓練都會記在這裡，系統會自動用文字比較，也可以勾兩次並排比較。', '⑤ Every run is recorded here with an automatic written comparison; tick two runs to compare side by side.'],
    ['⑥ 程式碼判讀：設定會同步改寫 Python 程式碼，點一行看說明。', '⑥ Code reading: your settings rewrite the Python live — tap a line for an explanation.']
  ];

  const DEMO = {
    fruit: { noise: { ctl: ['slider', 'fr-noise'], v: [0.1, 0.8] }, n: { ctl: ['slider', 'fr-n'], v: [5, 40] }, epochs: { ctl: ['slider', 'fr-ep'], v: [20, 400] },
      feat: { pre: [['select', 'fr-fx', 'size'], ['select', 'fr-fy', 'elong']], ctl: ['select2'], v: [['color', 'weight'], ['size', 'elong']] } },
    cluster: { k: { ctl: ['slider', 'cl-k'], v: [2, 6] }, init: { ctl: ['seg', 'cl-init'], v: ['random', 'k-means++'] }, spread: { ctl: ['slider', 'cl-sp'], v: [0.6, 2] },
      std: { pre: [['select', 'cl-fx', 'dining'], ['select', 'cl-fy', 'visits']], ctl: ['seg', 'cl-std'], v: ['off', 'on'] } },
    road: { ep: { ctl: ['slider', 'rd-ep'], v: [10, 400] }, gamma: { ctl: ['slider', 'rd-g'], v: [0.2, 0.95] }, eps: { ctl: ['slider', 'rd-e'], v: [0, 0.2] } },
    umbrella: { hid: { pre: [['seg', 'um-who', 'mei']], ctl: ['seg', 'um-hid'], v: [0, 3] }, lr: { ctl: ['slider', 'um-lr'], v: [0.05, 2] }, ep: { ctl: ['slider', 'um-ep'], v: [30, 600] } },
    mlp: { model: { pre: [['seg', 'mp-set', 'ripe']], once: true }, neurons: { ctl: ['slider', 'mp-neu'], v: [2, 16] } },
    ae: { bn: { ctl: ['seg', 'ae-bn'], v: [1, 3] }, ep: { ctl: ['slider', 'ae-ep'], v: [20, 400] } },
    dqn: { ep: { ctl: ['slider', 'dq-ep'], v: [40, 200] }, enc: { ctl: ['seg', 'dq-enc'], v: ['onehot', 'xy'] } },
    nexttoken: { n: { ctl: ['slider', 'nt-n'], v: [1, 4] }, temp: { ctl: ['slider', 'nt-t'], v: [0.3, 2] } },
    pref: { beta: { pre: [['click', 'pf-auto']], ctl: ['slider', 'pf-beta'], v: [0, 3] } }
  };
  function setCtl(kind, id, v) {
    if (kind === 'slider') { const e = $('#' + id); if (!e) return; e.value = v; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); flash(e); }
    else if (kind === 'select') { const e = $('#' + id); if (!e) return; e.value = v; e.dispatchEvent(new Event('change')); flash(e); }
    else if (kind === 'seg') { const b = $(`[data-seg="${id}"] button[data-v="${v}"]`); if (b && !b.classList.contains('on')) b.click(); if (b) flash(b); }
    else if (kind === 'click') { const b = $('#' + id); if (b) { b.click(); flash(b); } }
  }
  function flash(e) { const c = e.closest('.card') || e; c.classList.remove('collapsed'); e.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.remove('flash-target'); void c.offsetWidth; c.classList.add('flash-target'); }
  function banner(html) { let b = $('#demo-banner'); if (!b) { b = document.createElement('div'); b.id = 'demo-banner'; document.body.appendChild(b); } b.innerHTML = html; b.className = html ? 'open' : ''; }
  // after a demo: hand the controls to the learner
  function ctlEl(d) {
    const k = d.ctl ? d.ctl[0] : null, i = d.ctl ? d.ctl[1] : null;
    if (k === 'select2') return $('#fr-fx');
    if (k === 'slider' || k === 'select') return $('#' + i);
    if (k === 'seg') return $(`[data-seg="${i}"]`);
    const p = (d.pre || [])[0]; if (p) return p[0] === 'seg' ? $(`[data-seg="${p[1]}"]`) : $('#' + p[1]);
    return null;
  }
  function pointAt(el) {
    if (!el) return; const box = el.closest('.ctl') || el; const card = box.closest('.card'); if (card) card.classList.remove('collapsed');
    $$('.try-here').forEach(x => x.classList.remove('try-here'));
    box.classList.add('try-here'); box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const off = () => box.classList.remove('try-here'); box.addEventListener('input', off, { once: true }); box.addEventListener('click', off, { once: true });
  }
  function handoff(id, q, d) {
    const vn = esc(L(q.varName)); const s = MFA.store[id];
    s._handoff = { var: q.var, runs: s.runs.length };
    banner(`<b>${tr('換你動手！', 'Your turn!')}</b> ${tr(`把「${vn}」改成和示範不同的值，其他不動，再按訓練。`, `Set “${vn}” to a value the demo did not use, keep the rest, and train.`)}
      <button class="btn sm go" id="demo-go">${tr(`帶我去改「${vn}」`, `Show me “${vn}”`)}</button><button class="btn sm" id="demo-stop">${tr('關閉', 'Close')}</button>`);
    $('#demo-go').onclick = () => { banner(''); pointAt(ctlEl(d)); };
    $('#demo-stop').onclick = () => banner('');
  }
  function checkHandoff(id, runs) {
    const s = MFA.store[id]; const h = s && s._handoff; if (!h || runs.length <= h.runs) return;
    const last = runs[runs.length - 1], prev = runs[runs.length - 2];
    if (prev && String(last.params[h.var]) !== String(prev.params[h.var])) {
      s._handoff = null; $$('.try-here').forEach(x => x.classList.remove('try-here'));
      banner(`<b>${tr('你完成了自己的第一個實驗！', 'You ran your own experiment!')}</b> ${tr('看看「探究問題」卡片裡的解釋，或換一個探究問題繼續。', 'Read the explanation in the inquiry card, or pick another question.')} <button class="btn sm" id="demo-stop">${tr('好', 'OK')}</button>`);
      $('#demo-stop').onclick = () => banner(''); setTimeout(() => { if ($('#demo-banner') && /第一個實驗|own experiment/.test($('#demo-banner').textContent)) banner(''); }, 9000);
    }
  }
  const tutorialTitle = () => tr('互動式操作導覽', 'Interactive Tutorial');
  let activeTour = null;

  MFA.tour = function (id) {
    const s = MFA.store[id];
    if (!s?.inqObj || !DEMO[id] || activeTour) return;
    const q = () => s.inqObj.q;
    const question = q().id;
    const d = DEMO[id][question];
    if (!d) return;
    banner('');
    s._handoff = null;
    MFA.ls.set('mfa.tour.' + id, '1');
    const box = document.createElement('div');
    box.id = 'tour';
    box.className = 'open';
    box.innerHTML = `<div class="tb">
      <div class="small"></div><div class="steps">${TOUR.map(() => '<i></i>').join('')}</div>
      <div class="tour-copy" aria-live="polite"></div>
      <div class="btns">
        <button class="btn sm" id="tour-p"></button><button class="btn go sm" id="tour-play"></button>
        <button class="btn sm" id="tour-n"></button><button class="btn sm" id="tour-s"></button>
      </div></div>`;
    document.body.appendChild(box);
    const prev = $('#tour-p'), play = $('#tour-play'), next = $('#tour-n');
    const inquiry = sel => $('#inq-' + id + ' ' + sel);
    const train = () => $('main .lab-grid .btns .btn.go');
    const history = () => $('main [id$="-hist"]');
    const line = () => {
      const lines = $$('#code-' + id + ' .ln');
      const explained = el => s.cp.lines[+el.dataset.i]?.e;
      return lines.find(el => el.classList.contains('chg') && explained(el)) || lines.find(explained) || lines[0];
    };
    const targets = [() => inquiry('.inq-sel') || inquiry('.q'), () => inquiry('.opts'), () => ctlEl(d), train, history, line];
    let i = 0, paused = false, hi, target, timer, due, remaining, pending, before = null;
    let copy;

    function paint() {
      $('.small', box).textContent = tutorialTitle() + ' · ' + (i + 1) + '/' + TOUR.length;
      $$('.steps i', box).forEach((dot, k) => dot.classList.toggle('on', k <= i));
      const body = $('.tour-copy', box);
      const text = copy();
      if (body.textContent !== text) { body.textContent = text; body.scrollTop = 0; }
      prev.textContent = tr('上一步', 'Previous');
      play.textContent = paused ? tr('繼續', 'Resume') : tr('暫停', 'Pause');
      next.textContent = tr('下一步', 'Next');
      $('#tour-s').textContent = tr('結束導覽', 'End tutorial');
      prev.disabled = i === 0;
      next.disabled = i === TOUR.length - 1;
    }
    function highlight(find) {
      hi?.classList.remove('tour-hi');
      target = find;
      hi = find?.();
      if (!hi) return;
      hi.closest('.card')?.classList.remove('collapsed');
      hi.classList.add('tour-hi');
      hi.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
    }
    // One pending action per tour. Pausing preserves the unread part of the delay.
    function schedule(fn, ms) {
      clearTimeout(timer);
      pending = fn;
      remaining = ms;
      if (paused) return;
      due = performance.now() + ms;
      timer = setTimeout(() => { if (activeTour === session) fn(); }, ms);
    }
    function stopRun() {
      const running = before !== null && s.runs.length === before;
      before = null;
      if (running && MFA.current?.id === id) MFA.render();
    }
    function end(complete = false) {
      clearTimeout(timer);
      highlight(null);
      document.removeEventListener('change', changed);
      box.remove();
      activeTour = null;
      stopRun();
      if (complete && s.runs.length) handoff(id, q(), d);
    }
    function step(index) {
      if (index >= TOUR.length) return end(true);
      if (index < 0) return;
      highlight(null);
      stopRun();
      i = index;
      copy = () => L(TOUR[i]);
      paint();
      schedule(() => {
        highlight(targets[i]);
        schedule(demonstrate, 1500);
      }, Math.max(4200, copy().length * tr(170, 65)));
    }
    function explain(text) {
      copy = text;
      paint();
      schedule(() => step(i + 1), Math.max(5200, Math.min(16000, copy().length * tr(190, 70))));
    }
    function settings(round, done) {
      const actions = round ? [] : [...(d.pre || [])];
      if (!d.once) {
        const value = d.v[round];
        if (d.ctl[0] === 'select2') actions.push(['select', 'fr-fx', value[0]], ['select', 'fr-fy', value[1]]);
        else actions.push([...d.ctl, value]);
      }
      function apply() {
        if (!actions.length) return done();
        setCtl(...actions.shift());
        schedule(apply, 950);
      }
      apply();
    }
    function run(round) {
      const button = train();
      if (!button || button.disabled) {
        end();
        return MFA.toast(tr('請等目前的實驗完成再啟動導覽。', 'Wait for the current run to finish before starting the tutorial.'));
      }
      before = s.runs.length;
      session.round = round;
      copy = () => d.once ? tr('正在比較兩個模型…', 'Comparing both models…') :
        tr('正在執行第 ' + (round + 1) + ' 次實驗…', 'Running experiment ' + (round + 1) + '…');
      paint();
      button.click();
      let attempts = 0;
      function check() {
        if (s.runs.length <= before) {
          if (++attempts < 600) return schedule(check, 100);
          end();
          return MFA.toast(tr('未取得實驗紀錄，請檢查設定。', 'No run recorded. Check your settings.'));
        }
        before = null;
        if (!round && !d.once) {
          copy = () => tr('第一次結果已記錄。現在只改變「' + L(q().varName) + '」，再做一次。', 'First result saved. Change only “' + L(q().varName) + '” and run again.');
          paint();
          schedule(() => {
            highlight(targets[2]);
            schedule(() => settings(1, () => { highlight(train); schedule(() => run(1), 1300); }), 1200);
          }, 4200);
        } else {
          highlight(() => inquiry('.verdict-box'));
          explain(() => inquiry('.verdict-box .verdict')?.innerText.split('\n').slice(0, 3).join(' ') || L(q().why));
        }
      }
      schedule(check, 500);
    }
    function demonstrate() {
      if (i === 0) {
        const select = inquiry('.inq-sel');
        if (select) { select.value = s.inq.qi; select.dispatchEvent(new Event('change')); }
        highlight(() => inquiry('.q'));
        explain(() => L(q().text));
      } else if (i === 1) {
        const opt = inquiry('.opts input:checked') || inquiry('.opts input');
        opt?.click();
        explain(() => tr('已記下預測「', 'Prediction saved: “') + inquiry('.opts label.on')?.textContent.trim() + tr('」。稍後用結果驗證。', '”. Compare it with the result later.'));
      } else if (i === 2) {
        settings(0, () => explain(() => tr('已設定「' + L(q().varName) + '」。接著觀察「' + L(q().metricName) + '」。', '“' + L(q().varName) + '” is set. Watch “' + L(q().metricName) + '” next.')));
      } else if (i === 3) {
        run(0);
      } else if (i === 4) {
        const picks = $$('input[data-run]', history()).slice(0, 2);
        const ids = picks.map(el => el.dataset.run);
        for (const key of ids.reverse()) {
          const cb = $('input[data-run="' + key + '"]', history());
          if (!cb.checked) cb.click();
        }
        highlight(() => $('.verdict', history()) || history());
        explain(() => $('.verdict', history())?.textContent || tr('先完成訓練，才能比較紀錄。', 'Complete training first to compare runs.'));
      } else {
        line()?.click();
        explain(() => $('#codex-' + id).textContent);
      }
    }
    const session = activeTour = {
      id, end,
      redraw() {
        if (target) highlight(target);
        if (i === 5 && target && !$('#code-' + id + ' .sel')) line()?.click();
        paint();
        // Lab re-rendering cancels unfinished training. Resume only the missing run.
        if (before !== null && s.runs.length === before) {
          before = null;
          schedule(() => run(session.round), 500);
        }
      }
    };
    prev.onclick = () => step(i - 1);
    next.onclick = () => step(i + 1);
    $('#tour-s').onclick = () => end();
    play.onclick = () => {
      paused = !paused;
      if (paused) {
        clearTimeout(timer);
        remaining = Math.max(0, due - performance.now());
      } else schedule(pending, remaining);
      paint();
    };
    function changed(event) {
      if (event.target.matches('.inq-sel') && q().id !== question) end();
    }
    document.addEventListener('change', changed);
    step(0);
  };

  // ---------- concept links between labs + quick checks ----------
  MFA.LINKS = {
    fruit: { c: [['監督式學習', 'supervised learning'], ['特徵與標籤', 'features & labels'], ['訓練／測試資料', 'train/test data'], ['過度擬合', 'overfitting']],
      next: [['umbrella', ['一個神經元，其實就是更有彈性的分類器', 'A neuron is a more flexible classifier']], ['mlp', ['同一個水果問題，換成多層感知器來比較', 'The same fruit problem with a multi-layer perceptron']]],
      check: { q: ['為什麼要把資料分成訓練集和測試集？', 'Why split data into training and test sets?'], o: [['讓訓練更快', 'To train faster'], ['用沒看過的資料檢查模型是否真的學會', 'To check on unseen data whether the model really learned'], ['讓資料變多', 'To get more data']], a: 1 } },
    cluster: { c: [['非監督式學習', 'unsupervised learning'], ['距離與標準化', 'distance & standardisation'], ['選擇群數 K', 'choosing K']],
      next: [['ae', ['資料欄位太多時，用自編碼器先學新特徵再分群', 'With many columns, learn new features with an autoencoder, then cluster']]],
      check: { q: ['K-means 的結果需要人類做什麼？', 'What do humans still need to do with K-means results?'], o: [['什麼都不用', 'Nothing'], ['解讀每一群代表的意義', 'Interpret what each group means'], ['提供每位顧客的正確群別', 'Provide each customer’s correct group']], a: 1 } },
    road: { c: [['獎勵', 'rewards'], ['探索與利用', 'exploration vs exploitation'], ['Q 值', 'Q-values']],
      next: [['dqn', ['用神經網路取代 Q 表（深度 Q 網路）', 'Replace the Q-table with a network (DQN)']], ['pref', ['ChatGPT 的「偏好回饋」也用到強化學習的想法', 'ChatGPT’s preference tuning also uses reinforcement-learning ideas']]],
      check: { q: ['如果把「每走一步」的獎勵設為 0，可能發生什麼？', 'If the per-step reward is 0, what might happen?'], o: [['車子一定走最短路', 'The car always takes the shortest path'], ['繞遠路也不吃虧，路徑可能變長', 'Detours cost nothing, so paths may get longer'], ['車子不會動', 'The car will not move']], a: 1 } },
    umbrella: { c: [['權重與偏差', 'weights & bias'], ['損失函數', 'loss function'], ['梯度下降', 'gradient descent'], ['激活函數', 'activation function']],
      next: [['mlp', ['把神經元疊成多層，就是深度學習', 'Stack neurons in layers and you get deep learning']], ['ae', ['自編碼器也是由這些神經元組成', 'Autoencoders are built from the same neurons']], ['dqn', ['DQN 用神經網路估計 Q 值', 'DQN estimates Q-values with a network']]],
      check: { q: ['梯度下降每一步在做什麼？', 'What does each gradient-descent step do?'], o: [['隨機換一組權重', 'Pick random weights'], ['把權重往讓損失變小的方向調一點', 'Nudge weights in the direction that lowers the loss'], ['刪掉錯的資料', 'Delete wrong data']], a: 1 } },
    mlp: { c: [['多層感知器', 'multi-layer perceptron'], ['非線性邊界', 'non-linear boundaries'], ['參數量與過度擬合', 'parameters & overfitting']],
      next: [['nexttoken', ['大型語言模型就是參數超多的神經網路', 'Large language models are neural networks with huge numbers of parameters']]],
      check: { q: ['資料用一條直線就能分好時，換成很深的網路通常會？', 'If a straight line already separates the data, a very deep network usually…'], o: [['大幅提升準確率', 'improves accuracy a lot'], ['差不多，甚至更容易過度擬合', 'does about the same, and may overfit more'], ['一定變差', 'always does worse']], a: 1 } },
    ae: { c: [['自監督', 'self-supervision'], ['特徵學習', 'feature learning'], ['壓縮與重建', 'compression & reconstruction']],
      next: [['nexttoken', ['「預測下一個字」同樣是資料自己當答案', 'Next-token prediction also uses the data as its own answer']], ['concepts', ['圖像生成模型也會學「壓縮後的特徵」', 'Image generators also learn compressed features']]],
      check: { q: ['自編碼器訓練時的「答案」是什麼？', 'What is the “answer” when training an autoencoder?'], o: [['人工標註的客群', 'Human-labelled groups'], ['輸入資料本身', 'The input data itself'], ['K-means 的結果', 'The K-means result']], a: 1 } },
    dqn: { c: [['函數近似', 'function approximation'], ['經驗回放', 'experience replay'], ['目標網路', 'target network']],
      next: [['pref', ['人類偏好回饋（RLHF）', 'Human preference feedback (RLHF)']]],
      check: { q: ['DQN 比 Q 表更有優勢的情況是？', 'When does DQN beat a Q-table?'], o: [['狀態很少的小地圖', 'Tiny maps with few states'], ['狀態多到表格存不下（例如影像輸入）', 'When there are too many states for a table (e.g. image input)'], ['不需要獎勵時', 'When there are no rewards']], a: 1 } },
    nexttoken: { c: [['詞元', 'tokens'], ['自監督預訓練', 'self-supervised pre-training'], ['溫度', 'temperature'], ['推論', 'inference']],
      next: [['pref', ['加上人類偏好，讓模型更聽話', 'Add human preferences to make the model more helpful']], ['concepts', ['分清楚提示詞、訓練、推論', 'Tell prompts, training and inference apart']]],
      check: { q: ['溫度調高時，生成內容通常會？', 'Raising the temperature usually makes output…'], o: [['更保守、更重複', 'safer and more repetitive'], ['更多變，但可能不通順', 'more varied but possibly incoherent'], ['完全一樣', 'exactly the same']], a: 1 } },
    pref: { c: [['獎勵模型', 'reward model'], ['人類偏好回饋', 'human preference feedback']],
      next: [['concepts', ['整理現代 AI 的關鍵概念', 'Wrap up the key ideas of modern AI']]],
      check: { q: ['偏好回饋中，標註員主要做什麼？', 'In preference feedback, what do raters mainly do?'], o: [['寫出標準答案', 'Write the perfect answer'], ['比較兩個回答，選比較好的', 'Compare two answers and pick the better one'], ['調整學習率', 'Tune the learning rate']], a: 1 } },
    concepts: { c: [['提示詞／訓練／推論', 'prompt / training / inference'], ['擴散生成', 'diffusion generation']],
      next: [['test', ['做「後測」，看看自己進步多少', 'Take the post-test to see how much you learned']], ['map', ['回到學習地圖檢查還缺哪些概念', 'Check the learning map for missing concepts']]],
      check: { q: ['在 ChatGPT 輸入提示詞時，模型的權重會改變嗎？', 'Do the model’s weights change when you type a prompt?'], o: [['會，每次都重新訓練', 'Yes, it retrains each time'], ['不會，這是推論', 'No — this is inference']], a: 1 } }
  };
  function savedFlow(id) { const s = MFA.store[id]; if (s && s.flow) return s.flow.done || s.flow; return (saved[id] && saved[id].flow) || {}; }
  function labStatus(id) { const p = MFA.progress[id] || {}; if (p.doneAt) return 'done'; const f = savedFlow(id); return (p.trains || p.openedAt || Object.keys(f).length > 1) ? 'doing' : 'todo'; }
  MFA.labStatus = labStatus;
  const STATUS_TXT = () => ({ done: '<span><i class="dot done"></i>' + tr('已完成', 'done') + '</span>', doing: '<span><i class="dot doing"></i>' + tr('進行中', 'in progress') + '</span>', todo: '<span><i class="dot"></i>' + tr('還沒開始', 'not started') + '</span>' });
  const stepsDone = id => { const f = savedFlow(id); return MFA.STEPS.filter(x => f[x[0]]).length; };
  function linkCard(id) {
    const k = MFA.LINKS[id]; if (!k) return '';
    const nm = x => x === 'test' ? tr('前測／後測', 'Pre/post test') : x === 'map' ? tr('學習地圖', 'Learning map') : L(MFA.labs[x].title);
    const prog = MFA.progress[id] || {}; const ans = (prog.check != null) ? prog.check : null;
    return `<div class="card tint1" id="link-card"><span class="sec-label">${tr('這次學到的概念，之後會在哪裡出現', 'Where these ideas show up next')}</span>
      <div>${k.c.map(c => `<span class="chip">${esc(L(c))}</span>`).join('')}</div>
      <div class="next-cards">${k.next.map(([x, why]) => { const st = MFA.labs[x] ? labStatus(x) : null;
        return `<a class="next-card ${MFA.labs[x] ? 'st' + MFA.labs[x].stage : ''}" href="#${x}"><span class="nc-t">${esc(nm(x))}</span><span class="nc-w">${esc(L(why))}</span>
          <span class="nc-s">${st ? STATUS_TXT()[st] : '<span></span>'}<b>${MFA.icon('arrow', 16)}</b></span></a>`; }).join('')}</div>
      <div class="card" style="margin:8px 0 0"><b>${tr('概念小檢查', 'Quick concept check')}</b>：${esc(L(k.check.q))}
        <div class="opts">${k.check.o.map((o, i) => `<label class="${ans === i ? 'on' : ''}"><input type="radio" name="chk-${id}" value="${i}" ${ans === i ? 'checked' : ''}> ${esc(L(o))}</label>`).join('')}</div>
        <div class="chk-res small">${ans == null ? '' : ans === k.check.a ? '' + tr('答對了！', 'Correct!') : '' + tr('再想想看，答案是：', 'Not quite — the answer is: ') + esc(L(k.check.o[k.check.a]))}</div></div></div>`;
  }

  // keep the header's step counter in sync with the 6-step bar
  const _paint = MFA.Flow.prototype.paint;
  MFA.Flow.prototype.paint = function () {
    _paint.apply(this, arguments);
    const a = $('#hd-map'); const lab = MFA.labs[this.labId]; if (!a || !lab) return;
    const sl = Object.values(MFA.labs).filter(l => l.stage === lab.stage); const pos = sl.indexOf(lab) + 1;
    a.innerHTML = MFA.icon('map', 16) + '<span>' + tr(`階段 ${lab.stage} · 第 ${pos}/${sl.length} 個實驗 · 探究 ${stepsDone(lab.id)}/6`, `Stage ${lab.stage} · lab ${pos}/${sl.length} · steps ${stepsDone(lab.id)}/6`) + '</span>';
  };

  // ---------- page enhancements applied after every lab render ----------
  MFA.enhance = function (main, lab) {
    if (!lab) return; MFA.ls.set('mfa.last', lab.id);
    const s = MFA.store[lab.id] || {};
    // lab header buttons
    const head = $('.labhead', main);
    if (head) {
      const bar = document.createElement('div'); bar.className = 'btns'; bar.style.marginTop = '10px';
      const sl = Object.values(MFA.labs).filter(l => l.stage === lab.stage); const pos = sl.indexOf(lab) + 1;
      bar.innerHTML = `<a class="btn sm" href="#map" id="hd-map" style="text-decoration:none">${MFA.icon('map', 16)}<span>${tr(`階段 ${lab.stage} · 第 ${pos}/${sl.length} 個實驗 · 探究 ${stepsDone(lab.id)}/6`, `Stage ${lab.stage} · lab ${pos}/${sl.length} · steps ${stepsDone(lab.id)}/6`)}</span></a>` + (s.inqObj && DEMO[lab.id] ? `<button class="btn sm" id="hd-tour">${MFA.icon('compass', 16)}${tutorialTitle()}</button>` : '');
      head.appendChild(bar);
      if (s.inqObj && DEMO[lab.id]) $('#hd-tour').onclick = () => MFA.tour(lab.id);
    }
    // concept links + quick check
    const wrap = document.createElement('div'); wrap.innerHTML = linkCard(lab.id); if (wrap.firstElementChild) main.appendChild(wrap.firstElementChild);
    $$(`input[name="chk-${lab.id}"]`, main).forEach(r => r.onchange = () => {
      const p = MFA.progress[lab.id] = MFA.progress[lab.id] || {}; p.check = +r.value; MFA.saveProgress();
      const c = $('#link-card'); c.outerHTML = linkCard(lab.id); MFA.enhanceLinks(lab.id);
    });
    // collapsible cards + full-screen charts
    const narrow = window.innerWidth < 760;
    $$('.lab-grid .card', main).forEach(card => {
      const lbl = card.firstElementChild;
      if (lbl && lbl.classList.contains('sec-label') && !card.classList.contains('inq')) {
        lbl.classList.add('toggle'); lbl.title = tr('點一下可收合', 'Tap to collapse');
        lbl.onclick = () => { card.classList.toggle('collapsed'); if (!card.classList.contains('collapsed') && MFA.current && MFA.current.redraw) MFA.current.redraw(); };
        if (narrow && /程式碼判讀|Code reading/.test(lbl.textContent)) card.classList.add('collapsed');
      }
      if ($('canvas', card) && !$('.fs-btn', card)) {
        const b = document.createElement('button'); b.className = 'fs-btn'; b.type = 'button'; b.textContent = '⤢'; b.title = tr('全螢幕', 'Full screen');
        b.onclick = () => { card.classList.toggle('full'); document.body.classList.toggle('noscroll', card.classList.contains('full')); b.textContent = card.classList.contains('full') ? '✕' : '⤢'; window.dispatchEvent(new Event('resize')); };
        card.appendChild(b);
      }
    });
    // Lab rendering replaces controls on language changes. Rebind to the new DOM.
    if (activeTour?.id === lab.id) activeTour.redraw();
    if (s.inqObj && DEMO[lab.id]) {
      const first = setTimeout(() => {
        if (MFA.current === lab && !MFA.ls.get('mfa.tour.' + lab.id) && !MFA.ls.get('mfa.tour.off')) MFA.tour(lab.id);
      }, 600);
      MFA.onCleanup(() => {
        clearTimeout(first);
        if (activeTour?.id === lab.id) queueMicrotask(() => {
          if (MFA.current !== lab && activeTour?.id === lab.id) activeTour.end();
        });
      });
    }
  };
  MFA.enhanceLinks = function (id) {
    $$(`input[name="chk-${id}"]`).forEach(r => r.onchange = () => {
      const p = MFA.progress[id] = MFA.progress[id] || {}; p.check = +r.value; MFA.saveProgress();
      $('#link-card').outerHTML = linkCard(id); MFA.enhanceLinks(id);
    });
  };

  // ---------- learning map ----------
  MFA.pages.map = function (main) {
    const labs = Object.values(MFA.labs);
    const done = labs.filter(l => labStatus(l.id) === 'done').length;
    const last = MFA.ls.get('mfa.last');
    const nextLab = labs.find(l => labStatus(l.id) === 'doing') || labs.find(l => labStatus(l.id) !== 'done');
    const icon = { done: '', doing: '', todo: '' };
    main.innerHTML = `<div class="card"><h1>${tr('學習地圖', 'Learning map')}</h1>
      <p>${tr('四個階段一步步連起來。完成一個實驗的六步探究（看到「解釋」），它就會打勾，對應的概念也會亮起來。點任何一個實驗就能直接前往。', 'The four stages build on each other. Finish a lab’s six inquiry steps (reach “Explain”) to tick it and light up its concepts. Tap any lab to go there.')}</p>
      <div class="progbar" style="height:14px"><div style="width:${(done / labs.length * 100).toFixed(0)}%;background:var(--terra)"></div></div>
      <div class="small" style="margin-top:4px">${tr(`已完成 ${done} / ${labs.length} 個實驗`, `${done} of ${labs.length} labs completed`)}</div>
      ${nextLab ? `<div class="btns"><a class="btn go" href="#${nextLab.id}" style="text-decoration:none">${labStatus(nextLab.id) === 'doing' ? tr('繼續', 'Continue') : tr('建議下一個', 'Suggested next')}：${esc(L(nextLab.title))}</a></div>` : `<div class="verdict ok">${tr('全部完成！別忘了做後測。', 'All done! Don’t forget the post-test.')} <a href="#test">${tr('前往後測', 'Go to the post-test')}</a></div>`}</div>
      <div class="grid g4">${[1, 2, 3, 4].map(st => `<div class="stage-card st${st}"><div class="num">0${st}</div><h3>${esc(L(MFA.STAGES[st].name))}</h3>
        ${labs.filter(l => l.stage === st).map(l => { const k = MFA.LINKS[l.id] || { c: [] }; const ss = labStatus(l.id); const n = stepsDone(l.id);
          return `<a class="map-lab ${l.id === last ? 'here' : ''}" href="#${l.id}" id="map-${l.id}">
            <div class="ml-t"><i class="dot ${ss}"></i>${esc(L(l.short))}${l.id === last ? ` <span class="pill">${tr('上次在這裡', 'last visited')}</span>` : ''}</div>
            <div class="progbar" style="height:6px;margin:4px 0"><div style="width:${(n / 6 * 100).toFixed(0)}%"></div></div>
            <div class="small">${tr(`探究步驟 ${n}/6`, `Inquiry steps ${n}/6`)}${MFA.progress[l.id] && MFA.progress[l.id].check != null ? ' · ' + tr('已做小檢查', 'check done') : ''}</div>
            <div class="chips" style="margin-top:4px">${k.c.map(c => `<span class="chip ${ss === 'done' ? 'on' : ''}">${esc(L(c))}</span>`).join('')}</div></a>`; }).join('')}</div>`).join('')}</div>
      <div class="card" id="progress-code"><span class="sec-label">${tr('進度保存', 'Saving progress')}</span>
        <p class="warn" style="font-weight:600">${tr('你的進度與實驗紀錄只存在這台裝置的瀏覽器裡。換裝置、用無痕模式或清除瀏覽資料都會消失。', 'Your progress and runs are stored only in this device’s browser. Switching devices, private browsing or clearing browser data will lose them.')}</p>
        <p class="small">${tr('想換裝置繼續？先在這裡「產生進度碼」並複製，到新裝置的學習地圖貼上即可。進度碼只包含學習進度和實驗設定，不含個人資料。', 'To continue on another device, create a progress code here, copy it, then paste it into the learning map on the new device. The code holds only progress and lab settings, no personal data.')}</p>
        <div class="btns"><button class="btn go sm" id="pc-make">${tr('產生進度碼', 'Create progress code')}</button></div>
        <textarea id="pc-text" class="mono" style="min-height:90px;font-size:.78rem" placeholder="${tr('在這裡貼上進度碼…', 'Paste a progress code here…')}"></textarea>
        <div class="btns"><button class="btn sm" id="pc-copy">${tr('複製', 'Copy')}</button><button class="btn sm dark" id="pc-load">${tr('載入貼上的進度碼', 'Load pasted code')}</button></div>
        <div class="small" id="pc-msg"></div></div>`;
    const msg = t => { $('#pc-msg').innerHTML = t; };
    $('#pc-make').onclick = async () => { try { $('#pc-text').value = await MFA.exportCode(); msg(tr(`已產生（${$('#pc-text').value.length} 個字元），按「複製」後貼到新裝置。`, `Created (${$('#pc-text').value.length} characters). Copy it and paste it on the new device.`)); } catch (e) { msg('' + esc(e.message)); } };
    $('#pc-copy').onclick = async () => { const t = $('#pc-text'); if (!t.value) return; try { await navigator.clipboard.writeText(t.value); MFA.toast(tr('已複製', 'Copied')); } catch (e) { t.select(); msg(tr('請手動全選後複製。', 'Select all and copy manually.')); } };
    $('#pc-load').onclick = async () => { try { await MFA.importCode($('#pc-text').value); MFA.toast(tr('進度已載入', 'Progress loaded')); MFA.render(); } catch (e) { msg('' + tr('進度碼無法讀取，請確認有完整複製。', 'Could not read the code; make sure it was copied completely.')); } };
    if (last && $('#map-' + last)) setTimeout(() => { const e = $('#map-' + last); if (e && location.hash === '#map') e.scrollIntoView({ block: 'center' }); }, 100);
  };

  // ---------- progress code (export / import) ----------
  const b64 = { enc: u8 => { let s = ''; u8.forEach(c => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec: t => { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; return Uint8Array.from(atob(t), c => c.charCodeAt(0)); } };
  async function pipe(u8, Stream) { const st = new Blob([u8]).stream().pipeThrough(new Stream('deflate-raw')); return new Uint8Array(await new Response(st).arrayBuffer()); }
  MFA.exportCode = async function () {
    MFA.persist();
    const state = {}; Object.keys(saved).forEach(id => { const v = saved[id]; state[id] = Object.assign({}, v, { runs: (v.runs || []).slice(-10).map(r => ({ id: r.id, params: r.params, metrics: r.metrics })) }); });
    const u8 = new TextEncoder().encode(JSON.stringify({ v: 1, progress: MFA.progress, state }));
    if (window.CompressionStream) { try { return 'MFA1Z' + b64.enc(await pipe(u8, CompressionStream)); } catch (e) { /* fall through */ } }
    return 'MFA1P' + b64.enc(u8);
  };
  MFA.importCode = async function (code) {
    code = String(code || '').replace(/\s+/g, ''); if (!/^MFA1[ZP]/.test(code)) throw new Error('bad code');
    let u8 = b64.dec(code.slice(5)); if (code[4] === 'Z') u8 = await pipe(u8, DecompressionStream);
    const data = JSON.parse(new TextDecoder().decode(u8)); if (!data || data.v !== 1) throw new Error('bad version');
    MFA.progress = Object.assign({ _start: Date.now() }, data.progress || {}); MFA.saveProgress();
    saved = data.state || {}; MFA.ls.set(SKEY, JSON.stringify(saved));
    Object.keys(MFA.labs).forEach(k => { delete MFA.store[k]; delete MFA.store['_hist_' + k]; });
    MFA.refreshNav();
  };

  // ---------- teacher / classroom guide ----------
  MFA.pages.teacher = function (main) {
    const url = location.href.split('#')[0];
    main.innerHTML = `<div class="card"><h1>${tr('教師模式／課堂使用說明', 'Teacher guide')}</h1>
      <p>${tr('My First AI 不需安裝、不需帳號，學生用手機掃碼即可上課。以下是建議的課堂安排（可依時間刪減）。', 'My First AI needs no install or accounts; students join by scanning a QR code. Below is a suggested lesson plan (trim to fit).')}</p>
      <p>${tr('網址', 'URL')}：<span class="mono">${esc(url)}</span></p></div>
      <div class="grid g2">
        <div class="card"><h3>${tr('建議流程（約 2 × 50 分鐘）', 'Suggested flow (about 2 × 50 min)')}</h3><ol>
          <li>${tr('前測（5 分）：「前測／後測」頁，請學生用代號作答。', 'Pre-test (5 min) on the “Pre/post test” page, using participant codes.')}</li>
          <li>${tr('階段 1（30 分）：老師用「互動式操作導覽」帶一次水果分類，再讓學生分組做消費分群、道路探索。', 'Stage 1 (30 min): demo fruit classification with “Run a demo”, then groups do clustering and road exploration.')}</li>
          <li>${tr('階段 2（15 分）：帶傘判斷，用「單一樣本更新一步」逐步講解梯度下降。', 'Stage 2 (15 min): the umbrella lab; use “One-sample step” to walk through gradient descent.')}</li>
          <li>${tr('階段 3（20 分）：三組各選一個深度學習對照實驗，上台分享比較結果。', 'Stage 3 (20 min): three groups each take one comparison lab and present results.')}</li>
          <li>${tr('階段 4（20 分）：用班上自己的文字訓練「下一個字預測」，討論提示詞／訓練／推論。', 'Stage 4 (20 min): train next-token prediction on the class’s own text; discuss prompts vs training vs inference.')}</li>
          <li>${tr('後測（10 分）並匯出 CSV。', 'Post-test (10 min) and export the CSV.')}</li></ol></div>
        <div class="card"><h3>${tr('帶領技巧', 'Facilitation tips')}</h3><ul>
          <li>${tr('先要求學生「預測」再訓練，並口頭說明理由。', 'Ask students to predict and explain their reasoning before training.')}</li>
          <li>${tr('強調控制變因：比較時，系統會在只改一個條件時顯示 ✔，改太多時顯示 。', 'Stress controlled variables: the comparison shows ✓ when only one setting changed and otherwise.')}</li>
          <li>${tr('「分享這次實驗結果」可複製文字摘要，方便學生貼到作業或 LINE 群組。', '“Share this result” copies a text summary students can paste into assignments or chat.')}</li>
          <li>${tr('程式碼判讀：請學生找出「哪一行對應剛才改的設定」。', 'Code reading: ask students to find the line matching the setting they just changed.')}</li>
          <li>${tr('學生卡關時，AI 助教會主動提示；也可以在「」設定自己的 API 金鑰，啟用生成式 AI 助教（選配）。', 'When students get stuck the tutor nudges them; an optional generative-AI tutor can be enabled with your own API key under .')}</li></ul></div>
        <div class="card"><h3>${tr('資料與隱私', 'Data & privacy')}</h3><ul>
          <li>${tr('所有訓練都在學生自己的裝置上執行，不會上傳資料。', 'All training runs on each student’s device; nothing is uploaded.')}</li>
          <li>${tr('實驗紀錄與測驗結果只存在該裝置的瀏覽器；要收集請在每台裝置匯出 CSV。', 'Runs and test results stay in that device’s browser; export CSV on each device to collect them.')}</li>
          <li>${tr('請用代號，不要輸入真實姓名。', 'Use codes rather than real names.')}</li></ul></div>
        <div class="card"><h3>${tr('課前準備', 'Before class')}</h3><ul>
          <li>${tr('用投影片顯示首頁的 QR Code。', 'Show the home-page QR code on the projector.')}</li>
          <li>${tr('若教室網路不穩：網頁載入後即可離線操作所有實驗。', 'If Wi-Fi is unreliable: once loaded, every lab works offline.')}</li>
          <li>${tr('共用電腦結束後，可在「關於」頁清除學習進度。', 'On shared computers, clear progress from the About page afterwards.')}</li></ul>
          <div class="btns"><button class="btn sm" id="tc-tour">${MFA.ls.get('mfa.tour.off') ? tr('重新開啟首次導覽', 'Re-enable first-visit tours') : tr('關閉首次導覽（示範用電腦）', 'Turn off first-visit tours (demo machines)')}</button></div></div>
      </div>
      <p class="disclaimer">${tr('本作品為創意構想之原型，教育成效尚待實作驗證。', 'This is a prototype; educational effectiveness is yet to be verified.')}</p>`;
    $('#tc-tour').onclick = () => { if (MFA.ls.get('mfa.tour.off')) MFA.ls.del('mfa.tour.off'); else MFA.ls.set('mfa.tour.off', '1'); MFA.render(); };
  };
})();
