// Short challenges use isolated trial state and the same model engines as the labs.
(function () {
  const { tr: t, L, esc, pct, $, $$ } = MFA;
  const games = {
    factory: ['🍎', ['AI 水果工廠','AI Fruit Factory'], ['AI 品質檢驗員','AI quality inspector'],
      ['新一批水果剛到。選兩個線索教 AI 分貨，再抽查它沒見過的水果。','A fresh shipment arrived. Pick two clues to sort fruit, then inspect an unseen batch.'], ['fruit','mlp'], factory],
    market: ['🛒', ['AI 超市經營','AI Supermarket'], ['超市經營者','Store manager'],
      ['週末有 200 位顧客。找出消費習慣相似的人，決定優惠券要發給誰。','Group 200 weekend shoppers by their habits and choose a coupon for one group.'], ['cluster','ae'], market],
    driving: ['🚗', ['AI 駕訓班','AI Driving School'], ['AI 駕駛教練','AI driving coach'],
      ['小車還不認路。布置路障、調整獎懲，再讓它獨自開到終點。','Set up obstacles and rewards, then let the car drive to the finish on its own.'], ['road','dqn'], driving],
    writer: ['🤖', ['打造我的 AI','Build My AI'], ['AI 訓練師','AI trainer'],
      ['教小助手接話。寫幾句教材，再選出喜歡的回答，看看它怎麼改變。','Teach an assistant to finish a sentence. Write examples and choose a reply to shape its style.'], ['nexttoken','pref','umbrella','concepts'], writer]
  };
  const key = id => 'mfa.game.' + id;
  const read = id => JSON.parse(MFA.ls.get(key(id)) || '{}');
  MFA.gameMenu = () => `<div class="missions">
    <div class="mission-label">${t('任選一款 · 每款約 3–5 分鐘','Pick a game · 3–5 min each')}</div>
    <div class="game-list">${Object.entries(games).map(([id,[icon,name,role,story]],i) =>
      `<a href="#${id}" class="game-tile"><span><strong>${icon}</strong> 0${i+1} ↗</span><b>${L(name)}</b><small>${L(story)}</small>
        <em>${read(id).done ? t('✓ 再挑戰','✓ Play again') : L(role)}</em></a>`).join('')}</div></div>`;
  const action = (id, text, primary = false) => `<button type="button" class="btn ${primary?'go':''}" id="g-${id}">${text}</button>`;
  const select = (k, label, opts, val) => `<label>${label}<select data-setting="${k}">${opts.map(([v,l]) => `<option value="${v}" ${v===val?'selected':''}>${l}</option>`).join('')}</select></label>`;
  const result = html => `<div class="g-result" role="status">${html}</div>`;
  const learn = text => `<div class="g-learn"><b>✦ ${t('知識解鎖','What you learned')}</b><p>${text}</p></div>`;
  const listen = (id, fn) => { const el = $('#g-' + id); if (el) el.onclick = fn; };
  Object.entries(games).forEach(([id,[icon,name,role,story,labs,render]]) => {
    MFA.pages[id] = main => {
      let s = read(id);
      const save = () => MFA.ls.set(key(id), JSON.stringify(s));
      let cancel;
      MFA.onCleanup(() => cancel?.());
      function draw() {
        cancel?.(); cancel = null;
        main.innerHTML = `<div class="game"><div class="btns"><a href="#home">← ${t('四大遊戲','All games')}</a>
          ${action('reset', t('重新挑戰','Retry'))}</div><div class="mission-label">${L(role)} · 3–5 min</div>
          <h1>${icon} ${L(name)}</h1><p>${L(story)}</p><section class="card" id="game-board"></section>
          <section class="card"><b>${t('深入探索 · 隨時進入實驗室','Explore further · Open any lab')}</b>
          <div class="btns">${labs.map(x=>`<a class="btn sm" href="#${x}">${L(MFA.labs[x].title)} ↗</a>`).join('')}</div></section></div>`;
        const board = $('#game-board');
        const update = patch => { Object.assign(s, patch); save(); draw(); };
        cancel = render(board, s, update, save);
        listen('reset', () => { s = { seed: (s.seed || 4) + 1, done:s.done }; save(); draw(); });
        $$('[data-setting]',board).forEach(el => el.onchange = () => {
          const k = el.dataset.setting;
          update({ [k]: typeof s[k] === 'number' ? +el.value : el.value, trial:null, check:false, vote:null, comparison:null });
        });
      }
      draw();
    };
  });

  function factory(b,s,update) {
    s.fx ??= 'size'; s.fy ??= 'elong';
    const features = [['size',t('大小','Size')],['elong',t('長寬比','Length / width')],['color',t('顏色','Colour')],['weight',t('重量','Weight')],['smooth',t('光滑度','Smoothness')]];
    const labels = s.trial || [];
    const correct = labels.filter(x=>x.c===x.pick).length;
    const first = labels.find(x=>x.c!==x.pick) || labels[0];
    const clues = x => [s.fx,s.fy].map(k=>features.find(f=>f[0]===k)[1]+' '+x.f[k].toFixed(2)).join(' · ');
    b.innerHTML = `<div class="g-fields">${select('fx',t('線索一','Clue 1'),features,s.fx)}${select('fy',t('線索二','Clue 2'),features,s.fy)}</div>
      <div class="btns">${action('train',t('用標好名稱的水果訓練','Train on labelled fruit'),true)}</div>
      ${s.fx===s.fy? t('請選兩個不同線索。','Choose two different clues.') : ''}
      ${first ? result(`${t('待檢水果','Mystery fruit')} · ${clues(first)}<h3>${t('AI 判斷','Prediction')}　${L(first.pred)}</h3>`+
        (!s.check ? action('inspect',t('開箱核對整批','Inspect the batch'),true) :
        `${first.emoji} ${t('實際','Actual')} · ${L(first.name)} <b>${correct} / ${labels.length} ${t('辨識正確','correct')}</b>
        <p>${s.previous!=null ? t('上次答對 ','Last run: ')+s.previous+' / '+labels.length+' · ':''}${correct<labels.length?t('上方是其中一筆錯誤。試試顏色與光滑度，再檢查同一批。','One mistake is shown above. Try colour and smoothness on this same batch.'):t('這批全對了！重新挑戰，看看換一批是否也能分對。','Perfect on this batch. Retry with a fresh shipment.')}</p>`)) : ''}
      ${s.check?learn(t('水果名稱是標籤，兩個線索是特徵。這就是監督式學習。測試水果沒有參與訓練。','Names are labels, clues are features. This is supervised learning. Test fruit was held out.')):''}
      <hr><h3>🍌 ${t('進階 · 模擬香蕉出貨成熟度檢驗','Advanced · Simulated banana shipping inspection')}</h3>
      <p>${t('太生或過熟都要暫緩。直線能圈出中間的合格區嗎？','Hold both green and overripe fruit. Can a line enclose the ready region?')}</p>
      ${action('ripe',t('比較直線與多層網路','Compare a line and an MLP'))}
      ${s.ripe ? result(t('同一批測試資料 · ','Same test batch · ')+t('直線 ','Line ')+pct(s.ripe[0])+' / MLP '+pct(s.ripe[1])+learn(t('多層網路可以組合多條邊界，學出彎曲的分類區域。','An MLP combines boundaries to learn a nonlinear region.'))):''}`;
    $('#g-train').disabled = s.fx===s.fy;
    listen('train',()=>{
      const data=MFA.fruitBatch(s.fx,s.fy,s.seed||4), train=data.filter(x=>!x.test);
      const m=new ML.MLP([2,3],{out:'softmax',optim:'sgd',seed:7});
      const X=train.map(x=>x.x), Y=train.map(x=>[0,1,2].map(i=>+(x.c===i)));
      for(let i=0;i<200;i++)m.trainBatch(X,Y,0.5);
      const names=[0,1,2].map(i=>data.find(x=>x.c===i).name);
      update({trial:data.filter(x=>x.test).map(x=>{const pick=ML.argmax(m.predict(x.x));return {...x,pick,pred:names[pick]};}),check:false});
    });
    listen('inspect',()=>update({check:true,done:true,previous:s.last,last:correct}));
    listen('ripe',()=>{
      const data=MFA.DATA.ripe(160,s.seed||3),train=data.filter(x=>!x.test),test=data.filter(x=>x.test);
      const X=train.map(x=>[x.x,x.y]),Y=train.map(x=>[x.c]);
      update({ripe:[[2,1],[2,3,1]].map(shape=>{
        const model=new ML.MLP(shape,{act:'tanh',out:'sigmoid',seed:5});
        for(let e=0;e<600;e++)model.trainBatch(X,Y,0.05);
        return ML.mean(test.map(x=>+((model.predict([x.x,x.y])[0]>=0.5)===!!x.c)));
      })});
    });
  }
  function market(b,s,update) {
    s.a ??= 0; s.b ??= 2; s.k ??= 4; s.scale ??= 1;
    const {X,raw,g,cats}=MFA.DATA.spend6(s.seed||4);
    const opts=cats.map((c,i)=>[i,L(c)]);
    const groups=s.trial?.groups||[];
    const group=groups[s.group];
    b.innerHTML=`<div class="g-fields">${select('a',t('消費一','Spending A'),opts,s.a)}${select('b',t('消費二','Spending B'),opts,s.b)}
      ${select('k',t('分幾組？','Groups'),[2,3,4,5,6].map(v=>[v,v]),s.k)}
      ${select('scale',t('各欄尺度','Scale'),[[1,t('拉到相近尺度','Standardise')],[0,t('用原值','Raw')]],s.scale)}</div>
      <div class="btns">${action('group',t('找出相似顧客','Group shoppers'),true)}${action('encode',t('進階 · 自編碼器學習六欄','Advanced · Encode six fields'))}</div>
      ${s.a===s.b?t('請選不同的消費欄位。','Pick distinct categories.'):''}
      ${group? result(`<b>${s.trial.encoded?t('六欄壓縮為兩個特徵','Six fields encoded into two features'):L(cats[s.a])+' × '+L(cats[s.b])} · ${t('模擬客群純度','Simulated group purity')} ${pct(s.trial.purity)}</b>
      <p>${t('點選一組，查看每人平均消費（模擬單位）。','Select a group for average spending in simulated units.')}</p>
      ${groups.map((x,i)=>`<button class="g-row ${s.group===i?'chosen':''}" data-group="${i}" ${x.n?'':'disabled'}>${String.fromCharCode(65+i)}<meter min="0" max="200" value="${x.n}"></meter>${x.n}</button>`).join('')}
      <p>${group.avg.map((v,i)=>L(cats[i])+' '+v.toFixed(1)).join(' · ')}</p>
      <b>${t('選一張符合這組最高平均消費的優惠券。','Match a coupon to this group’s highest average spend.')}</b>
      <div class="btns">${opts.map(([i,label])=>action('coupon'+i,label,i===s.vote)).join('')}</div>
      ${s.vote!=null?`<p>${s.vote===group.best?t('選對了！','Matched!'):t('再看看各欄平均值。','Compare the averages again.')} ${t('最高的是','Top category: ')}${L(cats[group.best])} · ${group.avg[group.best].toFixed(1)}</p>`:''}`):''}
      ${s.vote!=null&&group?learn(t('K-means 沒看客群答案，靠距離分組。標準化能減少大數值欄位的影響。純度是分組後才用模擬身分核對的比例，試著固定組數再換欄位。','K-means groups by distance without labels. Standardising limits scale effects. Purity checks hidden labels afterwards. Keep the group count fixed and change fields.')):''}
      ${s.trial?.encoded?learn(t('自編碼器練習還原六欄消費，從中間兩個數字學到隱藏特徵，再交給 K-means。','The autoencoder reconstructs six fields. K-means uses the two numbers learned in its middle layer.')):''}`;
    $('#g-group').disabled=s.a===s.b;
    function cluster(encoded) {
      let data=(s.scale?X:raw).map(x=>[x[s.a],x[s.b]]);
      if(encoded){
        const m=new ML.MLP([6,8,2,8,6],{act:'tanh',out:'linear',seed:4});
        for(let i=0;i<100;i++)m.trainBatch(X,X,0.01);
        data=X.map(x=>m.forward(x).as[2]);
      }
      const {A,C}=ML.kmeans(data,s.k,'k-means++',1);
      const groups=C.map((_,i)=>{
        const members=raw.filter((_,j)=>A[j]===i);
        const avg=cats.map((_,j)=>ML.mean(members.map(x=>x[j])));
        return {n:members.length,avg,best:ML.argmax(avg)};
      });
      update({trial:{groups,encoded,purity:ML.purity(A,g)},group:groups.findIndex(x=>x.n),vote:null});
    }
    listen('group',()=>cluster(false));listen('encode',()=>cluster(true));
    $$('[data-group]',b).forEach(el=>el.onclick=()=>update({group:+el.dataset.group,vote:null}));
    opts.forEach(([i])=>listen('coupon'+i,()=>update({vote:i,done:s.done||i===group.best})));
  }

  function driving(b,s,update) {
    s.cells ??= MFA.ROAD_DEFAULT.cells.slice(); s.goal ??= 10; s.trap ??= -10; s.step ??= -0.1; s.n ??= 200;
    const rw={goal:s.goal,trap:s.trap,step:s.step};
    const field=(k,label,values)=>select(k,label,values.map(x=>[x,x]),s[k]);
    const summary=r=>`${r.reached?t('抵達終點','Finished'):r.kind==='trap'?t('掉進坑洞','Trap'):t('未抵達','Timed out')} · ${r.path.length-1} ${t('步','steps')} · ${t('總獎勵','return')} ${r.ret.toFixed(1)}`;
    const trial=s.trial;
    b.innerHTML=`<div class="drive-layout"><div><div class="road-game">${s.cells.map((v,i)=>
      `<button type="button" data-cell="${i}" class="tile-${v}" aria-label="${i+1} ${[t('道路','Road'),t('路障','Wall'),t('坑洞','Trap'),t('終點','Finish')][v]}" ${!i||v===3?'disabled':''}>${!i?'🚗':['·','▦','⚠','🏁'][v]}</button>`).join('')}</div>
      <p class="small">${t('點格子切換道路、路障與坑洞。起點和終點固定。','Tap to cycle road, wall and trap. Start and finish stay fixed.')}</p></div>
      <div><div class="g-fields">${field('goal',t('終點獎勵','Finish'),[2,10,20])}${field('trap',t('坑洞懲罰','Trap'),[-1,-5,-10])}
      ${field('step',t('每走一步','Per step'),[0,-0.1,-1])}${field('n',t('練習回合','Episodes'),[10,80,200,400])}</div>
      <div class="btns">${action('practice',t('開始練習','Train car'),true)}${trial?action('trace',t('看第一次試錯','Replay first try'))+action('race',t('路徑挑戰','Test route')):''}</div>
      ${trial?result(`${t('每段練習的抵達次數','Finishes per training block')}<div class="g-bars">${trial.hits.map((n,i)=>`<span style="height:${Math.max(2,n*100/(s.n/5))}%">${n}</span>`).join('')}</div>
      ${t('每段','Each block: ')} ${s.n/5} ${t('回合','episodes')}<p id="race-result">${s.check?summary(trial.route):t('現在關閉隨機探索，試試學到的路線。','Test the learned route without random exploration.')}</p>`):''}</div></div>
      ${s.check?learn(t('Q-learning 把每格各方向的預期回報記在表裡。探索讓它試新路，獎懲影響它最後的策略。','Q-learning stores expected returns for each direction. Exploration tries new routes. Rewards shape the final policy.')+' '+(trial.route.reached?t('加一道路障再試。','Add a wall and retry.'):t('確認道路可通，再增加練習回合。','Check for a clear route and train longer.'))):''}
      <hr>${action('compare',t('進階 · 同場比較 Q-learning 與 DQN','Advanced · Race Q-learning vs DQN'))}
      <p id="drive-status" role="status">${s.comparison?s.comparison.map((r,i)=>['Q-learning','DQN'][i]+' · '+summary(r)).join('<br>')+'<br>'+t('相同道路、獎懲與回合數。DQN 用神經網路估計各方向的回報。','Same road, rewards and episodes. DQN estimates returns with a neural network.'):''}</p>`;
    const cells=$$('[data-cell]',b);
    cells.forEach((el,i)=>el.onclick=()=>{
      if (!i||s.cells[i]===3)return;
      s.cells[i]=(s.cells[i]+1)%3;
      update({trial:null,comparison:null,check:false});
    });
    listen('practice',()=>{
      const {trace,hits,route}=MFA.driveTrial(s.cells,rw,s.n,s.seed||4);
      const size=s.n/5;
      update({trial:{trace,route,hits:Array.from({length:5},(_,i)=>hits.slice(i*size,(i+1)*size).reduce((a,b)=>a+b,0))},check:false});
    });
    let cancel;
    const mark=i=>cells[i].classList.add('visited');
    if(s.check)trial.route.path.forEach(mark);
    function animate(first) {
      cancel?.();
      cells.forEach(el=>el.classList.remove('visited','car'));
      let i=0;
      $('#race-result').textContent=t('行駛中…','Driving…');
      const path=first?trial.trace:trial.route.path;
      const timer=setInterval(()=>{
        if(i) cells[path[i-1]].classList.remove('car');
        mark(path[i]);cells[path[i]].classList.add('car');
        if(++i===path.length){
          clearInterval(timer);
          if(first) $('#race-result').textContent=t('第一次練習步數：','First attempt steps: ')+(i-1)+' · '+(s.cells[path.at(-1)]===3?t('抵達','Finished'):t('未抵達','Did not finish'));
          else update({check:true,done:s.done||trial.route.reached});
        }
      },matchMedia('(prefers-reduced-motion: reduce)').matches?5:160);
      cancel=()=>clearInterval(timer);
    }
    listen('trace',()=>animate(true));
    listen('race',()=>animate(false));
    listen('compare',()=>{
      cancel?.();
      $('#g-compare').disabled=true;
      $$('button',b).forEach(el=>el.disabled=true);
      $('#drive-status').textContent=t('訓練中…','Training…');
      cancel=MFA.compareDrive(s.cells,rw,s.n,f=>$('#drive-status').textContent=t('訓練中 ','Training ')+pct(f),
        (a,b)=>update({comparison:[a,b]}));
    });
    return ()=>cancel?.();
  }
  function writer(b,s,update,save) {
    const lm=MFA.LM;
    s.text ??= t('今天我想去海邊。今天我想讀一本書。今天我想去跑步。今天我想聽音樂。','Today I want to swim. Today I want to read. Today I want to cook. Today I want to swim.');
    s.prompt ??= t('今天我想','Today I want to');
    const trial=s.trial;
    b.innerHTML=`<label>${t('教材 · 試寫幾句開頭相同、結尾不同的話','Examples · Try the same opening with different endings')}
      <textarea id="g-text" rows="4" maxlength="3000">${esc(s.text)}</textarea></label>
      <label>${t('讓 AI 接下去的開頭','Sentence opening')}<input id="g-prompt" type="text" maxlength="120" value="${esc(s.prompt)}"></label>
      <div class="btns">${action('write',t('訓練並預測','Train and predict'),true)}</div>
      <div id="word-output" role="status">${trial?result(`<b>${t('下一個字或詞的機率','Next-token probabilities')}</b>
      ${trial.items.map(([word,p],i)=>`<div class="g-row"><span>${esc(word)}</span><meter min="0" max="1" value="${s.after?s.after[i]:p}"></meter>${pct(p)} ${s.after?' → '+pct(s.after[i]):''}</div>`).join('')}
      ${trial.options.length>1?`<p>${t('你喜歡哪一種接法？點選回答來調整偏好。','Which reply do you prefer? Choose one to adjust the model.')}</p>
      ${trial.options.map((text,i)=>`<button class="btn g-answer ${s.pick===i?'go':''}" id="g-answer${i}">${esc(text)}</button>`).join('')}`:
      t('只有一種接法。請加一句相同開頭、下一個字不同的教材再訓練。','Only one continuation. Add a sentence with the same opening and a different next token, then retrain.')}
      ${s.after?learn(t('訓練時，下一個字就是答案。N-gram 會統計前文後面常出現的字。你剛才的選擇提高了偏好字的權重，這是簡化的回饋示範，完整 RLHF 還需要獎勵模型與策略訓練。','The next token supplies the training label. An N-gram counts continuations. Your vote gave one token more weight. Full RLHF also trains a reward model and a policy.')):''}`):''}</div>`;
    for(const k of ['text','prompt'])$('#g-'+k).oninput=e=>{
      s[k]=e.target.value;s.trial=null;s.after=null;s.pick=null;save();$('#word-output').textContent='';
    };
    const model=()=>{
      const lang=/[\u3400-\u9fff]/.test(s.text)?'zh':'en';
      const tokens=lm.tokenize(s.text,lang), ctx=lm.tokenize(s.prompt,lang);
      const m=lm.train(tokens,2);
      return {lang,ctx,m};
    };
    listen('write',()=>{
      const {lang,ctx,m}=model();
      if(m.tokens.length<3||!ctx.length)return MFA.toast(t('請加入教材和開頭。','Add training examples and a prompt.'));
      const items=lm.dist(m,ctx,1).items.slice(0,5);
      const options=items.slice(0,3).map(([w],i)=>{
        const words=[...ctx,w], rand=ML.rng((s.seed||4)+i);
        for(let j=0;j<15&&!/[。！？.!?]/.test(words.at(-1));j++)words.push(lm.sample(lm.dist(m,words,1).items,rand));
        return lm.join(words,lang);
      });
      update({trial:{items,options},pick:null,after:null});
    });
    trial?.options.forEach((_,i)=>listen('answer'+i,()=>{
      const {m,ctx}=model(),bias=Object.create(null);
      bias[trial.items[i][0]]=1;
      const changed=new Map(lm.dist(m,ctx,1,bias,1.5).items);
      update({pick:i,done:true,after:trial.items.map(([w])=>changed.get(w))});
    }));
  }
})();
