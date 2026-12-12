import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {bank,topics,diagnostic,exam,training} from '../src/data/coach-bank.ts';
import {circuit} from '../src/data/circuit.ts';
import {parseValue,checkValue,record,points,followup} from '../src/lib/coach-score.ts';

test('814 分层题库与模考来源互斥，题号、题图和解法完整',()=>{
  assert.equal(new Set(bank.map(q=>q.id)).size,178);
  assert.deepEqual(['基础','过渡','真题','模考'].map(l=>bank.filter(q=>q.level===l).length),[54,44,70,10]);
  assert.equal(diagnostic.length,topics.length);
  assert.equal(topics.reduce((a,t)=>a+t[2],0)+30+180+40,770);
  assert.deepEqual(exam.map(q=>q.id),Array.from({length:10},(_,i)=>'21-'+(i+1)));
  const originals=circuit.flatMap(t=>t.questions.map(q=>q.paper));
  assert.ok(training.every(q=>!q.id.startsWith('21-')));
  for(const q of bank){
    assert.ok(topics[q.topic]);
    assert.ok(q.fields.length);
    for(const field of q.fields) assert.ok(checkValue(String(field[1]),field),q.id);
    if(originals.includes(q.id))continue;
    assert.ok(q.steps.length>0);
    if(['真题','模考'].includes(q.level)) {
      assert.ok(existsSync(new URL('../src/assets/814-extra/'+q.id+'.jpg',import.meta.url)),q.id);
      assert.equal(q.steps.length,3);
    }
  }
  for(const t of topics.keys())assert.ok(training.some(q=>q.topic===t&&q.level==='真题'));
});

test('填空接受等价一次式、分数和根式，拒绝缺项和非数值',()=>{
  const target=['I(U)','(12-U)/2'];
  assert.ok(checkValue('I(U) = 6 - 0.5U',target));
  assert.ok(!checkValue('U/2-6',target));
  assert.ok(checkValue('√2 × 5',['电压',5*Math.SQRT2]));
  assert.ok(checkValue('2/3',['A',2/3]));
  assert.ok(!checkValue('1598',['最多灯泡数',1597]));
  for(const raw of ['','1/0','NaN','Infinity','u*u','sqrt(-1)','U/U','(2+3','console.log(4)'])assert.equal(parseValue(raw),null);
});

test('训练保留首答，提示后做对要回练，延迟独立通过另一题才算复测',()=>{
  const r={};
  const first=followup(training,r,1);
  record(training,r,first,'提示后做对',[],100);
  const item=r[first.id];
  assert.equal(item.due,3600100);
  assert.notEqual(item.variant,first.id);
  assert.equal(followup(training,r,1).level,'基础');
  record(training,r,first,'独立做对',[],200);
  assert.equal(r[first.id].first,'提示后做对');
  assert.equal(followup(training,r,1).level,'过渡');
  const other=training.find(q=>q.id===item.variant);
  record(training,r,other,'独立做对',[],3600101);
  assert.equal(r[first.id].retained,true);
  assert.equal(r[first.id].due,undefined);
});

test('模考数值分和步骤分隔离，空答不能认领步骤，满分为 150',()=>{
  const s={start:1,index:0,values:{},work:{},marked:{},credit:{}};
  for(const q of exam) {
    s.credit[q.id]=[true,true,true];
    s.values[q.id]=q.fields.map(f=>String(f[1]));
    assert.equal(points(q,s).total,0);
  }
  s.end=2;
  const total=()=>exam.reduce((sum,q)=>sum+points(q,s).total,0);
  assert.equal(total(),50);
  for(const q of exam)s.marked[q.id]=true;
  assert.equal(total(),150);
  s.values['21-1']=[''];
  assert.equal(total(),145);
});

import { revisionTopic, examStatus, needsReview, needsCorrection } from '../src/lib/coach-score.ts';
test('诊断先补没掌握的专题，已能独立做真题的专题后移',()=>{
  const r={};
  assert.equal(revisionTopic([0,1,2],training,r,[1,2]),1);
  const q=training.find(q=>q.topic===1 && q.level==='真题');
  record(training,r,q,'独立做对',[],100);
  assert.equal(revisionTopic([0,1,2],training,r,[1,2]),2);
  assert.equal(revisionTopic([0,1,2],training,r,[]),0);
});
test('看过答案后订正不算独立，失败复测须换掉见过的题目',()=>{
  const r={}, q=diagnostic[0];
  record(training,r,q,'看解析才会',[],100);
  assert.ok(needsCorrection(r[q.id],3600099));
  assert.equal(needsCorrection(r[q.id],3600100),false);
  const variant=training.find(x=>x.id===r[q.id].variant);
  assert.notEqual(followup(training,r,0).id,variant.id);
  record(training,r,variant,'仍不会',[],3600200);
  const other=training.find(x=>x.id===r[q.id].variant);
  assert.notEqual(other.id,variant.id);
  assert.equal(r[q.id].due,7200200);
  record(training,r,other,'独立做对',[],7200201);
  assert.ok(r[q.id].retained);
  record(training,r,q,'独立做对',[],7400000);
  assert.ok(r[q.id].retained);
});
test('答题卡仅查格式与完整性，不泄露答案，零分步骤也可确认',()=>{
  const s={start:1,index:0,values:{},work:{},marked:{},credit:{}};
  const q=exam[0];
  assert.equal(examStatus(q,s),'空白');
  s.values[q.id]=['1/0'];
  assert.equal(examStatus(q,s),'查格式');
  s.values[q.id]=['0'];
  assert.equal(examStatus(q,s),'缺过程');
  s.marked[q.id]=true;
  assert.equal(examStatus(q,s),'已答');
  s.values[q.id]=[''];
  assert.equal(examStatus(q,s),'缺数值');
  assert.equal(needsReview(q,s),false);
  s.end=2;
  assert.equal(needsReview(q,s),true);
  s.reviewed={[q.id]:true};
  assert.equal(needsReview(q,s),false);
  assert.equal(points(q,s).total,0);
});
