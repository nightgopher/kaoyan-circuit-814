import { test } from 'node:test';
import assert from 'node:assert/strict';
import { papers } from '../src/data/math1.ts';
import { drills } from '../src/data/math1-drills.ts';
import { numeric } from '../src/lib/math1-score.ts';

test('A、B 卷客观题与独立演算的答案一致', () => {
  const choices = ['BDACBDCABD', 'CADBCADBAC'];
  const blanks = [
    [Math.cos(0), 1/2/4, 2**4/2, (5+Math.sqrt(25-24))/2, 4+9-2*0.5*2*3, 6/2**4],
    [-3, (1/6)/4, 0, 2*(1+1), 1*0.5/2, 1/(2+2)],
  ];
  papers.forEach((paper,i) => {
    assert.equal(paper.choices.map(q => 'ABCD'[q.answer]).join(''), choices[i]);
    assert.deepEqual(paper.blanks.map(q => q.value), blanks[i]);
  });
});

test('20 个专题的原题末空与复测题逐对核算', () => {
  // 原题有时要求某个分量或端点个数，按实际输入框顺序取末空。
  const expected = [
    [3**2/2/2, -(4**2)/2/3], [(-2)**3+24+1, 2*8-6*4+5],
    [(16-1)/8, (1-1/2)/3], [16-8+4-24, 8-16+16-16],
    [2*8/3-16/4, 3*27/3-81/4], [(3+2)*2*3, -(4-1)*4*3/2],
    [1, 4-(-2)+1], [6+3, 3*4-2],
    [30-12-2*(12-3)+8-5, -2*3+4-2], [-1/(6-1), (1-6)/(4-6)],
    [2, 5-2], [-1, 2*2], [6**2+2**2, 5*2*17],
    [Math.floor(16/2)+1, Math.floor(9/2)+1],
    [3/(3+3), (2/3)/(1/4+2/3)], [((3/2)**2-1)/4, 1-0.5**3],
    [0.5**3, 0.5/0.75], [9+4*4+4*(-2), 4*4+1-4*(7-4-1)/2],
    [(8-5)/(6/3), 2*16+2*3*4], [Math.max(2,3,7), 4/(1+3+4+8)],
  ];
  assert.equal(drills.length, expected.length);
  drills.forEach((pair, i) => pair.forEach((q, j) => {
    assert.ok(Math.abs(q.fields.at(-1)[1] - expected[i][j]) < 1e-10, q.stem);
  }));
  assert.equal(numeric('－８／３'), expected[0][1]);
});
