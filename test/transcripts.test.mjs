import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Board } from '../agency/lib/board.mjs';
import { serve } from '../agency/lib/server.mjs';
import { tempDir } from './helpers.mjs';

const ROLES = [{ name: 'backend-engineer', department: 'Engineering' }];
const START = 'node agency/agency.mjs start shop a --by backend-engineer-1';

const record = (role, ...content) =>
  JSON.stringify({ type: role, timestamp: '2026-01-01T10:00:00.000Z', message: { role, content } });

function saveSession(home, root) {
  const dir = join(home, 'projects', root.replace(/[^a-zA-Z0-9]/g, '-'));
  const agents = join(dir, 'session-1', 'subagents');
  mkdirSync(agents, { recursive: true });
  const text = (value) => ({ type: 'text', text: value });
  writeFileSync(join(dir, 'session-1.jsonl'), record('user', text('Build a shop')));
  writeFileSync(join(agents, 'agent-1.meta.json'), '{"description":"Build the cart"}');
  writeFileSync(
    join(agents, 'agent-1.jsonl'),
    [
      record('user', text('Your task: cart')),
      record('assistant', { type: 'thinking', thinking: '' }),
      record('assistant', { type: 'thinking', thinking: 'Cents avoid rounding' }),
      record('assistant', { type: 'tool_use', name: 'Bash', input: { command: START } }),
      record('user', { type: 'tool_result', content: '<img src=x>' }),
      '{"type":"assistant","mess',
    ].join('\n'),
  );
}

test('shows the full transcript of each agent, and nothing outside the list', async (t) => {
  const home = tempDir(t);
  const root = tempDir(t);
  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = home;
  t.after(() => {
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before;
  });
  saveSession(home, root);
  const board = new Board(root, ROLES);
  board.createJob('shop', 'Shop');
  board.addTasks('shop', [{ id: 'a', title: 'Cart', role: 'backend-engineer' }]);
  board.start('shop', 'a', 'backend-engineer-1');

  const controller = new AbortController();
  t.after(() => controller.abort());
  const url = await serve(() => [root], ROLES, 0, { signal: controller.signal });
  const page = await (await fetch(url)).text();
  assert.match(page, /Main session<\/a>: Build a shop/);
  const [, link] = page.match(/<a href="([^"]+)">Open full transcript/);
  assert.match(link, /agent-1$/);

  const transcript = await (await fetch(new URL(link, url))).text();
  assert.match(transcript, /Your task: cart/);
  assert.match(transcript, /Cents avoid rounding/);
  assert.match(transcript, /saved no text/);
  assert.match(transcript, /agency\.mjs start shop a/);
  assert.match(transcript, /&lt;img src=x&gt;/);

  for (const path of ['/transcripts/x/y/z', `${link}/..%2f..%2fsecret`, `${link}.meta.json`]) {
    assert.equal((await fetch(new URL(path, url))).status, 404);
  }
});
