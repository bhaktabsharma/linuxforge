import type { State } from './types';

/** Record an error and carry on, the way cp, rm, grep and find do. */
export function warn(s: State, message: string, status = 1) {
  (s.errors ??= []).push(message);
  s.exit = Math.max(s.exit ?? 0, status);
}

/** Apply an action to every operand, reporting failures one by one. */
export function each(s: State, operands: string[], action: (operand: string) => void) {
  if (!operands.length) throw 'missing operand';
  for (const operand of operands)
    try {
      action(operand);
    } catch (e) {
      warn(s, `${operand}: ${e}`);
    }
  return '';
}
