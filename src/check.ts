// Read-only helpers for lesson and mission checks.
import { get } from './core/filesystem';
import { asRoot } from './core/permissions';
import { serverView } from './core/remote';
import type { State } from './core/types';

/** The node at a path, or undefined when it does not exist. Checks may look anywhere. */
export function nodeAt(s: State, path: string, follow = true) {
  try {
    return asRoot(s, () => get(s, path, follow));
  } catch {
    return undefined;
  }
}

/** The node at a path on web01, or undefined. */
export const serverNode = (s: State, path: string) =>
  s.remote ? nodeAt(serverView(s), path) : undefined;

/** A file's contents, or '' when there is no such file. */
export const fileText = (s: State, path: string) => nodeAt(s, path)?.data ?? '';
