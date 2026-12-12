import { loadProgress, saveProgress, recordSprintAnswer } from './progress';

export function mountSprint() {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const topics = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-block]'));
  const questions = Array.from(document.querySelectorAll<HTMLTemplateElement>('template[data-ref]')).map(t => ({
    template: t,
    ref: t.dataset.ref!,
    block: t.dataset.blockId!,
    answer: Number(t.dataset.answer),
    mixed: t.dataset.mixed === 'yes',
  }));
  type Item = typeof questions[number];
  const lessons = Array.from(document.querySelectorAll<HTMLTemplateElement>('template[data-lesson]')).map(t => ({
    template: t, ref: t.dataset.lesson!, block: t.dataset.blockId!, answer: Number(t.dataset.correct),
  }));
  type Lesson = typeof lessons[number];
  let studying: Lesson | undefined;
  const passed = (l: Lesson) => !!progress.passed[l.ref];
  const work = get('work');
  const content = get('content');
  const schedule = get<HTMLDetailsElement>('schedule');
  const small = matchMedia('(max-width: 800px)');
  schedule.open = !small.matches;
  small.addEventListener('change', () => schedule.open = !small.matches);

  let progress = loadProgress();
  const result = (q: Item) => progress.answers[q.ref];
  const missed = (q: Item) => result(q) && result(q).choice !== q.answer;
  const group = (block: string) => questions.filter(q => q.block === block);
  const remaining = () => questions.filter(q => !result(q));
  const wrong = () => questions.filter(missed);
  const firstScore = (items: Item[]) => items.filter(q => result(q)?.firstCorrect).length;
  let retry: Item[] = [];
  let repeatGroup = false;
  let current = questions.find(q => q.ref === progress.current) ?? remaining()[0] ?? questions[0];

  // 切题前读取最新进度，保留其他标签页里的学习记录。
  function save(q: Item, choice?: number) {
    progress = loadProgress();
    progress.current = q.ref;
    progress.study = '';
    if (choice !== undefined) recordSprintAnswer(progress, q.ref, choice, choice === q.answer);
    get('storage-warning').hidden = saveProgress(progress);
  }

  function update() {
    const done = lessons.filter(passed).length;
    get('studied').textContent = done + ' / ' + lessons.length + ' 节';
    get<HTMLProgressElement>('study-meter').value = done;
    const count = questions.length - remaining().length;
    get('done').textContent = count + ' / ' + questions.length + ' 题';
    get<HTMLProgressElement>('meter').value = count;
    const redo = get<HTMLButtonElement>('redo');
    redo.disabled = !wrong().length;
    redo.textContent = '重练错题（' + wrong().length + '）';
    for (const button of topics) {
      const items = group(button.dataset.block!);
      const complete = items.every(result) && lessons.filter(l => l.block === button.dataset.block).every(passed);
      button.classList.toggle('complete', complete);
      button.querySelector('.order')!.textContent = complete ? '✓' : String(topics.indexOf(button)+1).padStart(2,'0');
      button.setAttribute('aria-current', String(button.dataset.block === (studying ?? current).block));
    }
  }

  function focusWork() {
    if (small.matches) schedule.open = false;
    work.focus({ preventScroll: true });
    if (work.getBoundingClientRect().top < 0 || small.matches) work.scrollIntoView({ block: 'start' });
  }

  function button(label: string, handler: () => void, style = 'button') {
    const b = document.createElement('button');
    b.className = style;
    b.textContent = label;
    b.onclick = handler;
    return b;
  }

  function navigate(q: Item, fresh = false) {
    studying = undefined;
    current = q;
    save(q);
    show(fresh);
    focusWork();
  }

  function openTopic(id: string, drills = false) {
    retry = [];
    const pending = lessons.find(l => l.block === id && !passed(l));
    if (pending && !drills && studying) return learn(pending);
    const items = group(id);
    navigate(items.find(q => !result(q)) ?? items[0]);
  }

  function setModes(studying: boolean) {
    get('study-mode').setAttribute('aria-pressed', String(studying));
    get('drill-mode').setAttribute('aria-pressed', String(!studying));
  }

  function learn(lesson: Lesson, initial = false, returnTo?: Item) {
    retry = [];
    studying = lesson;
    progress = loadProgress();
    progress.study = lesson.ref;
    get('storage-warning').hidden = saveProgress(progress);
    update();
    setModes(true);
    const parts = lessons.filter(l => l.block === lesson.block);
    const index = parts.indexOf(lesson);
    const next = lessons[lessons.indexOf(lesson)+1];
    get('topic').textContent = topics.find(b => b.dataset.block === lesson.block)!.dataset.name!;
    const row = get('numbers');
    row.replaceChildren();
    parts.forEach((part,i) => {
      const tab = button(part.ref.endsWith('#intro') ? '导入' : String(Number(part.ref.split('#')[1])+1),
        () => learn(part), 'jump');
      tab.setAttribute('aria-current', String(part === lesson));
      if (passed(part)) tab.dataset.mark = '✓';
      tab.setAttribute('aria-label', '第' + (i+1) + '节 ' + part.template.content.querySelector('h3')!.textContent
        + (passed(part) ? ' 已通过' : ''));
      row.append(tab);
    });
    content.replaceChildren(lesson.template.content.cloneNode(true));
    const voltage = get<HTMLInputElement>('voltage');
    if (voltage) {
      const calculate = () => {
        const v = Number(voltage.value);
        const amps = (v-4)/2;
        get('supply').textContent = v + ' V';
        get('readout').textContent = '(' + v + ' − 4) / 2 = ' + amps + ' A';
        get('direction').textContent = amps < 0 ? '实际从 B 流向 A' : amps === 0 ? '两端等电位，没有电流' : '实际从 A 流向 B';
      };
      voltage.oninput = calculate;
      calculate();
    }
    const nav = get('lesson-nav');
    const previous = lessons[lessons.indexOf(lesson)-1];
    const exercise = questions.find(q => q.ref === lesson.ref) ?? group(lesson.block)[0];
    get('drill-mode').onclick = () => navigate(returnTo ?? exercise);
    const last = index === parts.length-1;
    function drawActions(ready: boolean) {
      nav.replaceChildren();
      if (returnTo) {
        nav.append(button('返回原题', () => navigate(returnTo), 'button primary'));
      } else if (previous) {
        nav.append(button('上一节', () => learn(previous), 'text-button'));
      }
      if (last) {
        if (next) nav.append(button('继续学下一章', () => learn(next), 'text-button'));
        nav.append(button('开始本章练习 →', () => openTopic(lesson.block, true), 'button primary'));
      } else if (next) {
        nav.append(button(ready ? '下一节 →' : '跳过自检，学下一节', () => learn(next),
          ready ? 'button primary' : 'text-button'));
      }
    }
    drawActions(passed(lesson));
    const opts = Array.from(content.querySelectorAll<HTMLButtonElement>('.quick-options button'));
    const hint = content.querySelector<HTMLElement>('.hint')!;
    const why = content.querySelector<HTMLElement>('.why')!;
    opts.forEach((opt,i) => opt.onclick = () => {
      const correct = i === lesson.answer;
      opt.disabled = true;
      opt.classList.add(correct ? 'is-correct' : 'is-wrong');
      hint.hidden = correct;
      why.hidden = !correct;
      if (correct) {
        opts.forEach(node => node.disabled = true);
        progress = loadProgress();
        progress.passed[lesson.ref] = true;
        progress.study = lesson.ref;
        get('storage-warning').hidden = saveProgress(progress);
        update();
        row.querySelector<HTMLElement>('[aria-current=true]')!.dataset.mark = '✓';
        drawActions(true);
      }
      if (nav.getBoundingClientRect().bottom > innerHeight) nav.scrollIntoView({block:'end'});
    });
    if (!initial) focusWork();
  }

  function numbers() {
    const items = group(current.block);
    const row = get('numbers');
    row.replaceChildren();
    if (retry.length) {
      row.textContent = '第 ' + (retry.indexOf(current)+1) + ' / ' + retry.length + ' 题';
      return;
    }
    items.forEach((q, i) => {
      const mark = !result(q) ? '' : missed(q) ? '错' : '对';
      const b = button(String(i+1), () => navigate(q), 'jump');
      b.setAttribute('aria-label', '第' + (i+1) + '题 ' + (mark || '未答'));
      b.setAttribute('aria-current', String(q === current));
      if (mark) b.dataset.mark = mark;
      row.append(b);
    });
  }

  function show(fresh = false) {
    const q = current;
    setModes(false);
    get('drill-mode').onclick = () => navigate(q);
    update();
    const title = topics.find(b => b.dataset.block === q.block)!.dataset.name!;
    get('topic').textContent = (retry.length ? (repeatGroup ? '整组重练 · ' : '错题重练 · ') : '') + title;
    numbers();
    content.replaceChildren(q.template.content.cloneNode(true));
    const choices = content.querySelector<HTMLElement>('.choices')!;
    const options = Array.from(choices.querySelectorAll<HTMLButtonElement>('button'));
    const related = lessons.find(l => l.ref === q.template.dataset.related)!;
    get('related').onclick = () => learn(related, false, q);
    const next = get('advance');
    const toggle = get('toggle');
    const reviewing = retry.length > 0;
    const nudge = content.querySelector<HTMLDetailsElement>('.nudge');
    if (reviewing && nudge) nudge.hidden = true;
    if (reviewing) {
      get('related').hidden = true;
      content.querySelector('.question-head strong')!.textContent = '独立重做';
    }
    let locked = false;
    function reveal(visible: boolean) {
      choices.hidden = !visible;
      get('paper').hidden = visible;
      toggle.textContent = visible ? '收起选项' : '展开选项';
      toggle.setAttribute('aria-expanded', String(visible));
    }
    reveal(false);
    const original = content.querySelector<HTMLButtonElement>('.paper');
    if (original) original.onclick = () => {
      const dialog = get<HTMLDialogElement>('zoom');
      dialog.querySelector('.zoom-images')!.replaceChildren(...Array.from(original.querySelectorAll('img'), img => img.cloneNode()));
      dialog.showModal();
    };
    toggle.onclick = () => reveal(choices.hidden);

    function judge(choice: number, restore = false) {
      if (locked) return;
      locked = true;
      if (nudge) nudge.hidden = true;
      const correct = choice === q.answer;
      if (!restore) save(q, choice);
      update();
      numbers();
      reveal(true);
      toggle.hidden = get('skip').hidden = true;
      options.forEach((b, i) => {
        b.disabled = true;
        if (i === q.answer) b.classList.add('is-correct');
        if (i === choice && !correct) b.classList.add('is-wrong');
      });
      const verdict = content.querySelector<HTMLElement>('.quiz-verdict')!;
      verdict.classList.add(correct ? 'right' : 'wrong');
      verdict.textContent = (correct ? '✓ 答对了' : choice < 0 ? '已加入错题' : '选了 ' + 'ABCD'[choice] + '，再想一遍')
        + ' · 正确答案 ' + 'ABCD'[q.answer];
      get('solution').hidden = get('again').hidden = next.hidden = false;
      get('related').hidden = false;
      get('again').onclick = () => navigate(q, true);
      const list = reviewing ? retry : questions;
      const following = list[list.indexOf(q)+1];
      next.textContent = !following ? '查看报告 →' : reviewing || following.block === q.block
        ? '下一题 →' : '下一专题 →';
      const chapter = following && !reviewing && following.block !== q.block
        ? lessons.find(l => l.block === following.block && !passed(l)) : undefined;
      if (chapter) next.textContent = '学下一章 →';
      next.onclick = () => chapter ? learn(chapter) : following ? navigate(following, reviewing) : report();
      const items = group(q.block);
      if (!reviewing && items.every(result)) {
        const repeat = button('本组重新练习（保留首答）', () => {
          repeatGroup = true;
          retry = items;
          navigate(items[0], true);
        }, 'text-button');
        repeat.id = 'repeat';
        content.append(repeat);
      }
      if (!restore) {
        next.focus({ preventScroll: true });
        if (next.getBoundingClientRect().bottom > innerHeight - 12) next.scrollIntoView({block:'end'});
      }
    }

    options.forEach((b, i) => b.onclick = () => judge(i));
    get('skip').onclick = () => judge(-1);
    if (!fresh && result(q)) judge(result(q).choice, true);

  }

  function redo() {
    repeatGroup = false;
    retry = wrong();
    if (retry.length) navigate(retry[0], true);
  }

  function report() {
    retry = [];
    progress = loadProgress();
    update();
    topics.forEach(b => b.removeAttribute('aria-current'));
    get('numbers').replaceChildren();
    get('topic').textContent = '学习报告';
    content.replaceChildren();
    const summary = document.createElement('p');
    const n = questions.length - remaining().length;
    summary.textContent = n ? '已答 ' + n + ' 题，首次答对 ' + firstScore(questions) + ' 题。'
      + (wrong().length ? '还有 ' + wrong().length + ' 题需要重练。' : '目前没有待重练的错题。')
      : '先看例题，再用纸笔独立计算。选完立即判分，不会的题可以直接看解法。';
    content.append(summary);
    const studySummary = document.createElement('p');
    studySummary.textContent = '知识自检通过 ' + lessons.filter(passed).length + ' / ' + lessons.length + ' 节。自检不计入正式练习成绩。';
    content.append(studySummary);
    const list = document.createElement('div');
    list.className = 'breakdown';
    for (const topic of topics) {
      const id = topic.dataset.block!;
      const items = group(id);
      const done = items.filter(result).length;
      const errors = items.filter(missed).length;
      const row = button(topic.dataset.name!, () => openTopic(id), 'report-row');
      const score = document.createElement('span');
      score.textContent = done ? '首答对 ' + firstScore(items) + '/' + done + ' · '
        + (errors ? errors + ' 题待练' : done === items.length ? '已完成' : '剩 ' + (items.length-done) + ' 题')
        : '未开始 · ' + items.length + ' 题';
      row.append(score);
      list.append(row);
    }
    content.append(list);
    const actions = document.createElement('div');
    actions.className = 'actions';
    const resume = studying;
    actions.append(button(resume ? '返回当前课' : '返回当前题', () => resume ? learn(resume) : navigate(current)));
    const pending = lessons.find(l => !passed(l));
    if (pending) actions.append(button('继续学知识', () => learn(pending)));
    if (wrong().length) actions.append(button('重练错题', redo, 'button primary'));
    if (remaining().length) actions.append(button('继续未答题 →', () => navigate(remaining()[0]), 'button primary'));
    content.append(actions);
    focusWork();
  }

  topics.forEach(b => b.onclick = () => openTopic(b.dataset.block!));
  const papers = get<HTMLDialogElement>('papers');
  get('archive').onclick = () => papers.showModal();
  papers.querySelectorAll<HTMLButtonElement>('[data-go]').forEach(b => b.onclick = () => {
    papers.close();
    retry = [];
    navigate(questions.find(q => q.ref === b.dataset.go)!);
  });
  get('lookup').onclick = () => get<HTMLDialogElement>('reference').showModal();
  get('study-mode').onclick = () => {
    if (studying) return learn(studying);
    const target = lessons.find(l => l.ref === current.template.dataset.related) ?? lessons.find(l => !passed(l)) ?? lessons[0];
    learn(target, false, current);
  };
  get('recap').onclick = report;
  get('redo').onclick = redo;
  const resume = lessons.find(l => l.ref === progress.study);
  if (resume) learn(resume, true);
  else show();
}
