import { studyStorage } from './study-storage';
import {
  gradeDrill,
  examChecklist,
  verified,
  outcome,
  sequence,
  essential,
  topicStats,
  nextSlot,
  independent,
  drillProgress,
  independentPoints,
  type Practice,
  begin,
  points,
  secondsLeft,
  numeric,
  type Attempt,
} from './math1-score';

type View = 'home' | 'diag' | 'learn' | 'drill' | 'coach' | 'exam' | 'results';
interface State {
  practice: Practice;
  cursorDrill?: { topic: number; slot: number };
  diag: Record<number, number>;
  learn: Record<number, number>;
  exams: Record<string, Attempt>;
  selected: string;
  lesson: number;
  view: View;
}

const key = 'math1-practice-v1';
const get = (id: string) => document.getElementById('m-' + id)!;
const templates = (selector: string, scope: ParentNode = document) =>
  Array.from(scope.querySelectorAll<HTMLTemplateElement>(selector));
const el = (tag: string, text = '', cls = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  return node;
};
function btn(text: string, action: () => void, style = 'button') {
  const node = document.createElement('button');
  node.textContent = text;
  node.className = style;
  node.onclick = action;
  return node;
}
const total = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const kind = (i: number) => (i < 10 ? '选择题' : i < 16 ? '填空题' : '解答题');
const letters = 'ABCD';

export function mountMathOne() {
  const subjects = templates('[data-subject]').map((t) => ({
    name: t.dataset.subject!,
    target: Number(t.dataset.target),
  }));
  const topics = templates('[data-topic-name]').map((t) => ({
    name: t.dataset.topicName!,
    subject: Number(t.dataset.course),
    t,
  }));
  const quick = (type: 'diag' | 'learn') =>
    templates('[data-quick="' + type + '"]').map((t) => ({
      topic: Number(t.dataset.unit),
      answer: Number(t.dataset.key),
      t,
    }));
  const diag = quick('diag'),
    learn = quick('learn');
  const papers = templates('[data-paper]').map((t) => ({
    id: t.dataset.paper!,
    name: t.dataset.name!,
    items: templates('[data-question]', t.content).map((q) => {
      const steps = Array.from(q.content.querySelectorAll<HTMLElement>('[data-points]')).map((n) =>
        Number(n.dataset.points),
      );
      return {
        t: q,
        topic: Number(q.dataset.question),
        answer: Number(q.dataset.key),
        steps,
        max: total(steps) || 5,
      };
    }),
  }));
  const state: State = {
    practice: {},
    diag: {},
    learn: {},
    exams: {},
    selected: 'a',
    lesson: 0,
    view: 'home',
  };
  const notice = (s: string) => {
    get('notice').hidden = false;
    get('notice').textContent = s;
  };
  const store = studyStorage(key, notice);
  Object.assign(state, store.read());
  const save = () => store.save(state);
  const paper = () => papers.find((p) => p.id === state.selected)!;
  const attempt = () => state.exams[state.selected];
  const running = () => !!attempt() && !attempt().submitted;
  const earned = (i: number) => {
    const { answer, steps } = paper().items[i];
    return points(attempt(), i, answer, steps);
  };
  const wrongTopics = () =>
    diag.filter((q, i) => state.diag[i] !== undefined && state.diag[i] !== q.answer).map((q) => q.topic);
  const pending = () =>
    wrongTopics().filter((i) => state.learn[i] !== learn[i].answer && !verified(state.practice, i));
  const focus = () => {
    get('main').focus({ preventScroll: true });
    if (running()) window.scrollTo(0, 0);
    else if (get('tabs').getBoundingClientRect().top < 0) get('tabs').scrollIntoView({ block: 'start' });
  };

  function confirmAction(title: string, note: string, action: () => void) {
    const dialog = get('confirm') as HTMLDialogElement;
    get('dialog-title').textContent = title;
    get('dialog-note').textContent = note;
    dialog.returnValue = '';
    dialog.onclose = () => {
      if (dialog.returnValue === 'confirm') action();
    };
    dialog.showModal();
  }

  let diagnosticIndex = diag.findIndex((_, i) => state.diag[i] === undefined);
  let reviewing = false;
  let returnQuestion: number | undefined;

  function go(view: View, initial = false) {
    if (running()) view = 'exam';
    if (view !== 'exam') reviewing = false;
    state.view = view;
    document.body.classList.toggle('math1-running', running());
    for (const name of ['home', 'diag', 'learn', 'drill', 'coach', 'exam', 'results'])
      get(name).hidden = name !== view;
    get('tabs')
      .querySelectorAll<HTMLButtonElement>('button')
      .forEach((b) => {
        b.disabled = running() && b.dataset.view !== 'exam';
        b.setAttribute('aria-current', String(b.dataset.view === view));
      });
    if (view === 'home') recommend();
    if (view === 'drill') practice();
    if (view === 'diag') diagnostic();
    if (view === 'learn') study();
    if (view === 'exam') {
      if (running() || reviewing) question();
      else choosePaper();
    }
    if (view === 'results') results();
    get('start').textContent = running()
      ? '继续限时卷 →'
      : Object.keys(state.diag).length === diag.length
        ? '查看诊断结果 →'
        : Object.keys(state.diag).length
          ? '继续诊断 →'
          : '开始 12 题诊断 →';
    save();
    if (!initial) focus();
  }

  function openTopic(i: number, from?: number) {
    state.lesson = i;
    document.dispatchEvent(new CustomEvent('study:lesson-open', { detail: i }));
    returnQuestion = from;
    go('learn');
  }
  function quickQuestion(type: 'diag' | 'learn', i: number, root: HTMLElement) {
    const q = (type === 'diag' ? diag : learn)[i];
    root.append(q.t.content.cloneNode(true));
    const opts = Array.from(root.querySelectorAll<HTMLButtonElement>('.quiz-option'));
    const picked = state[type][i];
    const actions = el('div', '', 'm-actions');
    const respond = (j: number) => {
      state[type][i] = j;
      save();
      if (type === 'diag') diagnostic();
      else study();
      get(type).querySelector('.explain')?.scrollIntoView({ block: 'nearest' });
    };
    opts.forEach((b, j) => {
      b.disabled = picked !== undefined;
      b.onclick = () => respond(j);
      if (picked !== undefined) {
        if (j === q.answer) b.classList.add('is-correct');
        else if (j === picked) b.classList.add('is-wrong');
      }
    });
    if (picked === undefined) actions.append(btn('不会，查看解法', () => respond(-1), 'text-button'));
    else {
      const feedback = root.querySelector<HTMLElement>('.explain')!;
      feedback.hidden = false;
      feedback.prepend(
        el('strong', (picked === q.answer ? '答对了' : '需要复习') + ' · 答案 ' + letters[q.answer]),
      );
      if (type === 'learn')
        actions.append(
          btn('再试一次', () => {
            delete state.learn[i];
            save();
            study();
          }),
        );
      const last = type === 'diag' ? i === diag.length - 1 : i === learn.length - 1;
      actions.append(
        btn(
          last
            ? type === 'diag'
              ? '查看诊断'
              : '开始选卷'
            : '下一' + (type === 'diag' ? '题' : '节') + ' →',
          () => {
            if (type === 'diag') {
              diagnosticIndex = last ? -1 : i + 1;
              go('diag');
            } else if (last) go('exam');
            else openTopic(i + 1);
          },
          'button primary',
        ),
      );
    }
    root.append(actions);
  }

  function diagnostic() {
    const root = get('diag');
    root.replaceChildren();
    const i = diagnosticIndex;
    if (i >= 0) {
      root.append(
        el('h2', '三科诊断 · ' + (i + 1) + ' / ' + diag.length),
        el(
          'p',
          subjects[topics[diag[i].topic].subject].name + ' · 先独立算，不会就选「不会」。本次只定位薄弱点。',
          'quiet',
        ),
      );
      quickQuestion('diag', i, root);
      if (i > 0)
        root.append(
          btn(
            '上一题',
            () => {
              diagnosticIndex--;
              go('diag');
            },
            'text-button',
          ),
        );
      return;
    }
    root.append(el('h2', '先补哪一科？'), el('p', '下列题目只检测基础。每科 4 题，不能据此预测整卷分数。'));
    const order = subjects
      .map((s, k) => ({
        name: s.name,
        failures: wrongTopics().filter((i) => topics[i].subject === k),
      }))
      .sort((a, b) => b.failures.length - a.failures.length);
    for (const s of order) {
      const row = el('div', '', 'diagnosis');
      row.append(el('strong', s.name + ' · ' + (4 - s.failures.length) + '/4'));
      if (!s.failures.length) row.append(el('span', '基础题全对，转入限时训练。'));
      for (const t of s.failures)
        row.append(
          btn(
            topics[t].name +
              (verified(state.practice, t)
                ? ' · 复测通过'
                : state.learn[t] === learn[t].answer
                  ? ' · 已做选择'
                  : ' →'),
            () => openTopic(t),
          ),
        );
      root.append(row);
    }
    const first = order.flatMap((s) => s.failures).find((t) => pending().includes(t));
    if (first !== undefined) {
      root.append(
        el('p', '先补错得最多的一科。读完例题，自己算一题，再做分步笔算。', 'quiet'),
        btn('先补「' + topics[first].name + '」', () => openTopic(first), 'button primary'),
      );
    } else {
      const next = queue()[0];
      if (next)
        root.append(btn('笔算检验 · ' + topics[next.i].name, () => openDrill(next.i), 'button primary'));
      root.append(btn('去做限时卷', () => go('exam')));
    }
    root.append(
      btn(
        '重做诊断',
        () =>
          confirmAction('重新诊断？', '将清除 12 道诊断记录。专题和试卷记录保留。', () => {
            state.diag = {};
            diagnosticIndex = 0;
            go('diag');
          }),
        'text-button',
      ),
    );
  }

  function study() {
    const root = get('learn');
    const i = state.lesson,
      t = topics[i];
    // 复测开始后从导航回看同一专题，也属于用过提示。
    const retest = state.practice[i + '-1'];
    if (retest && !retest.finished) retest.hint = true;
    for (const slot of sequence) {
      const active = state.practice[i + '-' + slot];
      if (active && !active.finished && active.inputs.some((v) => v?.trim())) active.hint = true;
    }
    const grid = el('div', '', 'study-grid'),
      menu = el('div', '', 'topic-list'),
      body = el('article');
    root.replaceChildren(grid);
    grid.append(menu, body);
    const select = document.createElement('select');
    select.setAttribute('aria-label', '切换专题');
    for (const [j, topic] of topics.entries()) {
      const label =
        (verified(state.practice, j)
          ? '复测通过 · '
          : state.learn[j] === learn[j].answer
            ? '已做选择 · '
            : pending().includes(j)
              ? '待补 · '
              : '') + topic.name;
      if (j === 0 || topic.subject !== topics[j - 1].subject)
        menu.append(el('h3', subjects[topic.subject].name));
      const b = btn(label, () => openTopic(j), 'topic');
      b.setAttribute('aria-current', String(j === i));
      menu.append(b);
      select.add(new Option(label, String(j), false, j === i));
    }
    select.onchange = () => openTopic(Number(select.value));
    body.append(select);
    if (returnQuestion !== undefined)
      body.append(
        btn(
          '← 返回原卷第 ' + (returnQuestion + 1) + ' 题',
          () => {
            attempt().cursor = returnQuestion!;
            reviewing = true;
            go('exam');
          },
          'text-button',
        ),
      );
    body.append(el('h2', t.name), t.t.content.cloneNode(true), el('h3', '换一道，自己算'));
    quickQuestion('learn', i, body);
    const stats = topicStats(state.practice, i);
    const resume = state.cursorDrill?.topic === i ? state.cursorDrill.slot : undefined;
    body.append(
      el('p', '本节必做 ' + stats.required + ' / 3　全部完成 ' + stats.completed + ' / 10', 'quiet'),
    );
    if (resume !== undefined) {
      const back = () => openDrill(i, resume);
      body.querySelector('h2')!.after(btn('← 回到上次练习 · ' + method(i, resume), back, 'text-button'));
      body.append(btn('回到上次练习', back));
    }
    body.append(btn('去做本节练习 →', () => openDrill(i), 'button primary'));
    const next = pending().find((j) => j !== i);
    if (next !== undefined)
      body.append(btn('补下一个薄弱点 · ' + topics[next].name, () => openTopic(next), 'text-button'));
  }

  const worksheets = templates('[data-drill]');
  const sheet = (i: number, slot: number) => worksheets[i * sequence.length + slot];
  const statsFor = (i: number) => topicStats(state.practice, i);
  const level = (slot: number) =>
    slot === 1
      ? '变式复测'
      : slot === 0 || slot === 4 || slot === 5
        ? '分步带练'
        : slot <= 3
          ? '基础入门'
          : slot <= 7
            ? '独立练习'
            : '考研综合';
  const method = (i: number, slot: number) => sheet(i, slot).dataset.method!;
  document.querySelectorAll<HTMLButtonElement>('[data-course]').forEach((b) => {
    b.onclick = () => openTopic(Number(b.dataset.course));
  });
  function progressRow() {
    const row = el('div', '', 'drill-progress');
    row.setAttribute('aria-live', 'polite');
    const { completed, first, passed } = drillProgress(state.practice, topics.length);
    for (const [name, value] of [
      ['笔算已完成', completed],
      ['独立一次答对', first],
      ['变式复测通过', passed],
    ] as const) {
      const item = el('div');
      item.append(
        el('span', name),
        el(
          'strong',
          value + ' / ' + (name === '变式复测通过' ? topics.length : topics.length * (sequence.length - 1)),
        ),
      );
      row.append(item);
    }
    return row;
  }
  function queue() {
    const lost = topics.map(() => 0);
    for (const p of papers) {
      const a = state.exams[p.id];
      if (!a?.submitted) continue;
      p.items.forEach((q, i) => {
        if (i >= 16 && a.answers[i]?.trim() && !a.reviewed.includes(i)) return;
        lost[q.topic] += a.assisted?.[i] ? q.max : q.max - points(a, i, q.answer, q.steps);
      });
    }
    const wrong = wrongTopics();
    return topics
      .map((_, i) => {
        const phase = nextSlot(state.practice, i);
        const r = state.practice[i + '-' + phase];
        const weak =
          wrong.includes(i) || (state.learn[i] !== undefined && state.learn[i] !== learn[i].answer);
        const reason = !essential.includes(phase)
          ? '针对加练'
          : phase === 1
            ? '变式复测'
            : lost[i]
              ? '套卷失分或标记存疑'
              : weak
                ? '基础薄弱'
                : r
                  ? '继续上次练习'
                  : '新专题';
        const priority =
          (essential.includes(phase) ? 200 : 0) +
          (phase === 1 ? 1000 : lost[i] ? 100 + lost[i] : weak ? 60 : r ? 40 : 0);
        return { i, priority, reason, ready: !r?.finished };
      })
      .filter((x) => x.ready)
      .sort((a, b) => b.priority - a.priority);
  }
  function recommend() {
    const root = get('recommend'),
      next = queue()[0];
    const required = total(topics.map((_, i) => statsFor(i).required));
    root.replaceChildren(progressRow(), el('strong', '冲刺必做 ' + required + ' / 60　·　针对加练 140 题'));
    const fixes = topics.flatMap((_, i) =>
      sequence
        .filter((slot) => {
          const r = state.practice[i + '-' + slot];
          return r && (r.missed || r.revealed || r.hint) && !r.correct;
        })
        .map((slot) => ({ i, slot })),
    );
    if (fixes.length) {
      const review = el('details', '', 'fixes');
      review.append(el('summary', '待订正 ' + fixes.length + ' 题 · 查看错题与讲解'));
      for (const { i, slot } of fixes) {
        const line = el('div', '', 'm-actions');
        line.append(
          el('span', topics[i].name + ' · ' + method(i, slot)),
          btn(
            '看讲解',
            () => {
              state.cursorDrill = { topic: i, slot };
              openTopic(i);
            },
            'text-button',
          ),
          btn('继续订正', () => openDrill(i, slot)),
        );
        review.append(line);
      }
      root.append(review);
    }
    const weak = pending();
    const areas = subjects
      .map((_, k) => weak.filter((i) => topics[i].subject === k))
      .sort((a, b) => b.length - a.length);
    const first = areas[0]?.[0];
    if (first !== undefined && Object.keys(state.diag).length === diag.length && (next?.priority ?? 0) < 300)
      root.append(btn('先补讲解 · ' + topics[first].name + ' →', () => openTopic(first), 'text-button'));
    else if (next)
      root.append(
        btn(next.reason + ' · ' + topics[next.i].name + ' →', () => openDrill(next.i), 'text-button'),
      );
    else root.append(btn('查看笔算记录 →', () => openDrill(state.lesson), 'text-button'));
  }
  function openDrill(i: number, slot = nextSlot(state.practice, i)) {
    state.lesson = i;
    state.cursorDrill = { topic: i, slot };
    document.dispatchEvent(new CustomEvent('study:practice-start', { detail: i }));
    go('drill');
  }
  function practice(
    repeat = false,
    phase = state.cursorDrill?.topic === state.lesson
      ? state.cursorDrill.slot
      : nextSlot(state.practice, state.lesson),
  ) {
    const root = get('drill'),
      i = state.lesson;
    const id = i + '-' + phase;
    if (!repeat) state.cursorDrill = { topic: i, slot: phase };
    const retest = phase === 1;
    const another = () =>
      sequence.find((s) => s !== phase && s !== 1 && !state.practice[i + '-' + s]?.finished);
    // 订正用临时答卷，首答和变式复测记录始终保留。
    const fresh: Practice[string] = { inputs: [], opened: Date.now() };
    const r = repeat ? fresh : (state.practice[id] ??= fresh);
    const panel = el('article', '', 'calc-panel');
    const choose = document.createElement('select');
    choose.setAttribute('aria-label', '选择笔算专题');
    function updateOptions() {
      choose.replaceChildren();
      topics.forEach((topic, j) => {
        const st = statsFor(j);
        const status = st.completed + '/10' + (verified(state.practice, j) ? ' · 复测通过' : '');
        choose.add(new Option(j + 1 + '　' + topic.name + ' · ' + status, String(j), false, i === j));
      });
    }
    choose.onchange = () => openDrill(Number(choose.value));
    const top = el('div', '', 'm-actions');
    const tally = el('div');
    const navigator = el('section', '', 'practice-map');
    function refreshMap() {
      updateOptions();
      tally.replaceChildren(progressRow());
      const st = statsFor(i);
      navigator.replaceChildren(
        el('strong', '必做 ' + st.required + '/3　完成 ' + st.completed + '/10　独立首答率 ' + st.accuracy),
      );
      for (const [name, slots] of [
        ['必做', essential],
        ['加练', sequence.slice(3)],
      ] as const) {
        const line = el('div', '', 'slot-row');
        line.append(el('span', name));
        for (const slot of slots) {
          const result = state.practice[i + '-' + slot];
          const status = result?.correct
            ? independent(result)
              ? '✓'
              : '订正'
            : result?.missed || result?.revealed
              ? '待改'
              : result
                ? '在做'
                : '';
          const label = level(slot) + ' · ' + method(i, slot);
          const b = btn(
            String(sequence.indexOf(slot) + 1) + (status ? ' ' + status : ''),
            () => openDrill(i, slot),
            'slot',
          );
          b.dataset.slot = String(slot);
          b.title = label + ' · ' + outcome(result);
          b.setAttribute('aria-label', b.textContent + ' ' + b.title);
          b.setAttribute('aria-current', String(phase === slot));
          line.append(b);
        }
        navigator.append(line);
      }
      const list = el('details');
      list.append(el('summary', '按题型选题 · 本节 10 题'));
      for (const slot of sequence)
        list.append(
          btn(
            sequence.indexOf(slot) +
              1 +
              '　' +
              level(slot) +
              ' · ' +
              method(i, slot) +
              '　' +
              outcome(state.practice[i + '-' + slot]),
            () => openDrill(i, slot),
            'text-button',
          ),
        );
      navigator.append(list);
    }
    top.append(
      el(
        'span',
        '180 道练习与 20 道复测分开计。首答率按本节已核对或看过解析的题统计，提示和订正不算独立。',
        'quiet',
      ),
      btn(
        '回看专题',
        () => {
          if (!r.finished) r.hint = true;
          openTopic(i);
        },
        'text-button',
      ),
    );
    root.replaceChildren(panel);
    panel.append(
      tally,
      top,
      choose,
      navigator,
      el('h2', (repeat ? '遮住答案重算' : retest ? '独立复测' : level(phase)) + ' · ' + method(i, phase)),
      el(
        'p',
        repeat
          ? '原题重算只用于订正，不会改写首次成绩，也不计入独立复测。'
          : retest
            ? '先在纸上完成推导，只填最后结果。首次核对正确才能独立通过。答题中看提示、回看本专题或看解析都算借助帮助。'
            : '先在纸上算，填好一空就能核对。卡住时可以看第一行或回看讲解。',
        'quiet',
      ),
      sheet(i, phase).content.cloneNode(true),
    );
    const form = panel.querySelector('form')!;
    const inputs = Array.from(form.querySelectorAll('input'));
    const statuses = Array.from(form.querySelectorAll<HTMLElement>('.step-status'));
    const errors = Array.from(form.querySelectorAll<HTMLElement>('.step-error'));
    const message = form.querySelector<HTMLElement>('.calc-msg')!;
    const hint = form.querySelector<HTMLButtonElement>('.show-first')!;
    const reveal = form.querySelector<HTMLButtonElement>('.show-work')!;
    const solution = panel.querySelector<HTMLElement>('.calc-work')!;
    const first = panel.querySelector<HTMLElement>('.first-line')!;
    const after = el('div', '', 'drill-next');
    panel.append(after);
    const rescue = el('div', '', 'drill-next');
    form.after(rescue);
    function assist() {
      rescue.replaceChildren();
      if (r.correct || !(r.missed || r.revealed)) return;
      rescue.append(btn('回看本节讲解', () => openTopic(i), 'text-button'));
      const other = another();
      if (other !== undefined)
        rescue.append(btn('同专题再练 · ' + method(i, other), () => openDrill(i, other)));
    }
    function update() {
      refreshMap();
      assist();
      hint.hidden = !!r.hint || !!r.revealed;
      reveal.hidden = !!r.revealed;
      first.hidden = !r.hint && !r.revealed && !r.correct;
      solution.hidden = !r.correct && !r.revealed;
      form.querySelector<HTMLElement>('.m-actions')!.hidden = !!r.correct;
      inputs.forEach((input, j) => {
        input.value = r.inputs[j] ?? '';
        input.readOnly = !!r.correct;
      });
      after.replaceChildren();
      if (r.finished) {
        message.textContent =
          (repeat
            ? r.correct
              ? '原题订正正确，首次记录已保留'
              : '对照推导后再算一次'
            : (retest && verified(state.practice, i) ? '复测通过 · ' : '') + outcome(r)) +
          (!repeat && !retest && r.revealed && !r.correct
            ? '。只看解析不计完成，填对全部步骤后才计入。'
            : '。');
        after.append(
          btn('遮住答案重算', () => {
            practice(true, phase);
            focus();
          }),
        );
        if (repeat) after.append(btn('返回学习记录', () => practice(false, phase), 'text-button'));
        if (!repeat && !retest) {
          const related = another();
          const next = phase === 2 && !state.practice[i + '-0']?.finished ? 0 : related;
          if (next !== undefined)
            after.prepend(
              btn(
                (next === 0 ? '下一道必做 · ' : '同专题再练 · ') + method(i, next),
                () => openDrill(i, next),
                next === 0 ? 'button primary' : 'button',
              ),
            );
          const variant = state.practice[i + '-1'];
          after.append(
            btn(
              variant?.finished ? '回看复测' : variant ? '继续复测' : '立即复测 →',
              () => openDrill(i, 1),
              phase === 0 ? 'button primary' : 'button',
            ),
          );
          const later = queue().find((n) => n.i !== i);
          if (!variant?.finished)
            after.append(
              btn(
                later ? '稍后复测，先练下一组' : '稍后复测，返回路线',
                () => (later ? openDrill(later.i) : go('home')),
                'text-button',
              ),
            );
        }
        if (retest && !repeat && !verified(state.practice, i)) {
          after.append(el('p', '复测需首次独立答对。这次保留为订正记录，可用同专题新题再检验。', 'quiet'));
        }
        if (retest) {
          const extra = another();
          if (extra !== undefined)
            after.append(btn('同专题再练 · ' + method(i, extra), () => openDrill(i, extra)));
          const recap = el('details');
          const previous = sheet(i, 0).content;
          const work = previous.querySelector<HTMLElement>('.calc-work')!.cloneNode(true) as HTMLElement;
          work.hidden = false;
          recap.append(
            el('summary', '回看上一道分步题'),
            previous.querySelector('.m-stem')!.cloneNode(true),
            work,
          );
          if (state.practice[i + '-0']?.finished) after.append(recap);
        }
        const next = queue().find((n) => n.i !== i);
        const incomplete = essential.find((slot) => !state.practice[i + '-' + slot]?.finished);
        if (!repeat && retest && incomplete !== undefined) {
          after.prepend(
            btn('补做必做 · ' + method(i, incomplete), () => openDrill(i, incomplete), 'button primary'),
          );
        } else if (next && (retest || repeat || state.practice[i + '-1']?.finished)) {
          const required = essential.includes(nextSlot(state.practice, next.i));
          const advance = btn(
            (required ? '下一组必做' : next.reason) + ' · ' + topics[next.i].name + ' →',
            () => openDrill(next.i),
            required ? 'button primary' : 'button',
          );
          if (retest && required) after.prepend(advance);
          else after.append(advance);
        }
        after.append(btn('去大题带练', () => go('coach'), 'text-button'));
      }
      save();
    }
    inputs.forEach(
      (input, j) =>
        (input.oninput = () => {
          r.inputs[j] = input.value;
          input.removeAttribute('aria-invalid');
          errors[j].hidden = true;
          statuses[j].hidden = true;
          delete input.dataset.checked;
          message.textContent = '';
          save();
        }),
    );
    hint.onclick = () => {
      r.hint = true;
      update();
      first.scrollIntoView({ block: 'nearest' });
    };
    reveal.onclick = () => {
      r.revealed = true;
      if (!r.finished) document.dispatchEvent(new Event('study:practice-finish'));
      r.finished ??= Date.now();
      update();
      solution.scrollIntoView({ block: 'nearest' });
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (r.correct) return;
      const checks = gradeDrill(
        r,
        inputs.map((n) => Number(n.dataset.answer)),
        Date.now(),
      );
      checks.forEach((status, j) => {
        const input = inputs[j];
        const blank = !input.value.trim();
        errors[j].hidden = status !== 'wrong';
        input.setAttribute('aria-invalid', String(!blank && status !== 'right'));
        input.dataset.checked = status;
        statuses[j].hidden = blank || status === 'wrong';
        statuses[j].textContent =
          status === 'right' ? '✓ 这一步正确' : '格式有误，请写整数、小数或分数，分母不能为零。';
      });
      const bad = checks.findIndex((v, k) => v !== 'right' && !!inputs[k].value.trim());
      const j = bad === -1 ? checks.indexOf('invalid') : bad;
      if (j >= 0) {
        refreshMap();
        assist();
        const step = '第 ' + (j + 1) + ' 步';
        message.textContent =
          bad < 0
            ? (checks.includes('right') ? '已填步骤正确，继续完成' : '请先填写') + step + '。'
            : step + (checks[j] === 'wrong' ? '需要再算一次，请看这一步的提示。' : '的格式需要调整。');
        inputs[j].focus();
        save();
      } else {
        update();
        solution.scrollIntoView({ block: 'nearest' });
      }
    };
    update();
  }

  function choosePaper() {
    const root = get('exam');
    root.replaceChildren(
      el('h2', '选一套没做过的卷子'),
      btn('先跟练大题，再计时 →', () => go('coach'), 'text-button'),
      el('p', '每套 150 分，限时 180 分钟。训练卷为原创，A 卷侧重基础，B 卷侧重综合。今天只需完成一套。'),
      el(
        'p',
        '准备纸笔。开始后计时不中断，刷新可续答，到时自动交卷。请只开一个答题标签页。交卷前不显示答案。',
        'quiet',
      ),
    );
    for (const p of papers) {
      const record = state.exams[p.id];
      const row = el('div', '', 'diagnosis');
      row.append(el('strong', p.name));
      const start = () => {
        state.selected = p.id;
        const original = record && !record.retake;
        const prior = original ? p.items.map((q, j) => points(record, j, q.answer, q.steps)) : [];
        const complete =
          original &&
          p.items.every((_, j) => j < 16 || !record.answers[j]?.trim() || record.reviewed.includes(j));
        document.dispatchEvent(new Event('study:exam-start'));
        state.exams[p.id] = {
          ...begin(),
          retake: !!record,
          firstScore: complete ? total(prior) : record?.firstScore,
          firstIndependent: complete ? independentPoints(record, prior) : record?.firstIndependent,
        };
        reviewing = false;
        go('exam');
      };
      if (record)
        row.append(
          btn('查看估分', () => {
            state.selected = p.id;
            go('results');
          }),
        );
      row.append(
        btn(
          record ? '重新开卷' : '开始计时 →',
          () =>
            confirmAction(
              p.name,
              record
                ? '重新计时会替换这套卷的答题和自评明细。已完成自评的首卷保留总分和独立分，另一套卷不受影响。'
                : '确认已备好纸笔，开始 180 分钟倒计时？',
              start,
            ),
          'button primary',
        ),
      );
      root.append(row);
    }
    root.append(
      el('p', '选择题每题 5 分。填空只需录入数值，可写分数。解答题需留存纸面步骤，交卷后逐项勾选自评。'),
    );
  }

  function finish() {
    if (!running() || !store.current()) return;
    document.dispatchEvent(new Event('study:exam-finish'));
    attempt().submitted = true;
    reviewing = false;
    const dialog = get('confirm') as HTMLDialogElement;
    if (dialog.open) dialog.close('cancel');
    go('results');
  }

  function clock() {
    if (!running() || !store.current()) return;
    const left = secondsLeft(attempt().start, Date.now());
    if (!left) {
      finish();
      return;
    }
    const out = document.getElementById('m-clock');
    if (out)
      out.textContent = '剩余 ' + Math.floor(left / 60) + ' 分 ' + String(left % 60).padStart(2, '0') + ' 秒';
  }

  function question() {
    const root = get('exam'),
      p = paper(),
      a = attempt(),
      i = a.cursor,
      q = p.items[i];
    const locked = a.submitted;
    const jump = (n: number) => {
      a.cursor = n;
      go('exam');
    };
    const tools = el('div', '', 'm-actions');
    const timer = el('strong');
    timer.id = 'm-clock';
    const numbers = el('div', '', 'numbers');
    const body = el('article', '', 'sheet-body');
    const index = el('details', '', 'exam-index') as HTMLDetailsElement;
    const summary = el('summary');
    index.open = !window.matchMedia('(max-width: 800px)').matches;
    index.append(summary, numbers);
    const shortcuts = el('div', '', 'exam-shortcuts');
    tools.classList.add('exam-toolbar');
    root.replaceChildren(tools, index, shortcuts, body);
    tools.append(el('strong', p.name));
    if (locked) tools.append(btn('返回估分', () => go('results')));
    else
      tools.append(
        timer,
        btn('交卷', () => {
          const { unanswered, flagged, assisted } = examChecklist(a, p.items.length);
          const list = (name: string, rows: number[]) =>
            rows.length ? name + '第 ' + rows.map((j) => j + 1).join('、') + ' 题。' : '';
          confirmAction(
            '确认交卷？',
            list('未答（计零分）', unanswered) +
              list('待检查', flagged) +
              list('存疑（不计独立分）', assisted) +
              '交卷后不能改答案，请确认已记录纸面作答。',
            finish,
          );
        }),
      );
    function grid() {
      numbers.replaceChildren();
      const { unanswered, flagged, assisted } = examChecklist(a, p.items.length);
      const next = (ids: number[]) => ids.find((j) => j > i) ?? ids[0];
      summary.textContent = locked
        ? '答题卡 · 查看各题得分'
        : '答题卡 · 已答 ' +
          (p.items.length - unanswered.length) +
          ' / ' +
          p.items.length +
          (flagged.length ? '　待查 ' + flagged.length : '') +
          (assisted.length ? '　存疑 ' + assisted.length : '');
      shortcuts.replaceChildren();
      if (!locked) {
        const flag = btn(
          a.flagged?.[i] ? '✓ 取消待查' : '标记待查',
          () => {
            if (!secondsLeft(a.start, Date.now())) return finish();
            a.flagged ??= {};
            a.flagged[i] = !a.flagged[i];
            grid();
            save();
          },
          'button',
        );
        flag.setAttribute('aria-pressed', String(!!a.flagged?.[i]));
        shortcuts.append(flag);
        if (unanswered.some((j) => j !== i))
          shortcuts.append(btn('下一道未答', () => jump(next(unanswered)), 'text-button'));
        if (flagged.some((j) => j !== i))
          shortcuts.append(
            btn('回查第 ' + (next(flagged) + 1) + ' 题', () => jump(next(flagged)), 'text-button'),
          );
      }
      p.items.forEach((_, j) => {
        const done = !!a.answers[j]?.trim();
        const status = locked
          ? j >= 16 && done && !a.reviewed.includes(j)
            ? '待评'
            : earned(j) + '分'
          : done
            ? '已答'
            : '未答';
        const b = btn(String(j + 1), () => jump(j), 'num');
        b.append(el('small', locked ? status : a.flagged?.[j] ? '待查' : a.assisted?.[j] ? '存疑' : status));
        b.setAttribute('aria-current', String(j === i));
        b.dataset.done = String(done);
        numbers.append(b);
      });
    }
    grid();
    const head = el('h2');
    const refresh = () => {
      head.textContent =
        '第 ' + (i + 1) + ' 题 · ' + kind(i) + ' · ' + (locked ? earned(i) + ' / ' : '') + q.max + ' 分';
      grid();
    };
    body.append(head, q.t.content.cloneNode(true));
    refresh();
    function record(value: string) {
      if (locked) return;
      if (!secondsLeft(a.start, Date.now())) {
        finish();
        return;
      }
      a.answers[i] = value;
      save();
      grid();
    }
    const field = body.querySelector<HTMLInputElement | HTMLTextAreaElement>('.response');
    if (field) {
      field.value = a.answers[i] ?? '';
      field.readOnly = locked;
      if (i < 16) {
        const warn = el('p', '', 'invalid');
        field.after(warn);
        field.oninput = () => {
          const invalid = field.value.trim() && !Number.isFinite(numeric(field.value));
          warn.textContent = invalid
            ? '格式无效。请写整数、小数或分数，分母不能为零。此输入按未答处理。'
            : '';
          record(invalid ? '' : field.value);
        };
      } else field.oninput = () => record(field.value);
      const note = body.querySelector<HTMLButtonElement>('.paper-note');
      if (note) {
        note.hidden = locked;
        note.onclick = () => {
          if (!field.value.trim()) {
            field.value = '已在纸上作答';
            record(field.value);
          }
        };
      }
    }
    const opts = Array.from(body.querySelectorAll<HTMLButtonElement>('.quiz-option'));
    opts.forEach((b, j) => {
      const chosen = a.answers[i] === String(j);
      b.setAttribute('aria-pressed', String(chosen));
      b.disabled = locked;
      if (locked && j === q.answer) b.classList.add('is-correct');
      if (locked && chosen && j !== q.answer) b.classList.add('is-wrong');
      b.onclick = () => {
        record(String(j));
        opts.forEach((node) => node.setAttribute('aria-pressed', String(node === b)));
      };
    });
    if (locked) {
      const explanation = body.querySelector<HTMLElement>('.explain')!;
      explanation.hidden = false;
      if (!a.answers[i]?.trim()) explanation.prepend(el('p', '此题未作答，计 0 分。'));
      if (i < 10 && a.answers[i]) explanation.prepend(el('p', '你的选择　' + letters[Number(a.answers[i])]));
      if (i >= 16) {
        explanation.querySelectorAll<HTMLInputElement>('input').forEach((box, j) => {
          box.disabled = !a.answers[i]?.trim();
          box.checked = a.marks[i]?.includes(j) ?? false;
          box.onchange = () => {
            a.marks[i] = Array.from(explanation.querySelectorAll<HTMLInputElement>('input')).flatMap(
              (n, k) => (n.checked ? [k] : []),
            );
            a.reviewed = a.reviewed.filter((n) => n !== i);
            save();
            refresh();
            const confirm = body.querySelector<HTMLButtonElement>('.confirm-mark');
            if (confirm) confirm.textContent = '确认本题估分';
          };
        });
        if (a.answers[i]?.trim())
          body.append(
            btn(
              a.reviewed.includes(i) ? '本题已评 · 继续' : '确认本题估分',
              () => {
                if (!a.reviewed.includes(i)) a.reviewed.push(i);
                const pending = p.items.findIndex(
                  (_, j) => j >= 16 && a.answers[j]?.trim() && !a.reviewed.includes(j),
                );
                if (pending === -1) go('results');
                else jump(pending);
              },
              'button primary confirm-mark',
            ),
          );
      }
      body.append(btn('回看知识点 · ' + topics[q.topic].name, () => openTopic(q.topic, i), 'text-button'));
    }
    if (!locked) {
      const unsure = el('label', '', 'record-help');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !!a.assisted?.[i];
      box.onchange = () => {
        if (!secondsLeft(a.start, Date.now())) {
          finish();
          return;
        }
        a.assisted ??= {};
        a.assisted[i] = box.checked;
        grid();
        save();
      };
      unsure.append(box, '本题靠猜或查了资料，不计入独立得分');
      body.append(unsure);
    } else if (a.assisted?.[i]) body.append(el('p', '本题标为存疑，不计入独立得分。', 'quiet'));
    const nav = el('div', '', 'm-actions');
    if (i) nav.append(btn('← 上一题', () => jump(i - 1)));
    if (i < p.items.length - 1) nav.append(btn('下一题 →', () => jump(i + 1), 'button primary'));
    else if (locked) nav.append(btn('查看估分', () => go('results')));
    else nav.append(btn('检查并交卷', () => tools.querySelector('button')!.click(), 'button primary'));
    body.append(nav);
    clock();
  }

  function results() {
    const root = get('results');
    root.replaceChildren();
    const finished = papers.filter((p) => state.exams[p.id]?.submitted);
    if (!finished.length) {
      root.append(
        el('h2', '还没有已交卷的成绩'),
        el('p', '完成一套卷后，这里会显示三科得分、距目标的差距和对应失分题。'),
        btn('去选卷', () => go('exam'), 'button primary'),
      );
      return;
    }
    if (!attempt()) state.selected = finished[0].id;
    const p = paper(),
      a = attempt();
    const review = (j: number) => {
      a.cursor = j;
      reviewing = true;
      go('exam');
    };
    const scored = p.items.map((q, i) => ({ i, topic: q.topic, score: earned(i), max: q.max }));
    const pending = scored.filter(({ i }) => i >= 16 && a.answers[i]?.trim() && !a.reviewed.includes(i));
    const score = total(scored.map((q) => q.score));
    const solo = independentPoints(
      a,
      scored.map((q) => q.score),
    );
    const nav = el('div', '', 'm-actions');
    for (const f of finished)
      nav.append(
        btn(
          f.name,
          () => {
            state.selected = f.id;
            go('results');
          },
          f === p ? 'button primary' : 'button',
        ),
      );
    root.append(nav);
    if (pending.length) {
      root.append(
        el('h2', '还有 ' + pending.length + ' 道解答题待自评'),
        el('p', '以下分数包含当前勾选的步骤，未勾选项暂按零分。请只给交卷前已写出并且正确的步骤计分。'),
        btn('从第 ' + (pending[0].i + 1) + ' 题开始自评 →', () => review(pending[0].i), 'button primary'),
      );
    }
    root.append(
      el('h2', (pending.length ? '暂计 ' : '本卷估分 ') + score + ' / 150 分'),
      el(
        'p',
        (pending.length
          ? '完成自评后再看目标差距。'
          : a.retake
            ? '本卷是重做，成绩只用于订正。'
            : solo < 100
              ? '独立得分距 100 分还差 ' + (100 - solo) + ' 分。'
              : solo < 120
                ? '已达到 100 分练习目标，距加练目标还差 ' + (120 - solo) + ' 分。'
                : '已达到 120 分加练目标。') + '分步给分为本站练习标准，不能预测正式考试成绩。',
        'quiet',
      ),
    );
    root.append(
      el(
        'strong',
        (a.retake ? '重做扣除存疑题后' : '独立得分') + (pending.length ? '暂计 ' : ' ') + solo + ' / 150 分',
      ),
      el(
        'p',
        '按交卷前的自标记录，扣除猜测或查资料的题目所得的 ' + (score - solo) + ' 分。下方按原卷估分统计。',
        'quiet',
      ),
    );
    if (a.retake && a.firstIndependent !== undefined)
      root.append(
        el('p', '首次交卷记录 · 估分 ' + a.firstScore + ' 分，独立 ' + a.firstIndependent + ' 分。'),
      );
    const totals = el('div', '', 'totals');
    root.append(totals);
    function breakdown(title: string, rows: typeof scored, goal: number) {
      const points = total(rows.map((r) => r.score)),
        max = total(rows.map((r) => r.max));
      const line = el('div', '', 'break-line');
      const bar = document.createElement('progress');
      bar.max = max;
      bar.value = points;
      bar.setAttribute('aria-label', title);
      line.append(el('span', title), bar, el('b', points + ' / ' + max), el('span', '目标 ' + goal));
      totals.append(line);
    }
    [0, 10, 16].forEach((start, j) =>
      breakdown(kind(start), scored.slice(start, [10, 16, 22][j]), [40, 20, 40][j]),
    );
    subjects.forEach((s, j) =>
      breakdown(
        s.name,
        scored.filter((q) => topics[q.topic].subject === j),
        s.target,
      ),
    );

    const gap = (r: (typeof scored)[number]) => (a.assisted?.[r.i] ? r.max : r.max - r.score);
    const lost = scored.filter((r) => gap(r) > 0 && !pending.includes(r)).sort((x, y) => gap(y) - gap(x));
    if (!pending.length && lost.length) {
      const grouped = topics
        .map((t, j) => {
          const rows = lost.filter((r) => r.topic === j);
          return { name: t.name, j, rows, loss: total(rows.map(gap)) };
        })
        .filter((t) => t.loss)
        .sort((x, y) => y.loss - x.loss);
      const pick = grouped[0];
      const card = el('section', '', 'next-review');
      card.append(
        el('strong', '先补「' + pick.name + '」 · 独立失分 ' + pick.loss + ' 分'),
        el(
          'p',
          '第 ' +
            pick.rows.map((q) => q.i + 1).join('、') +
            ' 题。遮住解法，先写出第一行，再核对丢分的步骤。',
        ),
        btn('看对应讲解', () => openTopic(pick.j, pick.rows[0].i), 'button primary'),
        btn('重看原题', () => review(pick.rows[0].i), 'text-button'),
      );
      root.append(card);
    }
    root.append(el('h3', lost.length ? '按独立失分复习' : '逐题回看'));
    for (const q of lost) {
      const row = el('div', '', 'loss');
      row.append(
        el(
          'span',
          '第 ' + (q.i + 1) + ' 题 · ' + (a.assisted?.[q.i] ? '存疑 · ' : '') + '独立失分 ' + gap(q) + ' 分',
        ),
        btn(topics[q.topic].name, () => openTopic(q.topic, q.i), 'text-button'),
        btn('笔算补练', () => openDrill(q.topic), 'text-button'),
        btn('看解析', () => review(q.i)),
      );
      root.append(row);
    }
    root.append(
      btn('查看完整答卷', () => review(0)),
      btn('返回选卷', () => go('exam'), 'text-button'),
    );
  }
  document.querySelectorAll<HTMLButtonElement>('.m1 [data-view]').forEach(
    (b) =>
      (b.onclick = () => {
        reviewing = false;
        returnQuestion = undefined;
        if (b.dataset.view === 'drill') {
          if (state.view !== 'learn')
            state.lesson = state.cursorDrill?.topic ?? queue()[0]?.i ?? state.lesson;
        }
        if (b.dataset.view === 'learn' && pending().length) state.lesson = pending()[0];
        go(b.dataset.view as View);
      }),
  );
  get('start').onclick = () => {
    if (Object.keys(state.diag).length === diag.length) diagnosticIndex = -1;
    go('diag');
  };
  if (attempt()?.submitted && state.view === 'exam') state.view = 'results';
  go(state.view, true);
  window.setInterval(clock, 1000);
  document.addEventListener('visibilitychange', clock);
}
