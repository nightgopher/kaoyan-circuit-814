import { studyStorage } from './study-storage';
import { topics, training, exam, diagnostic, type Drill } from '../data/coach-bank';
import { parseValue, validEntry, checkValue, followup, record, points, duration, revisionTopic, needsCorrection, examStatus, needsReview, hasSteps, hasWork, type Mode, type Records, type Sheet } from './coach-score';

const $ = <T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!;
const all = <T extends HTMLElement=HTMLElement>(s:string)=>Array.from(document.querySelectorAll<T>(s));
const id = (key:string)=>training.find(q=>q.id===key)!;
const key='hwj-circuit-814-camp-v1';
const labels=['独立做对','提示后做对','订正后做对','看解析才会','仍不会'] as const;
const group=(n:number)=>training.filter(q=>q.topic===n);
const count=(n:number)=>String(n).padStart(2,'0');
const sub=(s:string)=>`<span class="quiet">${s}</span>`;
const action=(act:string,text:string,main=false)=>`<button type="button" class="button${main?' primary':''}" data-action="${act}">${text}</button>`;
const qName=(q:Drill)=>q.level==='真题'||q.level==='模考' ? `20${q.id.split('-')[0]} 年 · 第 ${q.id.split('-')[1]} 题` : `${q.level} ${Number(q.id.split('-')[1])+1}`;
const topicName=(t:number)=>topics[t][0];
const format=(x:string|number)=>typeof x==='number' ? Number(x.toPrecision(6)) : x;
const fmtTime=(n:number)=>[Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(count).join(':');
type Draft={values:string[], hint:boolean,wrong:boolean,opened?:number};
type State={
  records:Records, drafts:Record<string,Draft>, sheet?:Sheet, past:{auto:number,total:number,date:number,solo?:number,pending?:number}[],
  diagnostic:string[], placement?:Record<string, boolean>, lessonTask?:string, current:string, seen:boolean, plan:string, topic:number, level:string, view:string,
};
const routeTimes=['08:00','09:40','11:10','11:40','13:00','14:40','17:20','16:20','17:40'];
const order=[0,1,2,3,4,5,7,6,8];
const lessons=['ec-laws#0','ec-mesh#0','ec-linear#0','ec-port#0','ec-time#0','ec-ac#0','ec-power#3','ec-three#0','ec-power#3'];
const topicLessons=['24-1','23-2','22-4','23-1','22-6','25-10','23-10','22-5','23-10'];
const empty:State={records:{},drafts:{},past:[],diagnostic:[],current:'',seen:false,plan:'',topic:0,level:'全部',view:'home'};

export function mountCoach() {
  const host=$('#camp-stage'), book=$('#camp-lessons'), tabs=$('#camp-tabs');
  const papers = new Map(all<HTMLTemplateElement>('template[data-paper]').map(t=>[t.dataset.paper!,t]));
  const scans = new Map(all<HTMLTemplateElement>('template[data-scan]').map(t=>[t.dataset.scan!,t]));
  const store=studyStorage(key, message=>{
    const status=$('#camp-error');
    status.hidden=false;
    status.textContent=message;
    const label=document.getElementById('save-status');
    if(label)label.textContent='模拟 15 分 · 仅保留在本页';
  });
  const s:State={...empty,...store.read()};
  const save=()=>store.save(s);
  const done=(q:Drill)=>s.records[q.id]?.last==='独立做对';
  const seen=(q:Drill)=>!!s.records[q.id];
  const wrong=()=>training.filter(q=>seen(q)&&!done(q));
  const pending=()=>training.filter(q=>s.records[q.id]?.due).sort((a,b)=>s.records[a.id].due!-s.records[b.id].due!);
  const ready=()=>pending().filter(q=>s.records[q.id].due!<=Date.now());
  const choose=(t:number)=>followup(training,s.records,t) ?? group(t)[0];
  const passed=(q:Drill)=>s.placement?.[q.id] ?? (s.records[q.id]?.first==='独立做对');
  const nextTopic=()=>revisionTopic(order,training,s.records,
    diagnostic.filter(q=>s.diagnostic.includes(q.id) && !passed(q)).map(q=>q.topic));
  const needsLesson=(t:number)=>s.diagnostic.includes(diagnostic[t].id) && !passed(diagnostic[t])
    && !group(t).some(done);
  const active=()=>!!s.sheet && !s.sheet.end;
  const zoom=$<HTMLDialogElement>('#camp-zoom');
  const confirm=$<HTMLDialogElement>('#camp-confirm');
  const footer=$<HTMLElement>('.footer');

  let timer:number|undefined;
  let firstView=true;
  let backTask='';
  let viewFilter='全部';
  const diagnosticNext=()=>diagnostic.find(q=>!s.diagnostic.includes(q.id));
  const focus=()=>{
    if(active()) { window.scrollTo(0,0);host.focus({preventScroll:true}); }
    else if(!firstView) {tabs.scrollIntoView({block:'start'});host.focus({preventScroll:true});}
    firstView=false;
  };
  function page(tab:number,html:string,view:string) {

    all('[data-tab]').forEach((b,i)=>b.setAttribute('aria-current',String(tab===i)));
    tabs.hidden=active();
    book.hidden=true;host.hidden=false;
    document.body.classList.toggle('in-paper',active());
    footer.hidden=active();
    host.innerHTML=html;
    s.view=view;save();focus();
  }
  function showLesson(q?:Drill) {
    document.dispatchEvent(new CustomEvent('study:lesson-open', { detail: q?.topic ?? Math.max(0, s.topic) }));
    const topic=q?.topic??Math.max(0,s.topic);
    const target=q && papers.get(q.id)?.dataset.related;
    const ref=target??(q?.id==='19-7'||(topic===8 && q?.text.includes('匝比'))?'ec-power#2':
      q?.id==='20-7'?'ec-time#0':topic===3&&q?.text.includes('交流')?'ec-power#1':
      topic===1&&q?.text.includes('网孔')?'ec-mesh#1':
      topic===5&&q?.text.includes('功率')?'ec-power#0':lessons[topic]);
    const jump=all<HTMLButtonElement>('#papers [data-go]').find(b=>b.dataset.go===ref);
    const d=q && s.drafts[q.id];
    if (d) d.hint=true;
    backTask=q?.id??'';
    s.lessonTask=backTask;
    page(1,'','book');host.hidden=true;book.hidden=false;
    $('#return-task').textContent=q ? '回到这道题' : '开始分层训练';
    const extra=$('#lesson-extra');
    extra.hidden=!q;
    if(q){
      const info=topics[topic];
      const sample=topic===6?
        '<h3>并联补偿怎么列式</h3><p>先用 S = P / cosφ 求原视在功率。感性负载的无功 Q 取正，补偿电容的无功取负，理想电容没有有功损耗。</p><p>例如 4 kW 负载的功率因数从 0.8 提高到 1。原来 S = 5 kVA，Q = √(5²−4²) = 3 kvar。若端电压 200 V，ω = 500 rad/s，电容需要抵消 3000 var，所以 C = 3000/(500×200²) = 150 μF。</p><h3>串联与并联谐振</h3><p>串联时各元件通过同一电流，令感抗和容抗抵消。并联时两支路共用端电压，令感性与容性电流抵消。展开下方的“跟算一例”练并联 LC。</p>':
        '';
      extra.innerHTML=`<h2>${info[0]} · 列式顺序</h2><ol>${info.slice(3).map(v=>`<li>${v}</li>`).join('')}</ol>${sample}`;
    }
    if(q && jump) {
      jump.click();
      $('#related').click();
      if(topic===6) {const example=book.querySelector<HTMLDetailsElement>('.worked');if(example)example.open=true;}
      tabs.scrollIntoView();
    }
  }
  function map() {
    $('#map-slot').replaceChildren($<HTMLTemplateElement>('#circuit-map').content.cloneNode(true));
    let ref=1;
    function explain(i:number){
      if(i===1 || i===2) ref=i;
      const a=ref===1?'16':'0',b=ref===1?'0':'−16';
      const lines=[
        ['找到同一个节点','蓝色导线中间没有元件，沿线移动电位不变。上方电阻右端和两条竖直支路的上端都属于 X。','先把节点圈出来，再数流入和流出的支路。'],
        ['把 B 定为零电位','左侧电源上正下负，A 比 B 高 16 V。X 待求，电流 I 沿顶端箭头向右。','VA = 16 V　VB = 0 V'],
        ['把 A 定为零电位','整张图的电位都比原来低 16 V。电压差保持不变，实际电流也保持不变。','VA = 0 V　VB = −16 V'],
        ['从箭尾减去箭头','顶端电阻从 A 指向 X，右边的 4 Ω 电阻按 X 流向 B 计算。',`I = (${a} − X) / 2　　I₄ = (X − (${b})) / 4`],
        ['读懂菱形受控源','右边箭头朝下，表示从 X 流出。它的电流由顶端的 I 决定，写节点方程时必须计入。','流出 X 的受控电流 = 0.5 I'],
        ['列式并反代检查','流入等于流出。I = I₄ + 0.5 I，所以 4 Ω 电阻和受控源各流过一半。',ref===1?'(16−X)/4 = X/4，X = 8 V，I = 4 A。':'−X/4 = (X+16)/4，X = −8 V，I = 4 A。'],
      ];
      $('#map-title').textContent=lines[i][0];$('#map-body').textContent=lines[i][1];
      $('#map-formula').textContent=lines[i][2];
      $('#ref-earth').setAttribute('transform',ref===1?'':'translate(-182 -159) scale(1 1)');
      if(ref===2) $('#ref-earth').setAttribute('d','M240 199h-28m0-13v26m-5-22v18m-5-13v8');
      else $('#ref-earth').setAttribute('d','M240 199v14m-13 0h26m-22 5h18m-13 5h8');
      all('[data-part]').forEach(el=>el.classList.toggle('lit',Number(el.dataset.part)===i));
    }
    all('[data-part]').forEach(el=>el.onclick=()=>explain(Number(el.dataset.part)));
    explain(0);
  }
  function home() {
    const next=diagnosticNext(), t=nextTopic(), scheduled=ready()[0];
    const draft=s.current && s.drafts[s.current] ? id(s.current) : undefined;
    const review=!draft && scheduled ? id(s.records[scheduled.id].variant!) : undefined;
    const q=draft ?? review;
    const todo=q ?? next ?? choose(t);
    const teach=!q && !next && needsLesson(t);
    const cap=review?'到时复测':draft?'继续上次练习':next?'先做入学诊断':(teach?'先补讲解 · ':'下一专题 · ')+topicName(t);
    const desc=review?'换道同专题题，看看脱离提示还会不会做。':draft?topicName(draft.topic)+' · '+qName(draft):next?'9 道短题定位薄弱点，不会可跳过。':teach?topics[t][3]:'先列式，再尝试独立完成一道原题。';
    page(0,`<section class="camp-intro"><div><small class="eyebrow">兰州交通大学　/　814 电路</small>
      <h1>电路原理 · 百分冲刺班</h1>
      <p>目标 100 / 150 分。先学会列式，再用没练过的整卷检验。</p></div>
      <div class="goal"><b>${training.filter(q=>q.level==='真题'&&done(q)).length} <span>/ 70</span></b>独立做对真题</div></section>
      <div class="next-card"><div><b>${cap}</b><p>${desc}</p></div>
      <div class="camp-actions">${action(teach?'learn-'+t:'go',teach?'看对应讲解':review?'开始复测':draft?'继续做题':next?`开始诊断 · ${s.diagnostic.length}/9`:'继续训练',true)}${next?action('starter','先学第一课'):action('diag','看诊断结果')}</div></div>
      <div id="map-slot"></div>
      <section class="route"><div class="camp-heading"><h2>一天学习安排</h2>${action('bank','全部题库 · 178 题')}</div>
      <p>07:30 开始，净学习 12 小时 50 分。按掌握程度跳过已会内容，每个专题先独立完成一道真题。训练记录保存在当前浏览器。</p>
      <div class="lineup"><time>07:30</time><strong>入学诊断</strong>${sub(`${s.diagnostic.length}/9　30 分`)}${action('diag','诊断')}</div>
      ${order.map(t=>`<div class="lineup"><time>${routeTimes[t]}</time><div><strong>${topicName(t)}</strong><small>${group(t).some(q=>s.records[q.id]?.retained)?'变式已通过':group(t).some(q=>q.level==='真题'&&done(q))?'已有独立真题':group(t).some(seen)?'继续练习':'待学习'} · ${group(t).filter(done).length} 题独立完成</small></div>${sub(topics[t][2]+' 分')}<div>${action('learn-'+t,'讲解') }${action('start-'+t,'训练')}</div></div>`).join('')}
      <div class="lineup"><time>19:00</time><strong>2021 整卷闭卷模考</strong>${sub('180 分')}${action('exam','进入')}</div>
      <div class="lineup"><time>22:00</time><strong>错题与公式回忆</strong>${sub('40 分')}${action('report','复盘')}</div>
      <p>按邱关源原著《电路》第 6 版选讲。54 道基础题、44 道过渡题、70 道历年训练题、10 道模考题。时间紧时优先做诊断推荐题。</p></section>`,'home');
    map();
    if(!teach) $('[data-action=go]').onclick=()=>openTask(todo,review?'variant':draft?s.plan:next?'diagnostic':'');
  }

  function filters(names:string[],selected:string,attr:string) {
    return `<div class="filter">${names.map((l,i)=>`<button data-${attr}="${i}" aria-pressed="${l===selected}">${l}</button>`).join('')}</div>`;
  }
  function list(items:Drill[]) {
    return items.map(q=>`<button class="bank-row" data-action="q:${q.id}"><span>${qName(q)}</span><b>${q.level==='真题'?topicName(q.topic):q.text}</b><small class="${done(q)?'ok':''}">${s.records[q.id]?.last??'未做'} ↗</small></button>`).join('')||'<p>这里暂时没有题目，可以切换专题或年份。</p>';
  }
  const levels=['全部','基础','过渡','真题'];
  const years=['全部','2026','2025','2024','2023','2022','2020','2019','2018'];
  function bank() {
    const t=s.topic;
    const items=training.filter(q=>(t===-1||q.topic===t)&&(s.level==='全部'||s.level===q.level)&&(viewFilter==='全部'||q.id.startsWith(viewFilter.slice(-2)+'-')));
    page(2,`<div class="camp-heading"><h1>分层训练</h1>${action('vault','按年份选题')}</div>
      <p>先写在纸上，再填答案。2018 年为同校 813 电路基础，2021 年单独留作模考。第一遍尽量不看提示。</p>
      <div class="bank-split"><aside><h3>选择专题</h3>${filters(['全部专题',...topics.map(t=>t[0])],t===-1?'全部专题':topicName(t),'filtertopic')}</aside>
      <section>${filters(levels,s.level,'level')}
       ${s.level==='真题'?filters(years,viewFilter,'year'):''}
       <div class="camp-heading"><b>${items.length} 道 · 独立完成 ${items.filter(done).length} 道</b>${t>=0?action('start-'+t,'按薄弱点选题',true):''}</div>
       ${list(items)}</section></div>`,'bank');
    all('[data-filtertopic]').forEach(b=>b.onclick=()=>{s.topic=Number(b.dataset.filtertopic)-1;viewFilter='全部';bank();});
    all('[data-level]').forEach(b=>b.onclick=()=>{s.level=levels[Number(b.dataset.level)];viewFilter='全部';bank();});
    all('[data-year]').forEach(b=>b.onclick=()=>{viewFilter=years[Number(b.dataset.year)];bank();});
  }

  function vault() {
    page(2,`<div class="camp-heading"><h1>历年试卷</h1>${action('bank','返回题库')}</div>
      <p>保留 2021 年试卷用于闭卷。提前看过试题或答案，成绩仅作复练参考。</p>
      <h3>可直接填空的真题</h3>
      ${years.slice(1).map(y=>`<details class="fold"><summary>${y} 年</summary>${list(training.filter(q=>q.id.startsWith(y.slice(-2)+'-')).sort((a,b)=>+a.id.slice(3)- +b.id.slice(3)))}</details>`).join('')}`,'vault');
  }
  function tactics() {
    page(3,`<h1>考场拿分</h1><p>以 2026 年卷练分配时间。按每道 15 分模拟，六道争取 14 分，两道争取 11 分，两道先拿 6 分。合计目标 118 分，不代表下一套卷的分值分布。</p>
      <div class="bands">${[['先做 · 90 分钟','受控源、叠加、节点、换路、电表','1 2 3 4 6 8','84'],['再做 · 45 分钟','谐振、三相综合','5 9','22'],['列式 · 30 分钟','互感、复负载匹配','7 10','12']].map(([a,b,c,d])=>`<article><b>${a}</b><p>${b}</p><div class="camp-actions">${c.split(' ').map(n=>action('q:26-'+n,'题 '+n)).join('')}</div><small>训练目标 ${d} 分</small></article>`).join('')}</div>
      <p>最后 15 分钟检查单位、相角、功率方向和漏答小问。不熟的题先留下图、变量定义和可验证的方程，步骤分取决于实际阅卷。</p>
      <h2>盖住答案，先在纸上写三行</h2>
      ${order.map(t=>`<details class="fold"><summary>${topicName(t)}</summary><ol>${topics[t].slice(3).map(x=>`<li>${x}</li>`).join('')}</ol>${action('start-'+t,'挑一道练习')}</details>`).join('')}`,'tactics');
  }

  function insertImages(q:Drill) {
    const slot=$('#paper-scan');
    if(!slot) return;
    const old=papers.get(q.id);
    const imgs=old ? [...old.content.querySelectorAll('.paper img')] :
      [scans.get(q.id),scans.get(q.id+'-cont')].flatMap(t=>t?[t.content.querySelector('img')!]:[]);
    if(!imgs.length) return;
    const trigger=document.createElement('button');
    trigger.type='button';trigger.className='camp-scan';
    trigger.append(...imgs.map(img=>img.cloneNode(true)),'点击放大原题');
    trigger.onclick=()=>{
      $('#camp-zoom div').replaceChildren(...imgs.map(img=>img.cloneNode(true)));
      zoom.showModal();
      $('#camp-zoom div').scrollTo(0,0);
    };
    slot.append(trigger);
  }
  function solution(q:Drill) {
    const slot=$('#derivation');
    if(q.steps.length) slot.innerHTML=`<ol>${q.steps.map(step=>`<li>${step}</li>`).join('')}</ol>`;
    else {
      const t=papers.get(q.id)!;
      slot.append(...Array.from(t.content.querySelectorAll('#solution > ol, #solution > figure'),el=>el.cloneNode(true)));
    }
  }
  const expIds=['22-6','23-9','24-7','25-7','26-6','18-10','19-9','20-7'];
  function prompt(q:Drill) {
    return `<div id="paper-scan"></div><p class="statement">${q.text||'按原图求解，在纸上写完整过程，填入下列核对项。'}${expIds.includes(q.id)?' 将所求响应写成 A + B e⁻ᵏᵗ，时间以秒为单位。':''}</p>`;
  }
  function fields(q:Drill) {
    return `<div class="entry-grid">${q.fields.map(([label,target],n)=>`<label>${label}<input type="text" data-entry="${n}" maxlength="120" autocomplete="off" spellcheck="false" placeholder="${typeof target==='number'?'填数值':'用 U 列一次式'}"><span></span></label>`).join('')}</div>`;
  }
  function bindInputs(vals:string[],onInput:()=>void) {
    all<HTMLInputElement>('[data-entry]').forEach((el,i)=>{
      el.value=vals[i]??'';
      el.oninput=()=>{vals[i]=el.value;el.nextElementSibling!.textContent='';el.removeAttribute('aria-invalid');onInput();};
    });
  }
  function markFields(q:Drill,values:string[],reveal:boolean) {
    let correct=true;
    all<HTMLInputElement>('[data-entry]').forEach((el,i)=>{
      const text=values[i]??'';
      const f=q.fields[i], expected=f[1], result=parseValue(text);
      const ok=checkValue(text,f);
      const msg=el.nextElementSibling!;
      if(!reveal && !text.trim()) return;
      msg.textContent=ok?'✓ 正确':reveal?`参考答案　${format(expected)}`:!text.trim()?'还没填写':!result||!validEntry(text,f)?'请检查输入格式':typeof expected==='string'?'检查箭尾、箭头和电阻值':result[0]*expected<0?'检查参考方向和正负号':'再检查列式、代入和单位';
      msg.className=ok?'ok':'miss';
      el.setAttribute('aria-invalid',String(!ok));
      if(!ok) correct=false;
    });
    return correct;
  }
  function openTask(q:Drill,plan='') {
    document.dispatchEvent(new CustomEvent('study:practice-start', { detail: q.topic }));
    s.plan=plan;s.current=q.id;
    const draft=s.drafts[q.id]??={values:[],hint:false,wrong:false,opened:Date.now()};
    // 旧版草稿没有首次打开时间，保留作答，但不能证明它是在到期后才看到的。
    const opened=draft.opened??0;
    const scheduled=pending().find(x=>s.records[x.id].variant===q.id);
    const early=!!scheduled && opened<s.records[scheduled.id].due!;
    const isDiag=plan==='diagnostic';
    const isReview=plan==='review';
    const correcting=needsCorrection(s.records[q.id],Date.now());
    const reserved=plan==='variant';
    const steps=topics[q.topic];
    const src=papers.get(q.id)?.content.querySelector('.nudge p')?.textContent;
    const guided=q.level==='过渡';
    const headline=isDiag?`入学诊断　${s.diagnostic.length+1} / 9`:isReview?'错题回练':reserved&&!early?'延迟变式':qName(q);
    page(isDiag?0:2,`<div class="camp-heading"><div><small class="eyebrow">${headline}　/　${q.level}</small><h2>${topicName(q.topic)}</h2></div>${action(isDiag?'home':'bank',isDiag?'稍后继续':'返回题库')}</div>
      <div class="task-layout"><section class="task-main">${prompt(q)}
      ${early?'<p class="quiet">这道题在复测前已打开，本次只计普通练习。还有未做过的变式时，系统会换题复测。</p>':''}
      <form id="solve">${fields(q)}<small>支持小数、分数和 sqrt(2)，省略单位。数值相对误差限 0.5%，相角误差限 0.1°，整数计数须精确。</small>
      <div class="camp-actions" id="task-actions"><button class="button primary" type="submit">${guided?'核对已填步骤':'核对答案'}</button>
      ${isDiag?'':action('hint','第一步怎么写？') }${action('skip',isDiag?'不会，跳过':'看完整解法')}</div>
      <div id="coach-notice" role="status"></div></form>
      <div id="task-solution" hidden><h3>对照纸上的推导</h3><div id="derivation"></div><div class="camp-actions" id="after-task"></div></div>
      </section><aside class="helps"><b>${isDiag?'先独立尝试':'先列式，再填数'}</b>
      <p>${isDiag?'每个专题一道短题。卡住可以跳过，系统据此安排起点。':'查看提示、回看讲解或试错后答对，都会与一次独立做对分开记录。'}</p>
      ${isDiag?'':action('lesson','回看对应知识点')}<div id="clue" hidden><h3>起笔提示</h3><p>${q.hint||src||steps[3]}</p><b>继续列式</b><p>${steps[4]}</p></div>
      ${s.records[q.id]?`<small>首答 · ${s.records[q.id].first}<br>最近 · ${s.records[q.id].last}</small>`:''}</aside></div>`,'task');
    insertImages(q);
    const notice=$('#coach-notice');
    const inputs=all<HTMLInputElement>('[data-entry]');
    bindInputs(draft.values,save);
    if(correcting && !isDiag) notice.textContent='这道题刚刚看过反馈。现在重算只记订正，一小时后可独立再做。';
    function hint(){
      draft.hint=true;save();
      $('#clue').hidden=false;
      notice.textContent='已查看提示，这次完成将记作辅助练习。';
      if(innerWidth<800) $('#clue').scrollIntoView({block:'center'});
    }
    if(!isDiag) {
      $('[data-action=hint]').onclick=hint;
      $('[data-action=lesson]').onclick=()=>showLesson(q);
      if(draft.hint) hint();
    }
    const next=()=>{
      if(isDiag) {
        const todo=diagnosticNext();
        if(todo) openTask(todo,'diagnostic');else diagnosis();
      } else if(isReview || reserved) {
        const todo=wrong().find(x=>training.indexOf(x)>training.indexOf(q));
        if(isReview && todo) openTask(todo,'review');else report();
      } else {
        const after=choose(q.topic);
        if(q.level==='真题' && done(q)) {
          const target=nextTopic();
          if(target!==q.topic) {s.topic=target;openTask(choose(target));}else report();
        } else if(after.id!==q.id) openTask(after);
        else openTask(group(q.topic).find(x=>!seen(x))??q);
      }
    };
    function finish(mode:Mode,alreadyRecorded=false) {
      document.dispatchEvent(new Event('study:practice-finish'));
      if(alreadyRecorded) {
        const r=s.records[q.id];
        if(r.attempts===1) r.first=mode;
        r.last=mode;
      } else record(training,s.records,q,mode,[...draft.values],Date.now(),opened);
      if(isDiag) (s.placement??={})[q.id]=mode==='独立做对' && s.records[q.id].attempts===1;
      delete s.drafts[q.id];
      if(isDiag && !s.diagnostic.includes(q.id)) s.diagnostic.push(q.id);
      s.view=isDiag?'diag':'report';save();
      notice.className=mode==='独立做对'?'ok':'quiet';
      notice.textContent=mode+' · '+(isDiag?'诊断已记录':mode==='独立做对'?'请对照关键步骤，确认过程也正确。':'已加入回练队列。');
      const label=isDiag?(diagnosticNext()?'下一道诊断题':'查看诊断结果'):reserved?'返回报告':isReview?'继续回练':q.level==='真题'&&done(q)?'继续下一专题':'下一道推荐题';
      $('#after-task').innerHTML=action('next',label,true)+(isDiag?'':action('restart','遮住答案重算')+action('review-lesson','复习本节'));
      $('[data-action=next]').onclick=next;
      if(!isDiag) {
        const lessonButton=host.querySelector<HTMLElement>('[data-action=lesson]');
        if(lessonButton)lessonButton.hidden=true;
        $('[data-action=restart]').onclick=()=>openTask(q,plan);
        $('[data-action=review-lesson]').onclick=()=>showLesson(q);
      }
    }
    function reveal(mode?:Mode) {
      $('#task-actions').hidden=true;
      inputs.forEach(el=>el.disabled=true);
      $('#task-solution').hidden=false;
      markFields(q,draft.values,true);
      solution(q);
      if(mode) finish(mode);
      else {
        // 展开解析即记入回练，避免切换页面后把本题算成没见过。
        record(training,s.records,q,'看解析才会',[...draft.values],Date.now(),opened);
        delete s.drafts[q.id];
        s.view='report';
        save();
        notice.textContent='已记入回练。请沿着解法再推一遍，若仍不理解，请标记「仍不会」。';
        $('#after-task').innerHTML=action('understood','看解析才会',true)+action('stuck','仍不会');
        $('[data-action=understood]').onclick=()=>finish('看解析才会',true);
        $('[data-action=stuck]').onclick=()=>finish('仍不会',true);
      }
      notice.scrollIntoView({block:'center'});
    }
    $('[data-action=skip]').onclick=()=>reveal(isDiag?'仍不会':undefined);
    $<HTMLFormElement>('#solve').onsubmit=e=>{
      e.preventDefault();
      if(inputs[0].disabled) return;
      if(guided && inputs.some(el=>!el.value.trim()) && inputs.some(el=>el.value.trim())) {
        const ok=markFields(q,draft.values,false);
        if(inputs.some((el,i)=>el.value.trim() && validEntry(el.value,q.fields[i]) && !checkValue(el.value,q.fields[i]))) draft.wrong=true;
        notice.textContent=ok?'已填写的步骤正确。继续完成下一空。':'先修正标记的步骤，再继续计算。';
        inputs.find(el=>!el.value.trim() || el.getAttribute('aria-invalid')==='true')?.focus();
        save();return;
      }
      if(inputs.some((el,i)=>!validEntry(el.value,q.fields[i]))) {
        notice.textContent='请填写全部核对项。可用 2/3、3*sqrt(2)、(U-4)/2 等写法。';
        inputs.find((el,i)=>!validEntry(el.value,q.fields[i]))?.focus();return;
      }
      if(markFields(q,draft.values,false)) reveal(draft.hint?'提示后做对':draft.wrong||correcting?'订正后做对':'独立做对');
      else if(isDiag) reveal('仍不会');
      else {
        draft.wrong=true;save();
        notice.textContent='有些值需要调整。先看各输入框下的反馈，改完后再核对。';
      }
    };
  }
  function diagnosis() {
    const todo=diagnosticNext();
    if(todo) {openTask(todo,'diagnostic');return;}
    const n=diagnostic.filter(passed).length;
    const t=nextTopic();
    const first=needsLesson(t);
    page(0,`<h1>入学诊断 · ${n} / 9</h1><p>按首次独立完成情况选择起点。这是基础筛查，无法折算成 150 分卷面成绩。</p>
      <section class="next-card"><div><b>${first?'优先补习':'推荐训练'} · ${topicName(t)}</b><p>${topics[t][3]}</p></div>
        <div class="camp-actions">${action((first?'learn-':'start-')+t,first?'先学这一节':'开始列式',true)}${action((first?'start-':'learn-')+t,first?'直接练习':'回顾讲解')}</div>
      </section>
      ${order.map((t,index)=>{
        return `<div class="lineup diag-row"><b>${count(index+1)}　${topicName(t)}</b>${sub(passed(diagnostic[t])?'直接练列式':'先补知识点')}<div>${action('learn-'+t,'讲解') }${action('start-'+t,'去练习')}</div></div>`;
      }).join('')}<div class="camp-actions">${action((first?'learn-':'start-')+t,first?'先补知识点':'开始今日推荐',true)}${action('home','查看时间表')}</div>`,'diag');
  }
  function report() {
    const items=training.filter(seen);
    const due=ready();
    const incorrect=wrong();
    const waiting=pending().filter(q=>!due.includes(q));
    page(5,`<div class="camp-heading"><h1>学习报告</h1>${s.sheet?.end?action('exam','看模考卷面分'):action('exam','进入闭卷模考')}</div>
      <p>已练 ${items.length} / 168 题。下表按首次作答记录，重做不会改写首答。闭卷成绩单独统计。</p>
      <div class="marks practice-marks">${labels.map(l=>`<div><strong>${items.filter(q=>s.records[q.id].first===l).length}</strong>${l}</div>`).join('')}</div>
      <div class="camp-heading"><h2>换题复测</h2>${action('report','刷新到期时间')}</div>
      <p>约一小时后再打开同专题的新题，首次独立答对才标记“已复测”。提前打开的题只计普通练习。</p>
      ${due.map(q=>`<div class="lineup"><b>${topicName(q.topic)}</b>${action('v:'+s.records[q.id].variant,'开始复测',true)}</div>`).join('')}
      ${waiting.map(q=>`<p>${topicName(q.topic)} · 约 ${Math.ceil((s.records[q.id].due!-Date.now())/60000)} 分钟后复测</p>`).join('')}
      <div class="camp-heading"><h2>按专题补缺</h2>${incorrect.length?action('redo','重练 '+incorrect.length+' 道',true):''}</div>
      ${order.map(t=>{
        const row=group(t), attempts=row.filter(seen), ok=row.filter(done), failed=attempts.length-ok.length;
        const info=failed?'还有 '+failed+' 题待回练':row.some(q=>s.records[q.id]?.retained)?'已复测':!attempts.length?'待诊断':'继续巩固';
        return `<div class="lineup"><b>${topicName(t)}</b><span>独立 ${ok.length} / 已练 ${attempts.length}</span>${sub(info)}${action('start-'+t,'推荐题')}</div>`;
      }).join('')}<h2>仍需独立完成</h2>${incorrect.length?list(incorrect):'<p>暂无待回练题。</p>'}`,'report');
  }

  const scores=(sheet:Sheet)=>exam.map(q=>points(q,sheet));
  function totals(sheet:Sheet) {
    return scores(sheet).reduce((r,o)=>({auto:r.auto+o.auto,manual:r.manual+o.manual,total:r.total+o.total}),{auto:0,manual:0,total:0});
  }
  function startExam() {
    if(active()) return showExam();
    document.dispatchEvent(new Event('study:exam-start'));
    if(s.sheet?.end) {
      const {auto,total}=totals(s.sheet);
      const {solo,pending}=assessment(s.sheet);
      s.past.push({auto,total,date:s.sheet.end,solo,pending:pending.length});
    }
    s.sheet={start:Date.now(),index:0,values:{},work:{},marked:{},credit:{}};
    showExam();
  }
  function intro() {
    if(active()) return showExam();
    if(s.sheet?.end) return scorecard();
    page(4,`<section class="exam-intro"><small class="eyebrow">兰州交通大学　/　2021 年电路原卷</small><h1>闭卷模考</h1>
      <div class="marks"><div><strong>180</strong>分钟</div><div><strong>10</strong>道原题</div><div><strong>150</strong>模拟满分</div><div><strong>100</strong>目标分</div></div>
      <h2>先准备好纸和笔</h2>
      <ol><li>开始后按真实时间倒计时。刷新保留答案，关闭页面也不暂停。到时锁卷，重新打开时自动结算。</li>
      <li>整卷隔离于训练题库。答题中不显示提示、正误或解析。每题在纸上完整作答，网页填写结果，并确认有纸面过程或输入关键方程。</li>
      <li>每题按 15 分训练。结果全对得 5 分，另两项纸面步骤各 5 分，交卷后对照自评。没有预先记录过程的题不开放步骤分。</li>
      <li>不确定的题可以标记待查，不影响分数。靠猜或看过资料的题请另勾选，独立得分会扣除该题。只给纸面上已写出的正确步骤计分。</li></ol>
      <label class="mark"><input type="checkbox" id="seen-before">我已提前看过这套题或解析，本次按复练记录</label>
      <div class="camp-actions">${action('begin','开始 180 分钟模考',true)}${action('home','先继续学习')}</div></section>`,'exam');
    $('[data-action=begin]').onclick=()=>{s.seen=$<HTMLInputElement>('#seen-before').checked;startExam();};
  }
  function endExam() {
    if(!store.current()) return;
    const sheet=s.sheet!;
    if(sheet.end) return;
    document.dispatchEvent(new Event('study:exam-finish'));
    sheet.end=Math.min(Date.now(),sheet.start+duration);
    if(confirm.open) confirm.close('timeout');
    zoom.close();
    window.clearInterval(timer);
    save();scorecard();
  }
  const expire=()=> {
    if(!active()) return false;
    if(!store.current()) return true;
    if(Date.now()<s.sheet!.start+duration) return false;
    endExam();return true;
  };
  const isRepeat=()=>s.seen||s.past.length>0;
  function showExam() {
    const sheet=s.sheet!;
    if(expire() || sheet.end) return;
    const q=exam[sheet.index];
    page(4,`<section class="running-exam">
      <div class="exam-clock"><b>2021 原卷 · ${isRepeat()?'复练':'闭卷'}</b><time id="time-left"></time>${action('finish','交卷')}</div>
      <div class="exam-tools"><button class="button" id="flag-question"></button><button class="text-button" id="next-incomplete"></button><button class="text-button" id="next-flag"></button></div>
      <div class="exam-numbers">${exam.map((_,i)=>`<button data-index="${i}" aria-current="${i===sheet.index}">${i+1}<small></small></button>`).join('')}</div>
      <div class="task-layout"><section class="task-main">
      <div class="camp-heading"><h2>第 ${sheet.index+1} 题</h2><span class="quiet" id="save-status">模拟 15 分</span></div>
      ${prompt(q)}${fields(q)}
      <small>只填数值，可用分数和 sqrt(2)。数值相对误差限 0.5%，相角误差限 0.1°。交卷前可修改。</small>
      </section>
      <aside class="helps"><b>保留解题过程</b>
      <p>在纸上完整写出原题要求的每个小问，包括图形和表达式。交卷后据此核算步骤分。</p>
      <label class="mark"><input type="checkbox" id="has-paper">本题已写纸面过程</label>
      <label>也可在这里写关键方程<textarea id="workings" maxlength="1500" rows="6" placeholder="只保存，不提前判题"></textarea></label>
      <label class="mark"><input type="checkbox" id="assisted">靠猜或查过资料，本题不计入独立得分</label>
      <p id="answer-count"></p></aside></div>
      <div class="camp-actions exam-next">${sheet.index?action('prev-exam','上一题'):''}${sheet.index<9?action('next-exam','下一题 →',true):action('finish','检查并交卷',true)}</div></section>`,'exam');
    const vals=sheet.values[q.id]??=[];
    const mark=$<HTMLInputElement>('#has-paper');
    const work=$<HTMLTextAreaElement>('#workings');
    mark.checked=!!sheet.marked[q.id];work.value=sheet.work[q.id]??'';
    const flagged=sheet.flagged??={};
    const assisted=sheet.assisted??={};
    const flag=$<HTMLButtonElement>('#flag-question'), help=$<HTMLInputElement>('#assisted');
    help.checked=!!assisted[q.id];
    const checkLater=$<HTMLButtonElement>('#next-flag');
    const checkMissing=$<HTMLButtonElement>('#next-incomplete');
    function status() {
      flag.textContent=flagged[q.id]?'✓ 取消待查':'标记待查';
      flag.setAttribute('aria-pressed',String(!!flagged[q.id]));
      const other=exam.map((_,i)=>(i+sheet.index+1)%exam.length).slice(0,-1);
      const missing=other.find(i=>examStatus(exam[i],sheet)!=='已答');
      const later=other.find(i=>flagged[exam[i].id]);
      checkLater.hidden=later===undefined;
      checkMissing.hidden=missing===undefined;
      if(later!==undefined) {
        checkLater.textContent='回查第 '+(later+1)+' 题';
        checkLater.onclick=()=>select(later);
      }
      if(missing!==undefined) {
        checkMissing.textContent='下一道未完成';
        checkMissing.onclick=()=>select(missing);
      }
      all('[data-index]').forEach((el,i)=>{
        const item=exam[i];
        el.querySelector('small')!.textContent=flagged[item.id]?'待查':examStatus(item,sheet);
        el.setAttribute('aria-label','第 '+(i+1)+' 题，'+(flagged[item.id]?'待查，':'')+examStatus(item,sheet));
      });
      const status=examStatus(q,sheet);
      $('#answer-count').textContent='已填数值与过程 '+exam.filter(x=>examStatus(x,sheet)==='已答').length+' / 10 题。'+
        (status==='缺过程'?'本题尚未记录过程，交卷后将无法评步骤分。':status==='查格式'?'请检查数值格式，省略单位。':'');
      save();
      $('#save-status').textContent='模拟 15 分 · '+($('#camp-error').hidden?'已自动记录':'仅保留在本页');
    }
    status();
    function select(n:number) {
      if(expire()) return;
      sheet.index=n;showExam();
    }
    all('[data-index]').forEach((el,i)=>el.onclick=()=>select(i));
    insertImages(q);
    // 先检查截止时间，再将当前控件内容写入已保存的答卷。
    const edited=q.fields.map((_,i)=>vals[i]??'');
    bindInputs(edited,()=>{if(!expire()){sheet.values[q.id]=[...edited];status();}});
    flag.onclick=()=>{if(!expire()){flagged[q.id]=!flagged[q.id];status();}};
    help.onchange=()=>{if(!expire()){assisted[q.id]=help.checked;status();}};
    mark.onchange=()=>{if(!expire()){sheet.marked[q.id]=mark.checked;status();}};
    work.oninput=()=>{if(!expire()){sheet.work[q.id]=work.value;status();}};
    if(sheet.index) $('[data-action=prev-exam]').onclick=()=>select(sheet.index-1);
    if(sheet.index<9) $('[data-action=next-exam]').onclick=()=>select(sheet.index+1);
    all('[data-action=finish]').forEach(b=>b.onclick=()=>{
      if(expire()) return;
      const list=(label:string,match:(item:Drill)=>boolean)=>{
        const numbers=exam.flatMap((item,i)=>match(item)?[i+1]:[]);
        return numbers.length ? label+' · 第 '+numbers.join('、')+' 题。' : '';
      };
      $('#confirm-desc').textContent=[
        list('尚未作答',x=>!hasWork(x,sheet)),
        list('数值未填全',x=>examStatus(x,sheet)==='缺数值'),
        list('数值格式有误',x=>examStatus(x,sheet)==='查格式'),
        list('未记录过程，步骤分将锁定',x=>hasWork(x,sheet)&&!hasSteps(x,sheet)),
        list('标记待查',x=>!!flagged[x.id]),
        list('不计独立得分',x=>!!assisted[x.id]),
        '交卷后无法修改答案。'
      ].filter(Boolean).join('\n');
      confirm.returnValue='';
      confirm.showModal();
    });
    const tick=()=>{
      if(!active() || expire()) return;
      const left=Math.ceil((sheet.start+duration-Date.now())/1000);
      $('#time-left').textContent=fmtTime(left);
      $('#time-left').classList.toggle('miss',left<=900);
    };
    window.clearInterval(timer);
    tick();timer=window.setInterval(tick,500);
  }
  confirm.addEventListener('close',()=>{if(confirm.returnValue==='submit' && active()) endExam();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) expire();});
  function assessment(sheet:Sheet) {
    const rows=exam.map((q,i)=>{
      const score=points(q,sheet);
      const independent=sheet.assisted?.[q.id]?0:score.total;
      return {q,i,score,independent,lost:15-independent};
    });
    const pending=rows.filter(r=>needsReview(r.q,sheet));
    const solo=rows.reduce((sum,r)=>sum+r.independent,0);
    return {rows,pending,solo};
  }
  function scorecard() {
    const sheet=s.sheet!, score=totals(sheet);
    const time=fmtTime(Math.floor((sheet.end!-sheet.start)/1000));
    const {rows,pending,solo}=assessment(sheet);
    const lost=rows.filter(r=>r.lost>0).sort((a,b)=>b.lost-a.lost);
    const gap=Math.max(0,100-solo);
    const next=pending[0];
    const priority=order.map(t=>({
      t,loss:lost.filter(r=>r.q.topic===t).reduce((sum,r)=>sum+r.lost,0),
      numbers:lost.filter(r=>r.q.topic===t).map(r=>r.i+1)
    })).sort((a,b)=>b.loss-a.loss)[0];
    const target=next?'待核分':isRepeat()?'复练':gap||'已达';
    page(4,`<div class="camp-heading"><div><small class="eyebrow">2021 电路原卷 · ${isRepeat()?'复练记录':'首次闭卷'} · 用时 ${time}</small>
      <h1>${next?'暂计':'模拟成绩'}　${score.total} / 150</h1></div>${action('grade:'+(next?.i??0),next?'从第 '+(next.i+1)+' 题核分':'逐题回看',true)}</div>
      <div class="score-track"><div style="width:${100*solo/150}%"></div></div>
      <div class="marks"><div><strong>${score.auto}</strong>数值分 / 50</div><div><strong>${score.manual}</strong>步骤自评 / 100</div>
      <div><strong>${solo}</strong>独立${next?'暂计':'得分'} / 150</div><div><strong>${target}</strong>${next?pending.length+' 题待自评':isRepeat()?'仅供订正':gap?'距 100 分':'本次训练目标'}</div></div>
      <p>${next?'还有 '+pending.length+' 道题记录了推导。请先核对纸面步骤，确认后再看差距和优先复习的专题。':'只给交卷前已写出的正确步骤计分。练习估分不能预测正式考试成绩。'}${score.total>solo?'独立得分已扣除靠猜或查资料所得的 '+(score.total-solo)+' 分。':''}</p>
      ${!next && priority.loss?`<div class="next-card"><div><b>先补 · ${topicName(priority.t)}</b><p>第 ${priority.numbers.join('、')} 题合计独立失分 ${priority.loss} 分。${topics[priority.t][3]}</p></div><div class="camp-actions">${action('learn-'+priority.t,'看对应讲解')}${action('start-'+priority.t,'针对训练',true)}</div></div>`:''}
      ${rows.map(({q,i,score:r})=>`<button class="bank-row" data-action="grade:${i}"><span>第 ${i+1} 题</span><b>${topicName(q.topic)}<small>数值 ${r.auto}　步骤 ${r.manual}　${sheet.assisted?.[q.id]?'不计独立分':!hasWork(q,sheet)?'未答':!hasSteps(q,sheet)?'未记录过程':''}</small></b><strong>${needsReview(q,sheet)?'待自评':r.total+' / 15'} ↗</strong></button>`).join('')}
      ${s.past.map((item,i)=>`<p>第 ${i+1} 次记录　${new Date(item.date).toLocaleDateString()}　${item.pending?'暂计 ':''}${item.total}/150（数值 ${item.auto}${item.solo!==undefined?'，独立 '+item.solo:''}）</p>`).join('')}
      <details class="fold"><summary>重新计时复练</summary><p>重新开始后保留本次总分记录，替换当前详细答卷。复练成绩不会作为首次闭卷成绩。</p>${action('retry-exam','确认开始复练')}</details>`,'exam');
  }
  function grade(i:number) {
    const sheet=s.sheet!,q=exam[i],values=sheet.values[q.id]??[];
    const eligible=hasSteps(q,sheet);
    const reviewed=sheet.reviewed??={};
    const flags=sheet.credit[q.id]??=[false,false];
    page(4,`<div class="camp-heading"><h2>第 ${i+1} 题 · ${topicName(q.topic)}</h2>${action('exam','返回总分')}</div>
      <div class="task-layout"><section class="task-main">${prompt(q)}<h3>交卷答案</h3>${fields(q)}
      <p id="saved-work" class="saved"></p></section>
      <section class="helps"><h3 id="subtotal"></h3>
      <p>${eligible?'只勾选在交卷前已正确写出的步骤，等价推导也可。':'交卷前未记录推导，步骤分锁定。仍可学习下面的完整解法。'}</p>
      ${q.steps.slice(0,2).map((step,j)=>`<label class="mark rubric"><input data-step="${j}" type="checkbox" ${eligible?'':'disabled'} ${flags[j]?'checked':''}><span><b>步骤 ${j+1} · 5 分</b><br>${step}</span></label>`).join('')}
      <p><b>结果 · 5 分</b><br>${q.steps[2]}</p>
      <div class="camp-actions">${eligible?action('confirm-grade','确认本题估分',true):''}${i<9?action('grade:'+(i+1),'下一题',!eligible):action('exam','查看成绩',!eligible)}${action('start-'+q.topic,'补同类题')}</div></section></div>`,'exam');
    insertImages(q);
    all<HTMLInputElement>('[data-entry]').forEach((el,j)=>{el.value=values[j]??'';el.disabled=true;el.placeholder='未填';});
    markFields(q,values,true);
    $('#saved-work').textContent=(sheet.marked[q.id]?'已记录纸面推导。\n':'')+(sheet.work[q.id]||'');
    function update(){
      const r=points(q,sheet);
      $('#subtotal').textContent=`本题 ${r.total} / 15　全卷 ${totals(sheet).total} 分`;
      save();
    }
    const accept=host.querySelector<HTMLButtonElement>('[data-action=confirm-grade]');
    if(accept) {
      if(reviewed[q.id]) accept.textContent='已确认 · 继续';
      accept.onclick=()=>{
        reviewed[q.id]=true;
        save();
        const next=exam.findIndex(item=>needsReview(item,sheet));
        if(next>=0) grade(next); else scorecard();
      };
    }
    all<HTMLInputElement>('[data-step]').forEach((b,j)=>b.onchange=()=>{
      flags[j]=b.checked;
      delete reviewed[q.id];
      if(accept) accept.textContent='确认本题估分';
      update();
    });
    update();
  }
  function tab(n:number) {
    if(active()) return;
    if(n===2){s.topic=-1;s.level='全部';viewFilter='全部';}
    if(n===1 && s.view==='task' && s.drafts[s.current]) {showLesson(id(s.current));return;}
    [home,()=>showLesson(),bank,tactics,intro,report][n]();
  }
  all('[data-tab]').forEach((btn,i)=>btn.onclick=()=>tab(i));
  $('#return-task').onclick=()=>{if(backTask){openTask(id(backTask),s.plan);}else tab(2);};
  host.addEventListener('click',e=>{
    if(active()) return;
    const btn=(e.target as Element).closest<HTMLElement>('[data-action]');
    if(!btn || !host.contains(btn) || btn.onclick) return;
    const name=btn.dataset.action!;
    if(name.startsWith('q:')) return openTask(id(name.slice(2)));
    if(name.startsWith('v:')) return openTask(id(name.slice(2)),'variant');
    if(name.startsWith('grade:')) return grade(Number(name.slice(6)));
    if(name.startsWith('start-')) {s.topic=Number(name.slice(6));return openTask(choose(s.topic));}
    if(name==='starter'||name.startsWith('learn-')) {
      s.topic=name==='starter'?0:Number(name.slice(6));
      s.plan='';
      const q=s.topic===6?id('18-8'):id(topicLessons[s.topic]);
      showLesson(q);
      backTask=choose(s.topic).id;
      $('#return-task').textContent='试一道本专题训练';
      return;
    }
    const actions:Record<string,()=>void>={home,diag:diagnosis,bank:()=>tab(2),report,vault,exam:intro,
      'retry-exam':startExam,redo:()=>openTask(wrong()[0],'review')};
    actions[name]?.();
  });
  if(active()) showExam();
  else if(s.view==='task' && s.drafts[s.current] && id(s.current)) openTask(id(s.current),s.plan);
  else if(s.view==='exam' && s.sheet?.end) scorecard();
  else if(s.view==='diag') diagnosis();
  else if(s.view==='report') report();
  else if(s.view==='bank') bank();
  else if(s.view==='book') {
    const q=s.lessonTask ? id(s.lessonTask) : undefined;
    const fromExercise=q && s.drafts[q.id];
    showLesson(q);
    if(q && !fromExercise) {
      backTask=choose(q.topic).id;
      $('#return-task').textContent='试一道本专题训练';
    }
  }
  else home();
}
