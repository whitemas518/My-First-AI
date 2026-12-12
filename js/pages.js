/* Home, about, and the pre/post learning test */
(function () {
  const { tr, L, $, $$, esc, fmt, pct } = MFA;

  MFA.pages.home = function (main) {
    const labsOf = s => Object.values(MFA.labs).filter(l => l.stage === s);
    const done = Object.values(MFA.labs).filter(l => MFA.progress[l.id] && MFA.progress[l.id].doneAt).length;
    const total = Object.values(MFA.labs).length;
    const bullets = {
      1: [['監督式：水果分類', 'Supervised: fruit'], ['非監督式：消費分群', 'Unsupervised: spending'], ['強化學習：道路探索', 'Reinforcement: road']],
      2: [['帶傘判斷 → 神經元', 'Umbrella → a neuron'], ['輸入、權重、輸出', 'Inputs, weights, output'], ['損失與參數更新', 'Loss and updates']],
      3: [['監督式＋深度學習', 'Supervised + deep'], ['非監督式＋深度學習', 'Unsupervised + deep'], ['強化學習＋深度學習', 'Reinforcement + deep']],
      4: [['自監督與文字預測', 'Self-supervision & next token'], ['偏好回饋、圖像影片', 'Preferences, images & video'], ['區分訓練與推論', 'Training vs inference']]
    };
    main.innerHTML = `
      <section class="hero">
        <div class="small" style="font-weight:800;color:var(--terra-d)">${tr('原力覺醒 · 2026 電機資訊學院專題暨創意構想競賽', '原力覺醒 · 2026 EECS Creative Concept Competition')}</div>
        <p class="big">Learning AI by Training AI.</p>
        <p class="sub">${tr('透過訓練 AI，認識 AI。', 'Understand AI by training it yourself.')}</p>
        <h2 style="margin-top:4px">My First AI｜${tr('從 AI 使用者到 AI 理解者', 'From AI user to AI understander')}</h2>
        <p>${tr('以生活情境、真實模型訓練與控制變因實驗，帶零基礎學習者理解 AI 的資料、模型、學習與推論機制，並連結到現代生成式 AI。不必寫程式，每個模型都在你的瀏覽器裡真的訓練。', 'Everyday scenarios, real model training and controlled experiments help complete beginners understand how AI uses data, models, learning and inference — and connect it to modern generative AI. No coding needed: every model really trains in your browser.')}</p>
        <div class="btns"><a class="btn go" href="#fruit" style="text-decoration:none">${tr('從第一個實驗開始', 'Start the first lab')}${MFA.icon('arrow', 16)}</a><a class="btn" href="#test" style="text-decoration:none">${tr('前測／後測', 'Pre/post test')}</a><button class="btn" type="button" id="hm-intro">${MFA.icon('play', 16)}${tr('播放開場動畫', 'Play intro')}</button></div>
        <div class="home-sec"><a href="#thread"><span class="hs-ic">${MFA.icon('compass', 20)}</span><span class="hs-tx"><b>${tr('知識主線', 'The thread')}</b><span>${tr('每一站從上一站的失敗開始', 'Each stage starts where the last one fails')}</span></span><span class="hs-go">${MFA.icon('arrow', 16)}</span></a><a href="#map"><span class="hs-ic">${MFA.icon('map', 20)}</span><span class="hs-tx"><b>${tr('學習地圖', 'Learning map')}</b><span>${tr('看看自己走到哪、還缺哪些概念', 'See where you are and which ideas are left')}</span></span><span class="hs-go">${MFA.icon('arrow', 16)}</span></a><a href="#teacher"><span class="hs-ic">${MFA.icon('book', 20)}</span><span class="hs-tx"><b>${tr('教師／課堂使用說明', 'For teachers')}</b><span>${tr('建議課堂流程與帶領技巧', 'Lesson plan and facilitation tips')}</span></span><span class="hs-go">${MFA.icon('arrow', 16)}</span></a></div>
        ${done ? `<div class="small">${tr(`你已完成 ${done} / ${total} 個實驗的探究流程。`, `You have completed the inquiry in ${done} of ${total} labs.`)}</div>` : ''}
      </section>
      <div class="grid g2">
        <div class="card"><span class="sec-label">Motivation</span><div class="neq">${tr('會使用 AI ≠ 理解 AI', 'Using AI ≠ understanding AI')}</div>
          <p>${tr('2022 年 ChatGPT 推出後，自然語言介面讓 AI 更容易接觸；但使用門檻下降，理解門檻仍然存在。', 'Since ChatGPT launched in 2022, natural-language interfaces have made AI easy to use — but the barrier to understanding it remains.')}</p></div>
        <div class="card"><span class="sec-label">${tr('我們的目標', 'Our goal')}</span>
          <p><b>${tr('讓初學者不必撰寫複雜程式，也能設計、訓練、觀察並驗證 AI。', 'Let beginners design, train, observe and verify AI without writing complex code.')}</b></p>
          <p class="small">${tr('現有工具如 TensorFlow Playground、RL Interactive Lab 各自聚焦單一技術；本平台建立跨技術、連貫且可驗證的入門路徑。', 'Tools like TensorFlow Playground and RL Interactive Lab each focus on one technique; this platform offers a connected, verifiable path across techniques.')}</p></div>
      </div>
      <span class="sec-label" style="margin-top:6px">Methodology · ${tr('四階段連貫學習路徑', 'A four-stage learning path')}</span>
      <div class="grid g4">
        ${[1, 2, 3, 4].map(s => `<div class="stage-card st${s}"><div class="num">0${s}</div><h3>${esc(L(MFA.STAGES[s].name))}</h3><div class="small" style="font-weight:800">${esc(L(MFA.STAGES[s].sub))}</div>
          <ul class="small">${bullets[s].map(b => `<li>${esc(L(b))}</li>`).join('')}</ul>
          <div style="margin-top:8px">${labsOf(s).map(l => `<a class="chip" href="#${l.id}" style="text-decoration:none;color:var(--ink)">${esc(L(l.short))}${MFA.progress[l.id] && MFA.progress[l.id].doneAt ? ' ✓' : ''}</a>`).join('')}</div></div>`).join('')}
      </div>
      <div class="card" style="margin-top:12px"><b style="color:var(--brown)">${tr('探究式學習', 'Inquiry-based learning')}</b>
        <div class="flow" style="margin-top:6px">${MFA.STEPS.map((s, i) => `<div class="st done"><b>${i + 1}</b>${tr(s[1], s[2])}</div>`).join('')}</div>
        <div class="small">${tr('每個實驗室都依照這個流程：先預測，再只改變一個條件、訓練、比較，最後解釋結果。', 'Every lab follows this flow: predict first, change one setting, train, compare, then explain.')}</div></div>
      <div class="grid g3">
        <div class="card"><b>${tr('透明化訓練', 'Transparent training')}</b><p class="small">${tr('觀察模型係數、群中心、Q 值、神經網路權重及 Loss 的真實變化。', 'Watch real coefficients, centroids, Q-values, network weights and Loss change.')}</p></div>
        <div class="card"><b>${tr('程式碼判讀', 'Code reading')}</b><p class="small">${tr('圖形化設定與 Python 程式碼同步對照；以理解、驗證為主，不強制寫程式。', 'Graphical settings stay in sync with Python code; the aim is understanding, not writing code.')}</p></div>
        <div class="card"><b>${tr('適時教學引導', 'Timely guidance')}</b><p class="small">${tr('卡關時提供情境式提示與解釋；生成式 AI 助教為選配。', 'Context-aware hints when you get stuck; a generative-AI tutor is optional.')}</p></div>
      </div>
      <div class="card"><b>${tr('分享這個網站', 'Share this site')}</b>
        <div class="grid g2" style="align-items:center"><div class="qr"><img src="assets/qr.png" alt="QR code" onerror="this.parentElement.innerHTML='<span class=small>${tr('（部署後會在這裡顯示 QR Code）', '(QR code appears here once deployed)')}</span>'"></div>
        <div class="small">${tr('用手機掃描即可體驗。所有訓練都在裝置上完成，不需安裝、不上傳資料。', 'Scan with a phone to try it. All training runs on the device: nothing to install, nothing uploaded.')}</div></div></div>`;
    const ib = MFA.$('#hm-intro'); if (ib && MFA.intro) ib.onclick = () => MFA.intro();
  };

  MFA.pages.about = function (main) {
    main.innerHTML = `<div class="card"><h1>${tr('關於 My First AI', 'About My First AI')}</h1>
      <p>${tr('My First AI 是「原力覺醒」團隊參加 2026 年電機資訊學院專題暨創意構想競賽的作品原型：基於生活情境與連貫式實驗之人工智慧素養學習平台。', 'My First AI is the prototype by team 原力覺醒 for the 2026 EECS Project & Creative Concept Competition: an AI-literacy platform built on everyday scenarios and connected experiments.')}</p>
      <h3>${tr('技術說明', 'How it is built')}</h3>
      <ul>
        <li>${tr('純前端網頁（HTML / CSS / JavaScript），沒有伺服器，手機掃碼即可使用。', 'A pure front-end web app (HTML/CSS/JavaScript) with no server; works on phones via QR code.')}</li>
        <li>${tr('所有模型（邏輯斯迴歸、K-means、Q-learning、神經網路、自編碼器、DQN、n-gram 語言模型）皆以 JavaScript 從零實作，在瀏覽器中真實訓練。', 'All models (logistic regression, K-means, Q-learning, neural networks, autoencoder, DQN, n-gram language model) are implemented from scratch in JavaScript and genuinely trained in the browser.')}</li>
        <li>${tr('「程式碼判讀」面板顯示對應的 Python（scikit-learn / PyTorch 風格）程式碼，用於理解與驗證；計畫書規劃的正式版本將以 Python、Streamlit、scikit-learn、PyTorch、Plotly 實作。', 'The code-reading panel shows equivalent Python (scikit-learn / PyTorch style) for understanding and verification; the full version planned in the proposal uses Python, Streamlit, scikit-learn, PyTorch and Plotly.')}</li>
        <li>${tr('生成式 AI 助教為選配：需自行輸入 Anthropic API 金鑰，金鑰只存在你的瀏覽器；未設定時使用內建提示。', 'The generative-AI tutor is optional: it needs your own Anthropic API key, stored only in your browser; without it, built-in hints are used.')}</li>
      </ul>
      <h3>${tr('教育成效驗證（規劃）', 'Planned evaluation')}</h3>
      <p>${tr('規劃招募 AI 初學者，採前測 → 學習 → 後測，評估知識理解、首次訓練時間、獨立完成率、結果分析、程式判讀、易用性及滿意度。本網站的「前測／後測」頁提供初步的測驗與紀錄工具。', 'We plan a pre-test → learning → post-test study with AI beginners measuring understanding, time to first training, completion rate, result analysis, code reading, usability and satisfaction. The Pre/post test page offers an initial quiz and logging tool.')}</p>
      <p class="disclaimer">${tr('本作品為創意構想之原型，平台功能與教育成效尚待實作驗證。', 'This is a prototype of a creative concept; features and educational effectiveness are yet to be verified.')}</p>
      <h3>${tr('參考資料', 'References')}</h3>
      <ol class="small"><li>OpenAI, “Introducing ChatGPT,” 2022. openai.com/index/chatgpt/</li><li>TensorFlow, “A Neural Network Playground.” playground.tensorflow.org/</li><li>G. Wadekar, “RL Interactive Lab.” wadekarg.github.io/RL-interactive-lab/</li></ol>
      <div class="btns"><button class="btn sm" id="ab-reset">${tr('清除此裝置上的學習進度', 'Clear progress on this device')}</button></div></div>`;
    $('#ab-reset').onclick = () => { MFA.ls.del('mfa.progress'); if (MFA.clearSaved) MFA.clearSaved(); Object.keys(MFA.labs).forEach(k => { delete MFA.store[k]; }); MFA.progress = { _start: Date.now() }; MFA.saveProgress(); MFA.toast(tr('已清除', 'Cleared')); MFA.refreshNav(); };
  };

  // ---------------- pre / post test ----------------
  const QUIZ = [
    { q: ['監督式學習與非監督式學習最主要的差別是？', 'The main difference between supervised and unsupervised learning is…'], o: [['資料量的多寡', 'the amount of data'], ['訓練資料有沒有提供正確答案（標籤）', 'whether the training data includes answers (labels)'], ['是否使用電腦', 'whether a computer is used'], ['模型的大小', 'the size of the model']], a: 1 },
    { q: ['某模型訓練準確率 98%、測試準確率只有 60%，最可能的原因是？', 'A model has 98% training accuracy but only 60% test accuracy. Most likely…'], o: [['資料太乾淨', 'the data is too clean'], ['學習率為 0', 'the learning rate is 0'], ['模型過度擬合（背答案）', 'the model is overfitting (memorising)'], ['模型太簡單', 'the model is too simple']], a: 2 },
    { q: ['K-means 中的「群中心」是指？', 'In K-means, a “centroid” is…'], o: [['該群所有資料點的平均位置', 'the average position of the points in the group'], ['資料中的第一個點', 'the first point in the data'], ['離大家最遠的點', 'the point farthest from the others'], ['每次隨機挑的點', 'a random point each time']], a: 0 },
    { q: ['強化學習中，AI 主要依據什麼來學習？', 'In reinforcement learning, the AI mainly learns from…'], o: [['人工標註的標準答案', 'human-labelled answers'], ['群中心的位置', 'centroid positions'], ['提示詞', 'prompts'], ['行動後得到的獎勵', 'rewards received after actions']], a: 3 },
    { q: ['訓練神經網路時，「學習率」代表？', 'When training a neural network, the “learning rate” is…'], o: [['模型的準確率', 'the model accuracy'], ['每次調整權重的幅度', 'how big each weight update is'], ['資料的數量', 'the amount of data'], ['神經元的數量', 'the number of neurons']], a: 1 },
    { q: ['單一神經元學不會「下雨或大太陽都帶傘」的規則，主要因為？', 'A single neuron cannot learn “take an umbrella for rain OR strong sun” mainly because…'], o: [['它只能畫出直線的判斷邊界', 'it can only draw a straight decision boundary'], ['資料太多', 'there is too much data'], ['它沒有偏差項', 'it has no bias'], ['訓練回合太多', 'it trained too long']], a: 0 },
    { q: ['大型語言模型（如 ChatGPT）預訓練時的主要任務是？', 'The main pre-training task of large language models (like ChatGPT) is…'], o: [['把文章分群', 'clustering documents'], ['走迷宮拿獎勵', 'solving mazes for rewards'], ['預測下一個詞元（字）', 'predicting the next token'], ['背誦字典', 'memorising a dictionary']], a: 2 },
    { q: ['你在 ChatGPT 輸入提示詞並得到回答時，模型的權重會？', 'When you type a prompt into ChatGPT and get an answer, the model’s weights…'], o: [['每次都重新訓練', 'are retrained every time'], ['全部歸零', 'reset to zero'], ['隨提示詞永久改變', 'change permanently with your prompt'], ['不會改變，這是推論', 'do not change — this is inference']], a: 3 }
  ];
  const LIKERT = [
    ['我理解 AI 如何從資料中學習。', 'I understand how AI learns from data.'],
    ['我有信心自己訓練一個簡單的 AI 模型。', 'I am confident I could train a simple AI model myself.'],
    ['我對學習 AI 有興趣。', 'I am interested in learning about AI.']
  ];
  const LIKERT_POST = [['這個平台容易使用。', 'This platform is easy to use.'], ['我對這個平台感到滿意。', 'I am satisfied with this platform.']];
  MFA.pages.test = function (main) {
    const st = MFA.store._test = MFA.store._test || { mode: 'pre', code: MFA.ls.get('mfa.pcode') || '', a: {}, l: {} };
    const recs = JSON.parse(MFA.ls.get('mfa.tests') || '[]');
    const likerts = st.mode === 'post' ? LIKERT.concat(LIKERT_POST) : LIKERT;
    main.innerHTML = `<div class="card"><h1>${tr('前測／後測', 'Pre-test / post-test')}</h1>
      <p class="small">${tr('使用平台前做「前測」，使用後做「後測」，比較 AI 理解、操作信心與學習興趣的變化。結果只存在這台裝置上，可匯出 CSV。', 'Take the pre-test before using the platform and the post-test after, to compare understanding, confidence and interest. Results stay on this device and can be exported as CSV.')}</p>
      <div class="grid g2"><div class="ctl"><div class="lbl">${tr('受試者代號（請勿填真實姓名）', 'Participant code (no real names)')}</div><input type="text" id="ts-code" value="${esc(st.code)}" placeholder="P01"></div>
      <div class="ctl"><div class="lbl">${tr('測驗類型', 'Type')}</div>${MFA.seg('ts-mode', [['pre', ['前測', 'Pre-test']], ['post', ['後測', 'Post-test']]], st.mode)}</div></div></div>
      <div class="card"><span class="sec-label">${tr('一、知識理解（單選）', 'Part 1: Understanding (single choice)')}</span>
        ${QUIZ.map((q, i) => `<div style="margin:10px 0"><b>${i + 1}. ${esc(L(q.q))}</b><div class="opts">${q.o.map((o, j) => `<label class="${st.a[i] === j ? 'on' : ''}"><input type="radio" name="tq${i}" value="${j}" ${st.a[i] === j ? 'checked' : ''}> ${esc(L(o))}</label>`).join('')}</div></div>`).join('')}</div>
      <div class="card"><span class="sec-label">${tr('二、自我評估（1＝非常不同意，5＝非常同意）', 'Part 2: Self-rating (1 = strongly disagree, 5 = strongly agree)')}</span>
        ${likerts.map((q, i) => `<div style="margin:10px 0"><b>${esc(L(q))}</b><div class="seg" data-lk="${i}">${[1, 2, 3, 4, 5].map(v => `<button type="button" data-v="${v}" class="${st.l[i] === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>`).join('')}</div>
      <div class="btns"><button class="btn go" id="ts-submit">${tr('送出', 'Submit')}</button></div><div id="ts-result"></div>
      <div class="card"><span class="sec-label">${tr('此裝置上的紀錄', 'Records on this device')}</span>
        ${recs.length ? `<div class="scroll-x"><table class="t"><tr><th>${tr('代號', 'Code')}</th><th>${tr('類型', 'Type')}</th><th>${tr('時間', 'Time')}</th><th>${tr('得分', 'Score')}</th><th>${tr('完成實驗數', 'Labs done')}</th></tr>${recs.slice().reverse().map(r => `<tr><td>${esc(r.code)}</td><td>${r.mode === 'pre' ? tr('前測', 'pre') : tr('後測', 'post')}</td><td>${new Date(r.time).toLocaleString()}</td><td>${r.score}/${QUIZ.length}</td><td>${r.labsDone}</td></tr>`).join('')}</table></div>` : `<div class="small">${tr('尚無紀錄', 'No records yet')}</div>`}
        <div class="btns"><button class="btn sm" id="ts-csv">${tr('匯出 CSV', 'Export CSV')}</button><button class="btn sm" id="ts-copy">${tr('複製 CSV', 'Copy CSV')}</button><button class="btn sm" id="ts-clear">${tr('清除紀錄', 'Clear records')}</button></div></div>`;
    $('#ts-code').oninput = e => { st.code = e.target.value.trim(); MFA.ls.set('mfa.pcode', st.code); };
    MFA.bindSeg(main, 'ts-mode', v => { st.mode = v; st.l = {}; MFA.render(); });
    QUIZ.forEach((_, i) => $$(`input[name=tq${i}]`).forEach(r => r.onchange = () => { st.a[i] = +r.value; $$(`input[name=tq${i}]`).forEach(x => x.parentElement.classList.toggle('on', x.checked)); }));
    $$('[data-lk]').forEach(el => $$('button', el).forEach(b => b.onclick = () => { st.l[+el.dataset.lk] = +b.dataset.v; $$('button', el).forEach(x => x.classList.toggle('on', x === b)); }));
    $('#ts-submit').onclick = () => {
      if (!st.code) return MFA.toast(tr('請先填受試者代號', 'Enter a participant code first'));
      if (Object.keys(st.a).length < QUIZ.length || Object.keys(st.l).length < likerts.length) return MFA.toast(tr('還有題目沒作答', 'Some questions are unanswered'));
      const score = QUIZ.filter((q, i) => st.a[i] === q.a).length;
      const labs = Object.keys(MFA.labs);
      const firstTrain = labs.map(k => MFA.progress[k] && MFA.progress[k].firstTrainAt).filter(Boolean);
      const rec = { code: st.code, mode: st.mode, time: Date.now(), score, answers: QUIZ.map((_, i) => st.a[i]), likert: likerts.map((_, i) => st.l[i]),
        labsDone: labs.filter(k => MFA.progress[k] && MFA.progress[k].doneAt).length, trains: labs.reduce((s, k) => s + ((MFA.progress[k] && MFA.progress[k].trains) || 0), 0),
        firstTrainSec: firstTrain.length ? Math.round((Math.min(...firstTrain) - MFA.progress._start) / 1000) : '' };
      recs.push(rec); MFA.ls.set('mfa.tests', JSON.stringify(recs));
      st.a = {}; st.l = {};
      MFA.render();
      $('#ts-result').innerHTML = `<div class="verdict ok"><b>${tr('已記錄！得分', 'Saved! Score')}：${score} / ${QUIZ.length}</b><br>${QUIZ.map((q, i) => `${i + 1}. ${rec.answers[i] === q.a ? '' : '' + tr('正解', 'answer') + '：' + esc(L(q.o[q.a]))}`).join('<br>')}</div>`;
      $('#ts-result').scrollIntoView({ behavior: 'smooth' });
    };
    const makeCsv = () => {
      const head = ['code', 'mode', 'time', 'score', ...QUIZ.map((_, i) => 'q' + (i + 1)), 'understand', 'confidence', 'interest', 'usability', 'satisfaction', 'labs_done', 'train_runs', 'first_train_sec'];
      const rows = recs.map(r => [r.code, r.mode, new Date(r.time).toISOString(), r.score, ...r.answers, ...[0, 1, 2, 3, 4].map(i => r.likert[i] != null ? r.likert[i] : ''), r.labsDone, r.trains, r.firstTrainSec]);
      return [head, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    };
    $('#ts-copy').onclick = async () => { try { await navigator.clipboard.writeText(makeCsv()); MFA.toast(tr('已複製，可貼到試算表', 'Copied — paste into a spreadsheet')); } catch (e) { MFA.toast(tr('無法複製', 'Copy failed')); } };
    $('#ts-csv').onclick = () => {
      const csv = makeCsv();
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'my_first_ai_tests.csv'; a.click();
    };
    $('#ts-clear').onclick = () => { if (!recs.length) return; MFA.ls.del('mfa.tests'); MFA.render(); };
  };
})();
