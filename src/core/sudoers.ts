// Reads /etc/sudoers and /etc/sudoers.d, the files that decide what sudo allows.
import type { Node, State } from './types';

export type Rule = { who: string; runas: string; nopasswd: boolean; commands: string[] };

const RULE = /^(%?[\w.-]+)\s+\S+?\s*=\s*(?:\(([^)]*)\)\s*)?(NOPASSWD:\s*|PASSWD:\s*)?(.+)$/;

/** The rules in one file, or the number of the first line that is not understood. */
export function parseSudoers(text: string): { rules: Rule[]; badLine?: number } {
  const rules: Rule[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || /^(#|@includedir\s|Defaults\b)/.test(line)) continue;
    const match = RULE.exec(line);
    const commands = match?.[4].split(',').map((c) => c.trim());
    if (!match || !commands!.every((c) => c === 'ALL' || c.startsWith('/')))
      return { rules, badLine: i + 1 };
    rules.push({
      who: match[1],
      runas: match[2] ?? 'root',
      nopasswd: Boolean(match[3]?.startsWith('NO')),
      commands: commands!,
    });
  }
  return { rules };
}

/** /etc/sudoers and the drop-in files it includes. As in sudo, names with a dot are skipped. */
export function sudoersFiles(s: State): [path: string, text: string][] {
  const etc: Node | undefined = s.root.kids.etc;
  const main = etc?.kids.sudoers?.data ?? '';
  const files: [string, string][] = [['/etc/sudoers', main]];
  if (/^[#@]includedir\s+\/etc\/sudoers\.d\/?\s*$/m.test(main))
    for (const [name, node] of Object.entries(etc?.kids['sudoers.d']?.kids ?? {}).sort())
      if (!node.dir && !name.includes('.') && !name.endsWith('~'))
        files.push([`/etc/sudoers.d/${name}`, node.data]);
  return files;
}

/** Every rule that applies to this user. Throws when any file cannot be read. */
export function rulesFor(s: State, user: string, groups: string[]) {
  return sudoersFiles(s).flatMap(([path, text]) => {
    const { rules, badLine } = parseSudoers(text);
    if (badLine) throw `parse error in ${path} near line ${badLine}`;
    return rules.filter((r) =>
      r.who[0] === '%' ? groups.includes(r.who.slice(1)) : r.who === user
    );
  });
}

const BIN = /^(\/usr)?(\/local)?\/s?bin\//;

export function allows(rule: Rule, target: string, name: string, args: string[]) {
  const runas = rule.runas
    .split(':')[0]
    .split(',')
    .map((x) => x.trim());
  if (!runas.includes('ALL') && !runas.includes(target)) return false;
  return rule.commands.some((command) => {
    if (command === 'ALL') return true;
    const [path, ...required] = command.split(/\s+/);
    if (!BIN.test(path) || path.replace(BIN, '') !== name) return false;
    return !required.length || required.join(' ') === args.join(' ');
  });
}
