import { registry } from '../../engine';
import { highlight } from '../highlight';

export function Highlighted({ line }: { line: string }) {
  return highlight(line, (name) => registry.has(name)).map((token, i) => (
    <span key={i} className={token.kind === 'plain' ? undefined : `hl-${token.kind}`}>
      {token.text}
    </span>
  ));
}
