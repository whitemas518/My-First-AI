/* ============================================================
   core.js — app shell, language, shared lab components
   (inquiry flow, code-reading panel, charts, hints, history)
   ============================================================ */
(function (G) {
  const MFA = G.MFA = {};
  const store = (kind) => ({
    get(k) { try { return G[kind].getItem(k); } catch (e) { return null; } },
    set(k, v) { try { G[kind].setItem(k, v); } catch (e) { } },
    del(k) { try { G[kind].removeItem(k); } catch (e) { } }
  });
  // Bind storage to this page's participant, including the outgoing pagehide save.
  const device = store('localStorage');
  const profiles = () => JSON.parse(device.get('mfa.profiles') || '["P01"]');
  // Split legacy questionnaires by their original code without deleting the source.
  if (!device.get('mfa.profiles')) {
    const groups = new Map();
    for (const rec of JSON.parse(device.get('mfa.tests') || '[]')) {
      if (!groups.has(rec.code)) groups.set(rec.code, []);
      groups.get(rec.code).push(rec);
    }
    const ids = ['P01'];
    let ok = true;
    for (const rows of groups.values()) {
      const id = 'P' + String(ids.length + 1).padStart(2, '0');
      const data = JSON.stringify(rows), key = id + '.mfa.results';
      device.set(key, data);
      if (device.get(key) !== data) ok = false;
      ids.push(id);
    }
    if (ok) device.set('mfa.profiles', JSON.stringify(ids));
  }
  const current = () => profiles().includes(device.get('mfa.active')) ? device.get('mfa.active') : profiles()[0];
  const display = id => [id, device.get(id + '.mfa.name')].filter(Boolean).join('・');
  // Pin writes to this participant and lifetime, including delayed callbacks.
  function bindProfile(id) {
    MFA.profile = id;
    const owner = MFA.owner = {};
    const scoped = storage => {
      const key = k => id === 'P01' || k === 'mfa.lang' ? k : id + '.' + k;
      const live = () => owner === MFA.owner && profiles().includes(id);
      return {get:k=>storage.get(key(k)), set:(k,v)=>live() && storage.set(key(k),v), del:k=>live() && storage.del(key(k))};
    };
    MFA.ls = scoped(device);
    MFA.ss = scoped(store('sessionStorage'));
  }
  bindProfile(current());
  function erase(id) {
    // Old questionnaires were copied to per-person storage on migration.
    if (device.get('mfa.tests')) {
      const legacy = JSON.parse(device.get('mfa.tests'));
      const owned = JSON.parse(MFA.ls.get('mfa.results') || '[]');
      device.set('mfa.tests', JSON.stringify(legacy.filter(r=>!owned.some(x=>x.code===r.code && x.time===r.time))));
    }
    for (const kind of ['localStorage','sessionStorage']) {
      const storage = G[kind];
      for (const k of Object.keys(storage)) {
        if (k.startsWith(id+'.mfa.') || (id==='P01' && /^mfa\.(progress|results|game\..+|state\.v1|bridge\.v1|key|intro\.seen|last|tour\..+|nudge\.off|code\.show)$/.test(k))) storage.removeItem(k);
      }
    }
  }
  function profileMenu() {
    const menu = document.querySelector('#profile'), old = MFA.profile;
    menu.setAttribute('aria-label', tr('本機匿名體驗者', 'Local anonymous participant'));
    menu.title = display(old);
    menu.replaceChildren(...profiles().map(id => new Option(display(id), id)),
      new Option(tr('＋ 新增體驗者','＋ New participant'), '+'),
      new Option(tr('修改目前名稱','Rename current participant'), 'rename'),
      new Option(tr('刪除目前體驗者與資料','Delete current participant and data'), 'delete'));
    menu.value = old;
    menu.onchange = () => {
      let id = menu.value;
      menu.value = old;
      if (!profiles().includes(old)) return switchTo(current());
      if (id === 'rename') {
        const name = prompt(tr('修改目前名稱','Rename current participant'),device.get(old+'.mfa.name') || '');
        if (name === null || !profiles().includes(old)) return;
        device.set(old+'.mfa.name',name.trim());
        return profileMenu();
      }
      const remove = id === 'delete';
      if (remove && !confirm(tr(`要刪除「${display(old)}」及全部體驗紀錄嗎？遊戲進度、實驗室紀錄與前後測資料都會清除。`,`Delete ${display(old)} and all their game progress, lab records and pre/post tests?`))) return;
      const ids = profiles();
      const next = Math.max(+device.get('mfa.serial') || 0,...ids.map(x=>+x.slice(1))) + 1;
      if (remove) { ids.splice(ids.indexOf(old),1); id = ids[0]; }
      if (id === '+' || !id) {
        id = 'P' + String(next).padStart(2,'0');
        device.set('mfa.serial',String(next));
        ids.push(id);
      } else if (remove) device.set('mfa.serial',String(next-1));
      if (!remove) MFA.persist();
      device.set('mfa.profiles', JSON.stringify(ids));
      device.set('mfa.active',id);
      if (device.get('mfa.active')!==id || !profiles().includes(id) || (remove && profiles().includes(old)))
        return MFA.toast(tr('無法保存，請檢查本機儲存。','Check local storage.'));
      switchTo(id,remove);
    };
  }
  function switchTo(id, remove=false) {
    MFA.current = null;
    MFA.endTour?.();
    if (MFA.$('#stage')) MFA.closeStage();
    MFA.cleanup();
    if (remove) erase(MFA.profile);
    bindProfile(id);
    MFA.store = {};
    MFA.progress = JSON.parse(MFA.ls.get(PKEY) || '{}');
    MFA.progress._start ||= Date.now();
    MFA.reloadSaved();
    MFA.Tutor.msgs = [];
    MFA.$('#nudge')?.remove();
    MFA.$('#tutor')?.classList.remove('open');
    MFA.Tutor.repaint();
    MFA.render();
  }
  G.addEventListener('storage', e => {
    if (e.key==='mfa.profiles' && !profiles().includes(MFA.profile)) switchTo(current());
    else if (e.key==='mfa.profiles' || e.key?.endsWith('.mfa.name')) profileMenu();
  });
  MFA.lang = MFA.ls.get('mfa.lang') || ((navigator.language || '').startsWith('zh') ? 'zh' : 'zh');
  MFA.tr = (zh, en) => (MFA.lang === 'en' ? en : zh);
  MFA.L = a => (Array.isArray(a) ? (a.length > 1 ? MFA.tr(a[0], a[1]) : a[0]) : a);
  const tr = MFA.tr;
  MFA.store = {};          // per-lab state survives language switches & navigation
  MFA.labs = {};           // registered labs
  MFA.cleanups = [];
  MFA.onCleanup = f => MFA.cleanups.push(f);
  MFA.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  MFA.$ = (sel, root = document) => root.querySelector(sel);
  MFA.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  MFA.fmt = (v, d = 2) => (v == null || Number.isNaN(v) ? '–' : (typeof v === 'number' ? v.toFixed(d) : v));
  MFA.pct = v => (v == null ? '–' : (v * 100).toFixed(0) + '%');

  // ---------- progress & learning-study log (localStorage only) ----------
  const PKEY = 'mfa.progress';
  MFA.progress = JSON.parse(MFA.ls.get(PKEY) || '{}');
  if (!MFA.progress._start) MFA.progress._start = Date.now();
  MFA.saveProgress = () => MFA.ls.set(PKEY, JSON.stringify(MFA.progress));
  MFA.logEvent = function (lab, ev) {
    const p = MFA.progress[lab] = MFA.progress[lab] || {};
    const now = Date.now();
    if (ev === 'open' && !p.openedAt) p.openedAt = now;
    if (ev === 'train') { p.trains = (p.trains || 0) + 1; if (!p.firstTrainAt) p.firstTrainAt = now; }
    if (ev === 'explain' && !p.doneAt) p.doneAt = now;
    MFA.saveProgress();
  };

  // ---------- toast ----------
  MFA.toast = function (msg) {
    let t = MFA.$('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800);
  };

  // ---------- canvas helpers ----------
  MFA.fitCanvas = function (cv, ratio = 0.75) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cv.parentElement.clientWidth || 300; const h = Math.round(w * ratio);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  };
  MFA.COLORS = ['#0F766E', '#C2410C', '#1D4ED8', '#7C3AED', '#CA8A04', '#57534E', '#0891B2', '#BE185D'];
  MFA.hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  // paint a smooth background (decision regions) without seams: fn(u,v) -> css colour, u,v in 0..1 (v up)
  MFA.fillRegions = function (ctx, x, y, w, h, nx, ny, fn) {
    for (let i = 0; i < nx; i++) {
      const x0 = Math.floor(x + i * w / nx), x1 = Math.floor(x + (i + 1) * w / nx);
      for (let j = 0; j < ny; j++) {
        const y0 = Math.floor(y + j * h / ny), y1 = Math.floor(y + (j + 1) * h / ny);
        ctx.fillStyle = fn((i + 0.5) / nx, 1 - (j + 0.5) / ny); ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
  };
  // simple line chart. series: [{data:[y...], color, label, dash}]
  MFA.lineChart = function (cv, series, opt = {}) {
    if (!cv) return;
    const { ctx, w, h } = MFA.fitCanvas(cv, opt.ratio || 0.45);
    const pad = { l: 42, r: 10, t: 10, b: 24 };
    const all = series.flatMap(s => s.data).filter(v => Number.isFinite(v));
    let yMin = opt.yMin != null ? opt.yMin : Math.min(...all, 0), yMax = opt.yMax != null ? opt.yMax : Math.max(...all, 1e-6);
    if (!all.length) { yMin = 0; yMax = 1; }
    if (yMax - yMin < 1e-9) yMax = yMin + 1;
    const n = Math.max(2, ...series.map(s => s.data.length));
    const X = i => pad.l + (w - pad.l - pad.r) * i / (n - 1), Y = v => pad.t + (h - pad.t - pad.b) * (1 - (v - yMin) / (yMax - yMin));
    ctx.strokeStyle = '#E7E5E4'; ctx.fillStyle = '#78716C'; ctx.font = '11px sans-serif'; ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const v = yMin + (yMax - yMin) * k / 4; const y = Y(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke(); ctx.fillText(Math.abs(v) >= 1e5 ? v.toExponential(1).replace('e+', 'e') : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2), 2, y + 4); }
    ctx.fillText(opt.xLabel || '', pad.l + (w - pad.l - pad.r) / 2 - ctx.measureText(opt.xLabel || '').width / 2, h - 6);
    ctx.fillText('0', pad.l, h - 6); ctx.fillText(String(n - 1), X(n - 1) - 14, h - 6);
    series.forEach(s => {
      if (!s.data.length) return; ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.setLineDash(s.dash ? [5, 4] : []); ctx.beginPath();
      s.data.forEach((v, i) => { if (!Number.isFinite(v)) return; const x = X(i), y = Y(v); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]);
    });
    if (series.some(s => s.label)) {
      let x = pad.l + 6; series.forEach(s => { if (!s.label) return; ctx.fillStyle = s.color; ctx.fillRect(x, pad.t + 2, 10, 10); ctx.fillStyle = '#1C1917'; ctx.fillText(s.label, x + 13, pad.t + 11); x += ctx.measureText(s.label).width + 26; });
    }
  };

  // ---------- inquiry flow bar ----------
  MFA.STEPS = [['ask', '提出問題', 'Ask'], ['predict', '預測結果', 'Predict'], ['control', '控制變因', 'Control'], ['train', '實際訓練', 'Train'], ['compare', '比較', 'Compare'], ['explain', '解釋', 'Explain']];
  MFA.Flow = class {
    constructor(labId) { this.labId = labId; const s = MFA.store[labId] = MFA.store[labId] || {}; const prev = s.flow && s.flow.done ? s.flow.done : s.flow; this.done = prev || { ask: true }; s.flow = this.done; }
    html() {
      return `<div class="flow" data-flow="${this.labId}">${MFA.STEPS.map((s, i) => `<button type="button" class="st" data-step="${s[0]}"><b>${i + 1}</b>${tr(s[1], s[2])}</button>`).join('')}</div>
        <div class="flow-tip" data-flowtip="${this.labId}"></div>`;
    }
    // where each step happens on the page
    target(step) {
      const main = MFA.$('main');
      const inq = MFA.$(`#inq-${this.labId}`, main);
      const byLabel = words => { const l = MFA.$$('.sec-label', main).find(e => words.some(w => e.textContent.includes(w))); return l ? l.closest('.card') : null; };
      if (step === 'ask' || step === 'predict') return inq;
      if (step === 'explain') return inq ? MFA.$('.verdict-box', inq) : null;
      if (step === 'control') return byLabel(['控制變因', 'Settings']);
      if (step === 'train') return MFA.$('.btns .btn.go', main);
      if (step === 'compare') { const h = MFA.$('[id$="-hist"]', main); return h ? h.closest('.card') : null; }
    }
    go(step) {
      const el = this.target(step); if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('flash-target'); void el.offsetWidth; el.classList.add('flash-target');
    }
    mark(step) { if (!this.done[step]) { this.done[step] = true; if (step === 'train') MFA.logEvent(this.labId, 'train'); if (step === 'explain') { MFA.logEvent(this.labId, 'explain'); MFA.refreshNav(); } } else if (step === 'train') MFA.logEvent(this.labId, 'train'); this.paint(); }
    paint() {
      const el = MFA.$(`[data-flow="${this.labId}"]`); if (!el) return;
      let nowSet = false;
      let now = null;
      MFA.$$('.st', el).forEach(d => { const k = d.dataset.step; d.classList.toggle('done', !!this.done[k]); const isNow = !this.done[k] && !nowSet; if (isNow) { nowSet = true; now = k; } d.classList.toggle('now', isNow); d.onclick = () => this.go(k); });
      const TIPS = {
        ask: ['讀下面的問題。一次只做一題，做完按「下一題」。', 'Read the question below. One question at a time; press “Next question” when done.'],
        predict: ['在下面先選一個你猜的結果。', 'Below, pick what you think will happen.'],
        control: ['在「操作」區只調整問題提到的那一個設定。', 'In Controls, change only the setting the question mentions.'],
        train: ['在「操作」區按「▶ 訓練」，看「圖表」怎麼變。', 'Press ▶ Train in Controls and watch the Chart.'],
        compare: ['把同一個設定改成不同的值，再訓練一次。兩次結果會記在「數據」區的「歷次紀錄」。', 'Change the same setting to another value and train again. Both runs appear in the run-history tab under Numbers.'],
        explain: ['看下面的結果和「為什麼？」，再按「下一題」。', 'Read the result and “Why?” below, then press “Next question”.']
      };
      const tip = MFA.$(`[data-flowtip="${this.labId}"]`);
      if (tip) {
        tip.innerHTML = now
          ? `<b>${tr('下一步', 'Next')}：${tr(MFA.STEPS.find(x => x[0] === now)[1], MFA.STEPS.find(x => x[0] === now)[2])}</b>　${MFA.L(TIPS[now])} <button type="button" class="btn sm dark">${tr('帶我去', 'Take me there')}</button>`
          : `<b>${tr('這個問題完成了！', 'Inquiry complete!')}</b> ${tr('按下面的「下一題」繼續。', 'Press “Next question” below to continue.')}`;
        const b = MFA.$('button', tip); if (b) b.onclick = () => this.go(now);
      }
    }
  };

  /* ---------- inquiry: question → prediction → verdict ----------
     q = { id, text:[zh,en], var:'noise', varName:[zh,en], metric:'testAcc', metricName:[zh,en],
           kind:'dir' | 'cat', better:'high'|'low', tol, fmtVar, fmtMetric,
           options (cat only): [{v, label:[zh,en]}], why:[zh,en] }                                  */
  MFA.Inquiry = class {
    constructor(labId, questions, flow, getRuns) {
      this.labId = labId; this.qs = questions; this.flow = flow; this.getRuns = getRuns;
      const s = MFA.store[labId]; s.inq = s.inq || { qi: 0, pred: {} }; this.st = s.inq;
    }
    get q() { return this.qs[this.st.qi] || this.qs[0]; }
    options() {
      const q = this.q;
      if (q.kind === 'cat') return q.options.map(o => ({ v: String(o.v), label: MFA.L(o.label) }));
      return [{ v: 'up', label: tr('上升', 'Goes up') }, { v: 'down', label: tr('下降', 'Goes down') }, { v: 'same', label: tr('差不多不變', 'Stays about the same') }];
    }
    html() {
      return `<div class="card inq" id="inq-${this.labId}">
        <span class="sec-label">${tr('探究問題', 'Inquiry')}</span>
        ${this.qs.length > 1 ? `<select class="inq-sel">${this.qs.map((q, i) => `<option value="${i}" ${i === this.st.qi ? 'selected' : ''}>${tr('問題', 'Q')}${i + 1}：${MFA.esc(MFA.L(q.text))}</option>`).join('')}</select>` : ''}
        <p class="q" style="margin-top:8px">${MFA.esc(MFA.L(this.q.text))}</p>
        <div class="small">${tr('先寫下你的預測，再動手改變「', 'Predict first, then change “')}${MFA.esc(MFA.L(this.q.varName))}${tr('」、其他條件保持不變，訓練並比較。', '” while keeping everything else the same, train, and compare.')}</div>
        <div class="opts">${this.options().map(o => `<label class="${this.st.pred[this.q.id] === o.v ? 'on' : ''}"><input type="radio" name="pred-${this.labId}" value="${o.v}" ${this.st.pred[this.q.id] === o.v ? 'checked' : ''}> ${MFA.esc(o.label)}</label>`).join('')}</div>
        <div class="verdict-box"></div></div>`;
    }
    bind(root) {
      const box = MFA.$(`#inq-${this.labId}`, root); if (!box) return;
      const sel = MFA.$('.inq-sel', box);
      if (sel) sel.onchange = () => { this.st.qi = +sel.value; box.outerHTML = this.html(); this.bind(root); };
      MFA.$$('input[type=radio]', box).forEach(r => r.onchange = () => {
        this.st.pred[this.q.id] = r.value; MFA.$$('.opts label', box).forEach(l => l.classList.toggle('on', l.contains(r)));
        this.flow.mark('predict'); this.update();
      });
      this.update();
    }
    update() {
      const box = MFA.$(`#inq-${this.labId} .verdict-box`); if (!box) return;
      const q = this.q, runs = (this.getRuns() || []).filter(q.filter || (() => true));
      const pred = this.st.pred[q.id];
      const fv = q.fmtVar || (v => v), fm = q.fmtMetric || (v => MFA.fmt(v));
      const vn = MFA.L(q.varName), mn = MFA.L(q.metricName);
      if (runs.length >= 2) this.flow.mark('compare');
      if (!pred) { box.innerHTML = `<div class="verdict wait">${tr('先選一個預測（上面三個選項之一），比較結果和解釋才會出現在這裡。', 'Pick a prediction above first; the comparison and explanation will appear here.')}</div>`; return; }
      let a = null, b = null;
      if (q.kind === 'cat') {
        const latest = {}; runs.forEach(r => { latest[String(r.params[q.var])] = r; });
        const keys = Object.keys(latest).filter(k => q.options.some(o => String(o.v) === k));
        if (keys.length < 2) { box.innerHTML = `<div class="verdict wait">${tr(`請至少用兩種「${vn}」各訓練一次（目前：${keys.map(k => fv(k)).join('、') || '尚無'}）。`, `Train at least once with two different “${vn}” settings (so far: ${keys.map(k => fv(k)).join(', ') || 'none'}).`)}</div>`; return; }
        const rs = keys.map(k => latest[k]);
        rs.sort((x, y) => (q.better === 'low' ? x.metrics[q.metric] - y.metrics[q.metric] : y.metrics[q.metric] - x.metrics[q.metric]));
        const best = String(rs[0].params[q.var]);
        const ok = best === pred;
        const others = this.otherDiffs(rs[0], rs[1], q.var);
        box.innerHTML = `<div class="verdict ${ok ? 'ok' : 'no'}">
          <b>${ok ? tr('預測正確！', 'Your prediction matched!') : tr('和預測不同，這正是學習的好機會。', 'Different from your prediction — a great learning moment.')}</b><br>
          ${rs.map(r => `${MFA.esc(fv(r.params[q.var]))}：${mn} = <b>${fm(r.metrics[q.metric])}</b>`).join('<br>')}
          ${others}
          <details class="more" open><summary>${tr('為什麼？', 'Why?')}</summary>${MFA.L(q.why)}</details></div>`;
        this.flow.mark('explain'); return;
      }
      // numeric direction question: compare the latest run with the latest earlier run that used a different value
      for (let i = runs.length - 1; i >= 0 && !b; i--) { if (!a) { a = runs[i]; continue; } if (runs[i].params[q.var] !== a.params[q.var]) b = runs[i]; }
      if (!a || !b) { box.innerHTML = `<div class="verdict wait">${tr(`訓練一次後，只改變「${vn}」再訓練一次，就能比較。`, `Train once, then change only “${vn}” and train again to compare.`)}</div>`; return; }
      let lo = a, hi = b; if (+a.params[q.var] > +b.params[q.var]) { lo = b; hi = a; }
      const d = hi.metrics[q.metric] - lo.metrics[q.metric];
      const tol = q.tol != null ? q.tol : 0.02;
      const dir = Math.abs(d) <= tol ? 'same' : (d > 0 ? 'up' : 'down');
      const ok = dir === pred;
      const word = { up: tr('上升', 'went up'), down: tr('下降', 'went down'), same: tr('差不多不變', 'stayed about the same') }[dir];
      box.innerHTML = `<div class="verdict ${ok ? 'ok' : 'no'}">
        <b>${ok ? tr('預測正確！', 'Your prediction matched!') : tr('結果和預測不同。', 'The result differs from your prediction.')}</b><br>
        ${tr(`當「${vn}」從 <b>${fv(lo.params[q.var])}</b> 變成 <b>${fv(hi.params[q.var])}</b>，「${mn}」從 <b>${fm(lo.metrics[q.metric])}</b> 變成 <b>${fm(hi.metrics[q.metric])}</b>：${word}。`,
          `When “${vn}” went from <b>${fv(lo.params[q.var])}</b> to <b>${fv(hi.params[q.var])}</b>, “${mn}” went from <b>${fm(lo.metrics[q.metric])}</b> to <b>${fm(hi.metrics[q.metric])}</b>: it ${word}.`)}
        ${this.otherDiffs(lo, hi, q.var)}
        ${this.explain(q, runs, a, lo, hi, d, tol, dir, ok, pred)}
        <details class="more" open><summary>${tr('為什麼？', 'Why?')}</summary>${MFA.L(q.why)}</details></div>`;
      this.flow.mark('explain');
    }
    // richer "Explain" step: size of the effect, trend over all comparable runs, what to try next
    explain(q, runs, a, lo, hi, d, tol, dir, ok, pred) {
      const vn = MFA.L(q.varName), mn = MFA.L(q.metricName);
      const fv = q.fmtVar || (v => v), fm = q.fmtMetric || (v => MFA.fmt(v));
      const base = Math.max(Math.abs(lo.metrics[q.metric]), Math.abs(hi.metrics[q.metric]), 1e-9);
      const rel = Math.abs(d) / base;
      const size = dir === 'same' ? tr('幾乎沒有影響', 'had almost no effect') : rel < 0.15 ? tr('影響不大', 'had a small effect') : rel < 0.4 ? tr('有明顯影響', 'had a clear effect') : tr('影響非常大', 'had a very large effect');
      const relTxt = (dir === 'same' || lo.metrics[q.metric] * hi.metrics[q.metric] < 0) ? '' : tr(`（相對變化約 ${Math.round(rel * 100)}%）`, ` (about ${Math.round(rel * 100)}% relative change)`);
      // trend: latest run for each value of the variable, among runs whose other settings match the latest run
      const same = r => Object.keys(a.params).every(k => k === q.var || k[0] === '_' || String(r.params[k]) === String(a.params[k]));
      const by = {}; runs.filter(same).forEach(r => { by[String(r.params[q.var])] = r; });
      const pts = Object.values(by).sort((x, y) => +x.params[q.var] - +y.params[q.var]);
      let trend = '';
      if (pts.length >= 3) {
        const ds = pts.slice(1).map((r, i) => r.metrics[q.metric] - pts[i].metrics[q.metric]).filter(x => Math.abs(x) > tol);
        const mono = ds.length && (ds.every(x => x > 0) || ds.every(x => x < 0));
        trend = `<div style="margin-top:6px"><b>${tr('趨勢', 'Trend')}</b>：${pts.map(r => `${MFA.esc(fv(r.params[q.var]))} → <b>${fm(r.metrics[q.metric])}</b>`).join('｜')}<br>
          ${mono ? tr('多個數值的方向一致，結論更可信。', 'The direction is consistent across several values, so the conclusion is more trustworthy.') : tr('方向不完全一致：可能有最佳值在中間，或是隨機性造成的波動。', 'The direction is not consistent: there may be a sweet spot in the middle, or it is random variation.')}</div>`;
      } else trend = `<div style="margin-top:6px">${tr(`想更確定？保持其他設定不變，再試第三個「${vn}」值，看看趨勢是否一致。`, `Want to be surer? Keep everything else fixed and try a third “${vn}” value to see if the trend holds.`)}</div>`;
      const predWord = { up: tr('上升', 'go up'), down: tr('下降', 'go down'), same: tr('差不多不變', 'stay the same') }[pred];
      const reflect = ok ? '' : `<div style="margin-top:6px">${tr(`你原本預測會「${predWord}」。對照下面的「為什麼？」，想想哪一步推理和實際結果不同。`, `You predicted it would ${predWord}. Compare with “Why?” below and find which step of your reasoning differed.`)}</div>`;
      return `<div class="explain-box"><b>${tr('解釋', 'Explanation')}</b>：${tr(`在這次實驗中，改變「${vn}」對「${mn}」${size}${relTxt}。`, `In this experiment, changing “${vn}” ${size} on “${mn}”${relTxt}.`)}
        ${reflect}${trend}
        <div class="small" style="margin-top:4px">${tr('隨機性會讓結果有些微差異；多做幾次更可靠。', 'Randomness causes small differences; repeating runs makes conclusions more reliable.')}</div></div>`;
    }
    otherDiffs(r1, r2, v) {
      const ks = Object.keys(r1.params).filter(k => k !== v && k[0] !== '_' && String(r1.params[k]) !== String(r2.params[k]));
      if (!ks.length) return `<div class="small" style="margin-top:4px">✓ ${tr('控制變因做得好：只有這一個條件改變。', 'Good control: only this one setting changed.')}</div>`;
      return `<div class="warn" style="margin-top:4px">${tr('控制變因提醒：除了這個條件，', 'Control-variable warning: besides this setting, ')}<span class="mono">${ks.join(', ')}</span>${tr(' 也改變了，結論可能不可靠。', ' also changed, so the conclusion may not be reliable.')}</div>`;
    }
  };

  // ---------- run history table ----------
  MFA.historyHtml = function (runs, cols) {
    if (!runs.length) return `<div class="small">${tr('還沒有訓練紀錄。每次按「訓練」都會留下一筆紀錄，方便比較。', 'No runs yet. Every training run is recorded here so you can compare.')}</div>`;
    return `<div class="scroll-x"><table class="t"><tr><th>#</th>${cols.map(c => `<th>${MFA.esc(MFA.L(c.label))}</th>`).join('')}</tr>
      ${runs.slice().reverse().map(r => `<tr><td>${r.id}</td>${cols.map(c => { const v = (c.m ? r.metrics : r.params)[c.k]; return `<td>${c.f ? c.f(v) : MFA.esc(v)}</td>`; }).join('')}</tr>`).join('')}</table></div>`;
  };

  // ---------- code-reading panel (Python shown in sync with the controls) ----------
  const PYKW = /\b(import|from|as|for|in|range|if|else|elif|def|return|print|while|not|and|or|True|False|None|with|lambda|class)\b/g;
  function hiPy(line) {
    let code = line, cm = '';
    const hash = line.indexOf('#'); if (hash >= 0) { code = line.slice(0, hash); cm = line.slice(hash); }
    let s = MFA.esc(code);
    s = s.replace(/(&quot;.*?&quot;|&#39;.*?&#39;)/g, '\u0001$1\u0002');
    const parts = s.split(/(\u0001.*?\u0002)/);
    s = parts.map(p => p.startsWith('\u0001') ? `<span class="st">${p.slice(1, -1)}</span>` : p.replace(PYKW, '<span class="kw">$1</span>').replace(/\b(\d+\.?\d*(?:e-?\d+)?)\b/g, '<span class="nu">$1</span>')).join('');
    return s + (cm ? `<span class="cm">${MFA.esc(cm)}</span>` : '');
  }
  MFA.CodePanel = class {
    constructor(id) { this.id = id; this.prev = null; this.lines = []; }
    html(title) {
      return `<div class="card"><span class="sec-label">${tr('程式碼判讀', 'Code reading')}</span>
        <div class="small">${title || tr('左邊的設定會同步改寫這段 Python（scikit-learn / PyTorch 風格）。被改到的行會變色；點任一行看說明。不需要會寫程式，重點是看懂。', 'Your settings rewrite this Python (scikit-learn / PyTorch style) live. Changed lines light up; tap any line for an explanation. No coding needed — the goal is to read and understand.')}</div>
        <div class="code" id="code-${this.id}"></div><div class="code-explain" id="codex-${this.id}">${tr('點一行程式碼，看它在做什麼。', 'Tap a line to see what it does.')}</div></div>`;
    }
    set(lines) {
      this.lines = lines;
      const el = MFA.$(`#code-${this.id}`); if (!el) return;
      const prev = this.prev; this.prev = lines.map(l => l.c);
      el.innerHTML = lines.map((l, i) => `<span class="ln ${prev && prev[i] !== undefined && prev[i] !== l.c ? 'chg' : ''}" data-i="${i}">${hiPy(l.c) || ' '}</span>`).join('');
      MFA.$$('.ln', el).forEach(n => n.onclick = () => {
        MFA.$$('.ln', el).forEach(m => m.classList.remove('sel')); n.classList.add('sel');
        const l = this.lines[+n.dataset.i]; MFA.$(`#codex-${this.id}`).innerHTML = l.e ? MFA.esc(MFA.L(l.e)) : tr('（這行是語法的一部分）', '(This line is part of the syntax.)');
      });
    }
  };
  MFA.py = (c, zh, en) => ({ c, e: zh ? [zh, en] : null });

  // ---------- hints ----------
  MFA.hintHtml = id => `<div class="hint" id="hint-${id}"><b>${tr('提示', 'Hints')}</b><div class="hint-body small">${tr('開始實驗後，這裡會依你的結果給建議。', 'Once you start, suggestions based on your results appear here.')}</div></div>`;
  MFA.setHints = function (id, list) {
    const el = MFA.$(`#hint-${id} .hint-body`); if (!el) return;
    MFA.store['_hints_' + id] = list;
    el.innerHTML = list.length ? `<ul>${list.map(h => `<li>${MFA.L(h)}</li>`).join('')}</ul>` : tr('目前看起來不錯！試著改變一個條件再比較。', 'Looking good! Try changing one setting and compare.');
  };

  // ---------- controls ----------
  MFA.slider = (id, label, min, max, step, val, fmt) => `<div class="ctl"><label for="${id}">${label}<span class="v" id="${id}-v">${fmt ? fmt(val) : val}</span></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
  MFA.bindSlider = function (root, id, fmt, on) {
    const el = MFA.$('#' + id, root); if (!el) return;
    el.oninput = () => { MFA.$('#' + id + '-v', root).textContent = fmt ? fmt(+el.value) : el.value; on(+el.value, false); };
    el.onchange = () => on(+el.value, true);
  };
  MFA.seg = (name, options, val) => `<div class="seg" data-seg="${name}">${options.map(o => `<button type="button" data-v="${o[0]}" class="${String(o[0]) === String(val) ? 'on' : ''}">${MFA.L(o[1])}</button>`).join('')}</div>`;
  MFA.bindSeg = function (root, name, on) {
    const el = MFA.$(`[data-seg="${name}"]`, root); if (!el) return;
    MFA.$$('button', el).forEach(b => b.onclick = () => { MFA.$$('button', el).forEach(x => x.classList.toggle('on', x === b)); on(b.dataset.v); });
  };

  // ---------- lab page shell ----------
  MFA.STAGES = {
    1: { name: ['學習方式', 'How machines learn'], sub: ['親手設計與訓練', 'Design and train it yourself'] },
    2: { name: ['神經網路', 'Neural networks'], sub: ['預設範本與觀察', 'Observe a small network'] },
    3: { name: ['深度學習整合', 'Deep learning, compared'], sub: ['比較與驗證', 'Compare and verify'] },
    4: { name: ['現代 AI', 'Modern AI'], sub: ['知識橋梁', 'Bridge to today\'s AI'] }
  };
  MFA.labHead = function (lab, extra = '') {
    const st = MFA.STAGES[lab.stage];
    const sibs = Object.values(MFA.labs).filter(l => l.stage === lab.stage);
    return `<div class="labhead st${lab.stage}" style="border:2px solid transparent">
      <div class="kicker">STAGE 0${lab.stage} · ${MFA.esc(MFA.L(st.name))}</div>
      <h1>${MFA.esc(MFA.L(lab.title))}</h1>
      <div>${MFA.L(lab.intro)}</div>
      <div class="labtabs">${sibs.map(l => `<a href="#${l.id}" class="${l.id === lab.id ? 'on' : ''}">${MFA.esc(MFA.L(l.short || l.title))}</a>`).join('')}</div>${extra}</div>`;
  };

  // minimal line icons (stroke = currentColor)
  const ICONS = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5 5-2z"/>',
    play: '<path d="M7 5l12 7-12 7V5z"/>',
    share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M7 15l4-5 3 3 5-6"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'
  };
  MFA.icon = (n, size = 18) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  // ---------- router ----------
  MFA.pages = {};
  MFA.current = null;
  MFA.cleanup = function () {
    MFA.cleanups.forEach(f => { try { f(); } catch (e) { console.error(e); } }); MFA.cleanups = [];
  };
  MFA.render = function () {
    MFA.cleanup();
    const route = (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0];
    const main = MFA.$('main');
    const lab = MFA.labs[route];
    MFA.current = lab ? lab : null;
    document.documentElement.lang = MFA.lang === 'en' ? 'en' : 'zh-Hant';
    try {
      if (lab) { MFA.logEvent(route, 'open'); lab.render(main); if (MFA.enhance) MFA.enhance(main, lab); }
      else (MFA.pages[route] || MFA.pages.home)(main);
    } catch (e) { console.error(e); main.innerHTML = `<div class="card">${MFA.esc(e.message)}</div>`; }
    MFA.renderChrome();
    MFA.refreshNav();
  };
  MFA.go = r => { location.hash = '#' + r; };

  MFA.navItems = function () {
    const out = [{ grp: tr('開始', 'Start') }, { id: 'home', label: tr('首頁', 'Home') }];
    [1, 2, 3, 4].forEach(s => {
      out.push({ grp: `0${s} ${MFA.L(MFA.STAGES[s].name)}`, color: `var(--s${s})` });
      Object.values(MFA.labs).filter(l => l.stage === s).forEach(l => out.push({ id: l.id, label: MFA.L(l.title), lab: true }));
    });
    out.push({ grp: tr('其他', 'More') }, { id: 'map', label: tr('學習地圖', 'Learning map') }, { id: 'test', label: tr('前測／後測', 'Pre/post test') }, { id: 'teacher', label: tr('教師／課堂使用說明', 'For teachers') }, { id: 'about', label: tr('ℹ️ 關於本作品', 'ℹ️ About') });
    return out;
  };
  MFA.refreshNav = function () {
    const nav = MFA.$('#drawer nav'); if (!nav) return;
    const route = (location.hash.replace(/^#\/?/, '') || 'home');
    nav.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--brown)">My First AI</b><button class="iconbtn" id="closeDrawer" aria-label="close">${MFA.icon('x')}</button></div>` +
      MFA.navItems().map(it => it.grp ? `<div class="grp" style="color:${it.color || 'var(--muted)'}">${MFA.esc(it.grp)}</div>` :
        `<a href="#${it.id}" class="${route === it.id ? 'on' : ''} ${it.lab && MFA.progress[it.id] && MFA.progress[it.id].doneAt ? 'navdone' : ''}">${MFA.esc(it.label)}</a>`).join('');
    MFA.$('#closeDrawer').onclick = () => MFA.$('#drawer').classList.remove('open');
    MFA.$$('a', nav).forEach(a => a.onclick = () => MFA.$('#drawer').classList.remove('open'));
  };
  MFA.renderChrome = function () {
    profileMenu();
    MFA.$('#langBtn').textContent = MFA.lang === 'en' ? '中文' : 'EN';
    MFA.$('#menuBtn').innerHTML = MFA.icon('menu') + `<span>${tr('實驗室', 'Labs')}</span>`;
    MFA.$('#fab').innerHTML = MFA.icon('chat', 20) + `<span class="fab-t">${tr('AI 助教', 'AI tutor')}</span>`; MFA.$('#fab').setAttribute('aria-label', tr('AI 助教', 'AI tutor'));
    MFA.$('footer').innerHTML = `<div class="disclaimer">${tr('本作品為創意構想之原型，平台功能持續開發中，教育成效尚待實作驗證。', 'This is a prototype of a creative concept. Features are still in development and educational effectiveness has not yet been verified.')}</div>
      <div>${tr('團隊：原力覺醒 · 2026 年電機資訊學院專題暨創意構想競賽（微星盃）', 'Team: 原力覺醒 (Force Awakens) · 2026 EECS Project & Creative Concept Competition')}</div>
      <div>${tr('所有模型都在你的瀏覽器裡真實訓練，不會上傳任何資料。', 'Every model is trained for real inside your browser; no data is uploaded.')}</div>
      <div>${tr('參考', 'References')}: OpenAI, Introducing ChatGPT (2022); TensorFlow, A Neural Network Playground; G. Wadekar, RL Interactive Lab.</div>`;
  };

  MFA.toggleLanguage = function () {
    MFA.lang = MFA.lang === 'en' ? 'zh' : 'en';
    MFA.ls.set('mfa.lang', MFA.lang);
    MFA.render();
    if (MFA.Tutor) MFA.Tutor.repaint();
  };

  MFA.init = function () {
    history.replaceState(null, '', '#home');
    MFA.$('#langBtn').onclick = MFA.toggleLanguage;
    MFA.$('#menuBtn').onclick = () => MFA.$('#drawer').classList.add('open');
    MFA.$('#drawer .shade').onclick = () => MFA.$('#drawer').classList.remove('open');
    window.addEventListener('hashchange', () => { MFA.render(); window.scrollTo(0, 0); });
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (MFA.current && MFA.current.redraw) MFA.current.redraw(); }, 150); });
    MFA.saveProgress();
    MFA.render();
    if (MFA.Tutor) MFA.Tutor.init();
    MFA.intro();
  };
})(window);
