interface Progress {
  study: string;
  passed: Record<string, boolean>;
  current: string;
  answers: Record<string, { firstCorrect: boolean; choice: number }>;
}

// 精讲的选择题和自检只用于回练，不能覆盖独立填空与模考的进度。
const key = 'hwj-circuit-814-lessons-v1';
let fallback: Progress | null = null;

export function loadProgress(): Progress {
  if (fallback) return fallback;
  const fresh = { study: 'ec-laws#0', passed: {}, current: '', answers: {} };
  try {
    return { ...fresh, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
  } catch {
    return fresh;
  }
}

export function saveProgress(p: Progress): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(p));
    fallback = null;
    return true;
  } catch {
    fallback = p;
    return false;
  }
}

export function recordSprintAnswer(p: Progress, ref: string, choice: number, correct: boolean) {
  const firstCorrect = p.answers[ref]?.firstCorrect ?? correct;
  p.answers[ref] = { firstCorrect, choice };
}
