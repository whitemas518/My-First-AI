// Short challenges use isolated trial state and the same model engines as the labs.
(function () {
  const { tr: t, L, esc, pct, $, $$ } = MFA;
  const games = {
    factory: ['🍎', ['AI 水果工廠','AI Fruit Factory'], ['AI 品質檢驗員','AI quality inspector'],
      ['新一批水果剛到。選三個線索教 AI 分貨，再抽查它沒見過的水果。','A fresh shipment arrived. Pick three clues to sort fruit, then inspect an unseen batch.'], ['fruit','mlp'], (...a) => MFA.gameFactory(...a)],
    market: ['🛒', ['AI 超市經營','AI Supermarket'], ['超市經營者','Store manager'],
      ['幫 200 位顧客分隊，找出三種習慣各自最突出的客群。','Group 200 shoppers and match three habits to their top groups.'], ['cluster','ae'], market],
    driving: ['🚗', ['AI 駕訓班','AI Driving School'], ['AI 駕駛教練','AI driving coach'],
      ['小車還不認路。布置路障、調整獎懲，再讓它獨自開到終點。','Set up obstacles and rewards, then let the car drive to the finish on its own.'], ['road','dqn'], (...a) => MFA.gameDriving(...a)],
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
  const listen = (id, fn) => { const el = $('#g-' + id); if (el) el.onclick = fn; };
  Object.entries(games).forEach(([id,[icon,name,role,story,labs,render]]) => {
    MFA.pages[id] = main => {
      let s = read(id);
      if (!s.version) s = {version:2,seed:s.seed,done:s.done,text:s.text,prompt:s.prompt,cells:s.cells,goal:s.goal,trap:s.trap,step:s.step,n:s.n};
      const storage = MFA.ls;
      let generation=0;
      const save = () => storage.set(key(id), JSON.stringify(s));
      let cancel;
      MFA.onCleanup(() => { generation++; cancel?.(); });
      function draw() {
        const run=++generation;
        cancel?.(); cancel = null;
        main.innerHTML = `<div class="game"><div class="btns"><a href="#home">← ${t('四大遊戲','All games')}</a>
          ${action('reset', t('重新挑戰','Retry'))}<h1>${icon} ${L(name)}</h1></div><section class="card" id="game-board"></section>
          <section class="card"><b>${t('深入探索 · 隨時進入實驗室','Explore further · Open any lab')}</b>
          <div class="btns">${labs.map(x=>`<a class="btn sm" href="#${x}">${L(MFA.labs[x].title)} ↗</a>`).join('')}</div></section></div>`;
        const board = $('#game-board');
        const update = patch => { if (run!==generation) return; Object.assign(s, patch); save(); draw(); };
        cancel = render(board, s, update, save);
        listen('reset', () => { s = { version:2, seed: (s.seed || 4) + 1 }; save(); draw(); });
      }
      draw();
    };
  });

  const more = html => `<details><summary>${t('看看 AI 怎麼判斷','See how AI decides')}</summary>${html}</details>`;
  const mission = (goal,progress) => `<div class="objective"><strong>${goal}</strong><b id="g-count" role="status">${progress}</b></div>`;
  const round = v=>Math.round(v*100)/100;

  // Reuse team colours by maximising the number of returning members (K <= 6).
  function matchTeams(A,old,k) {
    const counts=Array.from({length:k},()=>Array(k).fill(0));
    A.forEach((v,i)=>{if(old?.[i]<k)counts[v][old[i]]++;});
    let best=-1,map;
    function visit(ids,score){
      if(ids.length===k){if(score>best){best=score;map=ids;}return;}
      for(let j=0;j<k;j++)if(!ids.includes(j))visit([...ids,j],score+counts[ids.length][j]);
    }
    visit([],0);return map;
  }
  function market(b,s,update,save){
    s.k ??= 3;s.scale ??= 1;s.fields ??= [0,1];s.cards ??= [];
    const raw=MFA.shoppers(s.seed||4), labels=[t('餐飲','Dining'),t('購物','Shopping'),t('來店次數','Visits')];
    const icons=['🍱','🛍️','🚪'],zones=[t('熟食區','Deli'),t('商品貨架','Shelves'),t('入口','Entry')];
    const colors=['#5eead4','#f9a8d4','#fcd34d','#93c5fd','#d8b4fe','#fdba74'];
    const max=labels.map((_,i)=>Math.max(...raw.map(row=>row[i])));
    const bars=(v,fields)=>fields.map(i=>`<span>${icons[i]}${round(v[i])} <meter min="0" max="${max[i]}" value="${v[i]}"></meter></span>`).join(' ');
    const letter=i=>String.fromCharCode(65+i);
    const cards=[t('餐飲平均消費最高','Highest mean dining spend'),t('購物平均消費最高','Highest mean shopping spend'),t('平均來店次數最多','Most visits on average')];
    const progress=()=>t('完成 ','Matched ')+s.cards.length+'/3'+(s.cards.length===3?t(' ✓ 過關',' ✓ Passed'):'');
    b.innerHTML=mission(t('幫 200 位顧客分隊。選任務牌，再點平均值最高的客群。','Group 200 shoppers. Pick a card and tap the team with the highest average.'),progress())+
      `<div class="shop-controls"><div>${t('觀察哪些習慣？','Which habits?')}<div class="btns">${labels.map((l,i)=>action('f'+i,icons[i]+l,s.fields.includes(i))).join('')}</div></div>
      ${select('k',t('分成幾群？','Teams')+' K',[2,3,4,5,6].map(v=>[v,v]),s.k)}
      ${action('group',t('開始分隊','Group shoppers'),true)}</div>
      <div class="storefront">${zones.map((l,i)=>`<span class="${s.fields.includes(i)?'lit':''}">${icons[i]} ${l}</span>`).join('')}<span>🧾 ${t('收銀台','Checkout')}</span></div>
      <div id="floor">${raw.map((_,i)=>`<button class="shopper" data-person="${i}" aria-label="#${i+1}" style="left:${3+(i%20)*4.9}%;top:${9+Math.floor(i/20)*9}%">${i%30===0?'🧑🧺':''}</button>`).join('')}
      ${Array.from({length:s.k},(_,i)=>`<b class="flag" style="color:${colors[i]};left:${(i+.5)*100/s.k}%;top:50%">⚑${letter(i)}</b>`).join('')}</div>
      <div id="market-state" role="status"></div><div id="client"></div>
      <div class="btns" id="missions"></div><div id="teams"></div>
      ${more(t('顧客移動表示分析分隊，旗子表示中心。旗子位置按選取的前兩欄投影，只有一欄時看水平位置。分群會用到所有勾選欄位。點顧客看模擬紀錄及客群平均。','Movement represents grouping. Flags project the centres onto the first two chosen fields, or horizontally for one. All selected fields affect the model. Tap a customer to compare simulated records.')+
      select('scale',t('各欄尺度','Scale'),[[1,t('標準化','Standardise')],[0,t('用原值','Raw')]],s.scale)+action('encode',t('進階 · 自編碼器學習六欄','Advanced · Encode six fields'))+'<div id="encoded"></div>')}`;
    const people=$$('.shopper',b),flags=$$('.flag',b),state=$('#market-state'),teams=$('#teams');
    let timer,person=0,task=null,groups=[],A=s.assign,centres=s.centres;
    const mean=s.fields.map(j=>ML.mean(raw.map(row=>row[j])));
    const sd=mean.map((m,i)=>Math.sqrt(ML.mean(raw.map(row=>(row[s.fields[i]]-m)**2)))||1);
    const X=raw.map(row=>s.fields.map((j,i)=>s.scale?(row[j]-mean[i])/sd[i]:row[j]));
    function customer(){
      const group=groups[A?.[person]];
      $('#client').innerHTML='🧑 🧺 #'+(person+1)+' '+bars(raw[person],s.fields)+(group?' · '+letter(A[person])+t(' 平均 ',' mean ')+bars(group.avg,s.fields):'');
      people.forEach((el,i)=>el.classList.toggle('selected',i===person));
    }
    function paint(){
      groups=centres.map((c,i)=>{
        const members=raw.filter((_,j)=>A[j]===i);
        const avg=labels.map((_,j)=>members.length?ML.mean(members.map(x=>x[j])):0);
        const xy=c.map((v,j)=>(s.scale?v*sd[j]+mean[j]:v)/max[s.fields[j]]);
        flags[i].style.left=(7+86*xy[0])+'%';flags[i].style.top=(88-76*(xy[1]??.5))+'%';
        flags[i].textContent='⚑'+letter(i)+' '+members.length;
        return {avg,n:members.length};
      });
      const index=groups.map(()=>0);
      people.forEach((el,i)=>{
        const team=A[i], j=index[team]++;
        el.style.left=(team+.10+.8*(j%8)/7)*100/s.k+'%';
        el.style.top=(15+76*Math.floor(j/8)/Math.ceil(groups[team].n/8))+'%';
        el.style.background=colors[team];
      });
      customer();
      teams.innerHTML=groups.map((g,i)=>`<button class="team" disabled style="border-color:${colors[i]}"><b>⚑ ${letter(i)} · ${g.n}</b>${bars(g.avg,[0,1,2])}</button>`).join('');
    }
    function missions(){
      $('#g-count').textContent=progress();
      $('#missions').innerHTML=cards.map((l,i)=>action('card'+i,(s.cards.includes(i)?'✓ ':'')+l,task===i)).join('');
      cards.forEach((_,i)=>{
        $('#g-card'+i).disabled=s.cards.includes(i);
        listen('card'+i,()=>{task=i;state.textContent=cards[i]+' → '+t('選客群','Pick a team');missions();});
      });
      $$('.team',b).forEach((el,i)=>{
        el.disabled=task===null;
        el.onclick=()=>{
          if(task===null)return;
          const top=Math.max(...groups.map(g=>g.avg[task]));
          if(groups[i].avg[task]!==top){state.textContent=t('還有更高的平均值，再比一次 ','Look for a higher mean ')+icons[task];return;}
          s.cards.push(task);s.done=s.cards.length===3;
          state.textContent='✓ '+letter(i)+' '+icons[task]+round(top)+(s.done?t(' · 三張都配對完成！',' · All three matched!'):'');
          task=null;save();missions();
        };
      });
    }
    function cluster(){
      clearTimeout(timer);
      s.cards=[];s.done=false;task=null;s.centres=null;s.assign=null;s.pending=false;save();
      $('#missions').innerHTML='';$('#g-count').textContent=progress();
      let C=ML.kmeansInit(X,s.k,'k-means++',ML.rng(1)),it=0;
      const map=matchTeams(ML.kmeansAssign(X,C),s.previous||A,s.k);
      centres=map.map((_,i)=>C[map.indexOf(i)]);
      function assign(){
        it++;A=ML.kmeansAssign(X,centres);paint();
        state.textContent='#'+it+t(' · 分給最近的中心',' · Assign to nearest centre');
        if(groups.some(g=>!g.n)||it>50){state.textContent=t('有空群或尚未穩定，請減少群數或更換條件。','Empty or unstable team. Reduce K or change fields.');return;}
        timer=setTimeout(()=>{
          const next=ML.kmeansUpdate(X,A,centres);
          const stable=next.every((c,i)=>ML.dist2(c,centres[i])<1e-12);
          centres=next;paint();
          if(stable){
            Object.assign(s,{assign:A,centres,previous:A});save();
            state.textContent=t('分群穩定 · 選一張任務牌','Stable · Pick a card');missions();
          }else{
            state.textContent='#'+it+t(' · 旗子移向群平均',' · Move flags to team means');
            timer=setTimeout(assign,640);
          }
        },690);
      }
      assign();
    }
    people.forEach((el,i)=>el.onclick=()=>{person=i;customer();});
    const change=patch=>update({...patch,pending:true,previous:A||s.previous,assign:null,centres:null,cards:[],done:false});
    labels.forEach((_,i)=>listen('f'+i,()=>{
      const fields=s.fields.includes(i)?s.fields.filter(j=>j!==i):[...s.fields,i];
      if(!fields.length){state.textContent=t('至少選一個習慣。','Choose at least one habit.');return;}
      change({fields});
    }));
    $$('[data-setting]',b).forEach(el=>el.onchange=()=>change({[el.dataset.setting]:+el.value}));
    listen('group',cluster);
    listen('encode',()=>{
      $('#encoded').textContent=t('訓練中…','Training…');
      $('#g-encode').disabled=true;
      encodeTimer=setTimeout(()=>{
        const {X,g}=MFA.DATA.spend6(s.seed||4);
        const m=new ML.MLP([6,8,2,8,6],{act:'tanh',out:'linear',seed:4});
        for(let i=0;i<100;i++)m.trainBatch(X,X,.01);
        const {A}=ML.kmeans(X.map(x=>m.forward(x).as[2]),s.k,'k-means++',1);
        $('#encoded').textContent=t('另一批六欄消費資料壓縮為兩欄 · 分群純度 ','Separate six-field sample compressed to two features · Cluster purity ')+pct(ML.purity(A,g));
        $('#g-encode').disabled=false;
      },40);
    });
    let encodeTimer;
    if(s.pending){
      if(s.previous){A=s.previous;centres=Array.from({length:s.k},()=>mean.map(()=>0));if(A.every(v=>v<s.k))paint();}
      timer=setTimeout(cluster,80);
    }
    else if(centres){paint();missions();state.textContent=t('分群穩定','Stable teams');}
    else{customer();state.textContent=t('選習慣後開始分隊','Choose habits to group shoppers');}
    return ()=>{clearTimeout(timer);clearTimeout(encodeTimer);};
  }
  function writer(b,s,update,save) {
    const lm=MFA.LM;
    s.text ??= t('今天我想去海邊。今天我想讀一本書。今天我想去跑步。今天我想聽音樂。','Today I want to swim. Today I want to read. Today I want to cook. Today I want to swim.');
    s.prompt ??= t('今天我想','Today I want to');
    s.votes ??= [];
    const count=()=>t('已完成回饋 ','Feedback ')+s.votes.length+'/3 · '+(s.compared?t('✓ 已比較','✓ Compared'):t('尚未比較','Comparison pending'));
    b.innerHTML=mission(t('選三次喜歡的回答，再用同一開頭比較機率。','Choose three replies, then compare probabilities for the same opening.'),count())+
      `<div class="studio"><div class="lesson"><label>📚 ${t('教材 · 同開頭，不同結尾','Examples · vary the ending')}
      <textarea id="g-text" rows="5" maxlength="3000">${esc(s.text)}</textarea></label>
      <label>${t('開頭','Opening')}<input id="g-prompt" type="text" maxlength="120" value="${esc(s.prompt)}"></label></div>
      <div class="robot-room"><div id="bubble" role="status"></div><div id="bot"><div id="face">● ‿ ●</div><div>♡</div></div><div class="box">📥 <span id="tokens"></span></div></div>
      <div id="board"></div></div>
      <div class="btns">${action('write','',true)}</div><div id="choices"></div>`+
      more(t('這是 N-gram 文字統計示範。白板列出最多兩個前文詞後的次數與下一詞機率。A、B 的第一詞按機率不放回抽樣。每次選擇會增加該詞的權重。比較固定同一開頭，並不表示機器人理解了語意。','This N-gram demo counts continuations after up to two tokens. The first tokens for A and B are sampled without replacement. Votes increase token weights. Changes for one opening do not measure understanding.'));
    const board=$('#board'),bubble=$('#bubble'),btn=$('#g-write'),bot=$('#bot'),choices=$('#choices');
    let timer,lang,ctx,m,base;
    function mood(face,copy){
      $('#face').textContent=face;bubble.textContent=copy;
      bot.classList.remove('nod');void bot.offsetWidth;bot.classList.add('nod');
    }
    const bias=()=>{const v=Object.create(null);for(const w of s.votes)v[w]=(v[w]||0)+1;return v;};
    const dist=words=>lm.dist(m,words,1,bias(),.85);
    function whiteboard(words,compare=false){
      const d=dist(words),prev=new Map(base.items);
      const top=d.items.slice(0,5);
      if(d.items.length>5){
        top.push([t('其他','Other'),1-top.reduce((n,x)=>n+x[1],0),d.items.slice(5).reduce((n,x)=>n+x[2],0)]);
      }
      board.innerHTML='<b>'+esc(lm.join(words.slice(words.length-d.used),lang)||t('全部','All'))+' → '+t('候選 × 次數','Candidate × count')+'</b>'+
        (compare?'<br>'+t('回饋前 → 回饋後','Before → after'):'')+
        top.map(([w,p,c],i)=>{
          const old=i===5?1-top.slice(0,5).reduce((n,x)=>n+(prev.get(x[0])||0),0):prev.get(w);
          return `<div class="prob"><span>${esc(w)} ×${c}</span><meter min="0" max="1" value="${p}"></meter>${compare?round(old*100)+'% → ':''}${round(p*100)}%</div>`;
        }).join('')+'<small>♥ '+s.votes.map(esc).join(' · ')+'</small>';
    }
    function model(){
      lang=/[\u3400-\u9fff]/.test(s.text)?'zh':'en';
      ctx=lm.tokenize(s.prompt,lang);
      m=lm.train(lm.tokenize(s.text,lang),2);
      base=lm.dist(m,ctx,1);
      $('#tokens').textContent=m.tokens.length+t(' 個詞元',' tokens');
    }
    function ready(){
      $('#g-count').textContent=count();
      btn.disabled=false;
      btn.textContent=s.votes.length===3?t('同開頭再試 · 比較前後','Retry opening & compare'):s.votes.length?t('下一輪回答','Next pair'):t('放入例句並訓練','Train on cards');
    }
    function answers(pair){
      choices.innerHTML=pair.map((w,i)=>action('answer'+i,'AB'[i]+' · '+esc(lm.join(w,lang)))).join('');
      pair.forEach((w,i)=>listen('answer'+i,()=>{
        if(s.votes.length>=3||!choices.childElementCount)return;
        choices.replaceChildren();s.votes.push(w[ctx.length]);save();
        mood('♥ ‿ ♥',t('收到！你選了 ','Thanks! You chose ')+w[ctx.length]);whiteboard(ctx);ready();
      }));
    }
    function respond(){
      const compare=s.votes.length===3, pair=[];
      let options=dist(ctx).items;
      for(let i=0;i<(compare||options.length===1?1:2);i++){
        const token=lm.sample(options,Math.random);
        const words=[...ctx,token];pair.push(words);
        const others=options.filter(x=>x[0]!==token),sum=others.reduce((n,x)=>n+x[1],0);
        options=others.map(([w,p])=>[w,p/sum]);
        for(let j=0;j<12&&!/[。！？.!?]/.test(words.at(-1));j++)words.push(lm.sample(dist(words).items,Math.random));
      }
      let i=0,j=ctx.length;
      function type(){
        const words=pair[i].slice(0,j);
        bubble.textContent=(compare?'':'AB'[i]+' · ')+lm.join(words,lang);
        if(j<pair[i].length){whiteboard(words);j++;timer=setTimeout(type,160);return;}
        if(++i<pair.length){j=ctx.length;timer=setTimeout(type,490);return;}
        whiteboard(ctx,compare);
        if(compare){
          s.done=s.compared=true;s.reply=lm.join(pair[0],lang);save();
          mood('★ ‿ ★','🏅 '+t('新手訓練師','Rookie trainer')+' · '+s.reply);
        }else if(pair.length<2)mood('• ᴗ •',t('只有一種接法。請加一句相同開頭、下一詞不同的例句。','Add a different continuation for this opening.'));
        else{answers(pair);mood('● ◡ ●',t('你喜歡 A 還是 B？','Which do you prefer, A or B?'));}
        ready();
      }
      mood('◕ ◡ ◕',t('組句中…','Writing…'));type();
    }
    function reset(){
      clearTimeout(timer);$('.lesson',b).classList.remove('send');choices.replaceChildren();board.replaceChildren();$('#tokens').textContent='';
      Object.assign(s,{trained:false,votes:[],compared:false,done:false,reply:null});save();ready();
      mood('● ‿ ●',t('教我怎麼接話吧！','Teach me a new phrase!'));
    }
    for(const k of ['text','prompt'])$('#g-'+k).oninput=e=>{s[k]=e.target.value;reset();};
    listen('write',()=>{
      choices.replaceChildren();model();
      if(m.tokens.length<3||!ctx.length||!base.used)return mood('• ᴗ •',t('請提供至少三個詞元，並使用教材中出現過的開頭。','Use at least three tokens and an opening from the examples.'));
      btn.disabled=true;
      if(s.trained)return respond();
      s.trained=true;save();mood('◠ ‿ ◠',t('收到了，正在統計…','Counting your examples…'));
      whiteboard(ctx);$('.lesson',b).classList.add('send');
      timer=setTimeout(()=>{$('.lesson',b).classList.remove('send');respond();},950);
    });
    ready();
    if(s.trained){model();whiteboard(ctx,s.compared);mood('● ◡ ●',s.compared?'🏅 '+t('新手訓練師','Rookie trainer')+' · '+s.reply:t('繼續試試！','Try another reply!'));}
    else mood('● ‿ ●',t('教我怎麼接話吧！','Teach me a new phrase!'));
    return ()=>clearTimeout(timer);
  }
})();
