/**
 * Split arguments into options and operands. `flags` lists options without a value,
 * `valued` those that take one. Options may be grouped (-rn) and follow operands.
 */
export function parseArgs(args: string[], flags: string, valued = '') {
  const o: Record<string, string> = {};
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') {
      files.push(...args.slice(i + 1));
      break;
    }
    if (arg[0] !== '-' || arg.length < 2) {
      files.push(arg);
      continue;
    }
    if (arg.startsWith('--')) throw `unsupported option ${arg}`;
    for (let j = 1; j < arg.length; j++) {
      const c = arg[j];
      if (valued.includes(c)) {
        o[c] = arg.slice(j + 1) || args[++i] || '';
        break;
      }
      if (!flags.includes(c)) throw `unsupported option -${c}`;
      o[c] = '';
    }
  }
  return { o, files };
}
