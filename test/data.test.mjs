import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import katex from 'katex';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
function extractMath(text) {
  // 状态机：先识别 $$ 显示公式围栏，再处理 $ 行内公式，避免成对美元符号错位
  const out = [];
  let buf = '';
  let display = false;
  let inline = false;
  for (let i = 0; i < text.length;) {
    if (!inline && text.startsWith('$$', i)) {
      display = !display;
      if (!display && buf) { out.push(buf); buf = ''; }
      i += 2;
      continue;
    }
    const ch = text[i];
    if (ch === '\\' && i + 1 < text.length && (display || inline)) { buf += ch + text[i + 1]; i += 2; continue; }
    if (ch === '$') {
      if (display) { buf += ch; i++; continue; }
      inline = !inline;
      if (!inline && buf) { out.push(buf); buf = ''; }
      i++;
      continue;
    }
    if (display || inline) buf += ch;
    i++;
  }
  assert.ok(!display && !inline, '公式围栏未闭合');
  return out;
}

function renderTexAll(text, where) {
  const exprs = extractMath(text);
  assert.ok(exprs.length > 0 || !/\$/.test(text), `${where}：$ 符号疑似不成对`);
  for (const expr of exprs) {
    try {
      katex.renderToString(expr, { throwOnError: true });
    } catch (e) {
      assert.fail(`${where}：LaTeX 渲染失败「${expr.slice(0, 60)}」→ ${e.message}`);
    }
  }
}

import { circuit, circuitReference, firstLine, worked } from '../src/data/circuit.ts';

test('814 真题来源唯一、原图存在、计时完整、知识点与自测双向对应', () => {
  const refs = new Set(), papers = new Set();
  for (const b of circuit) {
    b.questions.forEach((q,i) => {
      const ref = b.id + '#' + i;
      assert.ok(!papers.has(q.paper));
      assert.ok(statSync(join(root, 'src/assets/814', q.paper + '.jpg')).size > 5000);
      papers.add(q.paper);
      if (!b.mixed) {
        assert.ok(q.lesson);
        assert.ok(firstLine[q.paper]?.trim());
        refs.add(ref);
        const l = q.lesson;
        assert.equal(new Set(l.options).size, 3);
        assert.ok(l.options[l.answer]);
        for (const text of [l.meaning,...l.steps,l.ask,...l.options,l.why,l.hint]) renderTexAll(text,ref);
      } else {
        assert.equal(q.paper,'26-'+(i+1));
        assert.ok(refs.has(q.related));
      }
      assert.equal(new Set(q.options).size,4);
      assert.ok(q.options[q.answer]);
      assert.ok(q.steps.length>=3);
      for (const text of [q.stem,...q.options,...q.steps]) renderTexAll(text,ref);
    });
  }
  for (const [ref,example] of Object.entries(worked)) {
    assert.ok(refs.has(ref));
    assert.equal(example.length, 5);
    for (const text of example) renderTexAll(text,ref);
  }
  assert.equal(papers.size,36);
  assert.equal(refs.size,26);
  assert.equal(circuit.reduce((m,b)=>m+b.minutes,20),480);
  for (const [title,rule] of circuitReference) renderTexAll(rule,title);
});

import { loadProgress, recordSprintAnswer } from '../src/lib/progress.ts';

test('重做讲解里的真题时保留第一次判分', () => {
  const progress = loadProgress();
  const ref = 'ec-laws#0';
  recordSprintAnswer(progress, ref, 0, false);
  recordSprintAnswer(progress, ref, 2, true);
  assert.deepEqual(progress.answers[ref], { firstCorrect: false, choice: 2 });
});
