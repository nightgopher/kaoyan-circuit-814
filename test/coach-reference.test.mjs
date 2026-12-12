import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exam, diagnostic, training } from '../src/data/coach-bank.ts';
import { checkValue, validEntry, examStatus, record, hasWork, points } from '../src/lib/coach-score.ts';

test('按 2021 原卷重新列式，核对十道模考的每一空及单位', () => {
  const p = 3*220**2*8/(8**2+6**2);
  const g=1/3, b=1/4, r=g/(g*g+b*b);
  const u0=6*50/(25+50);
  const i=2200/220;
  const expected = [
    [0.75*10/(2+2*(1-0.75))],
    [(20/24+0.15)/(1/24+1/32+0.05)],
    [5*((5/10)*2+(4/2)*4)+4*((5/10)*16+(4/2)*(-2))],
    [Math.hypot(2*(4+3),Math.sqrt(17**2-8**2)-Math.sqrt(10**2-6**2))],
    [4/(2+0.5), -4/(2*2+1)],
    [p, p+220**2/10],
    [r, -b/(g*g+b*b), 12**2/(4*r)],
    [u0, 2/50000/10e-6, u0/50000*1e6],
    [220/(2*i), i*Math.SQRT2, 0],
    // (6 + j·2j)/(2+2j) = 1-j，I3 = I2 - 2j。
    [1, -1, 1, -3],
  ];
  assert.equal(exam.length, expected.length);
  exam.forEach((q,n) => {
    assert.equal(q.fields.length,expected[n].length);
    q.fields.forEach(([label,value],k) =>
      assert.ok(Math.abs(value-expected[n][k]) < 1e-9, q.id+' '+label));
  });
});

test('判分包含误差限本身，整周相角等价，计数不能靠近似得分', () => {
  for(const [value,input] of [[10,'10.05'],[1,'0.995'],[-1,'-1.005']])
    assert.equal(checkValue(input,['电压',value]),true);
  assert.equal(checkValue('10.05001',['电压',10]),false);
  for(const angle of ['359.9','0.1','-0.1','-720.1'])
    assert.equal(checkValue(angle,['正弦相角 / °',0]),true);
  assert.equal(checkValue('359.899',['正弦相角 / °',0]),false);
  assert.equal(checkValue('1598',['最多灯泡数',1597]),false);
  assert.equal(checkValue('4.02',['指数衰减系数',4]),true);
});

test('只检查格式时不判断正误，含 U 的式子不能当作数值', () => {
  const q=exam[0];
  const status=raw=>examStatus(q,{values:{[q.id]:[raw]},work:{},marked:{}});
  for(const raw of ['U-U+3','３＋０Ｕ','1/0','√(-1)']) {
    assert.equal(validEntry(raw,q.fields[0]),false);
    assert.equal(status(raw),'查格式');
  }
  assert.equal(validEntry('I(U)=(12-U)/2',['电流','6-U/2']),true);
  assert.equal(status('３'),'缺过程');
  assert.equal(status('9/2'),'缺过程');
});

test('复测看首次打开时间，提前保存的草稿不能等到点再提交过关', () => {
  const r={}, q=diagnostic[0];
  record(training,r,q,'仍不会',[],100);
  const first=r[q.id];
  const early=training.find(x=>x.id===first.variant);
  record(training,r,early,'独立做对',[],first.due+100,first.due-1);
  assert.equal(first.retained,undefined);
  assert.equal(r[early.id].last,'独立做对');
  const next=training.find(x=>x.id===first.variant);
  assert.ok(next && next.id!==early.id);
  record(training,r,next,'独立做对',[],first.due+10,first.due);
  assert.equal(first.retained,true);
});

test('跳过前面的小问只填末空，刷新恢复后仍能查缺、交卷和结算', () => {
  for (const q of exam.filter(q=>q.fields.length>1)) {
    const answers=[];
    answers[q.fields.length-1]=String(q.fields.at(-1)[1]);
    for (const vals of [[...answers], JSON.parse(JSON.stringify(answers))]) {
      const s={values:{[q.id]:vals},marked:{},work:{},credit:{},end:1};
      assert.ok(hasWork(q,s));
      assert.equal(examStatus(q,s),'缺数值');
      assert.equal(points(q,s).total,0);
      vals[vals.length-1]='  ';
      assert.equal(hasWork(q,s),false);
      assert.equal(examStatus(q,s),'空白');
    }
  }
});
