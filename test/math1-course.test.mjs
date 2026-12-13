import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courses } from '../src/data/math1-course.ts';
import { topics } from '../src/data/math1.ts';
import { drills } from '../src/data/math1-drills.ts';
import { tex } from '../src/lib/tex.ts';
import {
  sequence,
  essential,
  topicStats,
  nextSlot,
  drillProgress,
  gradeDrill,
} from '../src/lib/math1-score.ts';

test('20 节各有 3 例、10 题，公式均能渲染，题干不重复', () => {
  const stems = new Set();
  assert.equal(courses.length, topics.length);
  assert.equal(essential.length * topics.length, 60);
  assert.deepEqual([...sequence].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  courses.forEach((c, i) => {
    assert.equal(c.examples.length, 2);
    assert.ok(topics[i].example);
    assert.equal(c.extra.length, 8);
    assert.equal(c.extra.filter((q) => q.fields.length > 1).length, 2);
    for (const q of [...drills[i], ...c.extra]) {
      assert.ok(q.first && q.solution.length >= 2);
      stems.add(q.stem);
      assert.ok(q.fields.every(([label, value, help]) => label && Number.isFinite(value) && help));
    }
    JSON.stringify(c, (_, v) => {
      if (typeof v === 'string') {
        assert.equal(v.split('$').length % 2, 1);
        assert.doesNotThrow(() => tex(v));
      }
      return v;
    });
  });
  assert.equal(stems.size, 200);
});

test('对照分专题复算值核对新增 160 道题的末空', () => {
  const keys = [
    [5 / 3, 2, 3 / 2, 5 / 2, 0.5, 3, 1 / 6, Math.sqrt(16)],
    [6 * 4 - 5, 4, 1 + 2, 25 - 20, -3 / 3, 6 / 2, 5 - 12, (120 * 8) / 6],
    [8 / 3, 6, 1, 1 / 4, 3 * 2, 7 * 4, 1 / 3, 1],
    [3 * 4 * 3, 6 * 4, 2 - 3, 12 - 4, 3 / 10 - 4 / 10, 7, 3 * 3, 2],
    [6, 0, 1 / 2 - 1 / 3, (2 * 16) / 4, 2 / 3, 9 / 2, 8 / 6, 1],
    [2 + 6 - 4, Math.sqrt(9), 2 * 5, 2 / 3, -5, (6 + 16) / 5, (6 * 4) / 3, 2 + 1],
    [1 / (1 - 1 / 4), 3, 1, 0.5, 2, 4, 0.5 / 0.25, 4 * 8],
    [9, 6, 2, 3, 0.5, -3, 0.5, 4],
    [12 - 2, -24, 4 - 1, -2 * (6 - 12), -15, 1, (8 * 2) / 4, 3 + 3],
    [8, 6 - 4, -1, 4, 3 ** 2, -3, -0.5, 3 ** 4],
    [1, 0, 2, 2, 5 - 3, 3 + 4 - 5, 2, 5 - 2],
    [3, 0, 9, 2, 3, 2, 7, -2],
    [5, 5, 5, 1, 1 / 4, -3, 0, 2 * 3 ** 4],
    [-5, 2, 11 - 9, 6 - 4, 1, 3, 1, 0],
    [1 - 0.7, 0.3 * 0.5, 0.6 * 0.5, 0.6 * 0.1 + 0.4 * 0.3, 0.3 / 0.6, 4 / 16, 0.3 / 2, 6 / 18],
    [0.7 - 0.2, 2 / 6, 3, 2 / 4, Math.exp(-2 * Math.log(2)), 0.7, 0.5 ** 3, 1 / (2 / 3) ** 2],
    [1 / 6, 1 / 6, 2 * 0.75, 2, 1 / 8, 4 / 9, 0.5, 3 / 4],
    [10, 27, 4 - 1, 8 - 6, -6 / 12, 22, -0.5, (2 * 0.4 * 0.6 * 8) / 9],
    [1, 36, 2, 4, 14, 25, 8, 30 / 20],
    [5, 0.7, 8, 2, 2, (2 * 1.96 * 5) / 10, 5 / 4, 1 - 0.86],
  ];
  courses.forEach((c, i) =>
    c.extra.forEach((q, j) => {
      assert.ok(Math.abs(q.fields.at(-1)[1] - keys[i][j]) < 1e-10, q.stem);
    }),
  );
});

test('必做顺序兼容旧题，首答与订正分开，复测不重复累计', () => {
  const r = {};
  assert.equal(nextSlot(r, 0), 2);
  for (const slot of essential) {
    assert.equal(nextSlot(r, 0), slot);
    const q = [...drills[0], ...courses[0].extra][slot];
    const keys = q.fields.map((f) => f[1]);
    const a = (r['0-' + slot] = { inputs: keys.map(String), opened: 1 });
    if (slot === 2) {
      a.inputs[0] = '0';
      gradeDrill(a, keys, 2);
      a.inputs[0] = String(keys[0]);
    }
    gradeDrill(a, keys, 3);
  }
  assert.deepEqual(topicStats(r, 0), { completed: 3, required: 3, accuracy: '67%' });
  assert.deepEqual(drillProgress(r, 20), { completed: 2, first: 1, passed: 1 });
  assert.equal(nextSlot(r, 0), 3);
  delete r['0-2'];
  assert.equal(nextSlot(r, 0), 2);
  assert.equal(topicStats(r, 0).completed, 2);
});
