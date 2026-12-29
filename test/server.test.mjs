import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { Board } from '../agency/lib/board.mjs';
import { listProjects, rememberProject } from '../agency/lib/projects.mjs';
import { serve } from '../agency/lib/server.mjs';
import { tempDir } from './helpers.mjs';

const ROLES = [{ name: 'backend-engineer', department: 'Engineering' }];

function projectWith(t, title) {
  const root = tempDir(t);
  const board = new Board(root, ROLES);
  board.createJob('shop', title);
  board.addTasks('shop', [{ id: 'a', title: 'Build it', role: 'backend-engineer' }]);
  return { root, board };
}

function start(t, roots) {
  const controller = new AbortController();
  t.after(() => controller.abort());
  return serve(() => roots, ROLES, 0, { signal: controller.signal });
}

function statusOf(url, options) {
  return new Promise((done, reject) => {
    request(url.replace('localhost', '127.0.0.1'), options, (response) => {
      response.resume();
      done(response.statusCode);
    })
      .on('error', reject)
      .end();
  });
}

test('one page follows the work and messages of every project', async (t) => {
  const first = projectWith(t, 'Shop site');
  const second = projectWith(t, 'Clinic app');
  const url = await start(t, [first.root, second.root]);

  second.board.start('shop', 'a', 'dev-1');
  second.board.post('shop', 'message', 'Is <b>this</b> ready?', {
    by: 'dev-1',
    to: 'backend-engineer-2',
  });

  const page = await (await fetch(url)).text();
  assert.match(page, /Shop site/);
  assert.match(page, /Clinic app/);
  assert.match(page, /<h3>dev-1<\/h3>/);
  assert.match(page, /data-people="dev-1\|backend-engineer-2"/);
  assert.match(page, /Is &lt;b&gt;this&lt;\/b&gt; ready\?/);
});

test('a damaged board is reported without hiding the other projects', async (t) => {
  const good = projectWith(t, 'Shop site');
  const bad = projectWith(t, 'Broken');
  writeFileSync(join(bad.root, 'work/shop/board.json'), '{');
  const page = await (await fetch(await start(t, [good.root, bad.root]))).text();
  assert.match(page, /Could not read/);
  assert.match(page, /Shop site/);
});

test('the server is read-only and refuses other host names', async (t) => {
  const url = await start(t, [projectWith(t, 'Shop').root]);
  assert.equal(await statusOf(url), 200);
  assert.equal(await statusOf(url, { method: 'POST' }), 405);
  assert.equal(await statusOf(`${url}agency/agency.mjs`), 404);
  assert.equal(await statusOf(url, { headers: { host: 'evil.example' } }), 403);
});

test('a port in use is explained', async (t) => {
  const port = Number(new URL(await start(t, [])).port);
  await assert.rejects(
    serve(() => [], ROLES, port),
    /in use/,
  );
});

test('remembers installed projects once and skips deleted ones', (t) => {
  const root = tempDir(t);
  const project = tempDir(t);
  rememberProject(root, project);
  rememberProject(root, project);
  rememberProject(root, join(root, 'gone'));
  assert.deepEqual(listProjects(root), [root, project]);
  assert.match(readFileSync(join(root, 'work/.gitignore'), 'utf8'), /projects\.json/);
});
