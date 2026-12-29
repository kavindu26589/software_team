import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isClean, listTools, runScan, TOOLS } from '../agency/lib/tools.mjs';
import { tempDir } from './helpers.mjs';

const nodeTool = (code, extra = {}) => ({
  name: 'Fake',
  scan: 'security',
  command: process.execPath,
  args: () => ['-e', code],
  findings: [1],
  empty: 128,
  problem: () => null,
  ...extra,
});

async function resultOf(t, tool) {
  const [result] = await runScan('security', { root: tempDir(t), tools: [tool] });
  return result;
}

test('tells clean runs, findings, empty projects and failures apart', async (t) => {
  const expected = { 0: 'PASSED', 1: 'FINDINGS', 128: 'NOTHING TO CHECK', 7: 'FAILED' };
  for (const [code, result] of Object.entries(expected)) {
    assert.equal((await resultOf(t, nodeTool(`process.exitCode = ${code}`))).result, result);
  }
});

test('a tool that is missing or fails never counts as a pass', async (t) => {
  const missing = await resultOf(t, nodeTool('', { problem: () => 'not found', install: 'x' }));
  assert.equal(missing.result, 'NOT RUN');
  assert.equal(isClean([missing]), false);

  const broken = await resultOf(t, nodeTool('', { command: 'no-such-program' }));
  assert.equal(broken.result, 'FAILED');
  assert.equal(isClean([broken]), false);

  const blind = nodeTool('console.log("could not connect")', { failure: /could not connect/ });
  assert.equal((await resultOf(t, blind)).result, 'FAILED');
});

test('details decide the result, and unreadable details are a failure', async (t) => {
  const found = nodeTool('', { details: () => ({ found: 2, text: 'two' }) });
  assert.deepEqual(await resultOf(t, found), { name: 'Fake', result: 'FINDINGS', text: 'two' });

  const unreadable = nodeTool('', {
    details: () => {
      throw new Error('bad report');
    },
  });
  assert.equal((await resultOf(t, unreadable)).result, 'FAILED');
});

test('Semgrep findings leave out the matching code', () => {
  const { details } = TOOLS.find(({ name }) => name === 'Semgrep');
  const finding = {
    path: 'a.js',
    start: { line: 3 },
    extra: { severity: 'ERROR', message: 'Key found', lines: 'the-secret' },
    check_id: 'rule',
  };
  const { found, text } = details({}, JSON.stringify({ results: [finding], errors: [] }));
  assert.equal(found, 1);
  assert.match(text, /ERROR a\.js:3 Key found \(rule\)/);
  assert.doesNotMatch(text, /the-secret/);

  const partial = details({}, JSON.stringify({ results: [], errors: [{}] }));
  assert.deepEqual(partial, { found: 0, text: '1 file(s) could not be fully checked' });
});

test('web scans reach only apps on this machine', async (t) => {
  const root = tempDir(t);
  const scan = (url) => runScan('web', { root, url, tools: [] });
  await scan('http://localhost:3000/shop');
  for (const url of [
    undefined,
    'https://example.com',
    'http://localhost.example.com',
    'http://localhost@example.com',
    'http://localhost:3000/"&calc',
  ]) {
    await assert.rejects(scan(url), /on this machine/, String(url));
  }
});

test('unknown scans are refused', async (t) => {
  await assert.rejects(runScan('everything', { root: tempDir(t) }), /Scan must be one of/);
});

test('the tool list explains what is missing', () => {
  const list = listTools({ PATH: '' }).join('\n');
  assert.match(list, /MISSING SonarQube[\s\S]*SONARQUBE_URL and SONARQUBE_TOKEN not set/);
  assert.match(list, /MISSING Trivy/);
});
