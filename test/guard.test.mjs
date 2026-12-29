import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkCommand, checkEvent, checkPath } from '../agency/guard.mjs';
import { AGENCY, REPO, tempDir } from './helpers.mjs';

const GUARD = join(AGENCY, 'guard.mjs');
const guard = (input, ...args) =>
  spawnSync(process.execPath, [GUARD, ...args], { input, encoding: 'utf8' });

test('refuses force pushes and pushes to protected branches', () => {
  for (const command of [
    'git push --force origin feat/x',
    'git push -f',
    'git push --force-with-lease origin feat/x',
    'git push origin +feat/x',
    'git push origin main',
    'git push -u origin "master"',
    'git push origin HEAD:main',
    'git push origin feat/x:refs/heads/main',
    'git -C app push origin main',
    'npm test && git push origin main',
    'git push --all origin',
    'git -c a.b=c --no-pager push origin main',
    '"C:/Program Files/Git/bin/git.exe" push origin main',
  ]) {
    assert.ok(checkCommand(command), command);
  }
});

test('refuses a bare push while on main', (t) => {
  const repo = tempDir(t);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
  assert.ok(checkCommand('git push', repo));
  assert.ok(checkCommand('git push origin HEAD', repo));
  execFileSync('git', ['switch', '-q', '-c', 'feat/x'], { cwd: repo });
  assert.equal(checkCommand('git push', repo), null);
});

test('stays fast on hostile input', () => {
  const started = performance.now();
  for (const text of [`git ${'-a '.repeat(50_000)}`, '.'.repeat(200_000), '.env.'.repeat(40_000)]) {
    checkCommand(text);
    checkCommand(`${text}!`);
  }
  assert.ok(performance.now() - started < 2000);
});

test('allows normal commands', () => {
  for (const command of [
    'git push -u origin feat/main-menu',
    'git push origin fix/x --follow-tags',
    'git log main',
    'git commit -m "push the main button"',
    'cat .env.example',
    'node -p process.env.HOME',
    'cat src/keyboard.js src/monkey.ts',
  ]) {
    assert.equal(checkCommand(command), null, command);
  }
});

test('refuses secret files by path or command', () => {
  for (const path of [
    '.env',
    'C:\\app\\.env',
    'app/.env.local',
    'certs/site.pem',
    '~/.ssh/id_rsa',
  ]) {
    assert.ok(checkPath(path), path);
    assert.ok(checkCommand(`cat ${path}`), path);
  }
  assert.ok(checkCommand('cat<.env'));
  assert.equal(checkPath('src/environment.ts'), null);
});

test('reads the payload of every tool', () => {
  const command = 'git push origin main';
  assert.ok(checkEvent({ tool_name: 'Bash', tool_input: { command } }));
  assert.ok(checkEvent({ command, cwd: REPO }));
  assert.ok(checkEvent({ toolCall: { name: 'run_command', args: { CommandLine: command } } }));
  assert.ok(checkEvent({ tool_input: { file_path: '.env' } }));
  assert.ok(checkEvent({ toolCall: { name: 'read_file', args: { Path: '.env' } } }));
  assert.equal(checkEvent({ tool_input: { pattern: 'x' } }), null);
});

test('answers in the form each tool expects, and refuses unreadable input', () => {
  const event = JSON.stringify({ tool_input: { file_path: '.env' } });
  assert.equal(guard(event).status, 2);
  assert.equal(guard('not json').status, 2);
  assert.equal(guard('{}').status, 0);

  const json = guard(event, '--json');
  assert.equal(json.status, 0);
  assert.equal(JSON.parse(json.stdout).decision, 'deny');
  assert.deepEqual(JSON.parse(guard('{}', '--json').stdout), {});
});
