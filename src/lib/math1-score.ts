export interface Attempt {
  start: number;
  submitted: boolean;
  cursor: number;
  answers: Record<number, string>;
  marks: Record<number, number[]>;
  reviewed: number[];
  assisted?: Record<number, boolean>;
  retake?: boolean;
  flagged?: Record<number, boolean>;
  firstScore?: number;
  firstIndependent?: number;
}

export function begin(now = Date.now()): Attempt {
  return { start: now, submitted: false, cursor: 0, answers: {}, marks: {}, reviewed: [] };
}

export const secondsLeft = (start: number, now: number) =>
  Math.max(0, Math.ceil((start + 180 * 60000 - now) / 1000));

// 填空均为有理数。只解析数字或单个分数，避免将任意输入作为表达式执行。
export function numeric(raw: string) {
  const parts = raw.normalize('NFKC').trim().replace(/[−–]/g, '-').replace(/[⁄÷]/g, '/').split('/');
  if (parts.length > 2 || parts.some((s) => !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s.trim()))) return NaN;
  const [n, d = 1] = parts.map(Number);
  return d && Number.isFinite(n) && Number.isFinite(d) ? n / d : NaN;
}

export function points(attempt: Attempt, index: number, answer: number, steps: number[]) {
  const input = attempt.answers[index]?.trim();
  if (!input || !attempt.submitted) return 0;
  if (steps.length) return steps.reduce((sum, p, i) => sum + (attempt.marks[index]?.includes(i) ? p : 0), 0);
  return Math.abs(numeric(input) - answer) < 1e-8 ? 5 : 0;
}

export type DrillResult = {
  inputs: string[];
  hint?: boolean;
  missed?: boolean;
  revealed?: boolean;
  correct?: boolean;
  opened: number;
  finished?: number;
};
export type Practice = Record<string, DrillResult>;


export function gradeDrill(record: DrillResult, answers: number[], now: number) {
  const checks = answers.map((v, i) => {
    const input = numeric(record.inputs[i] ?? '');
    return !Number.isFinite(input) ? 'invalid' : Math.abs(input - v) < 1e-8 ? 'right' : 'wrong';
  });
  if (record.correct) return checks;
  // 已反馈的错误计入订正，空白和格式错误不消耗首答。
  if (checks.includes('wrong')) record.missed = true;
  else if (!checks.includes('invalid')) {
    record.correct = true;
    record.finished ??= now;
  }
  return checks;
}

export function outcome(r?: DrillResult) {
  if (!r) return '未开始';
  if (r.revealed) return r.correct ? '看解析后答对' : '看过解析';
  if (r.correct) return r.hint ? '提示后答对' : r.missed ? '订正后答对' : '独立一次答对';
  return r.missed ? '尚未做对' : r.hint ? '已用提示' : '进行中';
}
function independent(r?: DrillResult) {
  return !!r?.correct && !r.missed && !r.revealed && !r.hint;
}

export function plan(records: Practice, topic: number) {
  const a = records[topic + '-0'], b = records[topic + '-1'];
  if (!a?.finished) return { phase: 0, label: outcome(a) };
  if (!b) return { phase: 1, label: '可立即复测' };
  return { phase: 1, label: verified(records, topic) ? '复测通过' : '复测 · ' + outcome(b) };
}

export function verified(records: Practice, topic: number) {
  return !!records[topic + '-0']?.finished && independent(records[topic + '-1']);
}

export function drillProgress(records: Practice, count: number) {
  let completed = 0, first = 0, passed = 0;
  for (let i = 0; i < count; i++) {
    const original = records[i + '-0'];
    if (original?.correct) completed++;
    if (independent(original)) first++;
    if (verified(records, i)) passed++;
  }
  return { completed, first, passed };
}

export function examChecklist(a: Attempt, count: number) {
  const unanswered: number[] = [], flagged: number[] = [], assisted: number[] = [];
  for (let i = 0; i < count; i++) {
    if (!a.answers[i]?.trim()) unanswered.push(i);
    if (a.flagged?.[i]) flagged.push(i);
    if (a.assisted?.[i]) assisted.push(i);
  }
  return { unanswered, flagged, assisted };
}

export function independentPoints(a: Attempt, scores: number[]) {
  return scores.reduce((sum, score, i) => sum + (a.assisted?.[i] ? 0 : score), 0);
}
