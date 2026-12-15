/* My First AI — training stage (desktop only)
   Pressing a lab's main ▶ button opens a full-screen view: the main picture on the left, the model's
   curves / internals on the right, the current settings and progress on top. Training is paced to take
   a few seconds (pause, 1×/2×/4×, skip). When it ends the view stays until the learner presses 返回. */
(function () {
  const $ = MFA.$, $$ = MFA.$$, tr = (z, e) => MFA.tr(z, e), L = v => MFA.L(v), esc = s => MFA.esc(s);
  const RIGHT = { road: 1, ae: 1 };      // which tab of the Numbers panel goes on the right (default: the first)
  const BASE_MS = 6000;                  // how long a paced run takes at 1×
  const desktop = () => window.innerWidth >= 900 && !matchMedia('(pointer: coarse)').matches;

  const st = { open: false, done: false, paused: false, speed: 1, skip: false, frac: 0, t0: 0, pausedAt: 0, pausedFor: 0, held: [], moved: [], runs0: 0, lab: null };
  MFA.trainStage = st;

  /* ----- pacing: rAF-driven training loops are held back so progress follows the clock ----- */
  const raf0 = window.requestAnimationFrame.bind(window), caf0 = window.cancelAnimationFrame.bind(window);
  const si0 = window.setInterval.bind(window), ci0 = window.clearInterval.bind(window);
  const jobs = new Map(); let nid = 1e7;
  const clock = () => (performance.now() - st.t0 - st.pausedFor) * st.speed;
  function wait() { // ms until the run should be at its current progress
    if (st.skip || st.done) return 0;
    if (!(st.frac > 0)) return 50 / st.speed;
    return Math.max(0, st.frac * BASE_MS - clock()) / st.speed;
  }
  window.requestAnimationFrame = function (cb) {
    if (!st.open || st.done) return raf0(cb);
    const id = nid++;
    const run = () => { const j = jobs.get(id); if (!j || j.r) return; if (st.paused) { st.held.push(run); return; } j.r = raf0(t => { jobs.delete(id); cb(t); }); };
    jobs.set(id, { t: setTimeout(run, wait()), run });
    return id;
  };
  window.cancelAnimationFrame = function (id) {
    const j = jobs.get(id); if (!j) return caf0(id);
    clearTimeout(j.t); if (j.r) caf0(j.r); jobs.delete(id);
  };
  // step-by-step loops (k-means) run on an interval: honour pause and speed
  window.setInterval = function (fn, ms, ...a) {
    if (!st.open || st.done) return si0(fn, ms, ...a);
    const id = nid++; let live = true;
    const loop = () => { if (!live) return; if (st.paused) { st.held.push(loop); return; } fn(...a); jobs.set(id, { t: setTimeout(loop, st.skip ? 0 : Math.max(ms, 800) / st.speed), iv: () => { live = false; } }); };
    jobs.set(id, { t: setTimeout(loop, st.skip ? 0 : Math.max(ms, 800) / st.speed), iv: () => { live = false; } });
    return id;
  };
  window.clearInterval = function (id) {
    const j = jobs.get(id); if (!j) return ci0(id);
    j.iv && j.iv(); clearTimeout(j.t); jobs.delete(id);
  };
  const busy0 = MFA.busy;
  MFA.busy = function (sel, frac) { if (st.open && frac != null) { st.frac = frac; paint(); } return busy0.apply(this, arguments); };

  /* ----- the view ----- */
  function settings() {
    return $$('.q4-ops .ctl').map(c => {
      const lab = c.querySelector('label, .lbl'); let name = lab ? (lab.childNodes[0] && lab.childNodes[0].nodeType === 3 ? lab.childNodes[0].textContent : lab.textContent) : '';
      name = name.replace(/\s+/g, ' ').trim(); const v = c.querySelector('.v'); const seg = c.querySelector('.seg button.on'); const sel = c.querySelector('select');
      const val = v ? v.textContent : seg ? seg.textContent : sel ? sel.options[sel.selectedIndex].textContent : '';
      return name && val ? [name.replace(val, '').trim(), val.trim()] : null;
    }).filter(Boolean).slice(0, 8);
  }
  function park(el, slot) { // move a card into the stage, remember where it came from
    const ph = document.createComment('stage'); el.before(ph); st.moved.push([el, ph]); slot.appendChild(el);
  }
  function open(lab) {
    const s = MFA.store[lab.id]; const left = $('.q4-chart .q4-b > .card'); if (!left) return;
    const panes = $$('.q4-data .q4-pane'); const ri = Math.min(RIGHT[lab.id] || 0, panes.length - 1);
    const right = ri >= 0 && panes[ri] ? panes[ri].firstElementChild : null;
    const q = s && s.inqObj ? s.inqObj.q : null;
    Object.assign(st, { open: true, done: false, paused: false, speed: 1, skip: false, frac: 0, t0: performance.now(), pausedFor: 0, held: [], moved: [], runs0: (s.runs || []).length, lab });
    const el = document.createElement('div'); el.id = 'stage';
    el.innerHTML = `<div class="stg-top">
        <div class="stg-title"><span class="stg-k">${tr('訓練中', 'Training')}</span><b>${esc(L(lab.title))}</b>${q ? `<span class="stg-q">${esc(L(q.text))}</span>` : ''}</div>
        <div class="stg-ctl"><button class="btn sm" data-a="pause">${tr('暫停', 'Pause')}</button>
          <span class="stg-sp">${[1, 2, 4].map(x => `<button class="btn sm ${x === 1 ? 'on' : ''}" data-sp="${x}">${x}×</button>`).join('')}</span>
          <button class="btn sm" data-a="skip">${tr('跳過，直接看結果', 'Skip to result')}</button>
          <button class="btn sm dark" data-a="back">${tr('返回', 'Back')}</button></div></div>
      <div class="stg-set">${settings().map(([k, v]) => `<span class="${q && k.includes(L(q.varName).slice(0, 3)) ? 'hl' : ''}">${esc(k)}<b>${esc(v)}</b></span>`).join('')}</div>
      <div class="stg-bar"><i></i><span></span></div>
      <div class="stg-stats"></div>
      <div class="stg-body"><section class="stg-l"><h3>${esc(secName(left))}</h3></section>${right ? `<section class="stg-r"><h3>${esc(secName(right))}</h3></section>` : ''}</div>
      <div class="stg-end" hidden></div>`;
    document.body.appendChild(el); document.body.classList.add('stage-on', 'noscroll');
    park(left, $('.stg-l', el)); if (right) park(right, $('.stg-r', el));
    $$('.stats', left).forEach(x => park(x, $('.stg-stats', el))); if (!$('.stg-stats', el).children.length) $('.stg-stats', el).remove();
    $('[data-a="pause"]', el).onclick = togglePause;
    $('[data-a="skip"]', el).onclick = () => { st.skip = true; if (st.paused) togglePause(); flush(); };
    $('[data-a="back"]', el).onclick = close;
    $$('[data-sp]', el).forEach(b => b.onclick = () => { const c = clock(); st.speed = +b.dataset.sp; st.t0 = performance.now() - st.pausedFor - c / st.speed; $$('[data-sp]', el).forEach(x => x.classList.toggle('on', x === b)); flush(); });
    requestAnimationFrame0(() => { if (MFA.current && MFA.current.redraw) MFA.current.redraw(); });
    watch();
  }
  const requestAnimationFrame0 = cb => raf0(cb);
  function secName(card) { const l = card.querySelector('.sec-label'); return l ? l.textContent.trim() : ''; }
  function flush() { // re-time anything waiting
    jobs.forEach(j => { if (j.r || !j.run) return; clearTimeout(j.t); j.t = setTimeout(j.run, wait()); });
    const h = st.held.splice(0); h.forEach(f => setTimeout(f, 0));
  }
  function togglePause() {
    st.paused = !st.paused; const b = $('#stage [data-a="pause"]');
    if (st.paused) st.pausedAt = performance.now(); else { st.pausedFor += performance.now() - st.pausedAt; const h = st.held.splice(0); h.forEach(f => setTimeout(f, 0)); }
    if (b) b.textContent = st.paused ? tr('繼續', 'Resume') : tr('暫停', 'Pause');
    paint();
  }
  function paint() {
    const el = $('#stage'); if (!el) return; const p = Math.round(Math.min(1, st.done ? 1 : st.frac) * 100);
    $('.stg-bar i', el).style.width = p + '%';
    $('.stg-bar span', el).textContent = st.done ? tr('完成', 'Done') : st.paused ? tr(`已暫停 · ${p}%`, `Paused · ${p}%`) : st.frac > 0 ? `${p}%` : tr('執行中…', 'Running…');
  }
  function watch() { // the run is finished when a new run is recorded
    if (!st.open) return; const s = MFA.store[st.lab.id];
    if ((s.runs || []).length > st.runs0) return finish();
    setTimeout(watch, 120);
  }
  function finish() {
    st.done = true; paint(); const el = $('#stage'); if (!el) return;
    const s = MFA.store[st.lab.id]; const r = s.runs[s.runs.length - 1];
    $('.stg-k', el).textContent = tr('訓練完成', 'Training done'); el.classList.add('done');
    $$('[data-a="pause"], [data-a="skip"], .stg-sp', el).forEach(b => b.style.display = 'none');
    const v = $(`#inq-${st.lab.id} .verdict.ok, #inq-${st.lab.id} .verdict.no`);
    const first = v ? v.querySelector('b') : null;
    const extra = $('#pf-eval') && st.lab.id === 'pref' ? `<div class="small">${$('#pf-eval').innerText}</div>` : '';
    const end = $('.stg-end', el); end.hidden = false;
    end.innerHTML = `<div><b>${tr(`第 ${r.id} 次實驗完成。`, `Run #${r.id} finished.`)}</b> ${first ? esc(first.textContent) + ' ' + tr('結果和解釋在「說明」區。', 'The result and explanation are in Explain.') : tr('看完變化後按「返回」，再只改一個設定訓練一次來比較。', 'When you have looked, press Back, change one setting and train again to compare.')}${extra}</div>
      <button class="btn go" data-a="back2">${tr('返回', 'Back')} →</button>`;
    $('[data-a="back2"]', el).onclick = close;
  }
  function close() {
    const el = $('#stage'); st.open = false; st.paused = false; st.held.splice(0).forEach(f => setTimeout(f, 0));
    st.moved.reverse().forEach(([n, ph]) => { ph.replaceWith(n); }); st.moved = [];
    if (el) el.remove(); document.body.classList.remove('stage-on', 'noscroll');
    setTimeout(() => { if (MFA.current && MFA.current.redraw) MFA.current.redraw(); const s = MFA.current && MFA.store[MFA.current.id]; if (s && s.inqObj && s.inqObj.overlay) s.inqObj.overlay(); }, 30);
  }
  MFA.closeStage = close;

  // open the stage when a lab's main ▶ button is pressed (desktop only)
  document.addEventListener('click', e => {
    if ($('#tour.open')) return; // Keep tutorial playback controls accessible.
    const b = e.target.closest('.q4-ops .btn.go, #nt-gen'); if (!b || b.disabled || st.open || !desktop()) return;
    const lab = MFA.current; if (!lab || !MFA.store[lab.id]) return;
    if (b.id === 'cl-run' && /暫停|Pause/.test(b.textContent)) return;
    open(lab);
    // nothing started (e.g. invalid settings): close again
    setTimeout(() => { if (st.open && !st.done && st.frac === 0 && jobs.size === 0 && (MFA.store[lab.id].runs || []).length === st.runs0 && !document.querySelector('.q4-ops .btn.go:disabled') && !/暫停|Pause/.test(b.textContent)) close(); }, 1500);
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && st.open && st.done) close(); });
  window.addEventListener('hashchange', () => { if (st.open) close(); });
})();
