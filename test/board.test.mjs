import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { Board, MAX_WORKERS, normalizePath, validateTasks } from '../agency/lib/board.mjs';
import { renderJob } from '../agency/lib/dashboard.mjs';
import { AGENCY, tempDir } from './helpers.mjs';

const run = promisify(execFile);
const ROLES = [
  { name: 'backend-engineer', department: 'Engineering' },
  { name: 'code-reviewer', department: 'Quality' },
];
const ROLE_NAMES = new Set(ROLES.map((role) => role.name));

const task = (id, files = [], dependsOn = []) => ({
  id,
  title: `Task ${id}`,
  role: 'backend-engineer',
  files,
  dependsOn,
});

function boardWith(t, tasks) {
  const root = tempDir(t);
  const board = new Board(root, ROLES);
  board.createJob('shop', 'Shop');
  board.addTasks('shop', tasks);
  return { root, board };
}

const nextIds = (board, job = 'shop') => board.nextTasks(job).map(({ id }) => id);

test('rejects parallel tasks that own the same file, whatever its spelling', () => {
  const check = (a, b) => () => validateTasks([task('a', [a]), task('b', [b])], ROLE_NAMES);
  assert.throws(check('src/a.js', './SRC\\a.js'), /both own/);
  assert.throws(check('src/', 'src/deep/a.js'), /both own/);
  assert.throws(check('src/deep/a.js', 'src/'), /both own/);
  assert.doesNotThrow(check('src/a.js', 'src/ab.js'));
  assert.doesNotThrow(check('src/', 'src-other/a.js'));
});

test('allows a shared file when one task depends on the other, even indirectly', () => {
  const tasks = [task('a', ['x.js']), task('b', [], ['a']), task('c', ['x.js'], ['b'])];
  assert.doesNotThrow(() => validateTasks(tasks, ROLE_NAMES));
});

test('rejects invalid plans', () => {
  const check =
    (...tasks) =>
    () =>
      validateTasks(tasks, ROLE_NAMES);
  assert.throws(check(task('a', [], ['b']), task('b', [], ['a'])), /Circular/);
  assert.throws(check(task('a', [], ['ghost'])), /Unknown dependency/);
  assert.throws(check(task('a'), task('a')), /Duplicate/);
  assert.throws(check({ ...task('a'), role: 'wizard' }), /unknown role/);
  assert.throws(check(task('Bad Id')), /Invalid task id/);
});

test('rejects owned paths outside the project and wildcards', () => {
  for (const path of ['../x', '/etc/x', 'C:\\x', 'src/*.js', '']) {
    assert.throws(() => normalizePath(path), /Invalid file/);
  }
});

test('offers only ready tasks and unlocks dependents when work is done', (t) => {
  const { board } = boardWith(t, [task('a', ['a.js']), task('b', ['b.js'], ['a'])]);
  assert.deepEqual(nextIds(board), ['a']);
  assert.throws(() => board.start('shop', 'b'), /waits for a/);

  board.start('shop', 'a', 'dev-1');
  board.finish('shop', 'a', 'Exports add()');
  assert.deepEqual(nextIds(board), ['b']);
});

test('a task can be claimed once', (t) => {
  const { board } = boardWith(t, [task('a')]);
  board.start('shop', 'a', 'dev-1');
  assert.throws(() => board.start('shop', 'a', 'dev-2'), /already taken by dev-1/);
});

test('file ownership is respected across jobs', (t) => {
  const { board } = boardWith(t, [task('a', ['src/'])]);
  board.createJob('blog', 'Blog');
  board.addTasks('blog', [task('z', ['src/z.js'])]);
  board.start('shop', 'a');
  assert.deepEqual(nextIds(board, 'blog'), []);
  assert.throws(() => board.start('blog', 'z'), /shop\/a is working on the same files/);
});

test('never exceeds the worker limit', (t) => {
  const ids = Array.from({ length: MAX_WORKERS + 2 }, (_, index) => `t${index}`);
  const { board } = boardWith(
    t,
    ids.map((id) => task(id)),
  );
  assert.equal(nextIds(board).length, MAX_WORKERS);
  for (const id of nextIds(board)) board.start('shop', id);
  assert.deepEqual(nextIds(board), []);
  assert.throws(() => board.start('shop', ids.at(-1)), /slots are in use/);
});

test('blocked work frees its slot and can be resumed', (t) => {
  const { board } = boardWith(t, [task('a')]);
  board.start('shop', 'a');
  assert.throws(() => board.block('shop', 'a'), /reason/);
  board.block('shop', 'a', 'Missing API key name');
  board.start('shop', 'a', 'dev-2');
  assert.equal(board.load('shop').tasks[0].worker, 'dev-2');
});

test('finishing needs a handoff and a task in progress', (t) => {
  const { board } = boardWith(t, [task('a')]);
  assert.throws(() => board.finish('shop', 'a', 'x'), /not in progress/);
  board.start('shop', 'a');
  assert.throws(() => board.finish('shop', 'a'), /handoff/);
});

test('an invalid plan leaves the board unchanged', (t) => {
  const { board } = boardWith(t, [task('a', ['a.js'])]);
  assert.throws(() => board.addTasks('shop', [task('b', ['a.js'])]), /both own/);
  assert.equal(board.load('shop').tasks.length, 1);
});

test('job names cannot leave the work folder', (t) => {
  const board = new Board(tempDir(t), ROLES);
  assert.throws(() => board.createJob('../evil', 'x'), /Invalid job name/);
});

test('both dashboards show the work of the whole team, with text escaped', (t) => {
  const { root, board } = boardWith(t, [task('a', ['a.js'])]);
  board.start('shop', 'a', 'dev-1');
  board.post('shop', 'decision', 'Use <script>alert(1)</script>', { by: 'dev-1' });
  board.finish('shop', 'a', 'Exports add()');

  const html = readFileSync(join(root, 'work/dashboard.html'), 'utf8');
  assert.match(html, /Exports add\(\)/);
  assert.match(html, /&lt;script&gt;alert/);
  assert.doesNotMatch(html, /<script>alert/);

  const text = readFileSync(join(root, 'work/DASHBOARD.md'), 'utf8');
  assert.match(text, /### Decisions/);
  assert.match(renderJob(board.load('shop')), /handoff a, dev-1: Exports add\(\)/);
});

test('messages name both sides, and posts belong to the task in progress', (t) => {
  const { board } = boardWith(t, [task('a')]);
  board.start('shop', 'a', 'dev-1');
  board.post('shop', 'message', 'Which port?', { by: 'dev-1', to: 'backend-engineer-2' });
  board.post('shop', 'progress', 'Half done', { by: 'dev-1' });

  const text = renderJob(board.load('shop'));
  assert.match(text, /message a, dev-1 to backend-engineer-2: Which port\?/);
  assert.match(text, /### Latest from work in progress\n.*Half done/);
  assert.throws(() => board.post('shop', 'message', 'Hello'), /who the message is for/);
  assert.throws(
    () => board.post('shop', 'note', 'Hello', { to: 'backend-engineer-2' }),
    /Only a message/,
  );
});

test('a worker cannot finish with unread messages, and reads each only once', async (t) => {
  const { board } = boardWith(t, [task('a'), task('b')]);
  board.start('shop', 'a', 'dev-1');
  board.post('shop', 'message', 'Cents or dollars?', { by: 'dev-2', to: 'dev-1' });
  board.post('shop', 'message', 'Own message', { by: 'dev-1', to: 'all' });
  assert.match(renderJob(board.load('shop')), /### Messages not read yet\n.*Cents or dollars/);
  assert.throws(() => board.finish('shop', 'a', 'Done'), /unread messages/);

  const texts = (messages) => messages.map(({ text }) => text);
  assert.deepEqual(texts(board.takeMessages('shop', 'dev-1')), ['Cents or dollars?']);
  assert.deepEqual(board.takeMessages('shop', 'dev-1'), []);
  assert.deepEqual(await board.waitForMessages('shop', 'dev-1', 0), []);
  board.finish('shop', 'a', 'Done');
  assert.throws(
    () => board.post('shop', 'message', 'Hi', { by: 'dev-1', to: 'nobody' }),
    /Unknown teammate/,
  );
});

test('two agents can ask and answer while both are working', async (t) => {
  const root = tempDir(t);
  cpSync(AGENCY, join(root, 'agency'), { recursive: true });
  const cli = (...args) => run(process.execPath, [join(root, 'agency/agency.mjs'), ...args]);
  const board = new Board(root, ROLES);
  board.createJob('shop', 'Shop');
  board.addTasks('shop', [task('a'), task('b')]);
  board.start('shop', 'a', 'dev-1');
  board.start('shop', 'b', 'dev-2');

  const question = cli('ask', 'shop', 'Cents or dollars?', '--to', 'dev-2', '--by', 'dev-1');
  const [asked] = await board.waitForMessages('shop', 'dev-2', 10_000);
  assert.equal(asked.text, 'Cents or dollars?');
  board.post('shop', 'message', 'Cents', { by: 'dev-2', to: 'dev-1' });
  assert.match((await question).stdout, /dev-2 to dev-1: Cents/);

  board.post('shop', 'message', 'One more thing', { by: 'dev-2', to: 'dev-1' });
  await assert.rejects(cli('done', 'shop', 'a', 'Done'), (error) => {
    assert.match(error.stdout, /One more thing/);
    return /Not finished yet/.test(error.stderr);
  });
  await cli('done', 'shop', 'a', 'Done');
});

test('rebuilt dashboards stay out of Git, but boards do not', (t) => {
  const { root } = boardWith(t, [task('a')]);
  const git = (...args) => spawnSync('git', args, { cwd: root }).status;
  git('init', '-q');
  assert.equal(git('check-ignore', '-q', 'work/dashboard.html'), 0);
  assert.equal(git('check-ignore', '-q', 'work/shop/board.json'), 1);
});

test('separate processes can update the board at once without losing anything', async (t) => {
  const root = tempDir(t);
  cpSync(AGENCY, join(root, 'agency'), { recursive: true });
  const cli = (...args) => run(process.execPath, [join(root, 'agency/agency.mjs'), ...args]);
  await cli('job', 'shop', 'Shop');

  const posts = Array.from({ length: 12 }, (_, index) => `post number ${index}`);
  await Promise.all(posts.map((text) => cli('post', 'shop', 'note', text)));

  const { stdout } = await cli('show', 'shop');
  for (const text of posts) assert.ok(stdout.includes(text), text);
  assert.equal(stdout.match(/post number/g).length, posts.length);
});
