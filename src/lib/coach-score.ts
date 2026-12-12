import type { Drill, Field } from '../data/coach-bank';

// 只解析常数和 U 的一次式，始终保留 [常数项, U 的系数]，避免用抽样判等。
type Linear = [number,number];
export function parseValue(raw: string): Linear | null {
  const text = raw.normalize('NFKC').toLowerCase().replace(/[×·]/g,'*').replace(/[÷⁄]/g,'/').replace(/[−–]/g,'-')
    .replace(/√/g,'sqrt').replace(/^\s*i\s*(\(u\))?\s*=/,'').trim();
  if (!text || text.length > 120) return null;
  const tokens = text.match(/\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+|sqrt|\S/g) ?? [];
  let i=0;
  function atom(): Linear {
    const s=tokens[i++];
    if (s==='u') return [0,1];
    if (s==='(') {
      const v=sum();
      if (tokens[i++]!==')') throw Error();
      return v;
    }
    if (s==='-' || s==='+' || s==='sqrt') {
      const [a,b]=atom();
      if(s==='sqrt') {
        if (b || a<0) throw Error();
        return [Math.sqrt(a),0];
      }
      return s==='-' ? [-a,-b] : [a,b];
    }
    if (!s || !Number.isFinite(Number(s))) throw Error();
    return [Number(s),0];
  }
  function product(): Linear {
    let [a,b]=atom();
    while (['*','/','u','(','sqrt'].includes(tokens[i])) {
      const op=tokens[i];
      if (op==='*'||op==='/') i++;
      const [c,d]=atom();
      if (op==='/') {
        if (!c || d) throw Error();
        a/=c; b/=c;
      } else {
        if (b && d) throw Error();
        b=a*d+b*c; a*=c;
      }
    }
    return [a,b];
  }
  function sum(): Linear {
    let [a,b]=product();
    while (tokens[i]==='+' || tokens[i]==='-') {
      const sign=tokens[i++]==='+' ? 1 : -1;
      const [c,d]=product(); a+=sign*c; b+=sign*d;
    }
    return [a,b];
  }
  try {
    const v=sum();
    return i===tokens.length && v.every(Number.isFinite) ? v : null;
  } catch {return null;}
}

// 格式与正误分开判断，模考中只提示格式，不能提前透露正确答案。
export function validEntry(raw:string, field:Field) {
  const val=parseValue(raw);
  if(!val) return false;
  if(typeof field[1]==='string') return true;
  return val[1]===0 && !/u/i.test(raw.normalize('NFKC'));
}

export function checkValue(raw:string,[label,target]:Field) {
  const val=parseValue(raw);
  if (!val) return false;
  if(typeof target==='string') {
    const expected=parseValue(target)!;
    return val.every((x,i)=>Math.abs(x-expected[i])<0.00001);
  }
  if(val[1] || /u/i.test(raw.normalize('NFKC'))) return false;
  if(label.includes('相角')) {
    const angle=Math.abs((val[0]-target)%360);
    return Math.min(angle,360-angle)<=0.1+1e-10;
  }
  if(/(?:灯泡数|元件数|出现次数|节点数)/.test(label)) return val[0]===target;
  // 十进制数相减会引入几位浮点误差，正好压在误差限上的答案也应得分。
  const rounding=Number.EPSILON * Math.max(1, Math.abs(target)) * 4;
  return Math.abs(val[0]-target)<=Math.max(1e-7, Math.abs(target)*0.005)+rounding;
}

export type Mode = '独立做对'|'订正后做对'|'提示后做对'|'看解析才会'|'仍不会';
export interface Result {
  first:Mode;
  last:Mode;
  attempts:number;
  time:number;
  due?:number;
  variant?:string;
  retained?:boolean;
  values:string[];
}
export type Records = Record<string,Result>;
export interface Sheet {
  start:number;
  end?:number;
  index:number;
  values:Record<string,string[]>;
  work:Record<string,string>;
  marked:Record<string,boolean>;
  credit:Record<string,boolean[]>;
  reviewed?:Record<string,boolean>;
  flagged?:Record<string,boolean>;
  assisted?:Record<string,boolean>;
}
export const duration=180*60*1000;
export const hasSteps = (q: Drill, s: Sheet) => !!(s.marked[q.id] || s.work[q.id]?.trim());
export const needsReview = (q: Drill, s: Sheet) => !!s.end && hasSteps(q,s) && !s.reviewed?.[q.id];

// 允许先填后面的小问。旧答卷的数组空位在 JSON 往返后会变成 null。
export const hasWork = (q: Drill, s: Sheet) =>
  hasSteps(q,s) || q.fields.some((_,i) => !!s.values[q.id]?.[i]?.trim());

export function examStatus(q: Drill, s: Sheet) {
  const values = s.values[q.id] ?? [];
  const present = (i:number) => !!values[i]?.trim();
  if (!hasWork(q,s)) return '空白';
  if (q.fields.some((_,i) => present(i) && !validEntry(values[i],q.fields[i]))) return '查格式';
  if (q.fields.some((_,i) => !present(i))) return '缺数值';
  return hasSteps(q,s) ? '已答' : '缺过程';
}

export function points(q:Drill,s:Sheet) {
  if (!s.end) return {auto:0,manual:0,total:0};
  const values=s.values[q.id]??[];
  const auto=q.fields.every((f,i)=>checkValue(values[i]??'',f)) ? 5 : 0;
  const eligible=hasSteps(q,s);
  const manual=eligible ? (s.credit[q.id]??[]).slice(0,2).filter(Boolean).length*5 : 0;
  return {auto,manual,total:auto+manual};
}
export function revisionTopic(order:number[], items:Drill[], records:Records, weak:number[]) {
  const remaining = order.filter(t => !items.some(q => q.topic === t && q.level === '真题' && records[q.id]?.last === '独立做对'));
  return remaining.find(t => weak.includes(t)) ?? remaining[0] ?? order[0];
}

export function followup(items:Drill[],r:Records,topic:number) {
  const group=items.filter(q=>q.topic===topic);
  const reserved = new Set(group.map(q => r[q.id]?.variant));
  const next=(level:string)=>group.find(q=>q.level===level && !r[q.id] && !reserved.has(q.id))
    ?? group.find(q=>q.level===level && !r[q.id]);
  const done=group.filter(q=>r[q.id]).sort((a,b)=>r[b.id].time-r[a.id].time);
  const last=done[0];
  if(!last) return next('基础');
  if(r[last.id].last!=='独立做对') {
    return next(last.level==='真题'?'过渡':'基础') ?? next('过渡') ?? last;
  }
  if(last.level==='基础') return next('过渡') ?? next('真题');
  return next('真题') ?? next('过渡') ?? next('基础');
}
export function needsCorrection(result:Result|undefined, now:number) {
  return !!result && result.last!=='独立做对' && now-result.time < 3600000;
}
export function record(items:Drill[],r:Records,q:Drill,mode:Mode,values:string[],now:number,opened=now) {
  const previous=r[q.id];
  for(const [id,other] of Object.entries(r)) {
    if(other.variant!==q.id || !other.due || other.due>now || id===q.id) continue;
    if(mode==='独立做对' && !previous && opened>=other.due) {other.retained=true;delete other.due;delete other.variant;}
    else {
      // 到期前已打开的草稿、做过或看过解析的题都不能作为新题复测。
      const alternatives=items.filter(x=>x.topic===q.topic && x.id!==q.id && !r[x.id] && x.level!=='基础');
      other.variant=alternatives.find(x=>x.level===q.level)?.id ?? alternatives[0]?.id;
      if(other.variant) other.due=now+3600000;
      else delete other.due;
    }
  }
  const result:Result={first:previous?.first??mode,last:mode,attempts:(previous?.attempts??0)+1,time:now,values};
  if (previous?.retained) result.retained=true;
  r[q.id]=result;
  // 一个专题同时只排一道延迟复测，不把刚刚做过的原题当成变式。
  const group=items.filter(x=>x.topic===q.topic);
  const pending=group.find(x=>x.id!==q.id && r[x.id]?.due);
  if(!pending && !group.some(x=>r[x.id]?.retained) && !previous?.retained) {
    const peers=group.filter(x=>x.id!==q.id && x.level!=='基础');
    const variant=peers.find(x=>!r[x.id] && x.level===(q.level==='真题'?'真题':'过渡')) ?? peers.find(x=>!r[x.id]);
    if(variant) {
      result.due=previous?.due ?? now+3600000;
      result.variant=variant.id;
    }
  }
  if(pending && r[pending.id].variant===q.id && now<r[pending.id].due!) {
    const available=group.filter(x=>!r[x.id] && x.level!=='基础');
    const replacement=available.find(x=>x.level===q.level) ?? available[0];
    if(replacement) r[pending.id].variant=replacement.id;
    else {delete r[pending.id].variant;delete r[pending.id].due;}
  }
}
