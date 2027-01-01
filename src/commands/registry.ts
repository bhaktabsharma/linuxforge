// The command registry: every command's handler joined to its metadata.
// To add a command, write its handler in one of these modules and describe it in docs.ts.
import type { Cmd } from '../core/types';
import { docs, type CommandDoc } from '../docs';
import { aclCommands } from './acl';
import { archiveCommands } from './archive';
import { atCommands } from './at';
import { builtinCommands } from './builtins';
import { fileCommands } from './files';
import { formatCommands } from './format';
import { grepCommands } from './grep';
import { helpCommands } from './help';
import { identityCommands } from './identity';
import { jobCommands } from './jobs';
import { logCommands } from './logs';
import { monitorCommands } from './monitor';
import { netCommands } from './network';
import { ownershipCommands } from './ownership';
import { packageCommands } from './packages';
import { processCommands, processLaunchers } from './processes';
import { searchCommands } from './search';
import { serviceCommands } from './services';
import { sshCommands } from './ssh';
import { sudoCommand } from './sudo';
import { systemCommands } from './system';
import { textCommands } from './text';
import { transferCommands } from './transfer';
import { userCommands } from './users';
import { viewerCommands } from './viewers';

export type CommandSpec = CommandDoc & { name: string; handler: Cmd };

const modules: Record<string, Cmd>[] = [
  builtinCommands,
  systemCommands,
  helpCommands,
  { sudo: sudoCommand((name) => registry.get(name)?.handler) },
  processLaunchers((name) => registry.get(name)?.handler),
  fileCommands,
  searchCommands,
  ownershipCommands,
  grepCommands,
  textCommands,
  userCommands,
  processCommands,
  serviceCommands,
  sshCommands,
  logCommands,
  netCommands,
  archiveCommands,
  packageCommands,
  jobCommands,
  formatCommands,
  viewerCommands,
  identityCommands,
  aclCommands,
  monitorCommands,
  atCommands,
  transferCommands,
];

function build() {
  const specs = new Map<string, CommandSpec>();
  for (const [name, handler] of modules.flatMap((m) => Object.entries(m))) {
    const doc = docs.get(name);
    if (!doc) throw new Error(`No documentation for command ${name}`);
    if (specs.has(name)) throw new Error(`Command ${name} is defined twice`);
    specs.set(name, { ...doc, name, handler });
  }
  const missing = [...docs.keys()].filter((name) => !specs.has(name));
  if (missing.length) throw new Error(`No handler for: ${missing.join(', ')}`);
  return specs;
}

export const registry: ReadonlyMap<string, CommandSpec> = build();

/** The handlers on their own, by name. */
export const commands: Record<string, Cmd> = Object.fromEntries(
  [...registry.values()].map((spec) => [spec.name, spec.handler])
);
