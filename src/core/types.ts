/** One entry in the virtual filesystem. Hard links are the same object under two names. */
export type Node = {
  dir: boolean;
  mode: number;
  owner: string;
  /** Defaults to the group named after the owner. */
  group?: string;
  data: string;
  kids: Record<string, Node>;
  /** Target path, for symbolic links. */
  link?: string;
  ino?: number;
  mtime?: number;
  /** Character device such as /dev/null: writes are discarded. */
  device?: boolean;
  /** Extra permission entries; the group bits of `mode` then hold the ACL mask. */
  acl?: Acl;
  /** What a directory passes on to entries created inside it. */
  defaultAcl?: DefaultAcl;
  /** File capabilities, written as getcap prints them. */
  caps?: string;
};

export type Acl = {
  group: number;
  users: Record<string, number>;
  groups: Record<string, number>;
};
export type DefaultAcl = Acl & { user: number; other: number; mask?: number };

export type Proc = {
  pid: number;
  ppid: number;
  user: string;
  cpu: number;
  mem: number;
  ni: number;
  stat: string;
  cmd: string;
  /** The service whose main process this is. */
  unit?: string;
};
export type Svc = { active: string; enabled: boolean };
export type Log = { u: string; t: string };
export type NetConf = { addr: string; addr6: string; gw: string; gw6?: string; dns: string };
export type Net = { conf: NetConf; live: NetConf };

/** Who the current command runs as. */
export type Cred = { user: string; groups: string[] };

export type State = {
  root: Node;
  cwd: string[];
  vars: Record<string, { v: string; x: boolean }>;
  history: string[];
  status: number;
  umask?: number;
  procs?: Proc[];
  services?: Record<string, Svc>;
  journal?: Log[];
  /** The filesystem of web01, the practice server. */
  remote?: Node;
  /** Where labs saved before web01 had its own files kept keys and uploads. */
  remoteKeys?: string[];
  remoteFiles?: Record<string, string>;
  net?: Net;
  pkgs?: Record<string, string>;
  dnfLog?: string[];
  /** Aliases, background jobs and `$!` belong to one shell. */
  aliases?: Record<string, string>;
  jobs?: Job[];
  lastJob?: number;
  /** Shells started with su or sudo -i, each keeping what exit restores. */
  logins?: { user: string; cwd: string[]; vars: State['vars'] }[];
  /** Version of the seeded lab files, used to upgrade saved labs. */
  v?: number;

  /** Set by a command that opens a file: nano (no mode), vi or a pager. */
  edit?: {
    path: string;
    root: boolean;
    text: string;
    mode?: 'vi' | 'view';
    /** Refuse to save a file that would not parse, as visudo does. */
    check?: 'sudoers';
  };

  // The fields below exist only while a command line runs. They are never saved.
  cred?: Cred;
  /** False while a command's output goes to a file or pipe instead of the terminal. */
  tty?: boolean;
  /** Exit status requested by a command that also produced output. */
  exit?: number;
  /** Error messages from a command that carried on after a failure. */
  errors?: string[];
  /** Name to put in front of error messages, set by sudo. */
  program?: string;
  /** Set while a command line ending in & runs; `pid` once a job was started. */
  background?: { command: string; pid?: number };
  /** Priority given by nice. */
  niceness?: number;
  /** A line ssh was asked to run on the server. */
  remoteLine?: string;
  /** Text a command wrote to standard error while succeeding, such as progress. */
  stderr?: string;
  /** Set in the server's shell only: its input, name and permitted commands. */
  stdin?: string;
  hostname?: string;
  allowed?: string[];
  /** A shell change to make once the line has finished. */
  switchTo?: { user: string; full: boolean } | { leave: true };
};

export type Job = { id: number; pid: number; command: string };

/** A command returns its standard output. It throws a string to fail. */
export type Cmd = (s: State, args: string[], stdin: string) => string;

/** A piece of terminal output, tagged so the UI can colour errors. */
export type Chunk = { text: string; stream: 'out' | 'err' };
