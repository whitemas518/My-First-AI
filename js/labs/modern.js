/* Stage 4 · Modern AI — bridges from the earlier labs to today's generative AI.
   (a) next-token prediction: a real n-gram language model trained on text you provide (self-supervised)
   (b) preference feedback: a tiny reward model that reshapes generation (concept of RLHF)
   (c) concepts: masked-word game, prompt vs training vs inference, and the idea behind image generation */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;

  const CORPUS_ZH = `我們透過訓練認識人工智慧。人工智慧從資料中學習規律。資料越多，模型越能學到規律。模型會犯錯，所以我們要測試模型。學習需要練習，練習讓我們進步。今天下雨，我會帶傘出門。今天天氣很好，我們一起去學習。我喜歡學習人工智慧，因為人工智慧很有趣。老師說，學習人工智慧要先理解資料。我們用資料訓練模型，再用模型預測結果。預測的結果要和答案比較。比較之後，我們就知道模型好不好。好的模型可以幫助我們解決問題。`;
  const CORPUS_EN = `we learn ai by training ai . ai learns patterns from data . more data helps the model learn patterns . the model makes mistakes , so we test the model . practice makes us better . today it rains , so i take my umbrella . today the weather is nice , so we go out to learn . i like to learn ai because ai is fun . we train the model with data , then we use the model to predict . we compare the prediction with the answer . a good model helps us solve problems .`;

  // ---------- shared n-gram language model ----------
  const LM = {
    tokenize(text, lang) { return lang === 'en' ? text.toLowerCase().replace(/([.,!?;:])/g, ' $1 ').split(/\s+/).filter(Boolean) : Array.from(text.replace(/\s+/g, '')); },
    join(toks, lang) { return lang === 'en' ? toks.join(' ').replace(/ ([.,!?;:])/g, '$1') : toks.join(''); },
    train(tokens, n) { // counts for every context length 0..n (for back-off)
      const tables = []; for (let k = 0; k <= n; k++) tables.push(new Map());
      for (let i = 0; i < tokens.length; i++) for (let k = 0; k <= n; k++) {
        if (i - k < 0) continue; const ctx = tokens.slice(i - k, i).join('\u0001');
        let m = tables[k].get(ctx); if (!m) { m = new Map(); tables[k].set(ctx, m); } m.set(tokens[i], (m.get(tokens[i]) || 0) + 1);
      }
      return { n, tables, tokens, vocab: Array.from(new Set(tokens)) };
    },
    dist(model, ctxToks, temp, bias, beta) { // returns {used:k, items:[[tok,prob,count]]}
      for (let k = Math.min(model.n, ctxToks.length); k >= 0; k--) {
        const m = model.tables[k].get(ctxToks.slice(ctxToks.length - k).join('\u0001'));
        if (m && m.size) {
          const items = Array.from(m.entries()); const logits = items.map(([t, c]) => Math.log(c) / Math.max(temp, 0.05) + (bias && beta ? beta * (bias[t] || 0) : 0));
          const p = ML.softmax(logits); return { used: k, items: items.map(([t, c], i) => [t, p[i], c]).sort((a, b) => b[1] - a[1]) };
        }
      }
      return { used: 0, items: [] };
    },
    sample(items, r) { let x = r(); for (const it of items) { x -= it[1]; if (x <= 0) return it[0]; } return items.length ? items[items.length - 1][0] : ''; },
    copyRate(genToks, corpusToks, lang, w = 6) { // share of length-w windows that appear verbatim in the corpus
      if (genToks.length < w) return null; const corpus = '\u0001' + corpusToks.join('\u0001') + '\u0001'; let hit = 0, tot = 0;
      for (let i = 0; i + w <= genToks.length; i++) { tot++; if (corpus.includes('\u0001' + genToks.slice(i, i + w).join('\u0001') + '\u0001')) hit++; }
      return hit / tot;
    }
  };
  MFA.LM = LM; MFA.LM_CORPUS = { zh: CORPUS_ZH, en: CORPUS_EN };
  function lmStore() {
    const s = MFA.store.nexttoken = MFA.store.nexttoken || {};
    if (!s.p) { s.p = { n: 2, temp: 0.8, len: 30 }; s.lang = MFA.lang; s.corpus = MFA.lang === 'en' ? CORPUS_EN : CORPUS_ZH; s.runs = []; s.gen = []; s.prompt = MFA.lang === 'en' ? 'we' : '我們'; MFA.restore('nexttoken', s, ['corpus', 'lang', 'prompt']); }
    return s;
  }
  function ensureModel(s) {
    const key = s.corpus + '|' + s.p.n + '|' + s.lang;
    if (s._key !== key) { s.tokens = LM.tokenize(s.corpus, s.lang); s.model = LM.train(s.tokens, s.p.n); s._key = key; }
    return s.model;
  }

  /* =================== (a) next-token prediction =================== */
  (function () {
    const ID = 'nexttoken'; const S = lmStore;
    let rng = ML.rng(Date.now() % 1e6);
    function context(s) { const pt = LM.tokenize(s.prompt, s.lang); return pt.concat(s.gen); }
    function showDist() {
      const s = S(); const el = $('#nt-dist'); if (!el) return; const m = ensureModel(s);
      const ctx = context(s); const d = LM.dist(m, ctx, s.p.temp);
      const shown = ctx.slice(ctx.length - d.used);
      el.innerHTML = `<div class="small">${tr('模型看到的上下文（最後', 'Context the model looks at (last')} ${s.p.n} ${tr('個字）', 'tokens)')}：
        ${shown.length ? shown.map(t => `<span class="tok ctx">${esc(t)}</span>`).join('') : `<i>${tr('（空）', '(none)')}</i>`}
        ${d.used < Math.min(s.p.n, ctx.length) ? `<br><span class="warn">${tr(`沒看過這個上下文，退回只看最後 ${d.used} 個字（back-off）。`, `Unseen context, so it backs off to the last ${d.used} token(s).`)}</span>` : ''}</div>
        <div class="bars" style="margin-top:6px">${d.items.slice(0, 8).map((it, i) => `<div class="row ${i === 0 ? 'pick' : ''}"><span class="mono">${esc(it[0])}</span><div class="bar" style="width:${(it[1] * 100).toFixed(1)}%"></div><span class="mono">${pct(it[1])}</span></div>`).join('') || tr('沒有候選字', 'No candidates')}</div>
        <div class="small">${tr('長條＝下一個字的機率（由語料中的出現次數換算，再依溫度調整）。', 'Bars = probability of each next token (from counts in the corpus, adjusted by temperature).')}</div>`;
      $('#nt-out').innerHTML = `${esc(s.prompt)}${s.gen.map((t, i) => `<span class="tok ${i === s.gen.length - 1 ? 'new' : ''}">${esc(t)}</span>`).join(s.lang === 'en' ? ' ' : '')}`;
      $('#nt-stats').innerHTML = `<div class="stat"><div class="k">${tr('語料長度（字）', 'Corpus tokens')}</div><div class="n">${s.tokens.length}</div></div>
        <div class="stat"><div class="k">${tr('字彙量', 'Vocabulary')}</div><div class="n">${m.vocab.length}</div></div>
        <div class="stat"><div class="k">${tr('記住的上下文', 'Contexts stored')}</div><div class="n">${m.tables[s.p.n].size}</div></div>
        <div class="stat"><div class="k">${tr('照抄原文比例', 'Copied verbatim')}</div><div class="n">${pct(LM.copyRate(s.gen.length >= 6 ? LM.tokenize(s.prompt, s.lang).concat(s.gen) : [], s.tokens, s.lang))}</div></div>`;
    }
    function pairs() {
      const s = S(); const el = $('#nt-pairs'); if (!el) return; ensureModel(s);
      const T = s.tokens; const n = s.p.n; const out = [];
      for (let i = n; i < Math.min(T.length, n + 10); i++) out.push(`<div>${T.slice(i - n, i).map(t => `<span class="tok ctx">${esc(t)}</span>`).join('')} → <span class="tok new">${esc(T[i])}</span></div>`);
      el.innerHTML = out.join('') + `<div class="small">… ${tr('共', 'total')} ${Math.max(0, T.length - n)} ${tr('組「題目 → 答案」，全部從文字自動產生，不需要人工標註。', '“question → answer” pairs, generated automatically from the text — no human labelling.')}</div>`;
    }
    function step() { const s = S(); const m = ensureModel(s); const d = LM.dist(m, context(s), s.p.temp); if (!d.items.length) return; s.gen.push(LM.sample(d.items, rng)); }
    let genAnim = null;
    function generate() {
      const s = S(); if (genAnim) return; s.gen = []; let i = 0; const N = s.p.len;
      // one token per frame so the learner can watch the text grow (the training stage paces this)
      const tick = () => {
        step(); i++; showDist(); MFA.busy('#nt-gen', i / N);
        if (i < N && MFA.current === MFA.labs[ID]) { genAnim = requestAnimationFrame(tick); return; }
        genAnim = null; MFA.busy('#nt-gen', null); done();
      };
      genAnim = requestAnimationFrame(tick);
    }
    function done() {
      const s = S();
      const cr = LM.copyRate(LM.tokenize(s.prompt, s.lang).concat(s.gen), s.tokens, s.lang);
      s.runs.push({ id: s.runs.length + 1, params: { n: s.p.n, temp: s.p.temp, corpus: s.tokens.length }, metrics: { copy: cr, text: LM.join(s.gen, s.lang).slice(0, 40) } });
      s.flow.mark('train'); history(); s.inqObj.update(); showDist(); hints();
    }
    function history() {
      const el = $('#nt-hist'); if (!el) return;
      MFA.renderHistory(el, ID, S().runs, [{ k: 'n', label: ['上下文長度 n', 'Context n'] }, { k: 'temp', label: ['溫度', 'Temp.'] }, { k: 'corpus', label: ['語料字數', 'Corpus'] }, { k: 'copy', m: 1, label: ['照抄比例', 'Copied'], f: pct }, { k: 'text', m: 1, label: ['生成開頭', 'Output'], f: v => `<span style="white-space:normal">${esc(v)}…</span>` }]);
    }
    function code() {
      const s = S(), p = s.p;
      s.cp.set([
        MFA.py('from collections import Counter, defaultdict'),
        MFA.py('import random, math'),
        MFA.py(''),
        MFA.py(`tokens = ${s.lang === 'en' ? 'text.lower().split()' : 'list(text)'}      # ${s.lang === 'en' ? '以「單字」為單位' : '以「字」為單位'}`, '把文字切成一個個「詞元（token）」。', 'Split text into tokens.'),
        MFA.py(`n = ${p.n}                              # 看前面幾個字`, `模型只看最後 ${p.n} 個字來猜下一個字。`, `The model looks at the last ${p.n} tokens to guess the next.`),
        MFA.py('counts = defaultdict(Counter)'),
        MFA.py('for i in range(n, len(tokens)):'),
        MFA.py('    context = tuple(tokens[i-n:i])'),
        MFA.py('    counts[context][tokens[i]] += 1     # 下一個字就是答案', '自監督式學習：答案就在資料裡，不需要人工標註。', 'Self-supervised: the answer is in the data itself; no human labels.'),
        MFA.py(''),
        MFA.py(`def next_token(context, temperature=${p.temp}):`, `溫度 ${p.temp}：越低越保守（常選最可能的字），越高越有創意也越容易亂講。`, `Temperature ${p.temp}: lower = safer choices, higher = more creative but more nonsense.`),
        MFA.py('    c = counts[tuple(context[-n:])]'),
        MFA.py('    logits = [math.log(v) / temperature for v in c.values()]'),
        MFA.py('    return random.choices(list(c), weights=softmax(logits))[0]', '依機率抽一個字，這就是「推論」。', 'Sample a token by probability — this is inference.'),
        MFA.py(''),
        MFA.py('# ChatGPT 等大型語言模型：把 counts 換成數千億參數的 Transformer，', '大型語言模型的訓練目標同樣是「預測下一個詞元」，只是用巨大的神經網路取代計數表，並看更長的上下文。', 'Large language models also predict the next token, but use a huge neural network instead of a count table and a much longer context.'),
        MFA.py('# 訓練目標同樣是「預測下一個詞元」。')
      ]);
    }
    function hints() {
      const s = S(); const h = []; const last = s.runs[s.runs.length - 1];
      if (!last) h.push(['先按「下一個字」一步一步看，再按「✨ 生成一段」。', 'Use “Next token” to go step by step, then “✨ Generate”.']);
      if (last && last.metrics.copy > 0.8) h.push(['幾乎都在照抄原文！語料太少而 n 太大時，模型只是在「背書」。試試 n = 1 或加入更多文字。', 'It is copying the corpus almost verbatim! With little text and a large n, the model just memorises. Try n = 1 or add more text.']);
      if (last && s.p.temp > 1.5) h.push(['溫度很高，生成內容會很隨機、不通順。', 'High temperature makes the output random and incoherent.']);
      h.push(['貼上你自己的文章（例如課本段落），再訓練一次，看看模型的「口吻」會怎麼變。', 'Paste your own text (e.g. a textbook paragraph), retrain and see how the model’s “voice” changes.']);
      MFA.setHints(ID, h);
    }
    const lab = {
      id: ID, stage: 4, icon: '✍️', title: ['下一個字預測（自監督式學習）', 'Next-token prediction (self-supervised)'], short: ['文字預測', 'Next token'],
      intro: ['ChatGPT 的核心任務其實很簡單：<b>猜下一個字</b>。這裡用你提供的文字，真的訓練一個小型語言模型，看看「訓練」和「生成」是怎麼回事。', 'At its core, ChatGPT does something simple: <b>predict the next token</b>. Here you really train a tiny language model on text you provide and see what “training” and “generation” mean.'],
      render(main) {
        MFA.onCleanup(() => { cancelAnimationFrame(genAnim); genAnim = null; });
        const s = S(); s.flow = new MFA.Flow(ID); s.cp = s.cp || new MFA.CodePanel(ID); ensureModel(s);
        const qs = [
          { id: 'n', text: ['上下文長度 n 變大時，生成內容「照抄原文」的比例會？', 'As context length n grows, what happens to the share copied verbatim?'], var: 'n', varName: ['上下文長度 n', 'context length n'], metric: 'copy', metricName: ['照抄比例', 'copied share'], fmtMetric: pct, tol: 0.05,
            why: ['n 越大，模型看得越長、句子越通順，但在小語料裡，長的上下文幾乎都只出現過一次，於是只能照原文接下去——這就是「過度擬合／背答案」。大型語言模型需要海量資料，才能既看得長又不只是照抄。', 'Larger n gives longer context and smoother sentences, but in a small corpus long contexts appear only once, so the model can only continue the original text — memorisation/overfitting. LLMs need enormous data to use long context without merely copying.'] },
          { id: 'temp', text: ['溫度變高時，照抄原文的比例會？', 'As temperature rises, what happens to the share copied verbatim?'], var: 'temp', varName: ['溫度', 'temperature'], metric: 'copy', metricName: ['照抄比例', 'copied share'], fmtMetric: pct, tol: 0.05,
            why: ['溫度高會把機率「拉平」，原本很少見的字也有機會被選中，內容更多變、更有創意，但也更容易不通順。生成式 AI 的「溫度」設定就是在調整這個取捨。', 'Higher temperature flattens the probabilities so rare tokens get picked more often: more varied and creative, but less coherent. The “temperature” setting in generative AI tunes exactly this trade-off.'] }
        ];
        s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
        main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
        <div class="grid lab-grid wide"><div>${s.inqObj.html()}
          <div class="card"><span class="sec-label">${tr('① 訓練資料（語料）', '① Training data (corpus)')}</span>
            <div class="ctl"><div class="lbl">${tr('切字方式', 'Tokenise by')}</div>${MFA.seg('nt-lang', [['zh', ['中文：每個字', 'Chinese characters']], ['en', ['英文：每個單字', 'English words']]], s.lang)}</div>
            <textarea id="nt-corpus" rows="6">${esc(s.corpus)}</textarea>
            <div class="btns"><button class="btn sm" id="nt-retrain">${tr('用這段文字重新訓練', 'Retrain on this text')}</button><button class="btn sm" id="nt-default">↺ ${tr('預設語料', 'Default text')}</button></div>
            <span class="sec-label">${tr('控制變因', 'Settings')}</span>
            ${MFA.slider('nt-n', tr('上下文長度 n', 'Context length n'), 1, 5, 1, s.p.n)}
            ${MFA.slider('nt-t', tr('溫度（創意程度）', 'Temperature (creativity)'), 0.1, 2.5, 0.1, s.p.temp)}
          </div></div>
          <div><div class="card"><span class="sec-label">${tr('② 推論：一個字一個字生成', '② Inference: one token at a time')}</span>
              <div class="ctl"><div class="lbl">${tr('提示詞（開頭）', 'Prompt (start)')}</div><input type="text" id="nt-prompt" value="${esc(s.prompt)}"></div>
              <div class="genout" id="nt-out"></div>
              <div class="btns"><button class="btn dark" id="nt-step">${tr('下一個字', 'Next token')}</button><button class="btn go" id="nt-gen">${tr('生成一段', 'Generate')}</button><button class="btn sm" id="nt-clear">${tr('清除', 'Clear')}</button></div>
              <div id="nt-dist"></div><div class="stats" id="nt-stats"></div></div>
            <div class="card"><span class="sec-label">${tr('透明化：自監督的訓練資料', 'Transparent: self-supervised pairs')}</span><div id="nt-pairs"></div></div>
            <div class="card"><span class="sec-label">${tr('比較：歷次生成', 'Compare: generations')}</span><div id="nt-hist"></div></div></div>
          <div>${s.cp.html()}${MFA.hintHtml(ID)}</div></div>`;
        s.inqObj.bind(main); s.flow.paint();
        const refresh = () => { ensureModel(s); pairs(); showDist(); code(); hints(); };
        MFA.bindSeg(main, 'nt-lang', v => { s.lang = v; s.corpus = v === 'en' ? CORPUS_EN : CORPUS_ZH; s.prompt = v === 'en' ? 'we' : '我們'; s.gen = []; MFA.render(); });
        $('#nt-retrain').onclick = () => { s.corpus = $('#nt-corpus').value; s.gen = []; s.flow.mark('control'); refresh(); MFA.toast(tr('已重新訓練（重新計數）', 'Retrained (recounted)')); };
        $('#nt-default').onclick = () => { s.corpus = s.lang === 'en' ? CORPUS_EN : CORPUS_ZH; $('#nt-corpus').value = s.corpus; s.gen = []; refresh(); };
        MFA.bindSlider(main, 'nt-n', null, (v, f) => { s.p.n = v; s.gen = []; if (f) { s.flow.mark('control'); refresh(); } });
        MFA.bindSlider(main, 'nt-t', null, (v, f) => { s.p.temp = v; showDist(); if (f) { s.flow.mark('control'); code(); } });
        $('#nt-prompt').oninput = e => { s.prompt = e.target.value; s.gen = []; showDist(); };
        $('#nt-step').onclick = () => { step(); showDist(); };
        $('#nt-gen').onclick = generate;
        $('#nt-clear').onclick = () => { s.gen = []; showDist(); };
        refresh(); history();
      },
      context() { const s = S(); return `Lab: n-gram next-token language model. Settings: ${JSON.stringify(s.p)}, tokenisation ${s.lang}, corpus length ${s.tokens ? s.tokens.length : 0}. Current output: ${s.prompt}${LM.join(s.gen, s.lang)}`; }
    };
    MFA.labs[ID] = lab;
  })();

  /* =================== (b) preference feedback =================== */
  (function () {
    const ID = 'pref';
    let rng = ML.rng(Date.now() % 1e6 + 7);
    function S() {
      const s = MFA.store[ID] = MFA.store[ID] || {};
      if (!s.p) { s.p = { beta: 1.5, rounds: 0 }; s.bias = {}; s.runs = []; s.pair = null; s.kw = MFA.lang === 'en' ? 'learn' : '學習'; MFA.restore(ID, s, ['bias', 'kw']); }
      return s;
    }
    function lm() { const s = lmStore(); return { s, m: ensureModel(s) }; }
    function gen(prompt, len, bias, beta) {
      const { s, m } = lm(); const toks = LM.tokenize(prompt, s.lang); const out = [];
      for (let i = 0; i < len; i++) { const d = LM.dist(m, toks.concat(out), 1.0, bias, beta); if (!d.items.length) break; out.push(LM.sample(d.items, rng)); }
      return out;
    }
    const kwRate = (outs, kw) => outs.filter(o => o.join('').includes(kw.replace(/\s+/g, ''))).length / outs.length;
    function newPair() { const s = S(); const { s: ls } = lm(); s.pair = [gen(ls.prompt, 16, s.bias, s.p.beta), gen(ls.prompt, 16, s.bias, s.p.beta)]; drawPair(); }
    function prefer(i) {
      const s = S(); if (!s.pair) return; const lr = 0.25;
      const good = s.pair[i], bad = s.pair[1 - i];
      new Set(good).forEach(t => s.bias[t] = (s.bias[t] || 0) + lr);
      new Set(bad).forEach(t => s.bias[t] = (s.bias[t] || 0) - lr);
      s.p.rounds++; s.flow.mark('train'); newPair(); drawBias();
    }
    function autoLabel(k) {
      const s = S(); const kw = s.kw.replace(/\s+/g, '');
      for (let j = 0; j < k; j++) { if (!s.pair) newPair(); const c = s.pair.map(o => (o.join('').split(kw).length - 1)); prefer(c[1] > c[0] ? 1 : 0); }
      MFA.toast(tr(`模擬標註員已比較 ${k} 次`, `Simulated rater compared ${k} pairs`));
    }
    function evaluate() {
      const s = S(); const { s: ls } = lm(); const outs = []; for (let i = 0; i < 30; i++) outs.push(gen(ls.prompt, 16, s.bias, s.p.beta));
      const base = []; for (let i = 0; i < 30; i++) base.push(gen(ls.prompt, 16, null, 0));
      const r = kwRate(outs, s.kw), r0 = kwRate(base, s.kw);
      s.runs.push({ id: s.runs.length + 1, params: { beta: s.p.beta, rounds: s.p.rounds, kw: s.kw }, metrics: { rate: r, base: r0 } });
      s.flow.mark('compare'); history(); s.inqObj.update();
      $('#pf-eval').innerHTML = `${tr('30 段生成中，含「', 'Of 30 generations, share containing “')}${esc(s.kw)}${tr('」的比例', '”')}：${tr('原始模型', 'original')} <b>${pct(r0)}</b> → ${tr('加上偏好', 'with preferences')} <b>${pct(r)}</b>`;
    }
    function drawPair() {
      const s = S(); const el = $('#pf-pair'); if (!el) return; const { s: ls } = lm();
      if (!s.pair) { el.innerHTML = ''; return; }
      el.innerHTML = s.pair.map((o, i) => `<div class="card" style="margin:6px 0"><b>${i ? 'B' : 'A'}</b>　${esc(ls.prompt)}${esc(LM.join(o, ls.lang))}<div class="btns"><button class="btn sm go" data-i="${i}">👍 ${tr('我比較喜歡', 'I prefer')} ${i ? 'B' : 'A'}</button></div></div>`).join('');
      $$('button', el).forEach(b => b.onclick = () => prefer(+b.dataset.i));
    }
    function drawBias() {
      const s = S(); const el = $('#pf-bias'); if (!el) return;
      const items = Object.entries(s.bias).sort((a, b) => b[1] - a[1]);
      const top = items.slice(0, 6), bot = items.slice(-6).reverse().filter(x => x[1] < 0);
      el.innerHTML = `<div class="small">${tr('回饋次數', 'Feedback rounds')}: <b>${s.p.rounds}</b></div><div class="grid g2">
        <div><b>${tr('👍 被加分的字', '👍 Boosted tokens')}</b>${top.map(([t, v]) => `<div class="mono pos">${esc(t)}　+${fmt(v, 2)}</div>`).join('') || '–'}</div>
        <div><b>${tr('👎 被扣分的字', '👎 Penalised tokens')}</b>${bot.map(([t, v]) => `<div class="mono neg">${esc(t)}　${fmt(v, 2)}</div>`).join('') || '–'}</div></div>`;
    }
    function history() {
      const el = $('#pf-hist'); if (!el) return;
      MFA.renderHistory(el, ID, S().runs, [{ k: 'kw', label: ['偏好關鍵字', 'Keyword'] }, { k: 'rounds', label: ['回饋次數', 'Rounds'] }, { k: 'beta', label: ['偏好強度 β', 'Strength β'] }, { k: 'base', m: 1, label: ['原始比例', 'Original'], f: pct }, { k: 'rate', m: 1, label: ['調整後比例', 'Adjusted'], f: pct }]);
    }
    function code() {
      const s = S();
      s.cp.set([
        MFA.py('reward = defaultdict(float)          # 簡易「獎勵模型」', '每個字一個分數：人類喜歡的回答裡的字加分，不喜歡的扣分。', 'One score per token: tokens in preferred answers go up, in rejected ones go down.'),
        MFA.py('a, b = generate(prompt), generate(prompt)', '同一個提示詞生成兩個回答。', 'Generate two answers to the same prompt.'),
        MFA.py('chosen, rejected = human_pick(a, b)  # 人類偏好回饋', '人類只要選「比較好的那個」，不需要寫出標準答案。', 'A human just picks the better one — no need to write the ideal answer.'),
        MFA.py('for t in set(chosen):   reward[t] += 0.25'),
        MFA.py('for t in set(rejected): reward[t] -= 0.25'),
        MFA.py(''),
        MFA.py(`beta = ${s.p.beta}                           # 偏好影響強度`, `β 越大，生成時越聽從偏好；β = 0 等於原始模型。`, 'Larger β follows preferences more strongly; β = 0 is the original model.'),
        MFA.py('logits = log(counts) + beta * reward[token]', '生成時把獎勵加到機率上，讓受歡迎的字更容易被選中。', 'Add the reward to the scores during generation so preferred tokens become likelier.'),
        MFA.py(''),
        MFA.py('# 真正的 RLHF / DPO 會訓練一個神經網路獎勵模型，', '實際的大型語言模型會用神經網路學習人類偏好，再用強化學習或 DPO 調整模型本身的權重。', 'Real LLMs learn preferences with a neural reward model, then update the model’s own weights with RL or DPO.'),
        MFA.py('# 並用強化學習調整語言模型本身的權重。')
      ]);
    }
    const lab = {
      id: ID, stage: 4, icon: '👍', title: ['偏好回饋（RLHF 概念）', 'Preference feedback (RLHF idea)'], short: ['偏好回饋', 'Preferences'],
      intro: ['ChatGPT 為什麼會「聽話」？除了預測下一個字，還用了人類的偏好回饋。你來當標註員：在兩個回答中選比較好的，看模型怎麼被你「調教」。（使用上一個實驗室訓練的語言模型）', 'Why does ChatGPT follow instructions? Beyond next-token prediction it learns from human preferences. Be the rater: pick the better of two answers and watch the model shift. (Uses the language model from the previous lab.)'],
      render(main) {
        const s = S(); s.flow = new MFA.Flow(ID); s.cp = s.cp || new MFA.CodePanel(ID);
        const qs = [
          { id: 'beta', text: ['偏好強度 β 變大時，生成內容含有關鍵字的比例會？', 'With a larger preference strength β, what happens to the share containing the keyword?'], var: 'beta', varName: ['偏好強度 β', 'strength β'], metric: 'rate', metricName: ['含關鍵字比例', 'keyword share'], fmtMetric: pct, tol: 0.05,
            why: ['β 決定生成時「獎勵分數」的份量。β 大，模型更強烈地偏向被加分的字；但太大時會一直重複同樣的字、失去多樣性與通順度——真實的 RLHF 也必須小心這種「過度迎合獎勵」的問題（reward hacking）。', 'β sets how much the reward counts during generation. Larger β pushes harder toward boosted tokens, but too large makes it repeat itself and lose fluency — real RLHF must also guard against over-optimising the reward (reward hacking).'] }
        ];
        s.inqObj = new MFA.Inquiry(ID, qs, s.flow, () => s.runs);
        main.innerHTML = MFA.labHead(lab) + s.flow.html() + `
        <div class="grid lab-grid wide"><div>${s.inqObj.html()}
          <div class="card"><span class="sec-label">${tr('控制變因', 'Settings')}</span>
            ${MFA.slider('pf-beta', tr('偏好強度 β', 'Preference strength β'), 0, 4, 0.1, s.p.beta)}
            <div class="ctl"><div class="lbl">${tr('模擬標註員偏好的關鍵字', 'Keyword the simulated rater likes')}</div><input type="text" id="pf-kw" value="${esc(s.kw)}"></div>
            <div class="btns"><button class="btn dark" id="pf-auto">${tr('模擬標註 10 次', 'Simulate 10 ratings')}</button><button class="btn go" id="pf-evalb">${tr('評估效果', 'Evaluate')}</button><button class="btn sm" id="pf-reset">↺ ${tr('清除偏好', 'Reset preferences')}</button></div>
            <div id="pf-eval" class="small"></div></div></div>
          <div><div class="card"><span class="sec-label">${tr('你是標註員：哪個回答比較好？', 'You are the rater: which answer is better?')}</span><div id="pf-pair"></div>
              <div class="btns"><button class="btn sm" id="pf-new">${tr('換一組', 'New pair')}</button></div></div>
            <div class="card"><span class="sec-label">${tr('透明化：獎勵模型', 'Transparent: the reward model')}</span><div id="pf-bias"></div></div>
            <div class="card"><span class="sec-label">${tr('比較：歷次評估', 'Compare: evaluations')}</span><div id="pf-hist"></div></div></div>
          <div>${s.cp.html()}${MFA.hintHtml(ID)}</div></div>`;
        s.inqObj.bind(main); s.flow.paint();
        MFA.bindSlider(main, 'pf-beta', null, (v, f) => { s.p.beta = v; if (f) { s.flow.mark('control'); code(); } });
        $('#pf-kw').oninput = e => { s.kw = e.target.value || ''; };
        $('#pf-auto').onclick = () => autoLabel(10);
        $('#pf-evalb').onclick = () => { if (!s.kw) return MFA.toast(tr('請輸入關鍵字', 'Enter a keyword')); evaluate(); };
        $('#pf-reset').onclick = () => { s.bias = {}; s.p.rounds = 0; drawBias(); newPair(); };
        $('#pf-new').onclick = newPair;
        if (!s.pair) newPair(); else drawPair();
        drawBias(); code(); history();
        MFA.setHints(ID, [['先自己選幾次，再用「模擬標註」快速累積回饋，最後按「評估效果」。', 'Pick a few yourself, use “Simulate” to add feedback quickly, then “Evaluate”.'], ['用不同的 β 各評估一次，就能回答左邊的探究問題。', 'Evaluate with two different β values to answer the inquiry question.']]);
      },
      context() { const s = S(); return `Lab: preference feedback (RLHF concept) on an n-gram model. beta ${s.p.beta}, rounds ${s.p.rounds}, keyword ${s.kw}. Last evaluation: ${JSON.stringify(s.runs[s.runs.length - 1] || null)}.`; }
    };
    MFA.labs[ID] = lab;
  })();

  /* =================== (c) concepts =================== */
  (function () {
    const ID = 'concepts';
    const CARDS = [
      { t: ['在對話框輸入「請用條列式整理重點」', 'Typing “summarise this as bullet points” into the chat box'], a: 'prompt' },
      { t: ['公司拿十萬筆客服對話，調整模型的權重', 'A company adjusts model weights using 100,000 support chats'], a: 'train' },
      { t: ['手機相簿自動認出照片裡的貓', 'Your phone gallery recognising the cat in a photo'], a: 'infer' },
      { t: ['在問題前面加上「你是一位物理老師」', 'Adding “You are a physics teacher” before your question'], a: 'prompt' },
      { t: ['在「水果分類」按下 ▶ 訓練，權重一直改變', 'Pressing ▶ Train in the fruit lab while the weights change'], a: 'train' },
      { t: ['在「水果分類」點一下圖，模型說是蘋果', 'Tapping the fruit chart and the model saying “apple”'], a: 'infer' },
      { t: ['標註員比較兩個回答，選出比較好的', 'Raters comparing two answers and choosing the better one'], a: 'train' },
      { t: ['語言模型根據開頭，一個字一個字生成文章', 'A language model writing text token by token from a start'], a: 'infer' }
    ];
    const KIND = { prompt: ['提示詞', 'Prompt'], train: ['訓練', 'Training'], infer: ['推論', 'Inference'] };
    function S() {
      const s = MFA.store[ID] = MFA.store[ID] || {};
      if (!s.ans) { s.ans = {}; s.t = 0; s.pix = Array.from({ length: 256 }, (_, i) => { const x = i % 16, y = Math.floor(i / 16); return (x - 7.5) ** 2 + (y - 7.5) ** 2 < 30 && (x - 7.5) ** 2 + (y - 7.5) ** 2 > 10 ? 1 : 0; }); s.cloze = null; }
      return s;
    }
    function newCloze() {
      const ls = lmStore(); const m = ensureModel(ls); const T = ls.tokens; const r = ML.rng(Date.now() % 1e6);
      let i = 0; for (let k = 0; k < 50; k++) { i = 4 + Math.floor(r() * (T.length - 10)); if (!/[。，.,]/.test(T[i])) break; }
      const d = LM.dist(m, T.slice(i - ls.p.n, i), 0.5);
      S().cloze = { left: T.slice(Math.max(0, i - 10), i), ans: T[i], right: T.slice(i + 1, i + 6), guess: d.items.slice(0, 3), lang: ls.lang, shown: false };
    }
    function drawCloze() {
      const s = S(); const el = $('#cc-cloze'); if (!el) return; const c = s.cloze; const j = c.lang === 'en' ? ' ' : '';
      el.innerHTML = `<div class="genout">${esc(c.left.join(j))}${j}<span class="tok new">${c.shown ? esc(c.ans) : '＿'}</span>${j}${esc(c.right.join(j))}…</div>
        <div class="small" style="margin-top:6px">${tr('模型（只看左邊）的前三名猜測', 'Model’s top 3 guesses (left context only)')}：${c.guess.map(g => `<span class="tok">${esc(g[0])} ${pct(g[1])}</span>`).join(' ') || '–'}</div>`;
    }
    function drawQuiz() {
      const s = S(); const el = $('#cc-quiz'); if (!el) return; let score = 0;
      el.innerHTML = CARDS.map((c, i) => {
        const a = s.ans[i]; if (a === c.a) score++;
        return `<div class="card" style="margin:6px 0;padding:10px"><div>${i + 1}. ${esc(L(c.t))}</div>
          <div class="seg" style="margin-top:6px">${Object.keys(KIND).map(k => `<button type="button" data-i="${i}" data-k="${k}" class="${a === k ? 'on' : ''}">${esc(L(KIND[k]))}</button>`).join('')}</div>
          ${a ? `<div class="small" style="margin-top:4px">${a === c.a ? '✅ ' + tr('正確', 'Correct') : '❌ ' + tr('答案是：', 'Answer: ') + esc(L(KIND[c.a]))}</div>` : ''}</div>`;
      }).join('') + `<div><b>${tr('得分', 'Score')}：${score} / ${CARDS.length}</b></div>`;
      $$('button', el).forEach(b => b.onclick = () => { s.ans[b.dataset.i] = b.dataset.k; drawQuiz(); if (Object.keys(s.ans).length === CARDS.length) MFA.logEvent(ID, 'explain'); });
    }
    function drawPix() {
      const s = S(); const el = $('#cc-pix'); if (!el) return; const r = ML.rng(42);
      const a = 1 - s.t / 10; // signal share
      el.innerHTML = s.pix.map((v, i) => { const noise = ML.randn(r); const x = Math.sqrt(a) * (v ? 1 : -1) + Math.sqrt(1 - a) * noise; const g = Math.round(255 * ML.clamp((1 - x) / 2, 0, 1)); return `<div data-i="${i}" style="background:rgb(${g},${Math.round(g * 0.92)},${Math.round(g * 0.85)})"></div>`; }).join('');
      $$('div', el).forEach(d => d.onclick = () => { if (s.t !== 0) return MFA.toast(tr('把雜訊調回 0 才能畫', 'Set noise to 0 to draw')); s.pix[+d.dataset.i] ^= 1; drawPix(); });
      $('#cc-t-v').textContent = s.t;
    }
    let timer = null;
    const lab = {
      id: ID, stage: 4, icon: '🧩', title: ['現代 AI 概念：自監督、提示詞與生成', 'Modern AI concepts: self-supervision, prompts & generation'], short: ['概念整理', 'Concepts'],
      intro: ['把前面學到的連到今天的生成式 AI：資料如何自己變成題目、提示詞／訓練／推論有什麼不同，以及圖像生成的基本想法。', 'Connect what you learned to today’s generative AI: how data becomes its own exam, the difference between prompts, training and inference, and the basic idea behind image generation.'],
      render(main) {
        const s = S(); if (!s.cloze) newCloze();
        main.innerHTML = MFA.labHead(lab) + `
        <div class="grid g2">
          <div class="card tint2"><span class="sec-label">${tr('① 自監督式學習：遮住一個字', '① Self-supervised learning: hide a word')}</span>
            <p>${tr('不必請人標註，把文字遮住一部分，「被遮住的字」就是答案。BERT、GPT 等模型都是這樣從海量文字自己出題、自己學。', 'No human labelling needed: hide part of the text and the hidden word becomes the answer. Models like BERT and GPT set their own exams from huge amounts of text this way.')}</p>
            <div id="cc-cloze"></div>
            <div class="btns"><button class="btn dark" id="cc-show">${tr('揭曉答案', 'Reveal')}</button><button class="btn sm" id="cc-next">${tr('換一題', 'Another')}</button></div>
            <div class="small">${tr('題目來自「下一個字預測」實驗室的語料，換成你的文字也可以。', 'Sentences come from the Next-token lab corpus — swap in your own text there.')}</div></div>
          <div class="card tint4"><span class="sec-label">${tr('② 提示詞、訓練、推論，分得清嗎？', '② Prompt, training or inference?')}</span>
            <p class="small">${tr('<b>訓練</b>：改變模型的權重。<b>推論</b>：用固定的權重算出答案。<b>提示詞</b>：推論時給模型的輸入與指示，不會改變權重。', '<b>Training</b> changes the model’s weights. <b>Inference</b> uses fixed weights to compute an answer. A <b>prompt</b> is the input/instructions given at inference time — it does not change the weights.')}</p>
            <div id="cc-quiz"></div></div>
          <div class="card tint3"><span class="sec-label">${tr('③ 圖像生成的想法：從雜訊還原', '③ Image generation: undoing noise')}</span>
            <p>${tr('擴散模型（Diffusion）訓練時，把圖片一步步加上雜訊，讓神經網路學會「猜出加了什麼雜訊」；生成時從純雜訊開始，一步步把雜訊去掉，就「畫」出新圖片。影片生成則要讓每一格畫面在時間上連貫。', 'During training, a diffusion model adds noise to images step by step and a neural network learns to predict the noise; to generate, it starts from pure noise and removes it step by step to “paint” a new image. Video generation also keeps frames consistent over time.')}</p>
            <div class="pix" id="cc-pix"></div>
            <div class="ctl" style="margin-top:8px"><label>${tr('加噪步數 t（0＝原圖，10＝純雜訊）', 'Noise step t (0 = image, 10 = pure noise)')}<span class="v" id="cc-t-v">${s.t}</span></label><input type="range" id="cc-t" min="0" max="10" step="1" value="${s.t}"></div>
            <div class="btns"><button class="btn dark" id="cc-rev">⏪ ${tr('播放「去噪」過程', 'Play denoising')}</button></div>
            <div class="small">${tr('這是概念示意：去噪動畫使用原圖倒推，並非真的訓練了生成模型。雜訊為 0 時可以點格子畫自己的圖。', 'Concept illustration: the denoising animation reverses using the original image; no generative model is trained here. At noise 0 you can tap cells to draw.')}</div></div>
          <div class="card tint1"><span class="sec-label">${tr('④ 把四個階段串起來', '④ Connecting the four stages')}</span>
            <ul>
              <li>${tr('<b>監督式</b>（水果）→ 影像辨識、垃圾郵件過濾', '<b>Supervised</b> (fruit) → image recognition, spam filters')}</li>
              <li>${tr('<b>非監督式</b>（分群）→ 推薦系統、自編碼器學特徵', '<b>Unsupervised</b> (clusters) → recommendations, learned features')}</li>
              <li>${tr('<b>強化學習</b>（道路）→ 遊戲 AI、機器人，以及 ChatGPT 的偏好回饋', '<b>Reinforcement</b> (road) → game AI, robots, and ChatGPT’s preference tuning')}</li>
              <li>${tr('<b>神經網路</b>（帶傘）→ 所有深度學習的基本單位', '<b>Neural networks</b> (umbrella) → the building block of all deep learning')}</li>
              <li>${tr('<b>自監督＋下一個字預測</b> → 大型語言模型的預訓練', '<b>Self-supervision + next-token prediction</b> → pre-training of large language models')}</li>
            </ul>
            <p class="small">${tr('大型生成模型的訓練需要龐大資料與運算，本平台不訓練大型模型，而是用小實驗讓你理解相同的原理。', 'Training large generative models needs enormous data and compute; this platform does not train them, but lets you understand the same principles with small experiments.')}</p></div>
        </div>`;
        drawCloze(); drawQuiz(); drawPix();
        $('#cc-show').onclick = () => { s.cloze.shown = true; drawCloze(); };
        $('#cc-next').onclick = () => { newCloze(); drawCloze(); };
        $('#cc-t').oninput = e => { s.t = +e.target.value; drawPix(); };
        $('#cc-rev').onclick = () => {
          if (timer) return; s.t = 10; drawPix(); $('#cc-t').value = 10;
          timer = setInterval(() => { s.t--; const el = $('#cc-t'); if (el) el.value = s.t; drawPix(); if (s.t <= 0) { clearInterval(timer); timer = null; } }, 280);
        };
        MFA.onCleanup(() => { if (timer) clearInterval(timer); timer = null; });
      },
      context() { return 'Lab: modern AI concepts (masked-word self-supervision game, prompt/training/inference quiz, diffusion noise illustration).'; }
    };
    MFA.labs[ID] = lab;
  })();
})();
