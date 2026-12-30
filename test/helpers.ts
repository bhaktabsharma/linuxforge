import { initial, run, type State } from '../src/engine';

/** Run lines one after another in a fresh lab and return the last result. */
export function play(...lines: string[]) {
  let state: State = initial();
  let result = run(state, '');
  for (const line of lines) {
    result = run(state, line);
    state = result.state;
  }
  return { state, output: result.output, chunks: result.chunks, status: state.status };
}
export const out = (...lines: string[]) => play(...lines).output;
