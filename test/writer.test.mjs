import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { validateTasks } from '../agency/lib/board.mjs';
import { loadRoles, loadSkills, parseDocument } from '../agency/lib/sources.mjs';
import { renderOutputs } from '../agency/lib/targets.mjs';
import { build, findStale, install } from '../agency/lib/writer.mjs';
import { AGENCY, REPO, tempDir } from './helpers.mjs';

const outputs = renderOutputs(AGENCY);
const roles = loadRoles(AGENCY);
const skills = loadSkills(AGENCY);

test('every role reaches all five tools', () => {
  for (const { name } of roles) {
    for (const path of [
      `.claude/agents/${name}.md`,
      `.opencode/agents/${name}.md`,
      `.cursor/agents/${name}.md`,
      `.github/agents/${name}.agent.md`,
      `.agents/agents/${name}.md`,
    ]) {
      assert.match(outputs.get(path) ?? '', /agency\.mjs show <job>/, path);
    }
  }
});

test('every skill reaches both skill folders', () => {
  for (const { name } of skills) {
    assert.ok(outputs.has(`.claude/skills/${name}/SKILL.md`));
    assert.ok(outputs.has(`.agents/skills/${name}/SKILL.md`));
  }
});

test('read-only roles cannot edit where the tool supports limits', () => {
  assert.match(outputs.get('.claude/agents/code-reviewer.md'), /disallowedTools: .*Edit, Write/);
  assert.match(outputs.get('.opencode/agents/code-reviewer.md'), /edit: deny/);
  assert.doesNotMatch(outputs.get('.github/agents/code-reviewer.agent.md'), /"edit"/);
});

test('skills and roles mentioned in the instructions exist', () => {
  const names = new Set([...roles, ...skills].map(({ name }) => name));
  const mention = /`([a-z]+(?:-[a-z]+)+)`/g;
  for (const { name, body } of [...roles, ...skills]) {
    for (const [, mentioned] of body.matchAll(mention)) {
      assert.ok(names.has(mentioned), `${name} mentions unknown "${mentioned}"`);
    }
  }
});

test('templates named in the instructions exist, and the sample plan is valid', () => {
  for (const { body } of [...roles, ...skills]) {
    for (const [path] of body.matchAll(/agency\/templates\/[\w.-]+\w/g)) {
      assert.ok(existsSync(join(REPO, path)), path);
    }
  }
  const { tasks } = JSON.parse(readFileSync(join(AGENCY, 'templates/plan.json'), 'utf8'));
  validateTasks(tasks, new Set(roles.map(({ name }) => name)));
});

test('disabled servers are left out of every tool', () => {
  for (const path of ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', 'opencode.json']) {
    assert.match(outputs.get(path), /context7/);
    assert.doesNotMatch(outputs.get(path), /githubcopilot/);
  }
});

test('the Claude Code hook command runs the guard', () => {
  const settings = JSON.parse(outputs.get('.claude/settings.json'));
  const { command } = settings.hooks.PreToolUse[0].hooks[0];
  const run = (event) =>
    spawnSync(command, { shell: true, cwd: REPO, input: JSON.stringify(event), encoding: 'utf8' });
  assert.equal(run({ tool_input: { command: 'git push origin main' } }).status, 2);
  assert.equal(run({ tool_input: { command: 'git status' } }).status, 0);
});

test('frontmatter keeps colons in values and rejects broken files', () => {
  const { meta } = parseDocument('---\r\nname: a\r\ndescription: x: y\r\n---\r\nbody', 'a');
  assert.equal(meta.description, 'x: y');
  assert.throws(() => parseDocument('no frontmatter', 'a'), /missing frontmatter/);
});

test('installs into a project, keeps its files, and can be repeated', (t) => {
  const project = tempDir(t);
  writeFileSync(join(project, 'AGENTS.md'), '# My project\n');
  writeFileSync(join(project, 'opencode.json'), '{"mine":true}\n');

  assert.deepEqual(install(REPO, project).kept, ['opencode.json']);
  const instructions = readFileSync(join(project, 'AGENTS.md'), 'utf8');
  assert.match(instructions, /^# My project\n[\s\S]*# Agency handbook/);
  assert.match(readFileSync(join(project, 'opencode.json'), 'utf8'), /mine/);

  const again = install(REPO, project);
  assert.equal(again.written, 0);
  assert.equal(readFileSync(join(project, 'AGENTS.md'), 'utf8'), instructions);

  assert.deepEqual(build(project, { force: true }).kept, []);
  assert.deepEqual(findStale(project), []);
});

test('removing a role removes its files but never an edited one', (t) => {
  const project = tempDir(t);
  install(REPO, project);
  const edited = join(project, '.cursor/agents/ui-designer.md');
  writeFileSync(edited, 'my version\n');
  rmSync(join(project, 'agency/roles/ui-designer.md'));

  assert.ok(findStale(project).includes('.claude/agents/ui-designer.md'));
  const result = build(project);
  assert.equal(result.removed, 4);
  assert.deepEqual(result.kept, ['.cursor/agents/ui-designer.md']);
  assert.ok(existsSync(edited));
  assert.ok(!existsSync(join(project, '.claude/agents/ui-designer.md')));
});

test('refuses to install into itself or a missing folder', () => {
  assert.throws(() => install(REPO, REPO), /already here/);
  assert.throws(() => install(REPO, join(REPO, 'nope')), /not found/);
});
