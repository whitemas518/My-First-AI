/* My First AI — lab layout v4
   - four panels: 圖表 (main visual) · 數據 (other visuals + run history, as tabs) · 說明 (one question at a time) · 操作 (settings)
   - one inquiry question at a time; after the result the learner presses 下一題, finished questions can be reopened to review
   - code panel hidden behind a 顯示程式碼 switch
   - one step-by-step guide (merges the old tour and one-click demo); uses the shared interactive tutorial */
(function () {
  const $ = MFA.$, $$ = MFA.$$, tr = (z, e) => MFA.tr(z, e), L = v => MFA.L(v), esc = s => MFA.esc(s);
  const PRIMARY = { umbrella: 1 }; // which card of the visual column is the main picture (default: the first)

  /* ---------- inquiry: one question at a time ---------- */
  const Base = MFA.Inquiry;
  MFA.Inquiry = class extends Base {
    constructor(labId, questions, flow, getRuns) {
      super(labId, questions, flow, getRuns);
      const st = this.st; st.done = st.done || {}; st.snap = st.snap || {}; st.since = st.since || {};
      // only runs made while working on the current question count for it
      this.getRuns = () => { const all = getRuns() || []; let k = st.since[this.q.id] || 0; if (k > all.length) k = 0; return all.slice(k); };
      this.review = null;
    }
    html() {
      const st = this.st, n = this.qs.length, q = this.q;
      const chips = n > 1 ? `<div class="qchips">${this.qs.map((x, i) => {
        const done = st.done[x.id], now = i === st.qi;
        return `<button type="button" class="qchip ${done ? 'done' : ''} ${now ? 'now' : ''} ${this.review === i ? 'rev' : ''}" data-i="${i}" ${!done && !now ? 'disabled' : ''} title="${esc(L(x.text))}">${done && !now ? '✓' : i + 1}</button>`;
      }).join('<i></i>')}</div>` : '';
      const rq = this.review != null ? this.qs[this.review] : null;
      const review = rq ? `<div class="qreview"><div class="small"><b>${tr('回顧', 'Review')}・${tr('問題', 'Q')}${this.review + 1}</b>　${esc(L(rq.text))}</div>${st.snap[rq.id] || ''}<button type="button" class="btn sm" data-close>${tr('收合', 'Close')}</button></div>` : '';
      return `<div class="card inq" id="inq-${this.labId}">
        <div class="qhead"><span class="qnum">${tr('問題', 'Question')} ${st.qi + 1}<small> / ${n}</small></span>${chips}</div>
        ${review}
        <p class="q">${esc(L(q.text))}</p>
        <div class="small">${tr('先預測，再只改變「', 'Predict first, then change only “')}${esc(L(q.varName))}${tr('」，訓練並比較。', '”, train, and compare.')}</div>
        <div class="opts">${this.options().map(o => `<label class="${st.pred[q.id] === o.v ? 'on' : ''}"><input type="radio" name="pred-${this.labId}" value="${o.v}" ${st.pred[q.id] === o.v ? 'checked' : ''}> ${esc(o.label)}</label>`).join('')}</div>
        <div class="verdict-box"></div><div class="qnext"></div></div>`;
    }
    bind(root) {
      super.bind(root);
      const box = $(`#inq-${this.labId}`, root || document); if (!box) return;
      $$('.qchip', box).forEach(b => b.onclick = () => {
        const i = +b.dataset.i; if (i === this.st.qi) { this.review = null; } else this.review = this.review === i ? null : i;
        this.rerender();
      });
      const c = $('[data-close]', box); if (c) c.onclick = () => { this.review = null; this.rerender(); };
    }
    rerender() { const box = $(`#inq-${this.labId}`); if (!box) return; box.outerHTML = this.html(); this.bind(MFA.$('main')); }
    // the runs this question compares: one per option, or the latest two values of the variable
    compared() {
      const q = this.q, runs = (this.getRuns() || []).filter(q.filter || (() => true));
      if (q.kind === 'cat') {
        const latest = {}; runs.forEach(r => { latest[String(r.params[q.var])] = r; });
        return q.options.filter(o => latest[String(o.v)]).map(o => ({ r: latest[String(o.v)], label: L(o.label) }));
      }
      let a = null, b = null;
      for (let i = runs.length - 1; i >= 0 && !b; i--) { if (!a) { a = runs[i]; continue; } if (runs[i].params[q.var] !== a.params[q.var]) b = runs[i]; }
      if (!a || !b) return [];
      const fv = q.fmtVar || (v => v);
      return [b, a].sort((x, y) => +x.params[q.var] - +y.params[q.var]).map(r => ({ r, label: `${L(q.varName)} = ${fv(r.params[q.var])}` }));
    }
    // both runs' curves drawn on one chart, in the Chart panel
    overlay() {
      const cell = $('.q4-chart .q4-b'); if (!cell) return;
      let el = $('#q4-overlay', cell);
      const pairs = this.compared().filter(x => x.r.curve && x.r.curve.length > 1);
      if (pairs.length < 2) { if (el) el.remove(); return; }
      const COLORS = ['#A8A29E', '#0F766E', '#C2410C', '#7C3AED'];
      const name = pairs[pairs.length - 1].r.curveName || 'Loss';
      if (!el) { el = document.createElement('div'); el.id = 'q4-overlay'; el.className = 'q4-overlay'; cell.appendChild(el); }
      el.innerHTML = `<div class="ov-h"><b>${tr('疊圖比較', 'Overlay')}</b><span>${esc(L(name))}</span></div>
        <canvas class="ov-cv"></canvas>
        ${this.overlayNotes(pairs, name)}`;
      MFA.lineChart($('.ov-cv', el), pairs.map((x, i) => ({ data: x.r.curve, color: COLORS[i % 4], label: x.label })), { xLabel: tr('訓練進度', 'progress'), yMin: 0 });
    }
    // a plain-language reading of the overlay: what each line did, and why they differ
    overlayNotes(pairs, name) {
      const nm = L(name), q = this.q;
      const higher = /獎勵|return|reward|準確|acc/i.test(nm);
      const f = v => !Number.isFinite(v) ? '–' : Math.abs(v) >= 1e5 ? v.toExponential(1).replace('e+', 'e') : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(3);
      const info = pairs.map(x => {
        const c = x.r.curve.filter(Number.isFinite); const end = c[c.length - 1], start = c[0];
        const span = Math.max(...c) - Math.min(...c) || 1;
        let k = c.length - 1; while (k > 0 && Math.abs(c[k - 1] - end) <= 0.05 * span) k--;
        return { label: x.label, start, end, settle: k, n: c.length };
      });
      const best = info.slice().sort((a, b) => higher ? b.end - a.end : a.end - b.end)[0];
      const worst = info.slice().sort((a, b) => higher ? a.end - b.end : b.end - a.end)[0];
      const gap = Math.abs(best.end - worst.end) / (Math.max(Math.abs(best.end), Math.abs(worst.end)) || 1);
      const byFast = info.slice().sort((a, b) => a.settle - b.settle || a.n - b.n), fast = byFast[0];
      const sameSpeed = byFast.length > 1 && byFast[0].settle === byFast[1].settle && byFast[0].n === byFast[1].n;
      const lines = [];
      lines.push(tr(`<b>怎麼看</b>：橫軸是訓練進度，縱軸是「${esc(nm)}」，${higher ? '越高越好' : '越低越好'}。兩條線只差在「${esc(L(q.varName))}」，其他設定都一樣，所以線的差別就是這個設定造成的。`,
        `<b>How to read it</b>: the x-axis is training progress, the y-axis is “${esc(nm)}” (${higher ? 'higher is better' : 'lower is better'}). The runs differ only in “${esc(L(q.varName))}”, so any gap between the lines comes from that setting.`));
      lines.push(info.map(i => tr(`「${esc(i.label)}」從 ${f(i.start)} 開始，最後停在 <b>${f(i.end)}</b>，大約在第 ${i.settle} 步（共 ${i.n - 1} 步）就穩定下來。`,
        `“${esc(i.label)}” starts at ${f(i.start)}, ends at <b>${f(i.end)}</b>, and settles around step ${i.settle} of ${i.n - 1}.`)).join('<br>'));
      if (gap < 0.03) lines.push(tr(`<b>差在哪</b>：兩條線最後幾乎一樣高，差別主要在<b>速度</b>：${sameSpeed ? '這次兩者速度也差不多，可以多跑幾次看看。' : `「${esc(fast.label)}」比較快穩定。`}`, `<b>The difference</b>: both end at almost the same level, so the gap is mainly <b>speed</b>: ${sameSpeed ? 'this time the speed is also similar; try a few more runs.' : `“${esc(fast.label)}” settles sooner.`}`));
      else lines.push(tr(`<b>差在哪</b>：「${esc(best.label)}」最後比「${esc(worst.label)}」${higher ? '高' : '低'}約 ${Math.round(gap * 100)}%${sameSpeed ? '' : fast.label === best.label ? '，而且也比較快穩定' : fast.label !== worst.label ? '' : '，不過「' + esc(fast.label) + '」比較快穩定'}。`,
        `<b>The difference</b>: “${esc(best.label)}” ends about ${Math.round(gap * 100)}% ${higher ? 'higher' : 'lower'} than “${esc(worst.label)}”${fast.label === best.label ? ', and it also settles sooner' : ''}.`));
      lines.push(`<b>${tr('為什麼', 'Why')}</b>：${L(q.why)}`);
      lines.push(`<span class="small">${tr('訓練有隨機性，一兩次的差距可能有運氣成分；多跑幾次、看趨勢是否一致，結論更可靠。', 'Training is random; a one-off gap can be luck. Repeat a few runs and check the trend holds.')}</span>`);
      return `<div class="ov-notes">${lines.map(l => `<p>${l}</p>`).join('')}</div>`;
    }
    update() {
      super.update();
      try { this.overlay(); } catch (e) { console.error(e); }
      const box = $(`#inq-${this.labId}`); if (!box) return;
      const nx = $('.qnext', box); if (!nx) return;
      const ok = $('.verdict.ok, .verdict.no', box);
      if (!ok) { nx.innerHTML = ''; return; }
      const last = this.st.qi >= this.qs.length - 1;
      const limit = $('#thr-limit-card');
      nx.innerHTML = `<div class="qnext-in"><span>${last ? tr('這個實驗的問題都完成了。', 'All questions in this lab are done.') : tr('看完結果了嗎？', 'Read the result?')}</span>
        <button type="button" class="btn go" id="q-next">${last ? (limit ? tr('下一步：這一站的極限', 'Next: where this lab hits a wall') : tr('完成', 'Done')) : tr(`下一題：問題 ${this.st.qi + 2}`, `Next: question ${this.st.qi + 2}`)} →</button></div>`;
      $('#q-next').onclick = () => this.next();
    }
    next() {
      const st = this.st, q = this.q, vb = $(`#inq-${this.labId} .verdict-box`);
      st.done[q.id] = true; if (vb) st.snap[q.id] = vb.innerHTML.replace(/(<details class="more")\s+open(="")?/g, "$1");
      if (st.qi >= this.qs.length - 1) {
        this.rerender(); const lim = $('#thr-limit-card');
        if (lim) { lim.scrollIntoView({ behavior: 'smooth', block: 'start' }); lim.classList.remove('flash-target'); void lim.offsetWidth; lim.classList.add('flash-target'); }
        return;
      }
      st.qi++; this.review = null;
      st.since[this.q.id] = (MFA.store[this.labId].runs || []).length;
      // the 6 steps start again for the new question
      const d = this.flow.done; Object.keys(d).forEach(k => delete d[k]); d.ask = true;
      this.rerender(); this.flow.paint(); MFA.persist && MFA.persist(); MFA.q4stick && MFA.q4stick();
      const box = $(`#inq-${this.labId}`); if (box) { box.classList.add('q-in'); box.closest('.q4-cell').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    }
  };

  /* ---------- four-panel layout ---------- */
  const ICON = { chart: 'chart', data: 'grid', explain: 'compass', ops: 'sliders' };
  function cell(kind, title, extra = '') {
    const c = document.createElement('section'); c.className = 'q4-cell q4-' + kind;
    c.innerHTML = `<header class="q4-h"><span class="q4-t">${title}</span>${extra}</header><div class="q4-b"></div>`;
    return c;
  }
  function label(card) {
    const l = card.querySelector('.sec-label'); let t = l ? l.textContent.trim() : '';
    t = t.replace(/^(透明化[^:：]*|比較|Transparency[^:]*|Compare)\s*[:：]\s*/i, '').replace(/^[①②③④]\s*/, '');
    return t.length > 14 ? t.slice(0, 13) + '…' : t;
  }
  MFA.showPane = function (el) {
    const pane = el && el.closest('.q4-pane'); if (!pane || pane.classList.contains('on')) return;
    const wrap = pane.closest('.q4-cell'); const i = pane.dataset.p;
    $$('.q4-tab', wrap).forEach(b => b.classList.toggle('on', b.dataset.p === i));
    $$('.q4-pane', wrap).forEach(p => p.classList.toggle('on', p.dataset.p === i));
    if (MFA.current && MFA.current.redraw) MFA.current.redraw();
    MFA.q4stick && MFA.q4stick();
  };
  function build(main, lab) {
    const grid = $('.lab-grid', main); if (!grid || grid.children.length < 3) return;
    const [c0, c1, c2] = grid.children;
    const inq = $('.inq', c0); const ctl = [...c0.children].filter(x => x !== inq);
    const vis = [...c1.children]; const hist = vis.filter(x => x.querySelector('[id$="-hist"]'));
    const visual = vis.filter(x => !hist.includes(x));
    const pi = Math.min(PRIMARY[lab.id] || 0, visual.length - 1);
    const primary = visual.splice(pi, 1)[0];
    const code = [...c2.children].find(x => x.querySelector('.code')); const hint = $('.hint', c2);

    const q4 = document.createElement('div'); q4.className = 'q4';
    const left = document.createElement('div'); left.className = 'q4-col';
    const right = document.createElement('div'); right.className = 'q4-col';
    const showCode = MFA.ls.get('mfa.code.show') === '1';
    const cChart = cell('chart', `${MFA.icon('chart', 15)}${tr('圖表', 'Chart')}`);
    const cData = cell('data', `${MFA.icon('grid', 15)}${tr('數據', 'Numbers')}`);
    const cExp = cell('explain', `${MFA.icon('compass', 15)}${tr('說明', 'Explain')}`);
    const cOps = cell('ops', `${MFA.icon('sliders', 15)}${tr('操作', 'Controls')}`,
      code ? `<label class="code-sw"><input type="checkbox" id="code-sw" ${showCode ? 'checked' : ''}><b>&lt;/&gt;</b>${tr('顯示程式碼', 'Show code')}<span></span></label>` : '');
    $('.q4-b', cChart).appendChild(primary);
    // data panel: tabs
    const panes = [...visual, ...hist];
    const db = $('.q4-b', cData);
    if (panes.length) {
      const tabs = document.createElement('div'); tabs.className = 'q4-tabs';
      tabs.innerHTML = panes.map((p, i) => `<button type="button" class="q4-tab ${i ? '' : 'on'}" data-p="${i}">${esc(label(p))}</button>`).join('');
      db.appendChild(tabs);
      panes.forEach((p, i) => { const w = document.createElement('div'); w.className = 'q4-pane' + (i ? '' : ' on'); w.dataset.p = i; w.appendChild(p); db.appendChild(w); });
      $$('.q4-tab', tabs).forEach(b => b.onclick = () => MFA.showPane($(`.q4-pane[data-p="${b.dataset.p}"]`, cData).firstElementChild));
    }
    // explain: progress steps + current question + hints
    const eb = $('.q4-b', cExp);
    const fl = $('.flow', main), ft = $('.flow-tip', main);
    if (fl) eb.appendChild(fl); if (ft) eb.appendChild(ft);
    if (inq) eb.appendChild(inq); if (hint) eb.appendChild(hint);
    ctl.forEach(x => $('.q4-b', cOps).appendChild(x));
    left.append(cChart, cData); right.append(cExp, cOps);
    if (!panes.length) cData.remove();
    q4.append(left, right);
    grid.replaceWith(q4);
    if (code) {
      const cc = document.createElement('div'); cc.className = 'q4-code'; cc.hidden = !showCode; cc.appendChild(code); q4.after(cc);
      $('#code-sw', cOps).onchange = e => { cc.hidden = !e.target.checked; MFA.ls.set('mfa.code.show', e.target.checked ? '1' : '0'); if (e.target.checked) cc.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    }
    // the thread card: keep "why this lab" up top, fold the loop, and move the limit experiment to the end as the last step
    const th = $('#thread-card', main);
    if (th) {
      const lim = $('.thr-limit', th);
      const loop = $('.loop', th);
      if (loop) {
        const d = document.createElement('details'); d.className = 'thr-fold';
        d.innerHTML = `<summary>${tr('這一站的學習迴圈（資料、模型、目標、更新、評估）', 'This lab’s learning loop (data, model, objective, update, evaluation)')}</summary>`;
        loop.before(d); d.appendChild(loop); const note = d.nextElementSibling; if (note && note.classList.contains('small')) d.appendChild(note);
      }
      if (lim) {
        const lc = document.createElement('div'); lc.className = 'card thr-limit-card'; lc.id = 'thr-limit-card';
        lc.innerHTML = `<span class="sec-label">${tr('最後一步', 'Last step')}</span>`; lc.appendChild(lim);
        (q4.nextElementSibling && q4.nextElementSibling.classList.contains('q4-code') ? q4.nextElementSibling : q4).after(lc);
      }
      if (!$('.thr-from', th) && !$('.thr-fold', th)) th.remove();
    }
    setTimeout(() => { if (MFA.current && MFA.current.redraw) MFA.current.redraw(); stick(); }, 30);
  }
  // the shorter column follows the page while scrolling, so neither side is left empty
  function stick() {
    const cols = $$('.q4 > .q4-col'); if (cols.length !== 2) return;
    cols.forEach(c => c.classList.remove('stick'));
    if (window.innerWidth <= 900) return;
    const [a, b] = cols, short = a.offsetHeight < b.offsetHeight ? a : b, long = short === a ? b : a;
    if (long.offsetHeight - short.offsetHeight > 120 && short.offsetHeight < window.innerHeight - 90) short.classList.add('stick');
  }
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(stick, 200); });
  MFA.q4stick = stick;
  window.addEventListener('resize', () => { const s = MFA.current && MFA.store[MFA.current.id]; if (s && s.inqObj && s.inqObj.overlay) setTimeout(() => s.inqObj.overlay(), 220); });

  /* ---------- hook into every lab render ---------- */
  const _enh = MFA.enhance;
  MFA.enhance = function (main, lab) {
    _enh.apply(this, arguments);
    if (!lab) return;
    build(main, lab);
    const s = MFA.store[lab.id] || {};
    if (s.inqObj) s.inqObj.update();
    MFA.refreshTour?.(lab.id);
  };
  // jumping to a step also opens the right tab
  const _go = MFA.Flow.prototype.go;
  MFA.Flow.prototype.go = function (step) { const el = this.target(step); if (el) MFA.showPane(el); return _go.call(this, step); };
})();
