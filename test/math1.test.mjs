import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnostic, guided, papers, topics, paperTopics, subjectGoals } from '../src/data/math1.ts';
import { numeric, begin, secondsLeft, points } from '../src/lib/math1-score.ts';
import { tex } from '../src/lib/tex.ts';

test('数一三科诊断与专题覆盖，题目选项和公式完整', () => {
  assert.deepEqual([0,1,2].map(s => diagnostic.filter(q => topics[q.topic].subject===s).length),[4,4,4]);
  assert.equal(subjectGoals.reduce((a,b)=>a+b,0),100);
  assert.equal(topics.length,20);
  const items=[...diagnostic,...topics.map(t=>t.exercise),...papers.flatMap(p=>p.choices)];
  const stems = new Set();
  for(const q of items) {
    assert.equal(new Set(q.options).size,4);
    assert.ok(q.options[q.answer]);
    assert.ok(topics[q.topic]);
    assert.ok(q.solution);
    assert.ok(!stems.has(q.stem));
    stems.add(q.stem);
  }
  assert.equal(guided.length,6);
  for (const g of guided) assert.equal(g.steps.length,3);
  JSON.stringify([diagnostic,topics,papers,guided],(_,v)=>{
    if(typeof v==='string') {
      assert.equal(v.split('$').length%2,1);
      assert.ok(!tex(v).includes('katex-error'));
    }
    return v;
  });
});

test('两卷均为 10 选择、6 填空、6 解答，按科目和题型核算 150 分',()=>{
  assert.equal(papers.length,2);
  for(const p of papers){
    assert.deepEqual([p.choices.length,p.blanks.length,p.written.length],[10,6,6]);
    const score=p.written.map(w=>w.steps.reduce((sum,[n])=>sum+n,0));
    assert.deepEqual(score,[10,12,12,12,12,12]);
    const totals=[0,0,0];
    paperTopics(p).forEach((t,i)=>totals[topics[t].subject]+=i<16?5:score[i-16]);
    assert.deepEqual(totals,[86,32,32]);
    for(const b of p.blanks) assert.equal(numeric(b.display.slice(1,-1)),b.value);
  }
});

test('倒计时、空白与零、分数、未交卷、重复勾选、未作答大题均能正确处理',()=>{
  const a=begin(500);
  assert.equal(secondsLeft(a.start,500),10800);
  assert.equal(secondsLeft(a.start,500+10800000),0);
  assert.equal(secondsLeft(a.start,500+10900000),0);
  for (const bad of ['','2/0','NaN','1/2/3','4+1']) assert.ok(Number.isNaN(numeric(bad)));
  assert.equal(numeric('−3 ／ 4'),-.75);
  a.answers[0]='0';
  assert.equal(points(a,0,0,[]),0);
  a.submitted=true;
  assert.equal(points(a,0,0,[]),5);
  assert.equal(points(a,1,0,[]),0);
  a.answers[12]='2/16';
  assert.equal(points(a,12,.125,[]),5);
  a.marks[16]=[0,0,2];
  assert.equal(points(a,16,NaN,[2,2,3,3]),0);
  a.answers[16]='纸上作答';
  assert.equal(points(a,16,NaN,[2,2,3,3]),5);
});

import { drills } from '../src/data/math1-drills.ts';
import { gradeDrill, drillProgress, outcome, plan, verified, independentPoints } from '../src/lib/math1-score.ts';

test('20 组原创分步笔算与复测各不重复，公式可渲染，数值可核对',()=>{
  const stems=new Set([...diagnostic,...topics.map(t=>t.exercise),...papers.flatMap(p=>[...p.choices,...p.blanks,...p.written])].map(q=>q.stem));
  assert.equal(drills.length,topics.length);
  for(const [a,b] of drills) {
    assert.ok(a.fields.length>=2);
    assert.equal(b.fields.length,1);
    for(const q of [a,b]) {
      assert.ok(!stems.has(q.stem));
      stems.add(q.stem);
      assert.ok(q.first && q.solution.length>1);
      JSON.stringify(q,(_,v)=>{
        if(typeof v==='string'){
          assert.equal(v.split('$').length%2,1);
          assert.ok(!tex(v).includes('katex-error'));
        }
        return v;
      });
      const r={opened:1,inputs:q.fields.map(([,v])=>String(v))};
      gradeDrill(r,q.fields.map(([,v])=>v),100);
      assert.equal(r.correct,true);
    }
  }
});

test('原题完成即可复测，空值不消耗首答，提示、看解析、订正不算独立',()=>{
  const a={inputs:['9/2',''],opened:1};
  const r={'0-0':a};
  gradeDrill(a,[4.5,2.25],10);
  assert.equal(a.missed,undefined);
  assert.equal(plan(r,0).phase,0);
  a.inputs[1]='9/4';
  gradeDrill(a,[4.5,2.25],20);
  assert.equal(plan(r,0).phase,1);
  const b={inputs:['-8/3'],opened:20};
  r['0-1']=b;
  gradeDrill(b,[-8/3],30);
  assert.ok(verified(r,0));
  for(const prop of ['hint','revealed','missed']){
    r['0-1']={...b,[prop]:true};
    assert.equal(verified(r,0),false);
  }
  const c={inputs:['-8/2'],opened:20};
  gradeDrill(c,[-8/3],30);
  c.inputs=['-8/3'];
  gradeDrill(c,[-8/3],40);
  assert.equal(outcome(c),'订正后答对');
  assert.equal(outcome({...c,hint:true}),'提示后答对');
  assert.equal(outcome({...c,revealed:true}),'看解析后答对');
});
test('独立得分按自标整题扣除，兼容旧答卷',()=>{
  const a=begin();
  assert.equal(independentPoints(a,[5,0,9]),14);
  a.assisted={0:true,1:true,2:false};
  assert.equal(independentPoints(a,[5,0,9]),9);
});

import { examChecklist } from '../src/lib/math1-score.ts';
test('分步可单独核对，空格不扣首答，已反馈的错误要保留',()=>{
  const r={inputs:['９／２',''],opened:5};
  assert.deepEqual(gradeDrill(r,[4.5,2.25],10),['right','invalid']);
  assert.equal(r.finished,undefined);
  assert.equal(r.missed,undefined);
  r.inputs[0]='3';
  gradeDrill(r,[4.5,2.25],15);
  assert.ok(r.missed);
  r.inputs=['9÷2','9/4'];
  gradeDrill(r,[4.5,2.25],20);
  assert.equal(outcome(r),'订正后答对');
});
test('检查清单区分待查、存疑和漏答，标记待查不影响独立得分',()=>{
  const a=begin();
  a.answers={0:'0',1:'  ',2:'3/4'};
  a.flagged={0:true,1:true};
  a.assisted={2:true};
  assert.deepEqual(examChecklist(a,4),{unanswered:[1,3],flagged:[0,1],assisted:[2]});
  assert.equal(independentPoints(a,[5,0,5,0]),5);
});

test('按专题分别统计完成、原题独立首答和变式通过，兼容旧进度',()=>{
  const correct={correct:true,finished:10,opened:1,inputs:['1']};
  const r={'0-0':correct,'1-0':{...correct,missed:true},'2-0':{...correct,hint:true},
    '3-0':{...correct,correct:false,revealed:true},'4-0':{...correct,revealed:true}};
  assert.deepEqual(drillProgress(r,20),{completed:4,first:1,passed:0});
  assert.equal(plan(r,1).label,'可立即复测');
  r['1-1']={...correct,opened:10};
  r['2-1']={...correct,opened:3600010,finished:3600020};
  r['0-1']={...correct,missed:true};
  assert.deepEqual(drillProgress(JSON.parse(JSON.stringify(r)),20),{completed:4,first:1,passed:2});
});
