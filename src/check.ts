// Read-only helpers for lesson and mission checks.
import { get } from './core/filesystem';
import type { State } from './core/types';

/** The node at a path, or undefined when it does not exist or cannot be reached. */
export function nodeAt(s: State, path: string, follow = true) {
  try {
    return get(s, path, follow);
  } catch {
    return undefined;
  }
}

/** A file's contents, or '' when there is no such file. */
export const fileText = (s: State, path: string) => nodeAt(s, path)?.data ?? '';
