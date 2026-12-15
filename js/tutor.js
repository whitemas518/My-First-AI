/* Optional generative-AI tutor.
   Off by default. With no API key it answers from built-in hints and a small glossary.
   With the user's own Anthropic API key it calls the Claude Messages API directly from the browser;
   the key is kept only in this browser (sessionStorage, or localStorage if "remember" is ticked). */
(function () {
  const { tr, L, $, esc } = MFA;
  const GLOSSARY = [
    [/學習率|learning rate|\blr\b/i, ['學習率是每次調整權重的「步伐大小」。太小學得慢，太大會在最低點附近來回震盪。', 'The learning rate is the step size of each weight update. Too small is slow; too large bounces around the minimum.']],
    [/loss|損失|誤差/i, ['Loss（損失）衡量預測和正確答案差多遠。訓練就是不斷調整參數讓 Loss 變小。', 'Loss measures how far predictions are from the answers. Training adjusts parameters to make it smaller.']],
    [/過度擬合|overfit|背答案/i, ['過度擬合：模型把訓練資料「背」起來，連雜訊都學了，所以遇到新資料表現變差。增加資料、簡化模型可以改善。', 'Overfitting: the model memorises training data, noise included, and does worse on new data. More data or a simpler model helps.']],
    [/k-?means|群中心|centroid|分群|cluster/i, ['K-means 反覆兩步：把每個點分給最近的群中心，再把群中心移到該群平均位置，直到不再移動。', 'K-means repeats two steps: assign each point to its nearest centroid, then move centroids to their group mean, until nothing moves.']],
    [/q ?值|q-?value|q-?learning|強化|reward|獎勵/i, ['Q 值是「在某個狀態做某個動作，之後預期能得到的總獎勵」。Q-learning 用「獎勵 + 折扣後的未來價值」逐步更新它。', 'A Q-value is the expected total future reward of an action in a state. Q-learning updates it toward reward + discounted future value.']],
    [/權重|weight|神經元|neuron/i, ['神經元把每個輸入乘上權重後相加，再加上偏差，最後經過激活函數輸出。權重越大，代表該輸入越重要。', 'A neuron multiplies each input by a weight, adds them up with a bias, then applies an activation. Larger weights mean more important inputs.']],
    [/溫度|temperature/i, ['溫度控制生成的隨機程度：低溫保守、重複；高溫多變但可能不通順。', 'Temperature controls randomness: low is safe and repetitive, high is varied but may be incoherent.']],
    [/控制變因|control/i, ['控制變因：一次只改變一個條件，其餘保持不變，才能確定結果的差異是由這個條件造成的。', 'Controlled variables: change one thing at a time so differences can be attributed to it.']],
    [/自編碼|autoencoder|瓶頸|bottleneck/i, ['自編碼器把資料壓縮到較小的「瓶頸」再還原；為了還原得好，瓶頸必須保留最重要的特徵。', 'An autoencoder compresses data through a small bottleneck and rebuilds it; to rebuild well, the bottleneck must keep the most important features.']],
    [/dqn|深度 ?q/i, ['DQN 用神經網路取代 Q 表來估計 Q 值，並用經驗回放與目標網路讓訓練更穩定。', 'DQN replaces the Q-table with a neural network, using experience replay and a target network for stability.']]
  ];
  const T = MFA.Tutor = {
    msgs: [],
    key() { return MFA.ss.get('mfa.key') || MFA.ls.get('mfa.key') || ''; },
    init() {
      const el = document.createElement('div'); el.className = 'tutor'; el.id = 'tutor'; document.body.appendChild(el);
      $('#fab').onclick = () => { el.classList.toggle('open'); T.repaint(); };
      T.repaint();
    },
    nudge(msg) {
      if (MFA.ls.get('mfa.nudge.off')) return;
      const el = $('#tutor'); if (el && el.classList.contains('open')) { T.msgs.push({ role: 'assistant', content: msg }); T.repaint(); return; }
      let b = $('#nudge'); if (!b) { b = document.createElement('div'); b.id = 'nudge'; document.body.appendChild(b); }
      b.innerHTML = `<button class="x" aria-label="close">✕</button><div class="tx">${esc(msg)}</div><button class="btn sm go">${tr('問助教', 'Ask the tutor')}</button>`;
      b.classList.add('open');
      b.querySelector('.x').onclick = () => b.classList.remove('open');
      b.querySelector('.go').onclick = () => { b.classList.remove('open'); T.msgs.push({ role: 'assistant', content: msg }); $('#tutor').classList.add('open'); T.repaint(); };
      clearTimeout(T._nt); T._nt = setTimeout(() => b.classList.remove('open'), 15000);
    },
    repaint() {
      const el = $('#tutor'); if (!el) return; const hasKey = !!T.key();
      el.innerHTML = `<div class="hd">${tr('AI 助教', 'AI tutor')} <span class="pill">${hasKey ? 'Claude' : tr('內建提示模式', 'built-in hints')}</span><span class="spacer"></span><button class="iconbtn" id="tu-set" aria-label="settings">${MFA.icon("gear", 16)}</button><button class="iconbtn" id="tu-x" aria-label="close">${MFA.icon("x", 16)}</button></div>
        <div class="bd" id="tu-bd">
          <div class="hide card" id="tu-cfg" style="font-size:.88rem">
            <b>${tr('選配：連接生成式 AI', 'Optional: connect generative AI')}</b>
            <p class="small">${tr('輸入你自己的 Anthropic API 金鑰即可讓 Claude 擔任助教。金鑰只存在這個瀏覽器，直接傳送到 api.anthropic.com，不經過其他伺服器。公用電腦請勿勾選「記住」。未設定時，助教會使用內建提示與名詞解釋。', 'Enter your own Anthropic API key to let Claude act as the tutor. The key stays in this browser and is sent only to api.anthropic.com. Do not tick “remember” on shared computers. Without a key, the tutor uses built-in hints and a glossary.')}</p>
            <input type="password" id="tu-key" placeholder="sk-ant-..." value="${esc(T.key())}">
            <label class="small"><input type="checkbox" id="tu-rem" ${MFA.ls.get('mfa.key') ? 'checked' : ''}> ${tr('記住在此裝置', 'Remember on this device')}</label>
            <div class="btns"><button class="btn sm go" id="tu-save">${tr('儲存', 'Save')}</button><button class="btn sm" id="tu-del">${tr('移除金鑰', 'Remove key')}</button></div></div>
          ${T.msgs.length ? '' : `<div class="msg a">${tr('嗨！我是 AI 助教。卡關時可以問我，例如：「為什麼準確率變低？」「學習率是什麼？」我會根據你目前的實驗給提示。', 'Hi! I am the AI tutor. Ask me things like “Why did accuracy drop?” or “What is a learning rate?” — I will hint based on your current experiment.')}</div>`}
          ${T.msgs.map(m => `<div class="msg ${m.role === 'user' ? 'u' : 'a'}">${esc(m.content)}</div>`).join('')}
        </div>
        <div class="ft"><textarea id="tu-in" placeholder="${tr('輸入問題…', 'Ask a question…')}"></textarea><button class="btn go" id="tu-send">${tr('送出', 'Send')}</button></div>`;
      $('#tu-x').onclick = () => el.classList.remove('open');
      $('#tu-set').onclick = () => $('#tu-cfg').classList.toggle('hide');
      $('#tu-save').onclick = () => { const k = $('#tu-key').value.trim(); MFA.ss.set('mfa.key', k); if ($('#tu-rem').checked) MFA.ls.set('mfa.key', k); else MFA.ls.del('mfa.key'); T.repaint(); MFA.toast(tr('已儲存', 'Saved')); };
      $('#tu-del').onclick = () => { MFA.ss.del('mfa.key'); MFA.ls.del('mfa.key'); T.repaint(); };
      $('#tu-send').onclick = T.send;
      $('#tu-in').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); T.send(); } };
      const bd = $('#tu-bd'); bd.scrollTop = bd.scrollHeight;
    },
    labContext() {
      const lab = MFA.current; if (!lab) return 'The learner is on a non-lab page.';
      const hints = (MFA.store['_hints_' + lab.id] || []).map(h => L(h)).join(' | ');
      return `${lab.context ? lab.context() : 'Lab: ' + L(lab.title)} Built-in hints currently shown: ${hints || 'none'}.`;
    },
    offline(q) {
      const out = [];
      GLOSSARY.forEach(([re, a]) => { if (re.test(q)) out.push(L(a)); });
      const lab = MFA.current; const hs = lab ? (MFA.store['_hints_' + lab.id] || []) : [];
      if (hs.length) out.push(tr('根據你目前的實驗：', 'Based on your current experiment: ') + hs.map(h => L(h).replace(/<[^>]+>/g, '')).join(' '));
      if (!out.length) out.push(tr('我目前是內建提示模式，能解釋：學習率、Loss、過度擬合、K-means、Q 值、權重、溫度、控制變因、自編碼器、DQN。也可以在 連接生成式 AI。', 'I am in built-in mode and can explain: learning rate, loss, overfitting, K-means, Q-values, weights, temperature, controlled variables, autoencoders, DQN. You can also connect generative AI via .'));
      return out.join('\n\n');
    },
    async send() {
      const inp = $('#tu-in'); const q = inp.value.trim(); if (!q) return;
      T.msgs.push({ role: 'user', content: q }); inp.value = ''; T.repaint();
      const key = T.key();
      if (!key) { T.msgs.push({ role: 'assistant', content: T.offline(q) }); T.repaint(); return; }
      T.msgs.push({ role: 'assistant', content: tr('思考中…', 'Thinking…') }); T.repaint();
      const system = `You are the teaching assistant of "My First AI", an interactive platform where complete beginners (mainly university students without a CS background) learn AI by training small models themselves in the browser. Reply in ${MFA.lang === 'en' ? 'English' : 'Traditional Chinese (繁體中文, Taiwan usage)'}. Keep answers short (under 150 words), friendly and concrete. Guide rather than lecture: point the learner to one setting to change while keeping the others fixed (controlled variables), and explain what they observed in terms of data, model, learning and inference. Never claim the platform's educational effectiveness has been proven. Current state: ${T.labContext()}`;
      const owner = MFA.owner;
      const history = T.msgs.slice(0, -1).filter(m => m.content).slice(-10).map(m => ({ role: m.role, content: m.content }));
      const body = { model: 'claude-opus-5-5', max_tokens: 2000, system, messages: history, output_config: { effort: 'low' } };
      const call = async (withFallback) => fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }, withFallback ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}),
        body: JSON.stringify(withFallback ? Object.assign({ fallbacks: 'default' }, body) : body)
      });
      let text;
      try {
        let res = await call(true);
        if (res.status === 400) res = await call(false);
        const data = await res.json();
        if (!res.ok) text = `${(data.error && data.error.message) || res.status}\n\n${T.offline(q)}`;
        else if (data.stop_reason === 'refusal') text = tr('這個問題我無法回答，換個方式問問看？', 'I can’t help with that one — try asking another way?');
        else text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim() || '…';
      } catch (e) { text = `${tr('連線失敗', 'Connection failed')}: ${e.message}\n\n${T.offline(q)}`; }
      if (owner !== MFA.owner) return;
      T.msgs[T.msgs.length - 1] = { role: 'assistant', content: text }; T.repaint();
    }
  };
})();
