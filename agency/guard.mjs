// Blocks agents from reading secrets and from pushing to protected branches.
// A safety net for honest mistakes, not a sandbox.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PROTECTED = new Set(['main', 'master']);
const SECRET_FILE =
  /(^|[\s"'=:/\\<(])(\.env(\.(?!example\b|sample\b|template\b)[\w.-]+)?|[\w.-]*\.(pem|key)|id_(rsa|ed25519|ecdsa))(?=$|[\s"';|&)<>])/i;
const GIT_OPTIONS_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace']);
const FORCE_FLAG = /^(--force(-with-lease|-if-includes)?(=.*)?|--mirror|-[a-z]*f[a-z]*)$/;

const unquote = (word) => word.replace(/^["']|["']$/g, '');

function currentBranch(cwd) {
  try {
    return execFileSync('git', ['symbolic-ref', '--short', 'HEAD'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

/** Returns what follows `git push`, or null when the command is something else. */
function pushArguments(words) {
  const git = words.findIndex((word) => /(^|[/\\])git(\.exe)?$/i.test(word));
  if (git < 0) return null;
  let index = git + 1;
  while (words[index]?.startsWith('-')) index += GIT_OPTIONS_WITH_VALUE.has(words[index]) ? 2 : 1;
  return words[index] === 'push' ? words.slice(index + 1) : null;
}

function checkPush(words, cwd) {
  if (words.some((word) => FORCE_FLAG.test(word) || word.startsWith('+'))) {
    return 'Force-pushing is not allowed.';
  }
  const refs = words.filter((word) => !word.startsWith('-')).slice(1);
  const targets = refs.map((ref) => ref.split(':').pop().replace('refs/heads/', ''));
  const usesCurrentBranch = !targets.length || targets.includes('HEAD');
  const branches = usesCurrentBranch ? [...targets, currentBranch(cwd)] : targets;
  if (words.includes('--all') || branches.some((branch) => PROTECTED.has(branch))) {
    return 'Pushing to main or master is not allowed. Push a branch and open a pull request.';
  }
  return null;
}

export function checkCommand(command, cwd = process.cwd()) {
  if (SECRET_FILE.test(command)) return 'Commands must not touch secret files.';
  for (const segment of command.split(/[;&|\n]+/)) {
    const args = pushArguments(segment.split(/\s+/).filter(Boolean).map(unquote));
    const reason = args && checkPush(args, cwd);
    if (reason) return reason;
  }
  return null;
}

export const checkPath = (path) =>
  SECRET_FILE.test(path) ? `Secret files are off limits: ${path}` : null;

/** Accepts the hook payloads of Claude Code, Copilot, Cursor and Antigravity. */
export function checkEvent(event) {
  const input = event.tool_input ?? event.toolCall?.args ?? event;
  const command = input.command ?? input.CommandLine;
  const path = input.file_path ?? input.filePath ?? input.path ?? input.Path;
  if (typeof command === 'string') return checkCommand(command, event.cwd || undefined);
  return typeof path === 'string' ? checkPath(path) : null;
}

async function main(asJson) {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;

  let reason;
  try {
    reason = checkEvent(JSON.parse(text.replace(/^\uFEFF/, '')));
  } catch (error) {
    reason = `The agency guard could not read this request: ${error.message}`;
  }

  // Antigravity expects a JSON decision; the other tools treat exit code 2 as a refusal.
  if (asJson) console.log(JSON.stringify(reason ? { decision: 'deny', reason } : {}));
  else if (reason) {
    console.error(reason);
    process.exitCode = 2;
  }
}

// `node -e "import(...)"` leaves argv[1] unset, which also counts as running directly.
const entry = process.argv[1];
if (!entry || realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))) {
  await main(process.argv.includes('--json'));
}
