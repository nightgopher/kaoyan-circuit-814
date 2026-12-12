// 每课只检查一个动作。选错时解释这一步，正式题留到学完后独立做。
export interface Primer {
  title: string;
  meaning: string;
  steps: string[];
  ask: string;
  options: string[];
  answer: number;
  why: string;
  hint: string;
}
