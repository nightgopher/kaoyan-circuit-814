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
